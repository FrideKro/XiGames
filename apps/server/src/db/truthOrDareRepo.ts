import type { TruthOrDareChoice, TruthOrDareIntensity, TruthOrDareRelation } from '@xigames/games';
import type { AppDatabase } from './database.js';
import { BUILTIN_TRUTH_OR_DARE_PROMPTS } from './seedTruthOrDare.js';

export interface TruthOrDarePromptRecord {
  id: number;
  choice: TruthOrDareChoice;
  relation: TruthOrDareRelation;
  intensity: TruthOrDareIntensity;
  content: string;
  source: 'builtin' | 'ai';
}

const MAX_AI_ROWS = 2000;

const builtinOnline = new Map(
  BUILTIN_TRUTH_OR_DARE_PROMPTS.map((item) => [item.content, item.online === true])
);

// AI 题没有场景字段，要求有明确的口述任务或问句，并排除附带的非语音要求
const NON_VOICE_REQUIREMENTS = [
  /吻|亲一|亲对方|抱|牵|背背|握手|摸|触碰|接触|抚|捏|挠|搂|坐到|拉近|贴|靠近|凑|耳边|耳侧|十指|手背|额头|耳垂|锁骨|颈侧|腰侧|脸颊|下巴|壁咚|捧脸/,
  /左手|右手|左边|右边|邻座|身边|身旁|对面|桌上|桌边|面对面|当面|在场|现场|线下|隔壁|走到|起身|站起|转圈|转一圈|舞|深蹲|俯卧撑|举手|挥手|双手|动作|手势|比划|比心|鬼脸|表情|眼神|对视|直视|闭眼|盯着/,
  /镜头|视频|摄像|拍照|照片|自拍|合影|展示|给.{0,5}看|屏幕|截图|公放|外放|手机|打开|微信|朋友圈|聊天记录|群里|群聊|红包|转账|消息|打字|文字|写下|发给|发一|发条|发语音|录音|录制|电话|私信|短信|发送|发出.{0,3}语音|相册/,
  /喝|酒杯|举杯|碰杯|交杯|干杯|罚|干一|一口闷|半杯|满杯|一杯|倒酒|猜拳|划拳|买单|拿出|拿起|举起|脱下|脱掉|换上|穿上|道具/
];
const VOICE_TASK =
  /说|讲|读|念|唱|哼|口述|描述|复述|分享|坦白|回答|交代|招供|自爆|吐槽|夸|表白|告白|配音|语气|口吻|倒数|台词|对白|声线|声音|气音|口头禅|讲述|[?？]|什么|哪个|哪件|有没有|是否|最想|几次|多久|吗$/;

export function matchesTodScene(
  content: string,
  scene: 'both' | 'offline' | 'online' | undefined
): boolean {
  if (scene !== 'online') return true;
  const text = content.trim();
  const approved = builtinOnline.get(text);
  if (approved !== undefined) return approved;
  const compact = text.replace(/\s+/g, '');
  return VOICE_TASK.test(compact) && !NON_VOICE_REQUIREMENTS.some((rule) => rule.test(compact));
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export class TruthOrDareRepo {
  private readonly selectExactStmt: PreparedStmt;
  private readonly findIntensityStmt: PreparedStmt;
  private readonly selectRecentContentsStmt: PreparedStmt;
  private readonly incUsedStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    db.function('tod_online', { deterministic: true }, (content) =>
      Number(matchesTodScene(String(content), 'online'))
    );
    this.selectExactStmt = db.prepare(
      `SELECT id, content, source
       FROM truth_or_dare_prompts
       WHERE choice = ? AND relation = ? AND intensity = ? AND (? = 0 OR tod_online(content))
       ORDER BY content IN (SELECT value FROM json_each(?)), used_count ASC, random()
       LIMIT 1`
    );
    this.findIntensityStmt = db.prepare(
      'SELECT intensity FROM truth_or_dare_prompts WHERE content = ?'
    );
    this.selectRecentContentsStmt = db.prepare(
      `SELECT content
       FROM truth_or_dare_prompts
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.incUsedStmt = db.prepare(
      'UPDATE truth_or_dare_prompts SET used_count = used_count + 1 WHERE content = ?'
    );
    this.insertAiStmt = db.prepare(
      `INSERT OR IGNORE INTO truth_or_dare_prompts (
        choice,
        relation,
        intensity,
        content,
        source,
        used_count,
        created_at
      ) VALUES (?, ?, ?, ?, 'ai', ?, ?)`
    );
    this.pruneAiStmt = db.prepare(
      `DELETE FROM truth_or_dare_prompts
       WHERE id IN (
         SELECT id FROM truth_or_dare_prompts WHERE source = 'ai' ORDER BY created_at DESC LIMIT -1 OFFSET ?
       )`
    );
    this.statsStmt = db.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
        SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
      FROM truth_or_dare_prompts`
    );
  }

  pickPrompt(params: {
    choice: TruthOrDareChoice;
    relation: TruthOrDareRelation;
    intensity: TruthOrDareIntensity;
    scene?: 'both' | 'offline' | 'online';
    excludeContents?: Set<string>;
  }): TruthOrDarePromptRecord {
    const { choice, relation, intensity, scene, excludeContents } = params;
    // 历史排除只影响优先级，耗尽后仍然只在同题型、同关系、同档、同场景内重抽
    const picked = this.selectExactStmt.get(
      choice,
      relation,
      intensity,
      Number(scene === 'online'),
      JSON.stringify([...(excludeContents ?? [])])
    ) as Pick<TruthOrDarePromptRecord, 'id' | 'content' | 'source'> | undefined;
    if (picked) {
      this.incUsedStmt.run(picked.content);
      return { ...picked, choice, relation, intensity };
    }

    // 空库或旧库尚未导入语音题时，各关系、各档均有独立的语音保底题
    const fallback = BUILTIN_TRUTH_OR_DARE_PROMPTS.find(
      (item) =>
        item.online &&
        item.choice === choice &&
        item.relation === relation &&
        item.intensity === intensity
    )!;
    return { id: 0, choice, relation, intensity, content: fallback.content, source: 'builtin' };
  }

  findIntensityByContent(content: string): TruthOrDareIntensity | undefined {
    const row = this.findIntensityStmt.get(content.trim());
    return row?.intensity as TruthOrDareIntensity | undefined;
  }

  saveAiPrompt(params: {
    choice: TruthOrDareChoice;
    relation: TruthOrDareRelation;
    intensity: TruthOrDareIntensity;
    content: string;
    initialUsedCount?: number;
  }): boolean {
    const content = params.content.trim();
    const res = this.insertAiStmt.run(
      params.choice,
      params.relation,
      params.intensity,
      content,
      params.initialUsedCount ?? 1,
      Date.now()
    );
    const inserted = Number(res.changes ?? 0) > 0;
    if (inserted) {
      this.pruneAiStmt.run(MAX_AI_ROWS);
    } else if ((params.initialUsedCount ?? 1) > 0) {
      this.incUsedStmt.run(content);
    }
    return inserted;
  }

  listRecentContents(limit = 30): string[] {
    const rows = this.selectRecentContentsStmt.all(limit) as unknown as Array<{
      content: string;
    }>;
    return rows.map((row) => row.content);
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
