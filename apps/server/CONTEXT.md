# @xigames/server — 模块导航

> 按需读取，用于定位服务端路由、状态机、AI 编排与数据仓储

## 架构与目录结构

入口 `src/index.ts` 启动 `createApp()`（`src/app.ts`），串联配置、SQLite 建表种子、鉴权、房间管理与 Socket.IO 分发。`apps/server/src/` 下：`apps/server/src/http/`（安全头/Origin 与 Zod 校验）、[config/env.ts](src/config/env.ts)、[auth/adminAuth.ts](src/auth/adminAuth.ts)、`apps/server/src/rooms/`（`RoomManager.ts`、`RoomTimerScheduler.ts`）、`apps/server/src/ai/`（`aiService.ts`、`aiHelpers.ts`）、`apps/server/src/db/`（建表/Repo/种子）、`apps/server/src/utils/`、`apps/server/src/__tests__/`（19 个 `node:test` 端到端测试）。

## 核心模块导航

| 模块 | 路径 | 职责 |
| ---- | ---- | ---- |
| 应用装配 | [src/app.ts](src/app.ts) | `createApp()`、HTTP/Socket 注册（Zod + `TRUST_PROXY`）、AI 异步协调、计时调度、Brotli/Gzip 与 `WEB_DIST_DIR` 托管；REST 路由见下表 |
| 房间状态机 | [src/rooms/RoomManager.ts](src/rooms/RoomManager.ts) | 房间生命周期、换游戏、席位/重连、统一惩罚池与 11 款玩法通用舞台惩罚池联动（`stage-penalty:*` 支持 `playing`/`ended` 双阶段及玩家/公屏投影）、固定席位与离线检查、`sessionEpoch` 作废旧出题、4h/24h 回收、`buildSnapshotForPlayer` 逐人投影与 `buildSnapshotForScreen` 公屏裁剪 |
| 回合计时 | [src/rooms/RoomTimerScheduler.ts](src/rooms/RoomTimerScheduler.ts) | 一夜狼、卧底画画、波长、工具箱投票/事件、真心话竞猜/真假、害你在心口难开反猜与 6 款扩展游戏定时推进；空房不续期 |
| 鉴权服务 | [src/auth/adminAuth.ts](src/auth/adminAuth.ts) | `xigames_admin` Cookie（7 天 TTL、多用户 `scrypt`、假哈希防枚举、`token_version` 与 `revoked_admin_tokens` 吊销）、三维登录限流与改密 5 次失败锁定 |
| 环境配置 | [src/config/env.ts](src/config/env.ts) | `loadServerEnv()`，含默认 AI 配置、`TRUST_PROXY` 解析、生产口令护栏与 `envOverrides` |
| AI 编排 | [src/ai/aiService.ts](src/ai/aiService.ts) | 多渠道/多模型池热更新、自动排序、推理参数合并、熔断冷却、3 款词库游戏 50/50 混合分流、波长与 6 款扩展轻聚会玩法批量出题、各游戏出题/扩库；`aiHelpers.ts` 校验题库结构 |
| 标识工具 | [src/utils/id.ts](src/utils/id.ts) | `generateInviteCode(10)`（剔除易混淆字符）、`roomId`/`playerId`/`userId`/`recordId`/`aiChannelId`/`aiModelId` 与高熵重连令牌 |
| 数据库基座 | [src/db/database.ts](src/db/database.ts) | `AppDatabase`，WAL、`foreign_keys = ON`、`busy_timeout = 5000` 与 `user_version` 迁移（当前 v9，含 `ai_channels`/`ai_models` 及 `users` 头像增量列） |
| 数据仓储与种子 | `src/db/*Repo.ts`、`src/db/seed*.ts` | `aiConfigRepo`、`userRepo`、`gameRecordRepo`、`partySessionRepo`、`shareLinkRepo`、`wordPairRepo`、`truthOrDareRepo`、`tabooCardRepo`、`fakeArtistWordRepo`、`siteSettingsRepo` |
| 集成测试 | `src/__tests__/*.test.ts` | 19 个端到端测试，覆盖房间/各玩法流程、聚会会话、公屏、AI 服务、鉴权隔离、记录分享与词库回归 |

## HTTP 路由速查（`src/app.ts`）

- 公开/鉴权：`GET /api/health`、`GET /api/games`（隐身需登录）、`GET /api/invite/:code`、`POST /api/invite/:code/verify`、`GET /api/auth/me`（别名 `/api/admin/me`）、`GET /api/auth/pwa-install-token`、`POST /api/auth/login`（别名 `/api/admin/login`）、`POST /api/auth/logout`（别名 `/api/admin/logout`）、`PATCH /api/auth/profile`、`GET /api/users/avatars`
- 用户与房间：`GET/POST /api/admin/users`、`PATCH/DELETE /api/admin/users/:userId`（需管理员，`ADMIN_USERNAME` 为唯一管理员）；`GET /api/rooms`（别名 `/api/admin/rooms`，管理员 `?scope=all` 全站）、`POST /api/rooms`（别名 `/api/admin/rooms`）、`DELETE /api/rooms/:roomId`（别名 `/api/admin/rooms/:roomId`，房主或管理员）、`GET /api/rooms/:roomId/avatars`
- 后台与 AI：`GET/PATCH /api/admin/settings`（含 `hideSite`）、`GET /api/admin/stats`、`GET /api/admin/ai/config`、`PATCH /api/admin/ai/policy`、`POST/PATCH/DELETE /api/admin/ai/channels*`、`POST /api/admin/ai/channels/:channelId/discover-models`、`POST/PATCH/DELETE /api/admin/ai/models*`、`PUT /api/admin/ai/models/reorder`、`POST /api/admin/ai/models/:id/test`、`POST /api/admin/ai/models/:id/reset-health`、`POST /api/admin/wordbank/expand`
- 记录与分享：`GET /api/records`、`/stats`、`/:recordId`、`DELETE /api/records/:recordId`（删需管理员）、`GET /api/party-sessions`、`/:sessionId`、`POST /:sessionId/summary`、`GET/POST /api/shares`、`DELETE /api/shares/:shareId`、`GET /api/s/:code`、`/avatars`（公开 IP 限流）

## Socket.IO 事件与异步 AI 钩子

- **客户端 → 服务端（17 个 + 断连）**：`room:join`、`room:join-screen`（公屏免入座只读）、`room:update-profile`、`room:toggle-ready`、`room:update-config`、`room:update-entry-policy`、`room:update-password`、`room:switch-game`、`room:toggle-lock`、`room:reset-invite`、`room:reset-screen-token`、`room:kick`、`room:start`、`room:restart`、`room:return-lobby`、`room:party-action`、`game:action`、`disconnect`
- **服务端 → 客户端（5 个）**：`room:snapshot`、`room:kicked`、`room:closed`、`room:toast`、`game:stream`
- **异步 AI 钩子与调度（`src/app.ts`）**：`handleLaunchGame` 校验出题期间席位与配置版本；`handleTruthOrDareAsyncAction` 按轮次/圈数计算档位，非经典模式 `pick-choice`/`reroll-prompt` 必须携带 `version` 并校验 `canRerollTruth`；`guess`/`proxy` 用选择题、`oral`/`bluff` 用开放题且不向 AI 发送口述内容；`syncRoomTimer` 调度回合，`triggerOnuwAiRecap` 生成一夜狼战报
- **战报存取**：`persistRoomMatchRecord` 固定结算快照，`saveMatch` 按对局编号写入并有限重试；`gameRecordRepo` 从席位还原最新昵称

## SQLite 表清单（`src/db/database.ts`）

| 表名 | 对应 Repo / Seed / 服务与要点 |
| ---- | ----------------------------- |
| `users` | `userRepo.ts`（账号、`scrypt` 哈希、角色状态、`token_version` 与头像列） |
| `party_sessions` | `partySessionRepo.ts`（场次元数据与起止时间） |
| `game_records` | `gameRecordRepo.ts`（汇总、场次归属与 `match_id` 幂等去重） |
| `game_record_players` | `gameRecordRepo.ts`（席位、身份、胜负与得分） |
| `share_links` | `shareLinkRepo.ts`（短链与细粒度公开范围） |
| `word_pairs` | `wordPairRepo.ts` / `seedUndercoverWords.ts` |
| `truth_or_dare_prompts` | `truthOrDareRepo.ts` / `seedTruthOrDare.ts` |
| `taboo_cards` | `tabooCardRepo.ts` / `seedTabooCards.ts` |
| `fake_artist_words` | `fakeArtistWordRepo.ts` / `seedFakeArtistWords.ts` |
| `revoked_admin_tokens` | `adminAuth.ts`（已吊销令牌哈希与过期时间） |
| `site_settings` | `siteSettingsRepo.ts`、`aiConfigRepo.ts`（主键 `key`） |
| `ai_channels` | `aiConfigRepo.ts`（自定义渠道、明文 Key 与启停） |
| `ai_models` | `aiConfigRepo.ts`（模型、权重、超时与 `extra_params`） |

## 常见开发任务

| 任务 | 涉及文件 |
| ---- | -------- |
| 新增游戏服务端接入 | `packages/games/src/` 注册 → 如需题库/AI 改 `src/db/` 与 `src/ai/aiService.ts` → 如需开局或异步动作改 `src/app.ts` → 补充 `src/__tests__/*.test.ts` 与 `package.json` |
| 扩充内置题库 | `src/db/seed*.ts` → 新字段同步 `src/db/database.ts` 与对应 `*Repo.ts` |
| 变更 Socket/HTTP 契约 | `packages/shared/src/socket-events.ts` / `room-types.ts`（先 `build`）→ `src/app.ts` / `src/rooms/RoomManager.ts` → `src/__tests__/room-flow.test.ts` |
| 新增集成测试 | 新建 `src/__tests__/<name>.test.ts` → 注册到 [package.json](package.json) `scripts.test` |
