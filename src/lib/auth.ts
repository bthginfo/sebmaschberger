import "server-only";
import { cookies } from "next/headers";
import { randomBytes, randomUUID } from "node:crypto";
import {
  AppError,
  deleteRecord,
  getRecord,
  getSessionRecord,
  mutateRecord,
  setRecord,
  updateExistingRecord,
} from "./db";
import { digest, verifyPassword } from "./security";
import {
  credentialVersion,
  currentAdminSession,
  type AdminCredentials,
  type AdminRole,
  type AdminSession,
  type SecondFactorFields,
} from "./auth-session";
import type { StaffAccount } from "./team/model";
import { disconnectWorkspacePush } from "./workspace-push/devices";
import { CMS_SESSION_HINT_COOKIE } from "./cms-session-hint";
export type { AdminSession } from "./auth-session";

export const SESSION_COOKIE = "ws_admin_session";
const sessionSeconds = 12 * 3600;
const cookieOptions = (maxAge: number) => ({
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge,
});
interface AuthConfig extends AdminCredentials, SecondFactorFields {
  hash: string;
}

export async function authConfig(): Promise<AuthConfig> {
  const existing = await getRecord<AuthConfig>("auth", "admin");
  if (existing) return existing;
  const hash = process.env.ADMIN_INITIAL_PASSWORD_HASH;
  if (!hash?.startsWith("scrypt:v1:"))
    throw new AppError("Der Administrationszugang muss zuerst eingerichtet werden.", 503);
  const config = { hash, version: randomUUID(), changedAt: new Date().toISOString() };
  return mutateRecord<AuthConfig>("auth", "admin", config, current => current);
}

export async function checkPassword(password: string, accountId?: string): Promise<AuthConfig | null> {
  if (accountId) {
    const account = await getRecord<StaffAccount>("staff-accounts", accountId);
    const valid = await verifyPassword(password, account?.hash ?? (await authConfig()).hash);
    return valid && account?.enabled ? account : null;
  }
  const config = await authConfig();
  return (await verifyPassword(password, config.hash)) ? config : null;
}

export async function createSession(credentials: AdminCredentials, accountId?: string): Promise<void> {
  await disconnectWorkspacePush("cms", accountId ?? "cms-owner").catch(() => {});
  const token = randomBytes(32).toString("base64url");
  const id = digest(token);
  const now = Date.now();
  const session: AdminSession = {
    id,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 12 * 3600000).toISOString(),
    credentialVersion: credentialVersion(credentials),
    ...(accountId ? { accountId } : {}),
  };
  await setRecord("sessions", id, session);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, { httpOnly: true, ...cookieOptions(sessionSeconds) });
  // Readable companion without a credential; see cms-session-hint.ts.
  store.set(CMS_SESSION_HINT_COOKIE, "1", { httpOnly: false, ...cookieOptions(sessionSeconds) });
}

/** Sessions that started before the readable hint existed receive it when the CMS loads (api/admin bootstrap). */
export async function ensureCmsSessionHint(session: Pick<AdminSession, "expiresAt">): Promise<void> {
  const store = await cookies();
  const remaining = Math.floor((Date.parse(session.expiresAt) - Date.now()) / 1000);
  if (!store.has(CMS_SESSION_HINT_COOKIE) && remaining > 0)
    store.set(CMS_SESSION_HINT_COOKIE, "1", { httpOnly: false, ...cookieOptions(Math.min(remaining, sessionSeconds)) });
}

export async function getSession(): Promise<AdminSession | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[a-zA-Z0-9_-]{43}$/.test(token)) return null;
  return activeSession(digest(token));
}

export async function activeSession(id: string): Promise<AdminSession | null> {
  const record = await getSessionRecord(id);
  if (!record || !currentAdminSession(record.session, record.credentials)) return null;
  return {
    ...record.session,
    role: record.session.accountId ? record.credentials.role : "owner",
    name: record.credentials.name,
  };
}

export async function requireAdmin(allowed: readonly AdminRole[] = ["owner"]): Promise<AdminSession> {
  const session = await getSession();
  if (!session) throw new AppError("Ihre Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.", 401);
  if (!session.role || !allowed.includes(session.role))
    throw new AppError("Ihr Zugang hat für diese Funktion keine Berechtigung.", 403);
  return session;
}

export async function logout(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await deleteRecord("sessions", digest(token));
  await disconnectWorkspacePush("cms").catch(() => {});
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(CMS_SESSION_HINT_COOKIE);
}

export async function changePassword(previous: AuthConfig, hash: string, accountId?: string): Promise<void> {
  const next = { hash, version: randomUUID(), changedAt: new Date().toISOString() };
  const replace = <T extends AuthConfig>(current: T): T => {
    if (current.hash !== previous.hash || credentialVersion(current) !== credentialVersion(previous)) {
      throw new AppError("Das Passwort wurde inzwischen geändert. Bitte melden Sie sich erneut an.", 409);
    }
    return { ...current, ...next };
  };
  const updated = accountId
    ? await updateExistingRecord<StaffAccount>("staff-accounts", accountId, replace)
    : await mutateRecord<AuthConfig>("auth", "admin", previous, replace);
  if (!updated) throw new AppError("Der Zugang ist nicht mehr verfügbar.", 409);
  await createSession(updated, accountId);
}
