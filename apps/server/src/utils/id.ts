import { randomBytes, randomInt } from 'node:crypto';

// 去掉容易混淆的字符 0/O/1/I/l
const INVITE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function generateInviteCode(length = 10): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += INVITE_ALPHABET[randomInt(0, INVITE_ALPHABET.length)] ?? 'x';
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

export function generateUserId(): string {
  return `usr_${randomBytes(6).toString('hex')}`;
}

export function generateRecordId(): string {
  return `rec_${randomBytes(6).toString('hex')}`;
}

export function generateAiChannelId(): string {
  return `ch_${randomBytes(6).toString('hex')}`;
}

export function generateAiModelId(): string {
  return `mdl_${randomBytes(6).toString('hex')}`;
}

export function generatePartySessionId(): string {
  return `pty_${randomBytes(6).toString('hex')}`;
}

export function generatePartyStepId(): string {
  return `stp_${randomBytes(5).toString('hex')}`;
}
