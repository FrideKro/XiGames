# 《无限流剧本 (Infinite Script)》— V1 开工技术规格

> 文档编号：02 / 03 · 配套文档：[定位与规则](./01-overview-and-rules.md) · [V2 进阶路线](./03-v2-roadmap.md)

本文档面向直接编码落地，严格对齐 XiGames 现有插件架构（`packages/shared` → `packages/games` → `apps/server` → `apps/web`）、`RoomManager` 的 `sessionEpoch` 竞态保护、`game:stream` 流式通道与全局 `audioEngine`

---

## 1. 跨包改动清单（最小改动范围）

| 子包 | 文件路径 | 改动内容 |
| ---- | -------- | -------- |
| `@xigames/shared` | `packages/shared/src/game-types.ts` | `GameId` 新增 `'infinite-script'` |
| `@xigames/games` | `packages/games/src/infinite-script/types.ts` | 配置、骨架、服务端状态、客户端裁剪状态与 Action 类型 |
| `@xigames/games` | `packages/games/src/infinite-script/scenarios.ts` | V1 内置 3 套预置剧本骨架与职业模板池 |
| `@xigames/games` | `packages/games/src/infinite-script/index.ts` | 纯函数 `GameModule` 插件（含 `2d6` 检定、数值边界护栏、`projectState`、`extractRecordSummary`） |
| `@xigames/games` | `packages/games/src/infinite-script/index.test.ts` | 插件单元测试（状态转移、视角防泄密、数值护栏、结局收敛） |
| `@xigames/games` | `packages/games/src/registry.ts` | 注册 `infiniteScriptGame` |
| `@xigames/server` | `apps/server/src/ai/aiService.ts` | 新增 `assessInfiniteScriptActions` 与 `resolveInfiniteScriptScene`（含 SSE + Zod 强校验） |
| `@xigames/server` | `apps/server/src/app.ts` | 在 `game:action` 异步钩子中接入 `infinite-script` 的 AI 评估/演绎调度与 `sessionEpoch` 校验 |
| `@xigames/server` | `apps/server/src/__tests__/infinite-script-flow.test.ts` | Socket.IO 端到端集成测试（Mock AI 完整跑通开局 → 多幕检定 → 终局写库） |
| `@xigames/web` | `apps/web/src/lib/audioEngine.ts` | `SfxName` 扩展 `dice-roll` / `crit-success` / `crit-fail` / `clue-found` |
| `@xigames/web` | `apps/web/src/games/infinite-script/infiniteScriptVoice.ts` | 固定阶段口令 `VoiceQueueItem` 与静态 MP3 预热路径 |
| `@xigames/web` | `apps/web/src/games/InfiniteScriptView.tsx` | 移动端优先主视图（复用 `SecretCard` / `ModalSheet` / `CountdownBadge` / `AudioControlButton`） |
| `@xigames/web` | `apps/web/src/pages/RoomPage.tsx` | 分发渲染 `'infinite-script'` |

> V1 **不改动 SQLite 表结构**、**不新增 Socket 事件名**，完全复用 `game:action`、`room:snapshot`、`game:stream` 与 `game_records`

---

## 2. 插件配置与核心状态模型

### 2.1 `configSchema` 与 `configFields`
```ts
export interface InfiniteScriptConfig {
  scenarioId: 'subway-404' | 'snow-manor' | 'wasteland-train'; // 内置剧本
  pace: 'fast' | 'standard'; // fast: 6 幕 / 8 危机；standard: 8 幕 / 10 危机
  discussSeconds: number; // 0 表示不限时（默认 0，线下自由讨论）
  autoVoiceNarration: boolean; // 公放设备是否自动朗读每幕 voiceSummary（默认 true）
}
```
- `meta.minPlayers = 2`，`meta.maxPlayers = 6`，`meta.category = 'reasoning'`，`meta.aiPowered = true`

### 2.2 服务端权威状态 `InfiniteScriptState`
```ts
export type InfiniteScriptPhase =
  | 'character-select'
  | 'scene-discuss'
  | 'action-assessing'   // 等待 AI 评估行动难度（锁定提交）
  | 'action-rolled'      // 服务端已完成 2d6 掷骰，等待全员确认/房主推进到 AI 演绎
  | 'scene-resolving'    // AI 正在流式演绎本幕后果
  | 'ending';

export interface CharacterSheet {
  playerId: string;
  roleId: string;
  roleName: string;
  tagline: string;
  stats: { body: number; observe: number; social: number; nerve: number };
  hp: number;          // 0..10
  maxHp: number;
  san: number;         // 0..10
  maxSan: number;
  talentName: string;
  talentDesc: string;
  talentUsed: boolean;
  items: { id: string; name: string; desc: string; consumable: boolean }[];
}

export interface PlayerActionSubmission {
  playerId: string;
  actionText: string;       // 1..80 字
  useItemId?: string;
  assistPlayerId?: string;  // 1 对 1 协助，被协助者本幕检定 +1
  submittedAt: number;
}

export interface ActionRollResult {
  playerId: string;
  stat: 'body' | 'observe' | 'social' | 'nerve' | 'none';
  difficulty: number;       // 0 表示自动通过，否则 7 / 9 / 11 / 13
  dice: [number, number];
  bonus: number;            // 属性 + 道具 + 协助 + 崩溃惩罚
  total: number;
  tier: 'auto' | 'crit-success' | 'success' | 'partial' | 'fail' | 'crit-fail';
  reason: string;           // AI 给出的简短判定说明
}
```
完整状态还包含：
- `scenarioId`、`actIndex`（从 1 开始）、`maxActs`、`doom`、`maxDoom`
- `currentScene`：`{ title, narrative, voiceSummary, location, suggestedActions: string[] }`
- `clues`：`{ id, title, content, discoveredAct, visibility: 'public' | 'private', ownerPlayerId?: string }[]`
- `memorySummary`：服务端维护的滚动摘要文本（≤ 600 字，供 AI 下一幕读取）
- `history`：每幕压缩战报（用于终局复盘与 `extractRecordSummary`）
- `pendingAiJobId?: string`：防止重复触发 AI

### 2.3 视角裁剪 `projectState(state, playerId)`
- **严禁下发**：剧本骨架中的 `coreTruth`（核心真相）、未解锁的 `cluePool`、`memorySummary` 内部提示词
- **私密线索裁剪**：仅返回 `visibility === 'public'` 或 `ownerPlayerId === playerId` 的线索；对他人私密线索仅下发计数（如「老王持有 1 条私密线索」），激发线下盘问
- **建卡候选裁剪**：`character-select` 阶段只向玩家下发分配给自己的 2 - 3 张候选职业卡

---

## 3. 预置剧本骨架 Schema 与 V1 三套内置副本

每套预置副本以静态 TypeScript 常量存于 `scenarios.ts`，结构如下：
```ts
export interface ScenarioSkeleton {
  id: 'subway-404' | 'snow-manor' | 'wasteland-train';
  title: string;
  genre: string;
  openingHook: string;        // 开场文本（同时作为第 1 幕背景）
  openingVoice: string;       // 开场口播摘要（40-80 字）
  ironRules: string[];        // 2-3 条副本生存铁律（全员可见）
  coreTruth: string;          // 仅服务端喂给 AI 的核心真相
  milestones: { actHint: number; event: string }[]; // 起承转合关键节点
  cluePool: { id: string; title: string; content: string; keyClue: boolean }[];
  itemPool: { id: string; name: string; desc: string; consumable: boolean }[];
  winCondition: string;       // 终局判定给 AI 参考的通关标准
  roleTemplates: RoleTemplate[]; // 6-8 个贴合题材的职业模板
}
```

V1 内置 3 套风格迥异的骨架：
1. **`subway-404`《末班 404 号地铁》**（中式规则怪谈）：围绕「车厢广播与纸质乘客守则相互矛盾」展开，强私密纸条信息差
2. **`snow-manor`《暴风雪孤岛山庄》**（经典悬疑推理）：断电孤岛庄园发生密室失踪案，强调搜证拼图与盘问 NPC
3. **`wasteland-train`《永夜废土列车》**（动作求生逃脱）：穿越辐射风暴的装甲列车出现故障与外部袭击，强调分工抢修与资源抉择

---

## 4. AI 编排协议、流式输出与安全护栏

### 4.1 两次精简 AI 调用（每幕固定 2 次，低延迟可预期）
1. **阶段 A：`assessInfiniteScriptActions`（非流式 JSON，快速返回）**
   - **输入**：当前幕场景 + 各玩家属性/道具/协助关系 + 本幕全员行动提案
   - **输出（Zod 强校验）**：每个 `playerId` 对应的 `{ stat, difficulty (0|7|9|11|13), itemBonus (0|1|2), reason }`
   - **落盘**：服务端立即执行 `crypto.randomInt(1, 7)` 掷骰，切入 `action-rolled` 阶段并广播快照，前端播放 `dice-roll` → `crit-success` / `crit-fail` / `reveal` 音效
2. **阶段 B：`resolveInfiniteScriptScene`（SSE 流式推送剧情 + 末尾结构化 JSON 结算）**
   - **输入**：剧本骨架核心真相与节点 + `memorySummary` + 已解锁线索 ID 列表 + 本幕锁定后的全员骰点结果 + 当前 `actIndex / maxActs` 与 `doom / maxDoom`
   - **流式体验**：先流式推送剧情正文（复用 `game:stream`），解析完毕后提取 JSON 块：
     ```ts
     const ResolveOutputSchema = z.object({
       sceneTitle: z.string().max(30),
       narrative: z.string().min(40).max(900),
       voiceSummary: z.string().min(15).max(110),
       location: z.string().max(30),
       suggestedActions: z.array(z.string().max(40)).min(2).max(4),
       stateDeltas: z.array(z.object({
         playerId: z.string(),
         hpDelta: z.number().int().min(-4).max(3).default(0),
         sanDelta: z.number().int().min(-4).max(3).default(0),
         consumeItemId: z.string().optional(),
         gainItemId: z.string().optional()
       })),
       doomDelta: z.number().int().min(0).max(2).default(1),
       unlockClues: z.array(z.object({
         clueId: z.string(),
         visibility: z.enum(['public', 'private']),
         ownerPlayerId: z.string().optional()
       })).max(3),
       memorySummary: z.string().max(600),
       ending: z.object({
         outcome: z.enum(['victory', 'pyrrhic', 'defeat']),
         grade: z.enum(['S', 'A', 'B', 'C']),
         epilogue: z.string().max(600),
         highlights: z.array(z.string().max(80)).max(5)
       }).optional()
     });
     ```

### 4.2 服务端护栏与容灾
- **数值硬裁剪**：即使 AI 越界，插件 `reduce` 仍强制钳制 `hpDelta ∈ [-4, 3]`、`sanDelta ∈ [-4, 3]`、道具 ID 必须存在于 `itemPool`、线索 ID 必须存在于 `cluePool` 且去重
- **强制终局收敛**：当 `actIndex >= maxActs` 或 `doom >= maxDoom` 时，Prompt 强制要求 AI 返回 `ending`；若 AI 仍未返回，服务端自动触发兜底结局结算
- **竞态与限流**：复用 `RoomManager` 的 `sessionEpoch` 防切游戏/重开时的过期回调写脏状态；单房单并发锁；复用 `aiService` 主备双节点熔断，双节点失败时保持在当前阶段允许房主点击「重试本幕 AI」而不丢进度

---

## 5. 前端移动端布局与音频集成

### 5.1 竖屏单手布局分区（`InfiniteScriptView.tsx`）
1. **顶部状态条**：当前幕数（如 `第 3/8 幕`）+ 危机进度条（红/琥珀色警示）+ 个人 `HP / SAN` 胶囊 + `AudioControlButton`（公放总开关）+ `CountdownBadge`（若房主开启讨论计时）
2. **主舞台卡片**：
   - 场景标题 + 地点标签 + 流式剧情正文
   - **主神口播条**：展示 `voiceSummary` 朗读状态（`isSpeaking` 波形动效），提供「重播旁白 / 停止朗读」按钮
   - 快捷入口抽屉（`ModalSheet`）：「线索本（公共 + `SecretCard` 防窥私密线索）」「小队面板（全员职业/HP/SAN/持有私密线索数）」「背包道具」
3. **底部交互区（按阶段切换）**：
   - `scene-discuss`：3 个快捷建议按钮 + 自定义行动输入框（≤ 80 字）+ 可选挂载 1 件道具或选择协助 1 名队友 + 提交按钮
   - `action-rolled`：全员骰子揭晓卡片（清晰高亮大成功/大失败与修正明细），房主点击「进入主神演绎」
   - `ending`：S/A/B/C 评级勋章 + 结局故事 + 名场面回顾 + 返回大厅/再来一局

### 5.2 音效与语音清单（`infiniteScriptVoice.ts`）
- **新增合成音效（`audioEngine.ts`）**：`dice-roll`（短促连续木质/颗粒滚动感）、`crit-success`（明亮上行和弦）、`crit-fail`（低沉失真警报）、`clue-found`（清脆提示音）
- **固定口令 MP3（`/audio/infinite-script/*.mp3`，缺省自动回退 Web Speech）**：
  - `opening.mp3`：「欢迎进入主神空间，副本已锁定，请选择你的轮回者身份」
  - `roll-start.mp3`：「全员行动已锁定，命运检定开始」
  - `doom-rising.mp3`：「警告，副本危机加剧，留给你们的时间不多了」
  - `ending.mp3`：「本场副本已结算，正在生成主神评价战报」
- **动态播报**：每幕 `scene-discuss` 进入时，若本机开启了公放且 `autoVoiceNarration` 为真，自动调用 `useAudioStore.getState().speakText(currentScene.voiceSummary)`；**私密线索绝不触发朗读**

---

## 6. 对局记录与测试验收清单

### 6.1 `extractRecordSummary` 对局入库
- 写入 `game_records`：副本标题、结局类型（`victory`/`pyrrhic`/`defeat`）、综合评级（S/A/B/C）、总幕数
- 写入 `game_record_players`：每位玩家所选职业、存活状态、大成功/大失败次数、胜负标记

### 6.2 必过测试矩阵
1. **插件单测（`packages/games/src/infinite-script/index.test.ts`）**：
   - `2d6` 五档判定边界（自然双 6、自然双 1、差 1 代价成功、协助 +1、SAN 归 0 惩罚 -1）
   - `projectState` 严格不泄露 `coreTruth`、未解锁线索与他人私密线索
   - 危机值满额 / 到达最大幕数 / 全员 HP 归 0 强制触发终局
   - 非法 AI Delta（如单幕扣 99 血、不存在的道具 ID）被安全钳制
2. **服务端集成测试（`apps/server/src/__tests__/infinite-script-flow.test.ts`）**：
   - 完整跑通建房 → 2 - 3 人选角 → 提交行动 → Mock AI 评估与掷骰 → Mock AI 流式演绎 → 终局写入 `game_records`
   - 验证 AI 异常失败时状态可重试且 `sessionEpoch` 过期回调不会污染新局
3. **验证命令**：`pnpm --filter @xigames/shared build && pnpm --filter @xigames/games build && pnpm typecheck && pnpm test`
