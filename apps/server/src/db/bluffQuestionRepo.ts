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
}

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

export class BluffQuestionRepo {
  private readonly database: AppDatabase;

  constructor(database: AppDatabase) {
    this.database = database;
  }

  pickQuestions(params: {
    count: number;
    questionType: 'mixed' | 'rare-word' | 'trivia';
    excludeQuestions?: Set<string>;
  }): BluffQuestionRecord[] {
    const exclude = params.excludeQuestions ?? new Set<string>();
    const rows = this.database.db
      .prepare(
        `SELECT id, prompt_title, question, real_answer, question_type, source
         FROM bluff_questions
         ORDER BY used_count ASC, RANDOM()`
      )
      .all() as unknown as BluffQuestionRow[];

    if (rows.length === 0) return [];

    const typeMatch = (r: BluffQuestionRow) =>
      params.questionType === 'mixed' || r.question_type === params.questionType;

    const pickedRows: BluffQuestionRow[] = [];
    const pickedQuestions = new Set<string>();

    const tryCollect = (predicate: (r: BluffQuestionRow) => boolean) => {
      for (const row of rows) {
        if (pickedRows.length >= params.count) break;
        if (pickedQuestions.has(row.question)) continue;
        if (predicate(row)) {
          pickedRows.push(row);
          pickedQuestions.add(row.question);
        }
      }
    };

    tryCollect((r) => typeMatch(r) && !exclude.has(r.question));
    tryCollect((r) => !exclude.has(r.question));
    tryCollect((r) => typeMatch(r));
    tryCollect(() => true);

    const updateStmt = this.database.db.prepare(
      'UPDATE bluff_questions SET used_count = used_count + 1 WHERE id = ?'
    );
    for (const r of pickedRows) {
      updateStmt.run(r.id);
    }

    return pickedRows.map(mapRow);
  }

  saveAiQuestion(params: {
    promptTitle: string;
    question: string;
    realAnswer: string;
    questionType: BluffQuestionCategory;
  }): boolean {
    const res = this.database.db
      .prepare(
        `INSERT OR IGNORE INTO bluff_questions (
          prompt_title,
          question,
          real_answer,
          question_type,
          source,
          used_count,
          created_at
        ) VALUES (?, ?, ?, ?, 'ai', 1, ?)`
      )
      .run(
        params.promptTitle.trim(),
        params.question.trim(),
        params.realAnswer.trim(),
        params.questionType,
        Date.now()
      );
    return Number(res.changes ?? 0) > 0;
  }

  getStats(): { total: number; builtinCount: number; aiCount: number } {
    const row = this.database.db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
          SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
        FROM bluff_questions`
      )
      .get() as unknown as {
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
