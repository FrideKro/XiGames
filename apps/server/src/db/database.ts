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
      this.db.exec('PRAGMA foreign_keys = ON;');
    } else {
      this.db = new DatabaseSync(':memory:');
      this.db.exec('PRAGMA foreign_keys = ON;');
    }

    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS word_pairs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        civilian_word TEXT NOT NULL,
        undercover_word TEXT NOT NULL,
        words_json TEXT NOT NULL DEFAULT '[]',
        group_key TEXT NOT NULL DEFAULT '',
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

      CREATE TABLE IF NOT EXISTS taboo_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        content TEXT NOT NULL UNIQUE,
        kind TEXT NOT NULL,
        scene TEXT NOT NULL,
        hint TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'builtin',
        used_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_taboo_cards_lookup ON taboo_cards(scene, kind);
      CREATE INDEX IF NOT EXISTS idx_taboo_cards_lookup_used ON taboo_cards(scene, kind, used_count, id);
      CREATE INDEX IF NOT EXISTS idx_taboo_cards_used ON taboo_cards(used_count, id);

      CREATE TABLE IF NOT EXISTS codenames_words (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        word TEXT NOT NULL UNIQUE,
        theme TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'builtin',
        used_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_codenames_words_theme ON codenames_words(theme, used_count, id);
      CREATE INDEX IF NOT EXISTS idx_codenames_words_used ON codenames_words(used_count, id);

      CREATE TABLE IF NOT EXISTS fake_artist_words (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        word TEXT NOT NULL UNIQUE,
        category TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'builtin',
        used_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_fake_artist_words_category ON fake_artist_words(category, used_count, id);
      CREATE INDEX IF NOT EXISTS idx_fake_artist_words_used ON fake_artist_words(used_count, id);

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

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name TEXT NOT NULL,
        avatar TEXT NOT NULL DEFAULT '🦊',
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        status TEXT NOT NULL DEFAULT 'active',
        token_version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        last_login_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_users_role_status ON users(role, status);
      CREATE INDEX IF NOT EXISTS idx_users_display_name ON users(display_name);

      CREATE TABLE IF NOT EXISTS game_records (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        room_title TEXT NOT NULL,
        owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        owner_name TEXT NOT NULL,
        game_id TEXT NOT NULL,
        game_name TEXT NOT NULL,
        entry_policy TEXT NOT NULL DEFAULT 'guest',
        player_count INTEGER NOT NULL,
        winner_summary TEXT NOT NULL,
        topic_summary TEXT NOT NULL,
        result_json TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER NOT NULL,
        duration_sec INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_game_records_owner_ended ON game_records(owner_user_id, ended_at DESC);
      CREATE INDEX IF NOT EXISTS idx_game_records_game_ended ON game_records(game_id, ended_at DESC);
      CREATE INDEX IF NOT EXISTS idx_game_records_ended ON game_records(ended_at DESC);

      CREATE TABLE IF NOT EXISTS game_record_players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        record_id TEXT NOT NULL REFERENCES game_records(id) ON DELETE CASCADE,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        player_seat_id TEXT NOT NULL,
        nickname TEXT NOT NULL,
        avatar TEXT NOT NULL,
        is_guest INTEGER NOT NULL DEFAULT 1,
        role_label TEXT,
        score INTEGER,
        is_winner INTEGER,
        detail_json TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_grp_record ON game_record_players(record_id);
      CREATE INDEX IF NOT EXISTS idx_grp_user_record ON game_record_players(user_id, record_id);

      CREATE TABLE IF NOT EXISTS share_links (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        creator_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        scope TEXT NOT NULL DEFAULT 'mine',
        period TEXT NOT NULL DEFAULT 'all',
        record_id TEXT REFERENCES game_records(id) ON DELETE CASCADE,
        include_leaderboard INTEGER NOT NULL DEFAULT 1,
        include_records INTEGER NOT NULL DEFAULT 1,
        include_achievements INTEGER NOT NULL DEFAULT 1,
        expires_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_share_links_creator ON share_links(creator_user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_share_links_expires ON share_links(expires_at);

      CREATE TABLE IF NOT EXISTS infinite_script_scenarios (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        genre TEXT NOT NULL,
        prompt_seed TEXT NOT NULL,
        skeleton_json TEXT NOT NULL,
        creator_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        source TEXT NOT NULL DEFAULT 'ai',
        play_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_infinite_script_scenarios_created
        ON infinite_script_scenarios(created_at DESC);

      CREATE TABLE IF NOT EXISTS infinite_script_saves (
        save_id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        room_title TEXT NOT NULL,
        scenario_id TEXT NOT NULL,
        scenario_title TEXT NOT NULL,
        act_index INTEGER NOT NULL,
        max_acts INTEGER NOT NULL,
        state_json TEXT NOT NULL,
        players_meta_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_infinite_script_saves_owner
        ON infinite_script_saves(owner_user_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS ai_channels (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        base_url TEXT NOT NULL,
        api_key TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_models (
        id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL REFERENCES ai_channels(id) ON DELETE CASCADE,
        model TEXT NOT NULL,
        label TEXT NOT NULL DEFAULT '',
        enabled INTEGER NOT NULL DEFAULT 1,
        priority INTEGER NOT NULL DEFAULT 100,
        timeout_ms INTEGER,
        extra_params TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ai_models_channel ON ai_models(channel_id);
      CREATE INDEX IF NOT EXISTS idx_ai_models_priority ON ai_models(priority ASC, created_at ASC);
    `);

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const userCols = this.db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
      const userColSet = new Set(userCols.map((c) => c.name));
      if (!userColSet.has('avatar_data')) {
        this.db.exec('ALTER TABLE users ADD COLUMN avatar_data TEXT;');
      }
      if (!userColSet.has('avatar_version')) {
        this.db.exec('ALTER TABLE users ADD COLUMN avatar_version INTEGER NOT NULL DEFAULT 0;');
      }

      const wordPairCols = this.db.prepare('PRAGMA table_info(word_pairs)').all() as Array<{
        name: string;
      }>;
      const wordPairColSet = new Set(wordPairCols.map((c) => c.name));
      if (!wordPairColSet.has('words_json')) {
        this.db.exec("ALTER TABLE word_pairs ADD COLUMN words_json TEXT NOT NULL DEFAULT '[]';");
      }
      if (!wordPairColSet.has('group_key')) {
        this.db.exec("ALTER TABLE word_pairs ADD COLUMN group_key TEXT NOT NULL DEFAULT '';");
      }
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_word_pairs_group_key ON word_pairs(group_key);');

      const versionRow = this.db.prepare('PRAGMA user_version').get() as
        { user_version: number } | undefined;
      if ((versionRow?.user_version ?? 0) < 8) {
        this.db.exec('PRAGMA user_version = 8;');
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  close(): void {
    this.db.close();
  }
}
