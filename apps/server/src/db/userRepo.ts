import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  pickRandomAvatar,
  type AuthUserPublic,
  type UserRole,
  type UserStatus
} from '@xigames/shared';
import type { AppDatabase } from './database.js';
import { generateUserId } from '../utils/id.js';

export const ROOT_ADMIN_USER_ID = 'usr_root_admin';
const MAX_AVATAR_DATA_LENGTH = 48 * 1024;
const AVATAR_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

function isValidPlayerNickname(name: string): boolean {
  if (name.length < 1 || name.length > 20) {
    return false;
  }
  for (const ch of name) {
    const code = ch.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f || /\s/.test(ch)) {
      return false;
    }
  }
  return true;
}

function validateAvatarData(
  avatarData: string | null | undefined
): { ok: true } | { ok: false; error: string; code: string } {
  if (avatarData === undefined || avatarData === null) {
    return { ok: true };
  }
  if (avatarData.length > MAX_AVATAR_DATA_LENGTH || !AVATAR_DATA_URL_RE.test(avatarData)) {
    return {
      ok: false,
      error: '头像图片格式无效或体积过大',
      code: 'INVALID_AVATAR_DATA'
    };
  }
  return { ok: true };
}

export interface UserRecord extends AuthUserPublic {
  passwordHash: string;
  tokenVersion: number;
  avatarVersion: number;
}

export interface AdminUserPublic extends AuthUserPublic {
  hasPassword: boolean;
}

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  avatar: string;
  avatar_data: string | null;
  avatar_version: number;
  password_hash: string;
  role: string;
  status: string;
  token_version: number;
  created_at: number;
  updated_at: number;
  last_login_at: number | null;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

// 启动时生成一次假哈希，供不存在账号执行等价 scrypt 比对以抹平耗时差、防止用户名枚举
export const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(16).toString('hex'));

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const salt = parts[1];
  const expectedHex = parts[2];
  if (!salt || !expectedHex) {
    return false;
  }
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function rowToRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatar: row.avatar,
    avatarVersion: row.avatar_version ?? 0,
    passwordHash: row.password_hash,
    role: row.role === 'admin' ? 'admin' : 'user',
    status: row.status === 'disabled' ? 'disabled' : 'active',
    tokenVersion: row.token_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at ?? null
  };
}

export function toPublicUser(user: UserRecord): AuthUserPublic {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatar: user.avatar,
    avatarVersion: user.avatarVersion,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastLoginAt: user.lastLoginAt
  };
}

export function toAdminPublicUser(user: UserRecord): AdminUserPublic {
  return {
    ...toPublicUser(user),
    hasPassword: user.passwordHash.length > 0
  };
}

export class UserRepo {
  private readonly findByIdStmt: PreparedStmt;
  private readonly findByUsernameStmt: PreparedStmt;
  private readonly findActiveByNicknameStmt: PreparedStmt;
  private readonly listAllStmt: PreparedStmt;
  private readonly insertStmt: PreparedStmt;
  private readonly demoteOtherAdminsStmt: PreparedStmt;
  private readonly updateRootAdminStmt: PreparedStmt;
  private readonly updateProfileStmt: PreparedStmt;
  private readonly updateAvatarDataStmt: PreparedStmt;
  private readonly adminUpdateStmt: PreparedStmt;
  private readonly updatePasswordStmt: PreparedStmt;
  private readonly touchLoginStmt: PreparedStmt;
  private readonly deleteByIdStmt: PreparedStmt;

  constructor(private readonly database: AppDatabase) {
    const db = database.db;
    this.findByIdStmt = db.prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    this.findByUsernameStmt = db.prepare('SELECT * FROM users WHERE username = ? LIMIT 1');
    this.findActiveByNicknameStmt = db.prepare(
      "SELECT * FROM users WHERE (username = ? OR display_name = ?) AND status = 'active' LIMIT 1"
    );
    this.listAllStmt = db.prepare(
      "SELECT * FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at ASC"
    );
    this.insertStmt = db.prepare(`
      INSERT INTO users (
        id, username, display_name, avatar, password_hash, role, status, token_version, created_at, updated_at, last_login_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this.demoteOtherAdminsStmt = db.prepare(`
      UPDATE users
      SET role = 'user', token_version = token_version + 1, updated_at = ?
      WHERE role = 'admin' AND id != ?
    `);
    this.updateRootAdminStmt = db.prepare(`
      UPDATE users
      SET username = ?, role = 'admin', status = 'active', updated_at = ?
      WHERE id = ?
    `);
    this.updateProfileStmt = db.prepare(`
      UPDATE users
      SET username = ?, display_name = ?, avatar = ?, updated_at = ?
      WHERE id = ?
    `);
    this.updateAvatarDataStmt = db.prepare(`
      UPDATE users
      SET avatar_data = ?, avatar_version = avatar_version + 1, updated_at = ?
      WHERE id = ?
    `);
    this.adminUpdateStmt = db.prepare(`
      UPDATE users
      SET username = ?, display_name = ?, avatar = ?, role = ?, status = ?, token_version = ?, updated_at = ?
      WHERE id = ?
    `);
    this.updatePasswordStmt = db.prepare(`
      UPDATE users
      SET password_hash = ?, token_version = token_version + 1, updated_at = ?
      WHERE id = ?
    `);
    this.touchLoginStmt = db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?');
    this.deleteByIdStmt = db.prepare('DELETE FROM users WHERE id = ?');
  }

  ensureRootAdmin(username: string, initialPassword: string): UserRecord {
    const now = Date.now();
    const cleanUsername = username.trim() || 'admin';
    this.demoteOtherAdminsStmt.run(now, ROOT_ADMIN_USER_ID);

    const existingById = this.findById(ROOT_ADMIN_USER_ID);
    if (existingById) {
      // 若环境变量管理员账号改名且与其它用户重名，将旧普通用户重命名以保留其战绩关联，避免物理删除
      const collision = this.findByUsername(cleanUsername);
      if (collision && collision.id !== ROOT_ADMIN_USER_ID) {
        const renamed = `${collision.username.slice(0, 12)}_old_${collision.id.slice(-4)}`;
        this.adminUpdateStmt.run(
          renamed,
          collision.displayName,
          collision.avatar,
          collision.role,
          collision.status,
          collision.tokenVersion + 1,
          now,
          collision.id
        );
      }
      this.updateRootAdminStmt.run(cleanUsername, now, ROOT_ADMIN_USER_ID);
      return this.findById(ROOT_ADMIN_USER_ID)!;
    }

    const collision = this.findByUsername(cleanUsername);
    if (collision) {
      const renamed = `${collision.username.slice(0, 12)}_old_${collision.id.slice(-4)}`;
      this.adminUpdateStmt.run(
        renamed,
        collision.displayName,
        collision.avatar,
        collision.role,
        collision.status,
        collision.tokenVersion + 1,
        now,
        collision.id
      );
    }

    const passwordHash = hashPassword(initialPassword);
    this.insertStmt.run(
      ROOT_ADMIN_USER_ID,
      cleanUsername,
      cleanUsername,
      '👑',
      passwordHash,
      'admin',
      'active',
      1,
      now,
      now,
      null
    );
    return this.findById(ROOT_ADMIN_USER_ID)!;
  }

  findById(id: string): UserRecord | null {
    const row = this.findByIdStmt.get(id) as UserRow | undefined;
    return row ? rowToRecord(row) : null;
  }

  findByUsername(username: string): UserRecord | null {
    const row = this.findByUsernameStmt.get(username.trim()) as UserRow | undefined;
    return row ? rowToRecord(row) : null;
  }

  findActiveByNickname(nickname: string): UserRecord | null {
    const clean = nickname.trim();
    if (!clean) return null;
    const row = this.findActiveByNicknameStmt.get(clean, clean) as UserRow | undefined;
    return row ? rowToRecord(row) : null;
  }

  listUsers(): AdminUserPublic[] {
    const rows = this.listAllStmt.all() as unknown as UserRow[];
    return rows.map((r) => toAdminPublicUser(rowToRecord(r)));
  }

  createUser(params: {
    username: string;
    password?: string;
    displayName?: string;
    avatar?: string;
    avatarData?: string | null;
    role?: UserRole;
  }): { ok: true; user: AdminUserPublic } | { ok: false; error: string; code: string } {
    const nickname = params.username.trim();
    if (!isValidPlayerNickname(nickname)) {
      return {
        ok: false,
        error: '玩家昵称需为 1~20 位字符，不能包含空格',
        code: 'INVALID_USERNAME'
      };
    }
    if (this.findByUsername(nickname)) {
      return {
        ok: false,
        error: '该玩家昵称已存在',
        code: 'USERNAME_EXISTS'
      };
    }
    const rawPassword = params.password ?? '';
    if (rawPassword.length > 0 && (rawPassword.length < 6 || rawPassword.length > 128)) {
      return {
        ok: false,
        error: '密码长度需在 6~128 位之间',
        code: 'INVALID_PASSWORD'
      };
    }
    const avatarCheck = validateAvatarData(params.avatarData);
    if (!avatarCheck.ok) {
      return avatarCheck;
    }

    if (params.role === 'admin') {
      return {
        ok: false,
        error: '仅允许创建普通玩家账号，管理员仅由 ADMIN_USERNAME 唯一指定',
        code: 'ROLE_CHANGE_FORBIDDEN'
      };
    }

    const now = Date.now();
    const id = generateUserId();
    const avatar = (params.avatar?.trim() || pickRandomAvatar()).slice(0, 8);
    const role: UserRole = 'user';
    const passwordHash = rawPassword.length > 0 ? hashPassword(rawPassword) : '';

    this.database.db.exec('BEGIN IMMEDIATE;');
    try {
      this.insertStmt.run(
        id,
        nickname,
        nickname,
        avatar,
        passwordHash,
        role,
        'active',
        1,
        now,
        now,
        null
      );

      if (params.avatarData !== undefined && params.avatarData !== null) {
        this.updateAvatarDataStmt.run(params.avatarData, now, id);
      }
      this.database.db.exec('COMMIT;');
    } catch (err) {
      this.database.db.exec('ROLLBACK;');
      throw err;
    }

    const created = this.findById(id);
    if (!created) {
      return { ok: false, error: '创建用户失败', code: 'CREATE_FAILED' };
    }
    return { ok: true, user: toAdminPublicUser(created) };
  }

  updateSelfProfile(
    userId: string,
    patch: {
      displayName?: string;
      avatar?: string;
      avatarData?: string | null;
      currentPassword?: string;
      newPassword?: string;
    }
  ):
    | { ok: true; user: UserRecord; passwordChanged: boolean }
    | { ok: false; error: string; code: string } {
    const existing = this.findById(userId);
    if (!existing) {
      return { ok: false, error: '用户不存在', code: 'USER_NOT_FOUND' };
    }

    let nextUsername = existing.username;
    let nextDisplayName = existing.displayName;
    if (patch.displayName !== undefined) {
      const trimmedName = patch.displayName.trim();
      if (!isValidPlayerNickname(trimmedName)) {
        return {
          ok: false,
          error: '玩家昵称需为 1~20 位字符，不能包含空格',
          code: 'INVALID_DISPLAY_NAME'
        };
      }
      if (existing.id !== ROOT_ADMIN_USER_ID) {
        const collision = this.findByUsername(trimmedName);
        if (collision && collision.id !== existing.id) {
          return { ok: false, error: '该玩家昵称已存在', code: 'USERNAME_EXISTS' };
        }
        nextUsername = trimmedName;
      }
      nextDisplayName = trimmedName;
    }
    const nextAvatar =
      patch.avatar !== undefined && patch.avatar.trim()
        ? patch.avatar.trim().slice(0, 8)
        : existing.avatar;

    const avatarCheck = validateAvatarData(patch.avatarData);
    if (!avatarCheck.ok) {
      return avatarCheck;
    }

    let passwordChanged = false;
    const now = Date.now();

    this.database.db.exec('BEGIN IMMEDIATE;');
    try {
      if (patch.newPassword !== undefined && patch.newPassword.length > 0) {
        if (
          !patch.currentPassword ||
          !verifyPasswordHash(patch.currentPassword, existing.passwordHash)
        ) {
          this.database.db.exec('ROLLBACK;');
          return { ok: false, error: '原密码校验失败', code: 'WRONG_PASSWORD' };
        }
        if (patch.newPassword.length < 6 || patch.newPassword.length > 128) {
          this.database.db.exec('ROLLBACK;');
          return { ok: false, error: '新密码长度需在 6~128 位之间', code: 'INVALID_PASSWORD' };
        }
        this.updatePasswordStmt.run(hashPassword(patch.newPassword), now, userId);
        passwordChanged = true;
      }

      this.updateProfileStmt.run(nextUsername, nextDisplayName, nextAvatar, now, userId);
      if (patch.avatarData !== undefined) {
        this.updateAvatarDataStmt.run(patch.avatarData, now, userId);
      }
      this.database.db.exec('COMMIT;');
    } catch (err) {
      this.database.db.exec('ROLLBACK;');
      throw err;
    }
    return {
      ok: true,
      user: this.findById(userId)!,
      passwordChanged
    };
  }

  getAvatarsByIds(ids: string[]): Record<string, { version: number; data: string | null }> {
    const cleanIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean))).slice(0, 50);
    if (cleanIds.length === 0) {
      return {};
    }
    const placeholders = cleanIds.map(() => '?').join(', ');
    const rows = this.database.db
      .prepare(`SELECT id, avatar_version, avatar_data FROM users WHERE id IN (${placeholders})`)
      .all(...cleanIds) as Array<{
      id: string;
      avatar_version: number;
      avatar_data: string | null;
    }>;

    const result: Record<string, { version: number; data: string | null }> = {};
    for (const row of rows) {
      result[row.id] = {
        version: row.avatar_version ?? 0,
        data: row.avatar_data ?? null
      };
    }
    return result;
  }

  getAvatarVersionsByIds(ids: string[]): Record<string, number> {
    const cleanIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean))).slice(0, 100);
    if (cleanIds.length === 0) {
      return {};
    }
    const placeholders = cleanIds.map(() => '?').join(', ');
    const rows = this.database.db
      .prepare(`SELECT id, avatar_version FROM users WHERE id IN (${placeholders})`)
      .all(...cleanIds) as Array<{
      id: string;
      avatar_version: number;
    }>;

    const result: Record<string, number> = {};
    for (const row of rows) {
      result[row.id] = row.avatar_version ?? 0;
    }
    return result;
  }

  adminUpdateUser(
    userId: string,
    patch: {
      username?: string;
      displayName?: string;
      avatar?: string;
      avatarData?: string | null;
      role?: UserRole;
      status?: UserStatus;
      password?: string;
    }
  ): { ok: true; user: AdminUserPublic } | { ok: false; error: string; code: string } {
    const existing = this.findById(userId);
    if (!existing) {
      return { ok: false, error: '用户不存在', code: 'USER_NOT_FOUND' };
    }

    if (patch.role !== undefined && patch.role !== existing.role) {
      return {
        ok: false,
        error: '系统仅允许唯一管理员，不支持调整账号角色',
        code: 'ROLE_CHANGE_FORBIDDEN'
      };
    }

    if (existing.id === ROOT_ADMIN_USER_ID) {
      if (patch.status === 'disabled') {
        return {
          ok: false,
          error: '唯一管理员不可禁用',
          code: 'ROOT_ADMIN_PROTECTED'
        };
      }
      if (patch.password !== undefined && patch.password.length > 0) {
        return {
          ok: false,
          error: '请前往个人资料页验证原密码后修改管理员密码',
          code: 'ROOT_ADMIN_PROTECTED'
        };
      }
    }

    let nextUsername = existing.username;
    let nextDisplayName = existing.displayName;
    if (patch.username !== undefined || patch.displayName !== undefined) {
      const rawName = (patch.username ?? patch.displayName ?? '').trim();
      if (
        existing.id === ROOT_ADMIN_USER_ID &&
        patch.username !== undefined &&
        rawName !== existing.username
      ) {
        return {
          ok: false,
          error: '唯一管理员账号由服务端环境变量托管',
          code: 'ROOT_ADMIN_PROTECTED'
        };
      }
      if (!isValidPlayerNickname(rawName)) {
        return {
          ok: false,
          error: '玩家昵称需为 1~20 位字符，不能包含空格',
          code: 'INVALID_USERNAME'
        };
      }
      if (existing.id !== ROOT_ADMIN_USER_ID) {
        const collision = this.findByUsername(rawName);
        if (collision && collision.id !== existing.id) {
          return { ok: false, error: '该玩家昵称已存在', code: 'USERNAME_EXISTS' };
        }
        nextUsername = rawName;
      }
      nextDisplayName = rawName;
    }

    const avatarCheck = validateAvatarData(patch.avatarData);
    if (!avatarCheck.ok) {
      return avatarCheck;
    }

    if (patch.password !== undefined && patch.password.length > 0) {
      if (patch.password.length < 6 || patch.password.length > 128) {
        return { ok: false, error: '重置密码长度需在 6~128 位之间', code: 'INVALID_PASSWORD' };
      }
    }

    const nextAvatar =
      patch.avatar !== undefined && patch.avatar.trim()
        ? patch.avatar.trim().slice(0, 8)
        : existing.avatar;
    const nextRole: UserRole = patch.role ?? existing.role;
    const nextStatus: UserStatus = patch.status ?? existing.status;

    const shouldBumpVersion =
      (nextStatus === 'disabled' && existing.status !== 'disabled') || nextRole !== existing.role;
    const nextTokenVersion = shouldBumpVersion ? existing.tokenVersion + 1 : existing.tokenVersion;
    const now = Date.now();

    this.adminUpdateStmt.run(
      nextUsername,
      nextDisplayName,
      nextAvatar,
      nextRole,
      nextStatus,
      nextTokenVersion,
      now,
      userId
    );

    if (patch.avatarData !== undefined) {
      this.updateAvatarDataStmt.run(patch.avatarData, now, userId);
    }

    if (patch.password !== undefined && patch.password.length > 0) {
      this.updatePasswordStmt.run(hashPassword(patch.password), now, userId);
    }

    return { ok: true, user: toAdminPublicUser(this.findById(userId)!) };
  }

  deleteUser(
    userId: string,
    actorUserId: string
  ): { ok: true } | { ok: false; error: string; code: string } {
    if (userId === ROOT_ADMIN_USER_ID) {
      return { ok: false, error: '唯一管理员不可删除', code: 'ROOT_ADMIN_PROTECTED' };
    }
    if (userId === actorUserId) {
      return { ok: false, error: '不能删除当前正在登录的账号', code: 'CANNOT_DELETE_SELF' };
    }
    const existing = this.findById(userId);
    if (!existing) {
      return { ok: false, error: '用户不存在', code: 'USER_NOT_FOUND' };
    }
    this.deleteByIdStmt.run(userId);
    return { ok: true };
  }

  touchLastLogin(userId: string, now = Date.now()): void {
    this.touchLoginStmt.run(now, userId);
  }
}
