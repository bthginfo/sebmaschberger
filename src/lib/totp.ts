import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Time-based one-time codes (RFC 6238, SHA-1, 6 digits, 30 seconds), as authenticator apps expect them.
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const period = 30_000;

export function base32Encode(bytes: Uint8Array): string {
  let bits = "",
    text = "";
  for (const byte of bytes) bits += byte.toString(2).padStart(8, "0");
  for (let index = 0; index < bits.length; index += 5)
    text += alphabet[parseInt(bits.slice(index, index + 5).padEnd(5, "0"), 2)];
  return text;
}
export function base32Decode(text: string): Buffer {
  let bits = "";
  for (const char of text.toUpperCase().replace(/[\s=-]/g, "")) {
    const value = alphabet.indexOf(char);
    if (value < 0) throw new Error("Ungültiges Base32-Zeichen.");
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(parseInt(bits.slice(index, index + 8), 2));
  return Buffer.from(bytes);
}
export const newTotpSecret = () => base32Encode(randomBytes(20));
export const totpStep = (now = Date.now()) => Math.floor(now / period);
export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
/**
 * The time step a code belongs to, or null. One step before and after the current one is accepted for clock drift; steps up
 * to `after` are refused, so a code that was used once (or an older one) does not work again.
 */
export function matchTotp(secret: string, input: string, now = Date.now(), after = -1): number | null {
  const code = input.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return null;
  const current = totpStep(now);
  let match: number | null = null;
  for (const step of [current - 1, current, current + 1]) {
    if (timingSafeEqual(Buffer.from(totpCode(secret, step)), Buffer.from(code)) && step > after && match === null)
      match = step;
  }
  return match;
}
export function otpauthUri(issuer: string, account: string, secret: string): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
/** Ten characters without look-alikes, about 50 bits: shown once, stored only as a hash. */
export function newRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const text = base32Encode(randomBytes(7)).slice(0, 10).toLowerCase();
    return text.slice(0, 5) + "-" + text.slice(5);
  });
}
export const normalizeRecoveryCode = (input: string) => input.toLowerCase().replace(/[^a-z2-7]/g, "");
