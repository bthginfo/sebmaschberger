import "server-only";
import { randomUUID } from "node:crypto";
import { create } from "qrcode";
import { AppError, getRecord, mutateRecord, updateExistingRecord } from "./db";
import { authConfig, createSession } from "./auth";
import type { AdminCredentials, SecondFactorFields } from "./auth-session";
import { decrypt, digest, encrypt } from "./security";
import { matchTotp, newRecoveryCodes, newTotpSecret, normalizeRecoveryCode, otpauthUri } from "./totp";

// Optional second sign-in step per CMS account: a code from an authenticator app (TOTP) or one of ten single-use
// recovery codes. The secret is stored encrypted with AUTH_SECRET on the account's own credential record, recovery codes
// only as hashes. Switching the step on or off ends every other session of the account.
type Account = AdminCredentials & SecondFactorFields & { hash: string };
const setupMinutes = 15;

function seal(secret: string): string {
  try {
    return encrypt(secret);
  } catch {
    throw new AppError("Für die Anmeldung in zwei Schritten muss AUTH_SECRET auf dem Server gesetzt sein.", 503);
  }
}
async function read(accountId?: string): Promise<Account> {
  const account = accountId ? await getRecord<Account>("staff-accounts", accountId) : ((await authConfig()) as Account);
  if (!account) throw new AppError("Der Zugang ist nicht mehr verfügbar.", 409);
  return account;
}
async function change(accountId: string | undefined, update: (current: Account) => Account): Promise<Account> {
  const saved = accountId
    ? await updateExistingRecord<Account>("staff-accounts", accountId, update)
    : await mutateRecord<Account>("auth", "admin", await read(), update);
  if (!saved) throw new AppError("Der Zugang ist nicht mehr verfügbar.", 409);
  return saved;
}
const renewed = () => ({ version: randomUUID(), changedAt: new Date().toISOString() });
const hashed = (codes: string[]) => codes.map(code => digest("recovery:" + normalizeRecoveryCode(code)));

function qrSvg(text: string): string {
  const { modules } = create(text, { errorCorrectionLevel: "M" });
  const size = modules.size,
    quiet = 4;
  let path = "";
  for (let row = 0; row < size; row++)
    for (let column = 0; column < size; column++)
      if (modules.get(row, column)) path += `M${column + quiet} ${row + quiet}h1v1h-1z`;
  const box = size + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}" shape-rendering="crispEdges"><rect width="${box}" height="${box}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

export async function secondFactorStatus(accountId?: string) {
  const { totp } = await read(accountId);
  return { enabled: Boolean(totp), enabledAt: totp?.enabledAt ?? null, recoveryCodes: totp?.recovery.length ?? 0 };
}

/** Starts (or restarts) the setup: the new secret only counts once `enableSecondFactor` saw a code made from it. */
export async function beginSecondFactorSetup(accountId: string | undefined, issuer: string, label: string) {
  const secret = newTotpSecret();
  await change(accountId, current => {
    if (current.totp) throw new AppError("Die Anmeldung in zwei Schritten ist bereits aktiv.", 409);
    return { ...current, totpSetup: { secret: seal(secret), createdAt: new Date().toISOString() } };
  });
  return { secret, qr: qrSvg(otpauthUri(issuer, label, secret)) };
}

export async function enableSecondFactor(accountId: string | undefined, code: string): Promise<string[] | null> {
  const recovery = newRecoveryCodes();
  let matched = false;
  const saved = await change(accountId, current => {
    matched = false;
    if (current.totp) throw new AppError("Die Anmeldung in zwei Schritten ist bereits aktiv.", 409);
    const setup = current.totpSetup;
    if (!setup || Date.parse(setup.createdAt) < Date.now() - setupMinutes * 60_000)
      throw new AppError("Die Einrichtung ist abgelaufen. Bitte beginnen Sie erneut.", 409);
    const step = matchTotp(decrypt(setup.secret), code);
    if (step === null) return current;
    matched = true;
    const { totpSetup: _setup, ...rest } = current;
    return {
      ...rest,
      ...renewed(),
      totp: { secret: setup.secret, enabledAt: new Date().toISOString(), lastStep: step, recovery: hashed(recovery) },
    };
  });
  if (!matched) return null;
  await createSession(saved, accountId);
  return recovery;
}

/** Checks a code at sign-in and uses it up: an app code is valid once, a recovery code is removed. */
export async function useSecondFactor(accountId: string | undefined, input: string): Promise<boolean> {
  let matched = false;
  await change(accountId, current => {
    matched = false;
    const totp = current.totp;
    if (!totp) return current;
    const step = matchTotp(decrypt(totp.secret), input, Date.now(), totp.lastStep);
    if (step !== null) {
      matched = true;
      return { ...current, totp: { ...totp, lastStep: step } };
    }
    const recovery = normalizeRecoveryCode(input);
    const index = recovery.length === 10 ? totp.recovery.indexOf(digest("recovery:" + recovery)) : -1;
    if (index < 0) return current;
    matched = true;
    return { ...current, totp: { ...totp, recovery: totp.recovery.filter((_, position) => position !== index) } };
  });
  return matched;
}

export async function disableSecondFactor(accountId?: string): Promise<void> {
  const saved = await change(accountId, ({ totp: _totp, totpSetup: _setup, ...rest }) => ({ ...rest, ...renewed() }));
  await createSession(saved, accountId);
}

export async function renewRecoveryCodes(accountId?: string): Promise<string[]> {
  const recovery = newRecoveryCodes();
  await change(accountId, current => {
    if (!current.totp) throw new AppError("Die Anmeldung in zwei Schritten ist nicht aktiv.", 409);
    return { ...current, totp: { ...current.totp, recovery: hashed(recovery) } };
  });
  return recovery;
}
