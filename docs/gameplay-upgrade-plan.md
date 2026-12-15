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
| [B04](gameplay/01-core.md#b04) | 真心话大冒险 · 全员竞猜与结构化题目 | A01 | 待做 |
| [B05](gameplay/01-core.md#b05) | 真心话大冒险 · 熟人补刀、真假回答 | B04 | 待做 |
| [B06](gameplay/01-core.md#b06) | 害你在心口难开 · 秘密狩猎与悬赏 | A06 | 待做 |
| [B07](gameplay/01-core.md#b07) | 害你在心口难开 · 连环陷阱、反猜自救 | B06 | 待做 |

### 阶段 C · 推理、绘画与策略变体

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [C01](gameplay/02-modes.md#c01) | 谁是卧底 · 迷雾、全盲与出局竞猜 | A04 | 待做 |
| [C02](gameplay/02-modes.md#c02) | 数字炸弹 · 八种技能与回合限制 | — | 待做 |
| [C03](gameplay/02-modes.md#c03) | 数字炸弹 · 双目标、限时报数与超时推进 | — | 待做 |
| [C04](gameplay/02-modes.md#c04) | 卧底画画 · 匿名画笔与关键笔指认 | A03 | 待做 |
| [C05](gameplay/02-modes.md#c05) | 卧底画画 · 全员同时盲画、颁奖与海报 | C04 | 待做 |
| [C06](gameplay/02-modes.md#c06) | 一夜终极狼人杀 · 身份宣称、改口与夜晚回放 | — | 待做 |

### 阶段 D · 饭局工具与统一惩罚池

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [D01](gameplay/02-modes.md#d01) | 聚会工具箱 · 全员匿名投票 | — | 待做 |
| [D02](gameplay/02-modes.md#d02) | 统一惩罚池 · 跨游戏抽取、换题与防重 | — | 待做 |
| [D03](gameplay/02-modes.md#d03) | 聚会工具箱 · 双重转盘与随机事件 | A05、D02 | 待做 |
| [D04](gameplay/02-modes.md#d04) | 聚会工具箱 · 快速分组、配对与约束 | — | 待做 |

### 阶段 E · 六款原创游戏

每款都交付独立选游戏入口、完整对局和结算。先查下文的改动边界，`GameId` 扩展按实际实施范围处理

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [E01](gameplay/03-expansion.md#e01) | 今晚谁最像 · 4～16 人 | D01 | 待做 |
| [E02](gameplay/03-expansion.md#e02) | 全桌撒谎局 · 3～12 人 | B05 | 待做 |
| [E03](gameplay/03-expansion.md#e03) | 默契拷问 · 4～12 人 | B04、D04 | 待做 |
| [E04](gameplay/03-expansion.md#e04) | 秘密任务 · 4～16 人 | B06 | 待做 |
| [E05](gameplay/03-expansion.md#e05) | 少数派之夜 · 4～16 人 | — | 待做 |
| [E06](gameplay/03-expansion.md#e06) | 谁说的 · 4～12 人 | — | 待做 |

### 阶段 F · 聚会编排、同场战报与整体验收

| 编号 | 本次交付 | 前置 | 状态 |
|---|---|---|---|
| [F01](gameplay/03-expansion.md#f01) | 聚会模式 · 建立场次、编排、跳过、加赛、恢复 | — | 待做 |
| [F02](gameplay/03-expansion.md#f02) | 六套聚会预设、人数适配与桌间衔接 | F01、B01、B02、B05、C02、D01、D03 | 待做 |
| [F03](gameplay/03-expansion.md#f03) | 今晚聚会战报 · 同场统计、称号与去重 | F01、B03 | 待做 |
| [F04](gameplay/03-expansion.md#f04) | 战报 · 分享范围、AI 总结与海报导出 | F03 | 待做 |
| [F05](gameplay/03-expansion.md#f05) | 全量回归、多人试玩与上线前核对 | A01～F04 全部 | 待做 |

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
