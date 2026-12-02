import { createHash, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';

export interface AuthContext {
  userId: string;
  organizationId: string;
  email: string;
  name: string;
  role: string;
  username?: string;
}

export interface SeedUser {
  id: string;
  organizationId: string;
  email: string;
  username: string;
  name: string;
  role: string;
  passwordHash: string;
  mfaSecret: string;
}

export function hashPassword(password: string): string {
  return createHash('sha256').update(password).digest('hex');
}

const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = B32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i]!;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHABET[(value >>> (bits - 5)) & 31]!;
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHABET[(value << (5 - bits)) & 31]!;
  return out;
}

function hmacSha1(key: Uint8Array, msg: Uint8Array): Uint8Array {
  return new Uint8Array(createHmac('sha1', Buffer.from(key)).update(Buffer.from(msg)).digest());
}

export function totpCode(secret: string, counter = Math.floor(Date.now() / 1000 / 30)): string {
  const key = base32Decode(secret);
  const buf = new Uint8Array(8);
  const dv = new DataView(buf.buffer);
  const hi = Math.floor(counter / 0x100000000);
  const lo = counter >>> 0;
  dv.setUint32(0, hi, false);
  dv.setUint32(4, lo, false);
  const mac = hmacSha1(key, buf);
  const offset = mac[mac.length - 1]! & 0x0f;
  const codeNum =
    ((mac[offset]! & 0x7f) << 24) |
    ((mac[offset + 1]! & 0xff) << 16) |
    ((mac[offset + 2]! & 0xff) << 8) |
    (mac[offset + 3]! & 0xff);
  return (codeNum % 1_000_000).toString().padStart(6, '0');
}

export function verifyTotp(secret: string, code: string, window = 1): boolean {
  const normalized = code.replace(/\D/g, '').padStart(6, '0').slice(0, 6);
  const nowCounter = Math.floor(Date.now() / 1000 / 30);
  for (let w = -window; w <= window; w++) {
    const expected = totpCode(secret, nowCounter + w);
    const a = Buffer.from(expected);
    const b = Buffer.from(normalized);
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

export function safeEqual(a: string, b: string): boolean {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  if (aa.length !== bb.length) return false;
  return timingSafeEqual(aa, bb);
}

/* ------------------------------------------------------------------ */
/*  Stateless signed tokens (HMAC-SHA256)                             */
/*  Format: base64url(jsonPayload).base64url(signature)               */
/* ------------------------------------------------------------------ */

function b64urlEncode(buf: Uint8Array | string): string {
  const b = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : Buffer.from(buf);
  return b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64urlDecode(s: string): Buffer {
  const pad = s.length % 4 === 2 ? '==' : s.length % 4 === 3 ? '=' : '';
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64');
}

export interface TokenPayload {
  uid: string;
  org: string;
  email: string;
  name: string;
  role: string;
  type: 'session' | 'mfa';
  iat: number;
  exp: number;
  nonce?: string;
}

function getSecret(envSecret?: string): string {
  // Fallback secret for "rodar já" without configured secrets.
  // In production, set AUTH_SECRET via `wrangler secret put AUTH_SECRET`.
  return envSecret && envSecret.length >= 16
    ? envSecret
    : 'svr-prospect-dev-secret-change-me-2026';
}

export function signToken(payload: TokenPayload, envSecret?: string): string {
  const secret = getSecret(envSecret);
  const body = b64urlEncode(JSON.stringify(payload));
  const sig = createHmac('sha256', secret).update(body).digest();
  return `${body}.${b64urlEncode(sig)}`;
}

export function verifyToken(token: string, envSecret?: string): TokenPayload | null {
  try {
    const secret = getSecret(envSecret);
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const body = parts[0];
    const sig = parts[1];
    if (!body || !sig) return null;
    const expected = createHmac('sha256', secret).update(body).digest();
    const actual = b64urlDecode(sig);
    if (expected.length !== actual.length) return null;
    if (!timingSafeEqual(expected, actual)) return null;
    const payload = JSON.parse(b64urlDecode(body).toString('utf8')) as TokenPayload;
    if (!payload || typeof payload.exp !== 'number') return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function randomNonce(): string {
  return randomBytes(16).toString('hex');
}

export function generateTotpSecret(bytes = 20): string {
  return base32Encode(new Uint8Array(randomBytes(bytes)));
}

export function buildOtpAuthUri(secret: string, account: string, issuer = 'SVR Prospect'): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: '6', period: '30' });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    // 6-digit numeric codes
    const n = randomBytes(4).readUInt32BE(0) % 1_000_000;
    codes.push(String(n).padStart(6, '0'));
  }
  return codes;
}
