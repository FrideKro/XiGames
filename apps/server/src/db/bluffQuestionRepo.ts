import type { AppDatabase } from './database.js';
import type { BluffQuestionCategory } from './seedBluffQuestions.js';

export interface BluffQuestionRecord {
  id: number;
  promptTitle: string;
  question: string;
  realAnswer: string;
  questionType: BluffQuestionCategory;
  source: 'builtin' | 'ai';
}

interface BluffQuestionRow {
  id: number;
  prompt_title: string;
  question: string;
  real_answer: string;
  question_type: string;
  source: string;
  used_count: number;
}

const MAX_AI_ROWS = 2000;

function mapRow(row: BluffQuestionRow): BluffQuestionRecord {
  return {
    id: row.id,
    promptTitle: row.prompt_title,
    question: row.question,
    realAnswer: row.real_answer,
    questionType: row.question_type === 'trivia' ? 'trivia' : 'rare-word',
    source: row.source === 'ai' ? 'ai' : 'builtin'
  };
}

function shuffleWithinUsedTiers<T extends { used_count: number }>(rows: T[]): T[] {
  const result: T[] = [];
  let i = 0;
  while (i < rows.length) {
    const tierUsed = rows[i]!.used_count;
    let j = i + 1;
    while (j < rows.length && rows[j]!.used_count === tierUsed) {
      j += 1;
    }
    const slice = rows.slice(i, j);
    for (let k = slice.length - 1; k > 0; k -= 1) {
      const swapIdx = Math.floor(Math.random() * (k + 1));
      const tmp = slice[k]!;
      slice[k] = slice[swapIdx]!;
      slice[swapIdx] = tmp;
    }
    result.push(...slice);
    i = j;
  }
  return result;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export class BluffQuestionRepo {
  private readonly database: AppDatabase;
  private readonly selectByTypeStmt: PreparedStmt;
  private readonly selectAllStmt: PreparedStmt;
  private readonly selectRecentQuestionsStmt: PreparedStmt;
  private readonly incUsedStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    this.database = database;
    const db = database.db;
    this.selectByTypeStmt = db.prepare(
      `SELECT id, prompt_title, question, real_answer, question_type, source, used_count
       FROM bluff_questions
       WHERE question_type = ?
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectAllStmt = db.prepare(
      `SELECT id, prompt_title, question, real_answer, question_type, source, used_count
       FROM bluff_questions
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectRecentQuestionsStmt = db.prepare(
      `SELECT question
       FROM bluff_questions
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.incUsedStmt = db.prepare(
      'UPDATE bluff_questions SET used_count = used_count + 1 WHERE id = ?'
    );
    this.insertAiStmt = db.prepare(
      `INSERT OR IGNORE INTO bluff_questions (
        prompt_title,
        question,
        real_answer,
        question_type,
        source,
        used_count,
        created_at
      ) VALUES (?, ?, ?, ?, 'ai', ?, ?)`
    );
    this.pruneAiStmt = db.prepare(
      `DELETE FROM bluff_questions
       WHERE id IN (
         SELECT id FROM bluff_questions WHERE source = 'ai' ORDER BY created_at DESC LIMIT -1 OFFSET ?
       )`
    );
    this.statsStmt = db.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
        SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
      FROM bluff_questions`
    );
  }

  pickQuestions(params: {
    count: number;
    questionType: 'mixed' | 'rare-word' | 'trivia';
    excludeQuestions?: Set<string>;
  }): BluffQuestionRecord[] {
    const exclude = params.excludeQuestions ?? new Set<string>();
    const limit = Math.min(300, Math.max(48, exclude.size + params.count + 32));

    const typeRows =
      params.questionType !== 'mixed'
        ? shuffleWithinUsedTiers(
            this.selectByTypeStmt.all(params.questionType, limit) as unknown as BluffQuestionRow[]
          )
        : [];

    const pickedRows: BluffQuestionRow[] = [];
    const pickedQuestions = new Set<string>();

    const tryCollect = (
      source: BluffQuestionRow[],
      predicate: (r: BluffQuestionRow) => boolean
    ) => {
      for (const row of source) {
        if (pickedRows.length >= params.count) break;
        if (pickedQuestions.has(row.question)) continue;
        if (predicate(row)) {
          pickedRows.push(row);
          pickedQuestions.add(row.question);
        }
      }
    };

    if (typeRows.length > 0) {
      tryCollect(typeRows, (r) => !exclude.has(r.question));
    }

    if (pickedRows.length < params.count) {
      const allRows = shuffleWithinUsedTiers(
        this.selectAllStmt.all(limit) as unknown as BluffQuestionRow[]
      );
      if (allRows.length === 0 && typeRows.length === 0) return [];
      const typeMatch = (r: BluffQuestionRow) =>
        params.questionType === 'mixed' || r.question_type === params.questionType;

      tryCollect(allRows, (r) => typeMatch(r) && !exclude.has(r.question));
      tryCollect(allRows, (r) => !exclude.has(r.question));
      tryCollect(typeRows, () => true);
      tryCollect(allRows, (r) => typeMatch(r));
      tryCollect(allRows, () => true);
    }

    if (pickedRows.length > 0) {
      this.database.db.exec('BEGIN IMMEDIATE');
      try {
        for (const r of pickedRows) {
          this.incUsedStmt.run(r.id);
        }
        this.database.db.exec('COMMIT');
      } catch (err) {
        this.database.db.exec('ROLLBACK');
        throw err;
      }
    }

    return pickedRows.map(mapRow);
  }

  saveAiQuestion(params: {
    promptTitle: string;
    question: string;
    realAnswer: string;
    questionType: BluffQuestionCategory;
    initialUsedCount?: number;
  }): boolean {
    const res = this.insertAiStmt.run(
      params.promptTitle.trim(),
      params.question.trim(),
      params.realAnswer.trim(),
      params.questionType,
      params.initialUsedCount ?? 1,
      Date.now()
    );
    const inserted = Number(res.changes ?? 0) > 0;
    if (inserted) {
      this.pruneAiStmt.run(MAX_AI_ROWS);
    }
    return inserted;
  }

  listRecentQuestions(limit = 30): string[] {
    const rows = this.selectRecentQuestionsStmt.all(limit) as unknown as Array<{
      question: string;
    }>;
    return rows.map((row) => row.question);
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
