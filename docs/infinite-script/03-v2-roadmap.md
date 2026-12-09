# 《无限流剧本 (Infinite Script)》— V2 进阶扩展设计

> 文档编号：03 / 03 · 配套文档：[定位与规则](./01-overview-and-rules.md) · [V1 技术规格](./02-v1-tech-spec.md)

V2 在不破坏 V1 纯函数插件底座的前提下，通过 **AI 自创剧本沉淀、隐藏暗线博弈、长局 SQLite 存档、跨局主神积分与高阶声效氛围** 五大扩展模块，将单次跑团体验升级为真正的「无限流主神空间」

> **开发前置提醒**：V2 涉及新增 SQLite 表（遵循 `AppDatabase` 的 `user_version` 递增迁移规范）与少量管理后台路由，正式开工前需确认库表变更方案

---

## 1. 模块 A：房主一句话 AI 生成副本骨架 + 本地沉淀

### 1.1 交互流程
1. 房主建房或在房间配置中将 `scenarioId` 选为 `custom-ai`，输入 10 - 120 字脑洞主题（例如：「1998 年停运的岭南录像厅，午夜十二点电视自动播放客人的未来」）与风格标签（规则怪谈 / 悬疑推理 / 赛博求生 / 搞笑荒诞）
2. 点击开始前由服务端调用 `aiService.generateInfiniteScriptScenario()`，严格按 V1 的 `ScenarioSkeleton` Zod Schema 生成完整骨架（开场钩子、生存铁律、核心真相、4 个关键节点、6 - 8 条线索池、4 - 6 件道具与 6 个职业模板）
3. 生成后先向**房主**预览标题、开场与铁律（不剧透 `coreTruth`），确认无误即锁定入库并开局

### 1.2 数据沉淀与安全护栏
- **新增 SQLite 表 `infinite_script_scenarios`**：
  - 字段：`id`、`title`、`genre`、`prompt_seed`、`skeleton_json`、`creator_user_id`、`source ('builtin' | 'ai')`、`play_count`、`created_at`
  - 沉淀后的优质自定义副本可在后续建房时直接复用，无需重复消耗生成额度
- **额度与防刷护栏**：复用房间级 AI 限流（单房每 5 分钟最多生成 2 次骨架），失败时自动提示切换至 V1 内置预置副本

---

## 2. 模块 B：隐藏个人支线与暗线内鬼模式

### 2.1 配置与分配
- `InfiniteScriptConfig` 新增 `secretAgendaMode: 'off' | 'personal' | 'traitor'`：
  - `off`：纯合作（V1 默认）
  - `personal`：全员各获得 1 条互不冲突的轻度个人执念（如「至少保留 1 件纪念品逃出」「让某个 NPC 存活」），制造有趣的线下私心与博弈
  - `traitor`（需 `≥ 4` 人）：秘密抽取 1 名「暗线执行者」，其胜利条件为破坏主线或夺取核心信物，其余人需在防灾的同时靠私密线索和行动反常揪出内鬼

### 2.2 视角隔离与终局结算
- `CharacterSheet` 扩展 `secretObjective?: { id, title, desc, isTraitor, completed }`
- `projectState(state, playerId)` 仅向本人下发 `secretObjective`，前端通过 `SecretCard`（长按防窥）查看，**绝不触发公放语音朗读**
- AI 在 `resolveInfiniteScriptScene` 的输出中增加 `objectiveUpdates: { playerId, completed }[]`，由服务端校验写入
- 终局 `ending` 阶段统一揭晓全员暗线与完成状态，支持打出「内鬼反杀」「完美合作」或「各自算盘」等差异化结局

---

## 3. 模块 C：长局 SQLite 存档与跨局「主神积分」

### 3.1 突破 24h 内存房间的长局续关
现有 `RoomManager` 活跃房间硬过期时间为 `ROOM_HARD_TTL_MS = 24h`，适合单晚聚会；针对 80 - 90 分钟以上或分两次聚会打完的长本，V2 新增持久化快照能力：
- **新增 SQLite 表 `infinite_script_saves`**：
  - 字段：`save_id`、`owner_user_id`、`room_title`、`scenario_id`、`scenario_title`、`act_index`、`max_acts`、`state_json`、`players_meta_json`、`updated_at`
- **自动与手动存档**：每幕 `scene-resolve` 完成后自动覆盖写入一次检查点（单用户上限 5 份存档，超出按最旧自动清理）
- **读档续关**：房主新建 `infinite-script` 房间时可选择「从存档继续」，新入座玩家在大厅认领原角色席位（已登录注册用户自动匹配原角色），一键恢复 HP/SAN/道具/线索本与 `memorySummary`

### 3.2 跨局「主神积分」与称号（仅装饰不破坏平衡）
- 依托现有 `users` 与 `game_record_players` 体系，通过聚合查询或轻量扩展表记录注册玩家的「累计主神积分」「通关副本次数」「累计大成功/大失败次数」
- 解锁趣味展示称号（如「大失败磁铁」「冷酷交易者」「主神宠儿」），展示在大厅角色卡与战报分享页 `/s/:code` 中，**不给予任何数值碾压加成**，保证新人随时加入无门槛

---

## 4. 模块 D：进阶规则、高阶声效与离线兜底

### 4.1 进阶跑团规则（按开关按需启用）
- **多人联合检定**：多名玩家声明共同执行同一项极难行动（如「合力推开封死铁门」）时，由主行动者掷骰，每位参与协助的队友提供 `+1`（上限 `+2`），大失败时全员共担代价
- **专属天赋主动技**：允许在行动提交时勾选「发动天赋」（如「退伍保安：本幕替指定队友承伤」「法医：强制重掷一次观察检定」），服务端维护 `talentUsed` / 冷却幕数
- **状态异常词条**：新增轻量 Debuff（`bleeding` 流血：每幕 -1 HP；`panicked` 恐慌：胆识 -1），可通过急救包/镇静剂道具解除

### 4.2 高阶音频与语音氛围（基于全局 `audioEngine` 扩展）
- **副本专属低音量环境白噪音**：在 `audioEngine` 中增加独立的低音量循环氛围轨道（`ambientVolume` 默认 `0.15`，仅公放设备生效，语音播报时自动 Ducking 压低音量），按题材匹配：
  - 规则怪谈地铁：低频轨道运行声
  - 暴风雪山庄：风雪与壁炉噼啪声
  - 废土列车：蒸汽与金属轰鸣声
- **可选服务端高质量 TTS**：当 `.env` 配置了兼容 OpenAI `/v1/audio/speech` 的 TTS 节点时，由服务端按 `voiceSummary` 缓存合成高质量音频流（支持区分「冷漠主神」与「紧张 NPC」音色），未配置或失败时无感回退 V1 浏览器 Web Speech API

### 4.3 极端断网「无 AI 规则兜底推进」
- 若对局中途 AI 主备双节点均彻底故障，允许房主开启「离线骨架推进模式」：直接按预置剧本骨架的 `milestones` 模板文本 + 服务端 `2d6` 确定性骰点结果推进剩余幕数并正常触发终局结算，确保聚会绝不因外网波动被迫腰斩

---

## 5. V2 实施优先级与兼容策略

建议按以下顺序灰度迭代，每步均可独立发版：
1. **Phase 2.1**：隐藏个人支线 / 暗线内鬼模式（纯插件 + 前端 `SecretCard` 扩展，无库表改动，投入产出比最高）
2. **Phase 2.2**：房主一句话 AI 生成副本骨架 + `infinite_script_scenarios` 沉淀库
3. **Phase 2.3**：长局 SQLite 存档读档 + 跨局主神称号统计
4. **Phase 2.4**：环境白噪音轨道、服务端高质量 TTS 与极端无 AI 骨架兜底

**向后兼容要求**：
- V2 新增字段在 `InfiniteScriptConfig` 与 `InfiniteScriptState` 中均提供默认值（如 `secretAgendaMode = 'off'`），保证 V1 预置骨架与历史 `game_records` 零破坏读取
- 数据库变更统一通过 `apps/server/src/db/database.ts` 的 `user_version` 顺序迁移脚本落地，并补充对应迁移与集成测试
