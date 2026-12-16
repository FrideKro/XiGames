# XiGames 玩法升级实施计划

> 基线 `d226bdd` · 2026-12-15 建档 · 适用于跨会话分阶段实施
>
> 目标是让成年人熟人聚会中更多人能同时参与，让每次揭晓有话可聊，同时保留短局、经典规则和原房续玩能力。计划分 6 个阶段、共 34 张任务卡，覆盖 8 款现有游戏的升级、3 项跨游戏能力和 6 款新玩法。下表记录实施进度，任务卡描述拟交付的行为，尚未完成的内容不代表当前产品能力

## 新会话从这里开始

可直接复制下面的第一段，或把任务编号换成指定阶段、指定任务

```text
请读取 docs/gameplay-upgrade-plan.md，续做进行中的任务，若没有则按总表顺序执行首个依赖已满足、未被阻塞的任务。读取对应任务卡和目标包规范，完成实现、验证、文档同步及进度回填。默认这次只做一张卡，最后报告结果和下一张可执行卡
```

```text
按 docs/gameplay-upgrade-plan.md 执行阶段 A，按依赖逐卡实现和验证，每完成一张就回填。若遇到需确认的受限改动，说明范围和理由，记录阻塞并继续本阶段其他独立任务
```

1. 先读根目录 [AGENTS.md](../AGENTS.md)，按实际涉及范围读 [服务端规范](../apps/server/AGENTS.md)、[前端规范](../apps/web/AGENTS.md) 与对应 `CONTEXT.md`。检查当前分支、`git status` 和最近交接，保留未提交工作。基线只用于定位，执行以当前代码为准
2. 任务编号稳定，点击编号直达任务卡。阶段是推荐顺序，**前置列才是依赖**。`—` 表示可单做。若指定任务的前置尚未完成，先核对当前代码是否已满足，未满足则说明缺口。跨阶段复用只提取已经有两个调用者的纯函数或组件
3. 开始时把对应行改为 `进行中`。结束时更新该行并在文末交接记录中追加一条。状态取 `待做 / 进行中 / 待验证 / 阻塞 / 完成`。优先恢复未完成工作，避免同一任务重复实现。需要拆分时在交接记录里写明剩余子项，整卡验收后再标完成
4. 下列默认值和计分是建议的实施口径。若当前代码、实际试玩或用户后续指示改变方案，在交接记录中写清取舍和受影响的下游编号，避免新会话重新猜测

## 进度总表

### 阶段 A · 公平性与首轮体验

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [A01](gameplay/01-core.md#a01) | 真心话大冒险 · 公平轮转、权重随机、按圈升温 | — | 完成 |
| [A02](gameplay/01-core.md#a02) | 波长 · 按开局人数匹配轮数，快局保留 | — | 完成 |
| [A03](gameplay/01-core.md#a03) | 卧底画画 · 按实际词牌模式决定首位保护 | — | 完成 |
| [A04](gameplay/01-core.md#a04) | 谁是卧底 · 发言挑战卡、首轮延后 | — | 完成 |
| [A05](gameplay/01-core.md#a05) | 聚会工具箱 · 转盘按圈防重与重置 | — | 完成 |
| [A06](gameplay/01-core.md#a06) | 害你在心口难开 · 不淘汰畅玩与定时结算 | — | 完成 |

### 阶段 B · 熟人互动与揭晓

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [B01](gameplay/01-core.md#b01) | 波长 · 你真的了解我吗 | A02 | 完成 |
| [B02](gameplay/01-core.md#b02) | 波长 · 全桌三观、匿名分布与猜人 | A02 | 完成 |
| [B03](gameplay/01-core.md#b03) | 波长 · 默契关系榜、分歧点评 | B01、B02 | 完成 |
| [B04](gameplay/01-core.md#b04) | 真心话大冒险 · 全员竞猜与结构化题目 | A01 | 完成 |
| [B05](gameplay/01-core.md#b05) | 真心话大冒险 · 熟人补刀、真假回答 | B04 | 完成 |
| [B06](gameplay/01-core.md#b06) | 害你在心口难开 · 秘密狩猎与悬赏 | A06 | 完成 |
| [B07](gameplay/01-core.md#b07) | 害你在心口难开 · 连环陷阱、反猜自救 | B06 | 完成 |

### 阶段 C · 推理、绘画与策略变体

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [C01](gameplay/02-modes.md#c01) | 谁是卧底 · 迷雾、全盲与出局竞猜 | A04 | 完成 |
| [C02](gameplay/02-modes.md#c02) | 数字炸弹 · 八种技能与回合限制 | — | 完成 |
| [C03](gameplay/02-modes.md#c03) | 数字炸弹 · 双目标、限时报数与超时推进 | — | 完成 |
| [C04](gameplay/02-modes.md#c04) | 卧底画画 · 匿名画笔与关键笔指认 | A03 | 完成 |
| [C05](gameplay/02-modes.md#c05) | 卧底画画 · 全员同时盲画、颁奖与海报 | C04 | 完成 |
| [C06](gameplay/02-modes.md#c06) | 一夜终极狼人杀 · 身份宣称、改口与夜晚回放 | — | 完成 |

### 阶段 D · 饭局工具与统一惩罚池

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [D01](gameplay/02-modes.md#d01) | 聚会工具箱 · 全员匿名投票 | — | 完成 |
| [D02](gameplay/02-modes.md#d02) | 统一惩罚池 · 跨游戏抽取、换题与防重 | — | 完成 |
| [D03](gameplay/02-modes.md#d03) | 聚会工具箱 · 双重转盘与随机事件 | A05、D02 | 完成 |
| [D04](gameplay/02-modes.md#d04) | 聚会工具箱 · 快速分组、配对与约束 | — | 完成 |

### 阶段 E · 六款原创游戏

每款都交付独立选游戏入口、完整对局和结算。先查下文的改动边界，`GameId` 扩展按实际实施范围处理

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [E01](gameplay/03-expansion.md#e01) | 今晚谁最像 · 4～16 人 | D01 | 完成 |
| [E02](gameplay/03-expansion.md#e02) | 全桌撒谎局 · 3～12 人 | B05 | 完成 |
| [E03](gameplay/03-expansion.md#e03) | 默契拷问 · 4～12 人 | B04、D04 | 完成 |
| [E04](gameplay/03-expansion.md#e04) | 秘密任务 · 4～16 人 | B06 | 完成 |
| [E05](gameplay/03-expansion.md#e05) | 少数派之夜 · 4～16 人 | — | 完成 |
| [E06](gameplay/03-expansion.md#e06) | 谁说的 · 4～12 人 | — | 完成 |

### 阶段 F · 聚会编排、同场战报与整体验收

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [F01](gameplay/03-expansion.md#f01) | 聚会模式 · 建立场次、编排、跳过、加赛、恢复 | — | 完成 |
| [F02](gameplay/03-expansion.md#f02) | 六套聚会预设、人数适配与桌间衔接 | F01、B01、B02、B05、C02、D01、D03 | 完成 |
| [F03](gameplay/03-expansion.md#f03) | 今晚聚会战报 · 同场统计、称号与去重 | F01、B03 | 完成 |
| [F04](gameplay/03-expansion.md#f04) | 战报 · 分享范围、AI 总结与海报导出 | F03 | 完成 |
| [F05](gameplay/03-expansion.md#f05) | 全量回归、多人试玩与上线前核对 | A01～F04 全部 | 完成 |

## 执行边界

- **兼容性**　现有玩法保留经典入口。新增变体优先作为可选配置，明确新建房默认值、旧配置缺字段时的回退、显式手动覆盖的优先级。旧战报缺字段照常展示，旧对局不按新规则重算
- **协议与数据**　优先复用 `game:action`、游戏内部配置和分视角状态。根规范限制的 `packages/shared` 公共协议、Socket 事件名、SQLite 表结构及其他受限项，实施时核对当次授权。需要突破且尚未明确获准时，先说明具体字段、调用方、理由、兼容和回退方案，确认后再改。计划入表本身不等于协议或迁移授权
- **预先定位**　E 系列涉及 `packages/shared/src/game-types.ts` 的 `GameId`。D02 若需要局外操作，F01 若要新增房间快照或房控命令，F03～F04 若要增加持久化场次、成就或分享范围，分别核对 `room-types.ts`、`socket-events.ts`、`record-types.ts` 与服务端存储。避免把房间级数据藏入无关游戏配置，避免提前加入空壳 ID
- **状态与隐私**　服务端裁决。通过 `projectState` 逐人裁剪，分别测试本人、其他玩家、房主和重连视角。匿名统计只下发必要聚合，检查历史、动作回执、提示、语音、AI 输入、战报和公开分享。多人真实回答和自由文本默认不进入公开战报，匿名投票不公开投票人映射
- **实现入口**　以 `packages/games/src/<gameId>/index.ts`、同目录 `index.test.ts`、`apps/web/src/games/*View.tsx` 为起点。按需查看 [前端导航](../apps/web/CONTEXT.md)、[服务端导航](../apps/server/CONTEXT.md)、[架构说明](architecture.md)。AI 处理看 `apps/server/src/app.ts` 与 `ai/`，房控和超时看 `rooms/RoomManager.ts`、`rooms/RoomTimerScheduler.ts`

## 每张卡的交付检查

1. **规则与界面**　覆盖从配置、开局、操作、异常恢复到结算和再来一局的完整路径。展示当前谁操作、下一步和超时行为。复用 `DynamicConfigForm`、`SecretCard`、暖木主题及移动端字号规范，更新 `gameGuides.ts`。围绕饭局互损、婚恋八卦、成年人深夜话题分层出题，允许换题和跳过
2. **领域测试**　用确定性案例锁定计分、平票、重复动作、非法阶段和最小/最大人数。定时动作校验对局、轮次和截止时间，验证提前结束、重开和换游戏后旧回调无效。涉及 AI 时保留本地可玩路径，覆盖超时、格式错误与迟到响应
3. **应用测试**　改动房间或对局时用 `createApp`、内存 SQLite 和真实 Socket 客户端验证权限、逐人裁剪、锁房重连与结算去重。禁用真实 AI，使用 mock。优先扩展 `apps/server/src/__tests__/*-flow.test.ts`，新增文件要同步 `apps/server/package.json` 的 `test` 清单。前端补交互回归，核对窄屏、长昵称和防误触
4. **文档与交接**　玩法、核心特性和接口变化按根规范同步 `README.md`、`docs/architecture.md`、相关 `CONTEXT.md`。本表只记录实施状态。未跑、失败、真人试玩待办分别写明，不把模拟数据当作真人结论。用户未要求时不提交、不推送、不发布

### 检查命令

从仓库根目录按涉及范围运行。`shared` 和 `games` 的导出指向 `dist`，调整后先按依赖顺序构建，再执行下游检查。当前 `rtk` 对 `pnpm --filter ... typecheck` 的过滤转发不可靠，类型检查请使用原生 `pnpm`，避免出现 `tsc not found`

```bash
pnpm --filter @xigames/shared build
pnpm --filter @xigames/games build
pnpm --filter @xigames/games typecheck
pnpm --filter @xigames/games test
pnpm --filter @xigames/server typecheck
pnpm --filter @xigames/server test
pnpm --filter @xigames/server build
pnpm --filter @xigames/web typecheck
pnpm --filter @xigames/web test
pnpm --filter @xigames/web build
```

阶段收尾运行全仓检查，记录结果和已知基线问题

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## 会话交接记录

一行对应一次有效交接。保留可复查的文件或测试名，若已有提交可附短哈希。上次未完成时写清恢复位置和下一步，不依赖聊天记录

| 日期 | 编号与状态 | 已交付、规则决定与证据 | 未完成、阻塞与下一步 |
|---|---|---|---|
| 2026-12-15 | 计划建档 | 基于 `d226bdd` 核对规则与接入点，尚无业务改动 | 首张 A01，先用测试覆盖抽选与升温边界 |
| 2026-12-15 | A01 完成 | 新房公平轮转，自动升温默认关闭，开启后默认按圈。旧配置保留经典随机与每两轮升档。支持权重随机、取消、暂离跳过，B04 注意未选题跳过时 `choice` 为 `null`。`truth-or-dare/index.test.ts`、`room-regressions.test.ts`、`GameInteractions.test.tsx` 覆盖轮转、8 人第 9 轮升档、重连、迟到响应与交互。games/server/web 测试 43/101/51 全通过，三包类型检查、构建及全仓格式、lint 通过 | 未做窄屏浏览器实测（缺少浏览器技能所需工具）和真人试玩，留待 F05。下一张 A02 |
| 2026-12-15 | A01 复审整改完成 | 房主点名仅对非双人攻守模式生效，双人攻守真实 Socket 回归确认必定换人；暂离跳过不虚增题型次数，未选题保留 `choice: null`。复核公平轮转、权重、圈进度投影与迟到出题隔离 | 窄屏浏览器实测与真人试玩未做，留待 F05；阶段 A 收尾后按顺序进入 B01 |
| 2026-12-15 | A02 完成 | 新房按最终席位锁定标准每人一轮、尽兴两轮或快速 4 轮，手动轮数兼容旧配置；AI 单批上限 28、总量 48，本地补足并记录实际题源，已展示/换过光谱供重开防重。`wavelength/index.test.ts` 11 项、`wavelength-flow.test.ts` 4 项覆盖轮数、来源、换题和重开防重 | 窄屏浏览器实测与真人试玩未做，留待 F05。A02 前置已满足，下一张可执行 B01 |
| 2026-12-15 | A03 完成 | `avoidFirstFake` 支持 `auto/always/off` 并兼容旧布尔；先校验词对再决定首位保护，坏词对回退经典规则。`fake-artist/index.test.ts` 13 项、`FakeArtistView.test.tsx` 9 项及 `fake-artist-flow.test.ts` 覆盖配置、顺位、防窥与锁房重连 | 窄屏浏览器实测与真人试玩未做，留待 F05；无阶段 A 遗留 |
| 2026-12-15 | A04 完成 | 增加全桌共享挑战卡、最近 6 张防重和首轮一次延后；`speakerTurn` 阻止旧顺序请求，全员延后后也不因队首与下标复原而误判。首轮发生延后后拒绝无标识的旧客户端推进并提示房主刷新。`undercover/index.test.ts` 12 项、`UndercoverView.test.tsx` 5 项、`undercover-flow.test.ts` 覆盖延后交错、旧载荷、锁房重连与逐人裁剪 | 窄屏浏览器实测与真人试玩未做，留待 F05；兼容边界已封闭 |
| 2026-12-15 | A05 完成 | 新房转盘按圈抽完再洗，旧配置维持随机；成员席位与自定义位置独立防重，重置不影响积分/历史/撤销。旧快照回退普通随机；选项编辑版本与成员同步解耦，冲突保留草稿。`party-toolbox/index.test.ts` 7 项、`PartyToolboxView.test.tsx` 7 项、`warmup-tools-flow.test.ts` 覆盖最后一项、重置、连点、旧快照与编辑冲突 | 窄屏浏览器实测与真人试玩未做，留待 F05；无阶段 A 遗留 |
| 2026-12-15 | A06 完成 | 保留经典模式并新增不淘汰积分畅玩和 15/30/60 分钟结算；积分动作绑定 `matchId`、卡片版本/指认 ID，旧历史不泄漏新卡。到期先于最后一票，重置前补结算并以 `endedAt` 记录战报时长。`taboo-head/index.test.ts` 13 项、`TabooHeadView.test.tsx` 5 项、`taboo-head-flow.test.ts` 覆盖跨局旧动作、计时竞争、卡面防窥与战报落库 | 阶段 A 全部完成。最终全仓检查：format、lint、typecheck、build、diff-check、agents lint 均通过；games 79 项、web 75 项、server 105 项测试通过。窄屏浏览器实测与真人试玩留待 F05；未提交、未推送。下一张可执行 B01 |
| 2026-12-15 | B01 完成 | `know_me` 支持 3～12 人，8 类 56 道本地题。先展示匿名预测分布，主角或房主再揭晓真实刻度、误差与并列最懂，主角无奖励，跳过无样本，战报不写逐题回答。`knowMe.test.ts`、`GameInteractions.test.tsx`、`WavelengthPreview.test.tsx`、`wavelength-flow.test.ts` 覆盖计分、大厅预览、超时、锁房重连、结算去重与重开防重。games 84、web 80、server 106 项通过，类型、构建、lint、格式及导航检查通过 | 窄屏浏览器实测（缺少浏览器技能所需工具）与真人试玩留待 F05。未提交、未推送。下一张可执行 B02 |
| 2026-12-15 | B02 完成并复审 | `table` 默认匿名，猜人默认关闭。`table.test.ts`、`GameInteractions.test.tsx`、`wavelength-flow.test.ts` 验证分布、极值授权、锁房重连与公开分享。复审修正换题说明和本人独占极值仍可猜别人的问题，并列未公开作者仍可猜 | 匿名局即使自愿公开也不进入 B03。全桌战报仅汇总有效轮数与回答总数 |
| 2026-12-15 | B03 完成并复审 | `relationships.test.ts`、`Relationships.test.tsx` 验证方向、互猜、同题差距、并列和互选。看不透的人需两轮主角有效回答，匿名样本及跳过排除。全仓 games 96、web 103、server 108 项通过，类型、lint、构建通过 | 浏览器窄屏与真人试玩留待 F05。未提交、未推送。下一张可执行 B04 |
| 2026-12-15 | B04 完成 | 新旧配置默认经典，竞猜保留 16 道分档本地题。游戏 100、服务端 112、前端 107 项通过，三包类型与构建通过。真实 Socket 覆盖私房钱四选一、锁房重连、换题连点、迟到响应与结算去重 | 窄屏实测缺少浏览器技能要求的工具，真人试玩留待 F05。下一张 B05 |
| 2026-12-15 | B05 完成 | 选择题补刀分步揭晓，口头补刀现场确认，真假回答按已投票严格过半判断。三包类型与构建通过，游戏 110、服务端 118、前端 110 项通过，覆盖追问跳过、异步换题、无票与平票、全员被骗 | 未采集口述内容。窄屏实测和真人试玩待 F05 |
| 2026-12-15 | B04、B05 复审完成 | 修复本地题池耗尽后可能换回当前题的问题并补回归。全仓格式、lint、类型、测试 338 项及构建通过。未改公共协议、Socket 事件名和数据库结构 | 浏览器技能所需工具不可用，窄屏和真人试玩待 F05。未提交、未推送。下一张 B06 |
| 2026-12-15 | B06 完成 | 狩猎默认关闭，随机环私发目标，指认时锁定赏格与卡版本。三包类型与构建通过，游戏 117、服务端 120、前端 113 项通过，覆盖锁房重连、连续换卡、双人确认与三人残局 | 修正测试建房字段。浏览器技能缺少所需工具，窄屏和真人试玩待 F05。下一张 B07 |
| 2026-12-15 | B07 完成 | 六类条件陷阱和 30 秒口述反猜独立可选，房主被抓时由其他玩家裁定。游戏 125、服务端 125、前端 119 项通过，类型和构建通过。覆盖免罚、放弃、最后一命、重连和总期限优先 | 未采集口述内容。窄屏实测和真人试玩待 F05 |
| 2026-12-15 | B06、B07 复审完成 | 修复经典变体回收旧卡时可从历史行数变化推断本人卡面的问题，补充反猜回流测试。全仓格式、lint、类型、构建和 370 项测试通过（游戏 126、服务端 125、前端 119） | 无受限改动。浏览器技能所需工具不可用，窄屏实测和真人试玩待 F05。未提交、未推送。下一张 C01 |
| 2026-12-15 | C01 完成 | 新增 `revealMode`（classic/fog/blind，默认 classic）与 `eliminatedGuessing`（默认开启）。隐藏模式下每次出局均进入统一 `elimination-window` 倒计时并由 `RoomTimerScheduler` 自动推进，旁观快照结构完全一致且剥离 `eliminatedRole`/`blankGuess`，仅出局白板可私下提交反猜（猜中即终局，猜错静默等待到期）。出局者可在下轮投票前私下预测剩余潜伏者、下位出局者和赢家，终局单列趣味榜。`undercover/index.test.ts`、`undercover-flow.test.ts`（5 项）、`UndercoverView.test.tsx`（7 项）及三包类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 C02 |
| 2026-12-15 | C02 完成 | 新增数字炸弹 `playMode: 'skills'` 技能乱斗（强制严格轮转，独立于经典与抢答），覆盖反转/甩锅/偷看/禁言/交换/加班/免战/封印 8 张私密技能牌；双人局不发反转、交换本局仅一次、每回合最多结算一张且改变报数人不连锁，区间剩余 1～3 候选时自动禁用受限技能并自动解除封印。`number-bomb/index.test.ts`（5 项）、`warmup-tools-flow.test.ts`（4 项）、`NumberBombView.test.tsx` 及三包类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 C03 |
| 2026-12-15 | C03 完成 | 新增 `playMode: 'dual'` 双目标两段排雷（与技能模式互斥配置）与 `turnTimeLimitSec`（0/5/10 秒）限时惊心。首段仅相对目标一缩圈，命中触发小惩罚并排除已公开炸弹后以原始全集进入第二段，两颗命中仅生成一条终局战报；`RoomTimerScheduler` 接入 `timeout-turn`（`INTERNAL_ONLY_ACTIONS` 拦截客户端伪造），到期与手动报数共用合法候选逻辑并校验 `startedAt/turnSeq/deadline`。`number-bomb/index.test.ts`（7 项）、`warmup-tools-flow.test.ts`（5 项）、`NumberBombView.test.tsx`（2 项）及三包类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 C04 |
| 2026-12-15 | C04 完成 | 新增 `canvasStyle: 'anonymous-relay'` 匿名画笔接力与 `suspect-stroke` 关键笔指认阶段；作画与指认期间原始快照彻底脱敏（统一笔色/笔宽 8、`anon-N` 匿名 ID、`playerId: 'anonymous'`、隐藏顺位/个人色，仅当前画手可见本人操作权），空笔直接跳过关键笔进入投票；支持并列关键笔揭晓与完整反猜。`fake-artist/index.test.ts`（15 项）、`fake-artist-flow.test.ts`（2 项）、`FakeArtistView.test.tsx`（10 项）及三包类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 C05 |
| 2026-12-15 | C05 完成 | 新增 `canvasStyle: 'simultaneous-blind'` 全员同时盲画（服务端限制单幅 16 笔、单笔 120 点、总 900 点，锁定前仅本人可见，截止打乱生成稳定匿名编号 `作品 A..` 并按作品投票），缺稿统一补时 30 秒且关键缺稿判无效不泄露卧底；支持五大奖项（系统计算+玩家票选最佳艺术品）与多图盲画海报（可选署名）及接力关键笔海报。`fake-artist/index.test.ts`（17 项）、`fake-artist-flow.test.ts`（2 项）、`FakeArtistView.test.tsx`（11 项）及三包类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 C06 |
| 2026-12-15 | C06 完成 | 新增白天可选身份宣称区（`submit-claim`，可宣称牌池角色或拒绝透露，标明「自称」并记录轮内顺序与改口，不影响真实身份/准备/倒计时，投票开始冻结）与终局结构化本地夜晚回放（`nightReplay` 逐席逐张中央底牌重放查看与强盗/捣蛋鬼/酒鬼连续换牌，禁用 AI 仍完整，结算前不暴露他人轨迹）。`one-night-werewolf-flow.test.ts`（6 项）、`OneNightWerewolfView.test.tsx` 及三包类型检查通过 | 阶段 C 全部 6 张卡（C01～C06）完成。全仓 `pnpm build`、`pnpm format:check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`（server 128 项及 games/web 全量 Vitest）全部零错通过；未改动共享协议、Socket 事件名与数据库表结构。窄屏浏览器实测与真人试玩待 F05；未提交、未推送。下一张可执行 D01 |
| 2026-12-16 | C01～C06 复审整改完成 | 封堵全部高/中/低审查问题：C01 消除隐藏模式白板猜错与出局竞猜的全房快照广播/`updatedAt` 侧信道、修复多轮竞猜跨轮继承与全空不上榜、0 白板局不空等窗口、补旧状态兜底；C02/C03 修复甩锅刷新限时、加班+甩锅归还原席位、偷看缩圈清理、开启限时双端强制严格轮流、全员离线暂停/单人离线超时跳过与离线技能目标拦截、`SecretCard` 防窥与私有报错、`CountdownBadge` 改用 `--accent-danger`、双目标边界收紧及首雷结算/战报回显；C04/C05 修复盲画投票防 `playerId` 反查、作画期隐藏他人交稿/缺席名单并统一无效文案+重画重洗卧底、统一画笔改深墨 `#2B2118`、补齐 `RoomTimerScheduler`/`timeout-turn` 截止守卫、拦截盲画接力动作、修复盲画多图画展/空态/草稿清理/900 点预算降采样、关键笔先看后确认、最佳艺术品禁自投缺席、海报防重叠与战报 `RecordResultSnippet` 适配；C06 补齐单人 10 次/全局 64 条宣称上限、投票期只读冻结宣称、结算页改口轨迹与顺序、重开重置回放步数与离席兼容。补齐 `undercover-flow` 侧信道、`fake-artist-flow` 盲画端到端及三包回归测试 | 无受限改动，未改共享协议、Socket 事件名与 SQLite 表结构。全仓 `format:check`、`lint`、`typecheck`、`test`（games 143 项、web 126 项、server 130 项）与 `build` 全部通过。窄屏浏览器实测与真人试玩待 F05；未提交、未推送。下一张可执行 D01 |
| 2026-12-16 | D01 完成 | 聚会工具箱新增全员匿名投票页签（`AnonymousVotePanel`）与可供 E01 复用的 `tallyAnonymousVotes`/`validateAnonymousVote` 纯函数；满 3 人开票冻结席位、新进成员下轮参加、操作权限与投票权分离、未截止可改票/撤回、支持限时自动收票（`timeout-vote`），快照/历史/战报彻底隐藏个人票向。`party-toolbox/index.test.ts`（9 项）、`warmup-tools-flow.test.ts`（6 项）、`PartyToolboxView.test.tsx`（8 项）及三包类型检查通过 | 无受限改动。窄屏实测与真人试玩待 F05。下一张 D02 |
| 2026-12-16 | D02 完成 | 新增共享统一惩罚池（`packages/games/src/shared/penaltyPool.ts`）与通用前端组件 `PenaltyDrawCard`，覆盖 6 类主题、非饮酒替代、原位抽真心话、池耗尽洗牌、`triggerKey` 幂等与自定义私密惩罚脱敏；房间级内存 `usedPenaltyIds`/`customPenalties`/`penaltyNonAlcohol` 跨 `party-toolbox`、`number-bomb`（新增 `usePenaltyPool` 结算前 `penalty` 阶段，保留经典默认与旧自定义优先）与 `truth-or-dare`（跳过抽取与确认）共享防重，不改共享协议、Socket 事件与 SQLite 表。`penaltyPool.test.ts`（3 项）、`warmup-tools-flow.test.ts`（7 项）、`PartyToolboxView.test.tsx`（9 项）及三包类型检查通过 | 无受限改动。窄屏实测与真人试玩待 F05。下一张 D03 |
| 2026-12-16 | D03 完成 | 聚会工具箱新增两段式双重转盘（`DualWheelPanel`，先锁人防连点重选、再从 D02 抽任务、换任务保留被抽人、目标离场独立标记、成员与惩罚池防重独立）及跨页签常驻饭局定时事件（`DinnerEventBanner` 与 `dinnerEvents.ts`，不叠加、暂停恢复精准保留剩余时间、空房不自发卡、`RoomTimerScheduler` 统一取最早截止并拦截客户端伪造 `trigger-event`/`timeout-event`）。`party-toolbox/index.test.ts`（11 项）、`warmup-tools-flow.test.ts`（8 项）、`PartyToolboxView.test.tsx`（10 项）及三包类型检查通过 | 无受限改动。窄屏实测与真人试玩待 F05。下一张 D04 |
| 2026-12-16 | D04 完成 | 新增共享快速分组求解器（`packages/games/src/shared/teamGrouping.ts`，供 E03 复用）与 `TeamGroupingPanel`，支持两队/三队/随机配对（奇数轮空下轮优先）、自愿同队与分开约束的直接/传递/超容量冲突精准提示、预览重抽与人数变更拦截、确认后清空临时约束并可选同步到队伍积分板（未确认不覆盖旧队伍与积分余额）。`teamGrouping.test.ts`（3 项）、`warmup-tools-flow.test.ts`（9 项）、`PartyToolboxView.test.tsx`（11 项）及三包类型检查通过 | 无受限改动。即将进行阶段 D 审查整改、文档同步与全仓验证 |
| 2026-12-16 | D01～D04 复审整改完成 | 审查修复 3 项细节：1）`party-toolbox` 切换非饮酒模式时同步刷新 `dualWheel.task` 替代文案；2）修复 `warmup-tools-flow.test.ts` D01 快照竞态等待条件；3）修复 `penaltyPool.test.ts` `prefer-const` 与同步更新 `apps/server/CONTEXT.md`、`apps/web/CONTEXT.md`。全仓 `format:check`、`lint`、`typecheck`、`build` 与 `test`（games 153 项、web 全量 Vitest、server 134 项）全部零错通过 | 无受限改动，未改共享协议、Socket 事件名与 SQLite 表结构。窄屏浏览器实测与真人试玩待 F05；未提交、未推送。下一阶段可进入 E01（前置 D01 已满足，需确认 `GameId` 扩展授权） |
| 2026-12-16 | E01～E06 阻塞 | 已核对阶段 E 全部 6 张卡前置依赖均已满足（D01、B05、B04、D04、B06 均已完成），且不涉及 SQLite 表结构、Socket 事件名及其他共享协议结构改动，仅需按卡增量扩展 `packages/shared/src/game-types.ts` 的 `GameId` 联合类型 | 受根目录 `AGENTS.md` 禁止修改 `packages/shared` 公共协议限制且计划入表不等于授权，E01～E06 均依赖 `GameId` 扩展，无绕开该限制的独立任务。待用户确认授权增量扩展 `GameId`（`most-likely`、`tall-tales`、`duo-sync`、`secret-missions`、`minority-night`、`who-said-it`）后立即按顺序实施 |
| 2026-12-16 | E01 完成 | 已获用户明确授权按卡增量扩展 `GameId`。新增《今晚谁最像》（`most-likely`，4～16 人），复用 `shared/anonymousVote.ts`，支持 4 主题 48 题防重与换题、投人→独立预测票王→匿名分布揭晓、超时推进（`timeout-stage` 内部动作校验）与终局称号榜。`most-likely/index.test.ts`（3 项）、`expansion-games-flow.test.ts`（E01 端到端）、`ExpansionViews.test.tsx` 及三包类型检查通过 | 无受限外改动，票向不进投影与战报。窄屏实测和真人试玩待 F05。下一张 E02 |
| 2026-12-16 | E02 完成 | 新增《全桌撒谎局》（`tall-tales`，3～12 人），支持开讲前私下锁定真假、防窥卡复看、追问禁改口、轮流追问指示、讲述者禁自投、限时自动开票（`timeout-vote`）与离线跳过不计分。`tall-tales/index.test.ts`（2 项）、`expansion-games-flow.test.ts`（E02 端到端）、`ExpansionViews.test.tsx` 及类型检查通过 | 复盘仅记录标签、骗过人数与识破率，不存故事原文。窄屏实测和真人试玩待 F05。下一张 E03 |
| 2026-12-16 | E03 完成 | 新增《默契拷问》（`duo-sync`，4～12 人），支持公平轮转配对（奇数桌优先照顾落单者并避免重复搭档）、24 道结构化多选题、主角与旁观权限互斥、先看旁观预测分布再同步揭晓两份答案、缺答/跳过/重配不误发默契分及超时推进（`timeout-round`）。`duo-sync/index.test.ts`（2 项）、`expansion-games-flow.test.ts`（E03 端到端）、`ExpansionViews.test.tsx` 及三包类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 E04 |
| 2026-12-16 | E04 完成 | 新增《秘密任务》（`secret-missions`，4～16 人），支持长时饭局定时/手动结算（`timeout-game`）、按人数筛选 25 项私密任务、防窥卡与限量换卡、申请完成与先写猜测再识破、无利害关系过半裁定与自动换新、同任务版本防重、房主涉案不可自撤与结束丢弃未决争议。`secret-missions/index.test.ts`（2 项）、`expansion-games-flow.test.ts`（E04 端到端）、`ExpansionViews.test.tsx` 通过 | 未揭晓隐藏任务不入房主视角与战报。窄屏实测和真人试玩待 F05。下一张 E05 |
| 2026-12-16 | E05 完成 | 新增《少数派之夜》（`minority-night`，4～16 人），支持 24 道四主题二选一题库、表态锁定后预测期禁改、3:1 双倍计分、2:2 与 4:0 无少数派判定、有效选择不足 2 人自动作废及超时推进（`timeout-stage`）。`minority-night/index.test.ts`（2 项）、`expansion-games-flow.test.ts`（E05 端到端）、`ExpansionViews.test.tsx` 通过 | 仅公开聚合分布与个人结算明细。窄屏实测和真人试玩待 F05。下一张 E06 |
| 2026-12-16 | E06 完成 | 新增《谁说的》（`who-said-it`，4～12 人），支持 24 道四主题匿名短答题、空白/超长拦截与表情支持、少于 2 份有效答案自动重出题、服务端洗牌匿名编号（`anon-N` 跨设备一致且剥离作者/顺序/时间）、锁定后禁改文本、重复文本保留独立编号并合并判对同文作者、超时推进（`timeout-stage`）。`who-said-it/index.test.ts`（2 项）、`expansion-games-flow.test.ts`（E06 端到端）、`ExpansionViews.test.tsx` 通过 | 公开战报不写入原始自由文本。即将进行阶段 E 审查整改、文档同步与全仓验收 |
| 2026-12-16 | E01～E06 复审整改完成 | 审查整改：1）`secret-missions` 撤销争议时同步记录 `resolvedTaskKeys` 防止旧版本重放；2）清理 5 处未使用的主题类型导入；3）核对 6 款新视图零加粗字重、零 `<12px` 字号、零生硬「管理员」文案；4）同步 `AGENTS.md`、`README.md`、`docs/architecture.md`、`apps/server/CONTEXT.md` 与 `apps/web/CONTEXT.md`。全仓 `format:check`、`lint`、`typecheck`、`build` 与 `test`（games 166 项、web 138 项、server 140 项，共 444 项）全部零错通过 | 受限改动仅限于获批的 `packages/shared/src/game-types.ts` `GameId` 联合类型扩展，未改 SQLite 表结构、Socket 事件名及其他共享协议。窄屏浏览器实测与真人试玩待 F05。下一阶段可执行 F01（需先确认聚会模式协议与存储边界） |
| 2026-12-16 | F01～F05 阻塞 | 已核对阶段 F 全部前置依赖均已满足（A01～E06 全部完成），但 F01 为本阶段唯一根节点（F02/F03 依赖 F01，F04 依赖 F03，F05 依赖 A01～F04 全部），无绕开受限改动的独立任务 | 需用户确认受限改动授权：1）F01 增量扩展 `packages/shared/src/room-types.ts`（`RoomPublicSnapshot.partySession` 及聚会队列类型）与 `packages/shared/src/socket-events.ts`（`room:party-action` 房控事件）；2）F03/F04 增量扩展 `apps/server/src/db/database.ts`（新增 `party_sessions` 表、`game_records` 增量列 `party_session_id`/`party_step_id`/`match_id`、`share_links` 增量列 `party_session_id`/`share_options_json`）与 `packages/shared/src/record-types.ts`（场次战报、7 项场次称号、细粒度分享选项与公开载荷）。全部改动均为增量可选字段与 `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ADD COLUMN` 幂等迁移，完全向后兼容旧数据。获准后按 F01→F02→F03→F04→F05 逐卡实施 |
| 2026-12-16 | F01 完成 | 已获用户明确授权阶段 F 增量协议与迁移。扩展 `packages/shared` 聚会快照与 `room:party-action` 事件，服务端 `RoomManager` + `app.ts` 实现建立场次、调序/编辑、插入、跳过、同款加赛、推进、结束、开放局重置结算、非房主私密配置脱敏与关房停推（明确活动队列按房间内存生命周期管理，重启后已结算战报按 F03 持久化）。前端新增 `PartyQueuePanel` 与结算页 `PartyPostMatchBanner` 并接入 `RoomPage`。`party-session-flow.test.ts` 与 `PartyQueuePanel.test.tsx` 及三包类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 F02 |
| 2026-12-16 | F02 完成 | 新增 `packages/games/src/shared/partyPresets.ts`，交付饭局热身、老友互损、夫妻同场、酒局尽兴、推理专场、深夜畅聊 6 套可编辑预设（含预计用时、人数范围、尺度与独立深拷贝配置快照，不继承上一场高尺度偏好），提供 `evaluatePresetForPlayerCount` 与 `suggestAlternativeGames` 在人数不满足时解释原因并给出当前人数可用替代项而不自动移出玩家；`PartyQueuePanel` 接入六套预设选择与一键替换。`partyPresets.test.ts`（4/6/8/12/16 人覆盖）与 `PartyQueuePanel.test.tsx` 及 `games`/`web` 类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 F03 |
| 2026-12-16 | F03 完成 | 增量迁移 SQLite（`user_version` 8→9：新增 `party_sessions` 表，`game_records` 增 `party_session_id`/`party_step_id`/`match_id` 与唯一索引，`share_links` 增 `party_session_id`/`share_options_json`）。新增 `PartySessionRepo` 与 `/api/party-sessions` 接口，实现稳定 `match_id` 幂等去重、聚会实际时长与对局累计时长分离、注册按 `user_id`/游客按席位归属（改名不拆人、同名不合并）、7 项场次趣味称号与模板总结。前端新增 `PartyReportSection` 并接入 `GameRecordsPage`「聚会战报」页签。`game-records.test.ts`（5 项全通过）及三包类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 F04 |
| 2026-12-16 | F04 完成 | 扩展 `ShareLinkRepo`、`schemas.ts` 与 `/api/shares`、`/api/s/:code` 支持指定 `partySessionId` 与细粒度 `shareOptions`（默认仅统计与称号，未勾选字段与隐私自由文本不进公开响应）。新增 `POST /api/party-sessions/:sessionId/summary` 与 `aiService.generatePartySummary`（仅向模型发送脱敏席位代号与聚合事实，关闭 AI/报错/格式错误无缝回退本地模板）。前端新增暖木风海报导出 `partyPoster.ts`，扩展 `ShareReportModal`、`ShareLandingPage` 与 `GameRecordsPage`。`records-stats-shares.test.ts`（2 项）与 `partyPoster.test.ts` 及三包类型检查通过 | 窄屏实测和真人试玩待 F05。下一张 F05 |
| 2026-12-16 | F05 完成并复审整改 | 完成 A01～F04 全计划对照核验、多人数边界自动化回归（`party-session-flow.test.ts` 覆盖 2 人双人保留、4 人最小局、16 人上限与第 17 人超员拦截）与文档同步（`README.md`、`docs/architecture.md`、`apps/server/CONTEXT.md`、`apps/web/CONTEXT.md`）。阶段 F 审查整改：1）修复 `preparePartyReplay` 跨游戏加赛前先安全重置旧局状态再切换 `gameId`；2）修复 `RoomManager.ts` 冗余赋值 ESLint 报错并统一格式化；3）核对前端新增组件零加粗字重、零 `<12px` 字号与零「管理员」文案。全仓门禁 `pnpm format:check`、`pnpm lint`、`pnpm build`、`pnpm typecheck` 与 `pnpm test`（`games` 169 项、`web` 全量 Vitest、`server` 28 个套件全量端到端）全部零错通过 | 受限改动均在本次授权范围内（增量聚会协议、SQLite `user_version` 8→9 幂等迁移）。**线下待验证项**：一桌 6～8 人真人试玩（首轮规则解释次数、最长等待、参与覆盖、争议判定与主动再玩意愿）及真机窄屏浏览器实测尚未执行，不以自动化模拟替代真人体验结论。上线发布由另行任务执行 |
