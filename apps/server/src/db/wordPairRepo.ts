import { parseUndercoverThemes } from '@xigames/games';
import type { AppDatabase } from './database.js';

export interface WordPairRecord {
  id: number;
  civilianWord: string;
  undercoverWord: string;
  words: string[];
  groupKey: string;
  category: string;
  theme: string;
  source: 'builtin' | 'ai';
}

interface WordPairRow {
  id: number;
  civilian_word: string;
  undercover_word: string;
  words_json: string;
  group_key: string;
  category: string;
  theme: string;
  source: string;
  used_count: number;
}

const MAX_AI_ROWS = 2000;

/** 规范化多词组：去除空白、按小写去重并保留首次出现的写法 */
export function normalizeWordGroup(words: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of words) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    normalized.push(trimmed);
  }
  return normalized;
}

/** 生成与词序无关、忽略大小写的词组规范键 */
export function makeGroupKey(words: string[]): string {
  const normalized = normalizeWordGroup(words).map((w) => w.toLowerCase());
  normalized.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return normalized.join('::');
}

export function makePairKey(wordA: string, wordB: string): string {
  return makeGroupKey([wordA, wordB]);
}

/** 校验词组中任意两词是否互为包含或相同 */
export function hasOverlappingWords(words: string[]): boolean {
  for (let i = 0; i < words.length; i += 1) {
    const a = words[i]!.toLowerCase();
    for (let j = i + 1; j < words.length; j += 1) {
      const b = words[j]!.toLowerCase();
      if (a === b || a.includes(b) || b.includes(a)) {
        return true;
      }
    }
  }
  return false;
}

/** 从多词组中随机抽取 2 个不同的词作为平民词与卧底词，优先避开近期已用词 */
export function drawTwoWords(
  words: string[],
  excludeWordSet?: Set<string>
): [string, string] | null {
  const normalized = normalizeWordGroup(words);
  if (normalized.length < 2) return null;

  const fresh = excludeWordSet?.size
    ? normalized.filter((w) => !excludeWordSet.has(w.toLowerCase()))
    : normalized;
  const pool = fresh.length >= 2 ? fresh : normalized;

  const firstIdx = Math.floor(Math.random() * pool.length);
  let secondIdx = Math.floor(Math.random() * (pool.length - 1));
  if (secondIdx >= firstIdx) {
    secondIdx += 1;
  }
  return [pool[firstIdx]!, pool[secondIdx]!];
}

function parseWordsJson(
  raw: string | null | undefined,
  fallbackA: string,
  fallbackB: string
): string[] {
  if (raw && raw.trim() && raw.trim() !== '[]') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const words = normalizeWordGroup(
          parsed.filter((item): item is string => typeof item === 'string')
        );
        if (words.length >= 2) {
          return words;
        }
      }
    } catch {
      // ignore malformed json and fall back to legacy columns
    }
  }
  return normalizeWordGroup([fallbackA, fallbackB]);
}

function pickFromMinUsedTier<T extends { used_count: number }>(candidates: T[]): T | null {
  if (candidates.length === 0) return null;
  const minUsed = candidates[0]!.used_count;
  let tierEnd = 1;
  while (tierEnd < candidates.length && candidates[tierEnd]!.used_count === minUsed) {
    tierEnd += 1;
  }
  return candidates[Math.floor(Math.random() * tierEnd)] ?? candidates[0]!;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export class WordPairRepo {
  private readonly selectByThemeStmt: PreparedStmt;
  private readonly selectAllStmt: PreparedStmt;
  private readonly selectRecentStmt: PreparedStmt;
  private readonly existsGroupStmt: PreparedStmt;
  private readonly existsPairStmt: PreparedStmt;
  private readonly incUsedStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    this.backfillLegacyRows(db);

    this.selectByThemeStmt = db.prepare(
      `SELECT id, civilian_word, undercover_word, words_json, group_key, category, theme, source, used_count
       FROM word_pairs
       WHERE INSTR(theme, ?) > 0 OR INSTR(?, theme) > 0 OR INSTR(category, ?) > 0
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectAllStmt = db.prepare(
      `SELECT id, civilian_word, undercover_word, words_json, group_key, category, theme, source, used_count
       FROM word_pairs
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectRecentStmt = db.prepare(
      `SELECT civilian_word, undercover_word, words_json
       FROM word_pairs
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.existsGroupStmt = db.prepare(
      `SELECT id FROM word_pairs
       WHERE group_key = ?
       LIMIT 1`
    );
    this.existsPairStmt = db.prepare(
      `SELECT id FROM word_pairs
       WHERE (civilian_word = $first AND undercover_word = $second)
          OR ($pairOnly AND (
            (lower(civilian_word) = lower($first) AND lower(undercover_word) = lower($second))
            OR (lower(civilian_word) = lower($second) AND lower(undercover_word) = lower($first))
          ))
       LIMIT 1`
    );
    this.incUsedStmt = db.prepare('UPDATE word_pairs SET used_count = used_count + 1 WHERE id = ?');
    this.insertAiStmt = db.prepare(
      `INSERT OR IGNORE INTO word_pairs (
        civilian_word,
        undercover_word,
        words_json,
        group_key,
        category,
        theme,
        source,
        used_count,
        created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'ai', ?, ?)`
    );
    this.pruneAiStmt = db.prepare(
      `DELETE FROM word_pairs
       WHERE id IN (
         SELECT id FROM word_pairs WHERE source = 'ai' ORDER BY created_at DESC LIMIT -1 OFFSET ?
       )`
    );
    this.statsStmt = db.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
        SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
      FROM word_pairs`
    );
  }

  private backfillLegacyRows(db: AppDatabase['db']): void {
    const legacyRows = db
      .prepare(
        `SELECT id, civilian_word, undercover_word, words_json, group_key
         FROM word_pairs
         WHERE group_key = '' OR words_json = '[]' OR words_json = ''`
      )
      .all() as unknown as Array<{
      id: number;
      civilian_word: string;
      undercover_word: string;
      words_json: string;
      group_key: string;
    }>;
    if (legacyRows.length === 0) return;

    const updateStmt = db.prepare(
      'UPDATE word_pairs SET words_json = ?, group_key = ? WHERE id = ?'
    );
    for (const row of legacyRows) {
      const words = parseWordsJson(row.words_json, row.civilian_word, row.undercover_word);
      const groupKey = makeGroupKey(words);
      updateStmt.run(JSON.stringify(words), groupKey, row.id);
    }
  }

  private pickBestCandidate(
    rows: WordPairRow[],
    excludeKeys: Set<string>,
    excludeWordSet: Set<string>
  ): { row: WordPairRow; words: string[] } | null {
    if (rows.length === 0) return null;

    const enriched = rows.map((row) => {
      const words = parseWordsJson(row.words_json, row.civilian_word, row.undercover_word);
      const groupKey = row.group_key || makeGroupKey(words);
      return { row, words, groupKey, used_count: row.used_count };
    });

    const notUsedGroup = enriched.filter(
      (item) =>
        !excludeKeys.has(item.groupKey) &&
        !excludeKeys.has(makePairKey(item.row.civilian_word, item.row.undercover_word))
    );

    const freshWordGroup =
      excludeWordSet.size > 0
        ? notUsedGroup.filter(
            (item) => item.words.filter((w) => !excludeWordSet.has(w.toLowerCase())).length >= 2
          )
        : notUsedGroup;

    const chosen = pickFromMinUsedTier(freshWordGroup) ?? pickFromMinUsedTier(notUsedGroup);
    if (!chosen) return null;
    return { row: chosen.row, words: chosen.words };
  }

  pickWordPair(params: {
    theme?: string;
    excludeKeys?: Set<string>;
    excludeWords?: string[];
  }): WordPairRecord | null {
    const excludeKeys = params.excludeKeys ?? new Set<string>();
    const excludeWordSet = new Set(
      (params.excludeWords ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean)
    );
    const themes = parseUndercoverThemes(params.theme ?? '');
    const limit = Math.min(300, Math.max(48, excludeKeys.size + 32));

    let picked: { row: WordPairRow; words: string[] } | null = null;
    if (themes.length > 0) {
      const matchedById = new Map<number, WordPairRow>();
      for (const themeItem of themes) {
        const themeRows = this.selectByThemeStmt.all(
          themeItem,
          themeItem,
          themeItem,
          limit
        ) as unknown as WordPairRow[];
        for (const row of themeRows) {
          matchedById.set(row.id, row);
        }
      }
      const mergedRows = Array.from(matchedById.values()).sort(
        (a, b) => a.used_count - b.used_count || a.id - b.id
      );
      picked = this.pickBestCandidate(mergedRows, excludeKeys, excludeWordSet);
    }

    if (!picked) {
      const allRows = this.selectAllStmt.all(limit) as unknown as WordPairRow[];
      if (allRows.length === 0) {
        return null;
      }
      picked = this.pickBestCandidate(allRows, excludeKeys, excludeWordSet);
      if (!picked) {
        const fallbackRow = pickFromMinUsedTier(allRows);
        if (fallbackRow) {
          picked = {
            row: fallbackRow,
            words: parseWordsJson(
              fallbackRow.words_json,
              fallbackRow.civilian_word,
              fallbackRow.undercover_word
            )
          };
        }
      }
    }

    if (!picked) {
      return null;
    }

    const pair = drawTwoWords(picked.words, excludeWordSet);
    if (!pair) {
      return null;
    }

    this.incUsedStmt.run(picked.row.id);
    const groupKey = picked.row.group_key || makeGroupKey(picked.words);
    return {
      id: picked.row.id,
      civilianWord: pair[0],
      undercoverWord: pair[1],
      words: picked.words,
      groupKey,
      category: picked.row.category,
      theme: picked.row.theme,
      source: picked.row.source === 'ai' ? 'ai' : 'builtin'
    };
  }

  saveAiWordPair(params: {
    words?: string[];
    civilianWord?: string;
    undercoverWord?: string;
    category: string;
    theme: string;
    initialUsedCount?: number;
  }): boolean {
    const rawWords =
      params.words && params.words.length > 0
        ? params.words
        : [params.civilianWord ?? '', params.undercoverWord ?? ''];
    const words = normalizeWordGroup(rawWords).slice(0, 8);
    if (words.length < 2 || hasOverlappingWords(words)) {
      return false;
    }

    const w1 = words[0]!;
    const w2 = words[1]!;
    const groupKey = makeGroupKey(words);

    const existing =
      this.existsGroupStmt.get(groupKey) ??
      this.existsPairStmt.get({ first: w1, second: w2, pairOnly: Number(words.length === 2) });
    if (existing) {
      if ((params.initialUsedCount ?? 1) > 0) this.incUsedStmt.run(existing.id!);
      return false;
    }

    const res = this.insertAiStmt.run(
      w1,
      w2,
      JSON.stringify(words),
      groupKey,
      params.category.trim(),
      params.theme.trim() || 'AI 自定义',
      params.initialUsedCount ?? 1,
      Date.now()
    );
    const inserted = Number(res.changes ?? 0) > 0;
    if (inserted) {
      this.pruneAiStmt.run(MAX_AI_ROWS);
    }
    return inserted;
  }

  listRecentSamples(limit = 30): string[] {
    const rows = this.selectRecentStmt.all(limit) as unknown as Array<{
      civilian_word: string;
      undercover_word: string;
      words_json: string;
    }>;
    return rows.map((row) =>
      parseWordsJson(row.words_json, row.civilian_word, row.undercover_word).join('/')
    );
  }

  getStats(): { total: number; builtinCount: number; aiCount: number } {
    const row = this.statsStmt.get() as unknown as {
      total: number | null;
      builtin_count: number | null;
      ai_count: number | null;
    };

    return {
      total: Number(row?.total ?? 0),
      builtinCount: Number(row?.builtin_count ?? 0),
      aiCount: Number(row?.ai_count ?? 0)
    };
  }
}
