import type { AppDatabase } from './database.js';

export interface SiteSettings {
  hideSite: boolean;
}

interface SiteSettingRow {
  value: string;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

const HIDE_SITE_KEY = 'hide_site';

/**
 * 站点级设置仓储（SQLite 持久化 + 内存布尔缓存）。
 */
export class SiteSettingsRepo {
  private readonly selectByKeyStmt: PreparedStmt;
  private readonly upsertStmt: PreparedStmt;
  private hideSiteCached: boolean;

  constructor(database: AppDatabase) {
    this.selectByKeyStmt = database.db.prepare(
      'SELECT value FROM site_settings WHERE key = ? LIMIT 1'
    );
    this.upsertStmt = database.db.prepare(`
      INSERT INTO site_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `);

    const row = this.selectByKeyStmt.get(HIDE_SITE_KEY) as SiteSettingRow | undefined;
    this.hideSiteCached = row?.value === 'true';
  }

  isSiteHidden(): boolean {
    return this.hideSiteCached;
  }

  getSettings(): SiteSettings {
    return {
      hideSite: this.hideSiteCached
    };
  }

  updateSettings(patch: Partial<SiteSettings>): SiteSettings {
    const now = Date.now();
    if (typeof patch.hideSite === 'boolean') {
      this.upsertStmt.run(HIDE_SITE_KEY, patch.hideSite ? 'true' : 'false', now);
      this.hideSiteCached = patch.hideSite;
    }
    return this.getSettings();
  }
}
