import { randomBytes } from 'node:crypto';

// 去掉容易混淆的字符 0/O/1/I/l
const INVITE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function generateInviteCode(length = 10): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    const idx = (bytes[i] ?? 0) % INVITE_ALPHABET.length;
    out += INVITE_ALPHABET[idx] ?? 'x';
  }
  return out;
}

export function generateRoomId(): string {
  return `rm_${randomBytes(6).toString('hex')}`;
}

export function generatePlayerId(): string {
  return `pl_${randomBytes(6).toString('hex')}`;
}

export function generateReconnectToken(): string {
  return randomBytes(24).toString('base64url');
}
