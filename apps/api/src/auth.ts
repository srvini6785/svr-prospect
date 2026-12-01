import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createHmac } from 'node:crypto';

export interface AuthSession {
  token: string;
  userId: string;
  organizationId: string;
}

export interface AuthContext {
  userId: string;
  organizationId: string;
  role: string;
}

export function hashPassword(password: string): string {
  return createHash('sha256').update(password).digest('hex');
}

function base32Decode(input: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = input.toUpperCase().replace(/=+$/, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) throw new Error('INVALID_BASE32');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

function hmacSha1(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const keyBuf = key.length > 64 ? createHash('sha1').update(key).digest() : key;
  const cryptoKey = createHmac('sha1', keyBuf).update(msg).digest();
  return new Uint8Array(cryptoKey);
}

export function totpCode(secret: string, counter = Math.floor(Date.now() / 1000 / 30)): string {
  const key = base32Decode(secret);
  const counterBuf = new Uint8Array(8);
  const dv = new DataView(counterBuf.buffer);
  dv.setUint32(0, Math.floor(counter / 65536), false);
  dv.setUint32(4, Math.floor(counter % 65536), false);
  const mac = hmacSha1(key, new Uint8Array([...counterBuf, 0x01]));
  const offset = mac[mac.length - 1]! & 0x0f;
  const codeNum =
    ((mac[offset]! & 0x7f) << 24) |
    ((mac[offset + 1]! & 0xff) << 16) |
    ((mac[offset + 2]! & 0xff) << 8) |
    (mac[offset + 3]! & 0xff);
  const code = codeNum % 1_000_000;
  return code.toString().padStart(6, '0');
}

export function verifyTotp(secret: string, code: string): boolean {
  const expected = totpCode(secret);
  const a = Buffer.from(expected);
  const b = Buffer.from(code.replace(/\D/g, '').padEnd(6, '0').slice(0, 6));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}

export function generateMfaSecret(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ234567';
  const rand = randomBytes(10);
  let out = '';
  for (const b of rand) out += chars[b % chars.length];
  return out;
}

export function newOtpSecret(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const rand = randomBytes(10);
  let out = '';
  for (const b of rand) out += chars[b % chars.length];
  return out;
}
