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
      this.db.exec('PRAGMA synchronous = NORMAL;');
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
      CREATE INDEX IF NOT EXISTS idx_word_pairs_used ON word_pairs(used_count, id);

      CREATE TABLE IF NOT EXISTS turtle_soups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL UNIQUE,
        surface TEXT NOT NULL,
        truth TEXT NOT NULL,
        key_clues_json TEXT NOT NULL,
        genre TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'builtin',
        used_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_turtle_soups_genre ON turtle_soups(genre);
      CREATE INDEX IF NOT EXISTS idx_turtle_soups_genre_used ON turtle_soups(genre, used_count, id);
      CREATE INDEX IF NOT EXISTS idx_turtle_soups_used ON turtle_soups(used_count, id);

      CREATE TABLE IF NOT EXISTS bluff_questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        prompt_title TEXT NOT NULL,
        question TEXT NOT NULL UNIQUE,
        real_answer TEXT NOT NULL,
        question_type TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'builtin',
        used_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_bluff_questions_type ON bluff_questions(question_type);
      CREATE INDEX IF NOT EXISTS idx_bluff_questions_type_used ON bluff_questions(question_type, used_count, id);
      CREATE INDEX IF NOT EXISTS idx_bluff_questions_used ON bluff_questions(used_count, id);

      CREATE TABLE IF NOT EXISTS truth_or_dare_prompts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        choice TEXT NOT NULL,
        relation TEXT NOT NULL,
        intensity TEXT NOT NULL,
        content TEXT NOT NULL UNIQUE,
        source TEXT NOT NULL DEFAULT 'builtin',
        used_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_tod_lookup ON truth_or_dare_prompts(choice, relation, intensity);
      CREATE INDEX IF NOT EXISTS idx_tod_lookup_used ON truth_or_dare_prompts(choice, relation, intensity, used_count, id);
      CREATE INDEX IF NOT EXISTS idx_tod_choice_used ON truth_or_dare_prompts(choice, used_count, id);

      CREATE TABLE IF NOT EXISTS revoked_admin_tokens (
        token_hash TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_revoked_admin_tokens_exp ON revoked_admin_tokens(expires_at);

      CREATE TABLE IF NOT EXISTS site_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
  }

  close(): void {
    this.db.close();
  }
}
