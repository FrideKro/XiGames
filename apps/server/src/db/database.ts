import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export class AppDatabase {
  readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      const resolved = path.resolve(process.cwd(), dbPath);
      mkdirSync(path.dirname(resolved), { recursive: true });
      this.db = new DatabaseSync(resolved);
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA busy_timeout = 5000;');
    } else {
      this.db = new DatabaseSync(':memory:');
    }

    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS word_pairs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        civilian_word TEXT NOT NULL,
        undercover_word TEXT NOT NULL,
        category TEXT NOT NULL,
        theme TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'builtin',
        used_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        UNIQUE(civilian_word, undercover_word)
      );
      CREATE INDEX IF NOT EXISTS idx_word_pairs_theme ON word_pairs(theme);
    `);
  }

  close(): void {
    this.db.close();
  }
}
