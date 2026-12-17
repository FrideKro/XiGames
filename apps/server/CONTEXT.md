# @xigames/server — 模块导航

> 按需读取，用于快速定位服务端路由、状态机、AI 编排与数据仓储文件

## 架构与目录结构

入口 `src/index.ts` 启动 `createApp()`（`src/app.ts`），串联配置加载、SQLite 建表与初始化种子、鉴权服务、房间管理器与 Socket.IO 事件分发：

```text
apps/server/src/
├── index.ts          # 进程入口与 SIGINT/SIGTERM 优雅停机
├── app.ts            # Fastify HTTP、Socket.IO 绑定、AI 异步流式调度、静态托管
├── http/             # 安全头/压缩/Origin 校验（security.ts）与 Zod 请求校验（schemas.ts）
├── config/env.ts     # 环境变量 Zod 校验与开发态口令回退
├── auth/adminAuth.ts # HMAC-SHA256 Cookie 签发校验与 IP/账号三维限流
├── rooms/            # 内存房间状态机（RoomManager.ts）与定时器调度（RoomTimerScheduler.ts）
├── ai/               # OpenAI 兼容 HTTP/SSE 裁判（aiService.ts）与 AI Schema/解析辅助（aiHelpers.ts）
├── db/               # node:sqlite 建表、Repo 与内置种子数据
├── utils/id.ts       # 10 位高熵邀请码、roomId/playerId/reconnectToken 生成
└── __tests__/        # node:test + socket.io-client 端到端集成测试
```

## 核心模块导航

| 模块 | 路径 | 职责与说明 |
| ---- | ---- | ---------- |
| 应用装配 | [src/app.ts](src/app.ts) | `createApp()`、HTTP/Socket 注册（Zod 载荷校验与统一 `TRUST_PROXY` 匹配）、异步 AI 协调、房间计时器调度、零依赖 Brotli/Gzip 压缩、`WEB_DIST_DIR` 缓存托管 |
| 房间状态机 | [src/rooms/RoomManager.ts](src/rooms/RoomManager.ts) | 卧底挑战卡近期防重、工具箱转盘与分组席位同步、跨游戏房间级统一惩罚池防重与自定义惩罚（工具箱/数字炸弹/真心话共享）、波长实际用题记录与 `know_me` 主角跳过权限、固定席位、离线开局检查、登录用户及原设备恢复席位，`sessionEpoch` 作废旧出题结果，空房 4 小时、创建后 24 小时回收，`buildSnapshotForPlayer` 逐人投影 |
| 回合计时 | [src/rooms/RoomTimerScheduler.ts](src/rooms/RoomTimerScheduler.ts) | 一夜狼、卧底画画、波长的定时推进、聚会工具箱匿名投票超时收票与饭局定时事件（`timeout-vote` / `trigger-event` / `timeout-event`，空房不触发新事件）、真心话竞猜与真假投票按 `version` 和 `deadline` 触发内部 `truth-timeout`、害你在心口难开按反猜 `timeout-rescue` 与畅玩总时限中较早者调度，以及阶段 E 六款原创游戏的定时推进（`most-likely` / `minority-night` / `who-said-it` `timeout-stage`、`tall-tales` `timeout-vote`、`duo-sync` `timeout-round`、`secret-missions` `timeout-game`），空房内部动作不续期 |
| 鉴权服务 | [src/auth/adminAuth.ts](src/auth/adminAuth.ts) | `xigames_admin` Cookie（7 天 TTL、支持内置超管与 SQLite 多用户 `scrypt` 校验、假哈希防用户名枚举、`token_version` 即时吊销与 `revoked_admin_tokens` 登出吊销）、账号+IP/账号/纯IP 三维登录限流与改密原密码 5 次失败锁定（抗洪水逐出） |
| 环境配置 | [src/config/env.ts](src/config/env.ts) | `loadServerEnv()`，含默认 AI 打底配置、`TRUST_PROXY` 解析与生产口令护栏，支持测试期 `envOverrides` |
| AI 编排 | [src/ai/aiService.ts](src/ai/aiService.ts) | 多渠道/多模型池热更新、手动与稳健优先自动排序、推理参数合并、熔断冷却、3 款持久化词库游戏任意偏好 50/50 混合分流（本地词库/AI）、卧底出词、一夜狼夜晚复盘战报、真心话/禁忌词出题（`aiHelpers.ts` 校验竞猜题 2～4 个不同选项并提供分档本地题组，竞猜题不写入开放题库）、卧底画画出词与扩库、波长经典光谱按开局轮数备题与本地补足（`app.ts` 对双人刻度、`know_me` 和全桌 `table` 跳过 AI） |
| 标识工具 | [src/utils/id.ts](src/utils/id.ts) | `generateInviteCode(10)`（剔除 `0`、`O`、`1`、`I`、`l`）、`roomId`/`playerId`/`userId`/`recordId`/`aiChannelId`/`aiModelId` 与高熵重连令牌 |
| 数据库基座 | [src/db/database.ts](src/db/database.ts) | `AppDatabase`，WAL 模式、`PRAGMA foreign_keys = ON` 与 `user_version` 迁移（v8 含 `ai_channels` 与 `ai_models`） |
| 数据仓储与种子 | `src/db/*Repo.ts`、`src/db/seed*.ts` | `aiConfigRepo`、`userRepo`、`gameRecordRepo`、`partySessionRepo`、`shareLinkRepo`、`wordPairRepo`、`truthOrDareRepo`、`tabooCardRepo`、`fakeArtistWordRepo`、`siteSettingsRepo` |
| 集成测试 | `src/__tests__/*.test.ts` | `room-flow`、`undercover-flow`、`one-night-werewolf-flow`、`warmup-tools-flow`、`taboo-head-flow`（秘密狩猎逐人投影与重连）、`fake-artist-flow`、`wavelength-flow`、`expansion-games-flow`（阶段 E 六款原创游戏端到端）、`party-session-flow`（阶段 F 聚会队列与多人数边界）、`public-screen-flow`（公屏免入座连接、令牌鉴权与 14 款游戏防泄密校验）、`ai-service`、`security-hardening`、`site-settings`、`user-auth-isolation`、`game-records`、`records-stats-shares`、`wordbank-expand`、`wordbank-regressions`、`room-regressions` |

## HTTP 路由速查（`src/app.ts`）

| 路由 | 鉴权 | 用途 |
| ---- | ---- | ---- |
| `GET /api/health` | 公开 | 健康检查（Docker `HEALTHCHECK` 使用） |
| `GET /api/games` | 公开（隐身模式需登录） | 返回 `GAME_LIST` 与每款游戏配置 Schema |
| `GET /api/invite/:code` | 公开 | 校验 10 位邀请码状态（锁房/满员/房间标题/进房门槛/是否开启密码保护） |
| `POST /api/invite/:code/verify` | 公开（IP 限流） | 预校验房间密码与未登录玩家昵称（不允许游客时校验匹配已注册启用玩家） |
| `GET /api/auth/me`（别名 `GET /api/admin/me`） | 读取 Cookie | 检查当前账号登录态、角色与个人公开信息 |
| `GET /api/auth/pwa-install-token` | 需登录 | 隐身模式下签发 PWA 清单安装令牌 |
| `POST /api/auth/login`（别名 `POST /api/admin/login`） | 公开（IP 限流） | 校验超管或注册玩家账号口令并签发 `HttpOnly` Cookie |
| `POST /api/auth/logout`（别名 `POST /api/admin/logout`） | 公开 | 吊销并清除 `xigames_admin` Cookie |
| `PATCH /api/auth/profile` | 需登录 | 唯一管理员修改个人资料或密码；普通玩家固定仅支持修改密码（改密触发失败限流并轮换会话） |
| `GET /api/users/avatars` | 需登录 | 按 `ids`（最多 50 个）批量获取自定义头像图片与版本号 |
| `GET /api/admin/users`、`POST /api/admin/users`、`PATCH/DELETE /api/admin/users/:userId` | 需管理员角色 | 统一创建、搜索、维护普通玩家昵称/头像（支持中文与自定义图片）、禁用/启用、重置密码与删除玩家账号（仅 `ADMIN_USERNAME` 为唯一管理员） |
| `GET /api/rooms`（别名 `GET /api/admin/rooms`） | 需登录 | 列出当前用户名下活跃房间（管理员传 `?scope=all` 可查看全站） |
| `GET /api/admin/stats` | 需管理员角色 | 统计 AI 多模型池状态与题库总量、内置/AI 占比 |
| `GET /api/admin/ai/config`、`PATCH /api/admin/ai/policy`、`POST/PATCH/DELETE /api/admin/ai/channels*`、`POST/PATCH/DELETE /api/admin/ai/models*`、`PUT /api/admin/ai/models/reorder`、`POST /api/admin/ai/models/:id/test`、`POST /api/admin/ai/models/:id/reset-health` | 需管理员角色 | 实时管理 AI 渠道、多模型、推理参数、手动/自动排序、容灾策略与连通性测试 |
| `POST /api/admin/wordbank/expand` | 需管理员角色 | 通过 AI 批量生成并去重预沉淀指定游戏的本地词库 |
| `GET /api/admin/settings`、`PATCH /api/admin/settings` | 需管理员角色 | 读取与更新系统级设置（含 `hideSite` 开关） |
| `POST /api/rooms`（别名 `POST /api/admin/rooms`） | 需登录 | 创建房间、指定进房门槛（`guest`/`registered`）并分配邀请码 |
| `GET /api/rooms/:roomId/avatars` | 公开（房间作用域隔离） | 获取指定活跃房间内已注册玩家的自定义头像图片与版本号 |
| `DELETE /api/rooms/:roomId`（别名 `DELETE /api/admin/rooms/:roomId`） | 房主或管理员 | 解散房间并广播 `room:closed` |
| `GET /api/records`、`GET /api/records/stats`、`GET /api/records/:recordId` | 需登录 | 按权限分页查询对局汇总/详情，或按时段（`today`/`month`/`all`）统计注册玩家排行榜与 4 项趣味成就 |
| `GET /api/party-sessions`、`GET /api/party-sessions/:sessionId`、`POST /api/party-sessions/:sessionId/summary` | 需登录 | 查询今晚聚会场次列表、同场统计与七大趣味称号，支持脱敏聚合 AI 战报总结（失败自动回退模板） |
| `GET/POST /api/shares`、`DELETE /api/shares/:shareId` | 需登录 | 生成与管理免登录战报分享短链（支持单局、时段汇总或指定聚会场次细粒度公开范围与有效期） |
| `GET /api/s/:code` | 公开（IP 限流） | 免登录只读获取分享战报详情（无效/过期按 IP 20 次失败锁定） |
| `GET /api/s/:code/avatars` | 公开（分享作用域隔离） | 获取指定分享战报内已注册玩家的自定义头像图片与版本号 |
| `DELETE /api/records/:recordId` | 需管理员角色 | 永久删除指定游戏记录 |

## Socket.IO 事件与异步 AI 钩子

- **客户端 → 服务端（16 个 + 断连）**：`room:join`、`room:join-screen`（公屏免入座只读接入）、`room:reset-screen-token`、`room:update-profile`、`room:toggle-ready`、`room:update-config`、`room:update-entry-policy`、`room:update-password`、`room:switch-game`、`room:toggle-lock`、`room:reset-invite`、`room:kick`、`room:start`、`room:restart`、`room:return-lobby`、`game:action`、`disconnect`
- **服务端 → 客户端（5 个）**：`room:snapshot`、`room:kicked`、`room:closed`、`room:toast`、`game:stream`
- **异步 AI 钩子与定时调度（`src/app.ts`）**：`handleLaunchGame` 校验出题期间的席位和配置版本，`handleTruthOrDareAsyncAction` 按当前轮次和已完成圈数计算出题档位，所有非经典模式下 `pick-choice` 和 `reroll-prompt` 必须携带 `version`，换题前及异步回写时调用 `canRerollTruth`。`guess` 和 `proxy` 共用选择题，`oral` 和 `bluff` 使用开放题，补刀追问与真假揭晓由游戏包处理，不向 AI 发送口述内容。`syncRoomTimer` 调度回合，`triggerOnuwAiRecap` 生成一夜狼战报
- **战报存取**：`persistRoomMatchRecord` 固定结算快照，`saveMatch` 按对局编号写入并对失败记录做有限重试。`src/db/gameRecordRepo.ts` 的 `mapRecordSummary` 和 `mapRecordResult` 从席位还原可确认的最新昵称

## SQLite 表清单（`src/db/database.ts`）

| 表名 | 索引 | 对应 Repo / Seed / 服务 |
| ---- | ---- | ---------------------- |
| `users` | `idx_users_role_status`、`idx_users_display_name` | `src/db/userRepo.ts`（用户账号、`scrypt` 口令哈希、角色状态与 `token_version`） |
| `party_sessions` | `idx_party_sessions_owner_started`、`idx_party_sessions_room` | `src/db/partySessionRepo.ts`（聚会模式场次元数据、起止时间与状态） |
| `game_records` | `idx_game_records_owner_ended`、`idx_game_records_game_ended`、`idx_game_records_ended`、`idx_game_records_party_session`、`idx_game_records_match_id` | `src/db/gameRecordRepo.ts`（每局游戏汇总结果、聚会场次归属与 `match_id` 幂等去重） |
| `game_record_players` | `idx_grp_record`、`idx_grp_user_record` | `src/db/gameRecordRepo.ts`（对局参与玩家席位、身份、胜负与得分明细） |
| `share_links` | `idx_share_links_creator`、`idx_share_links_expires` | `src/db/shareLinkRepo.ts`（免登录战报分享短链、聚会场次细粒度公开范围与到期时间） |
| `word_pairs` | `idx_word_pairs_theme`、`idx_word_pairs_used`、`idx_word_pairs_group_key` | `src/db/wordPairRepo.ts` / `src/db/seedUndercoverWords.ts`（支持多词组随机抽词与词组/词级防重） |
| `truth_or_dare_prompts` | `idx_tod_lookup`、`idx_tod_lookup_used`、`idx_tod_choice_used` | `src/db/truthOrDareRepo.ts` / `src/db/seedTruthOrDare.ts` |
| `taboo_cards` | `idx_taboo_cards_lookup`、`idx_taboo_cards_lookup_used`、`idx_taboo_cards_used` | `src/db/tabooCardRepo.ts` / `src/db/seedTabooCards.ts` |
| `fake_artist_words` | `idx_fake_artist_words_category`、`idx_fake_artist_words_used` | `src/db/fakeArtistWordRepo.ts` / `src/db/seedFakeArtistWords.ts` |
| `revoked_admin_tokens` | `idx_revoked_admin_tokens_exp` | `src/auth/adminAuth.ts`（持久化已登出吊销的令牌哈希与过期时间） |
| `site_settings` | 主键 `key` | `src/db/siteSettingsRepo.ts`、`src/db/aiConfigRepo.ts`（持久化隐藏站点、AI 策略等系统级配置） |
| `ai_channels` | 主键 `id` | `src/db/aiConfigRepo.ts`（自定义 AI 渠道名称、接口地址、明文 API Key 与启停状态） |
| `ai_models` | `idx_ai_models_channel`、`idx_ai_models_priority` | `src/db/aiConfigRepo.ts`（自定义 AI 模型、排序权重、超时与 JSON 推理参数 `extra_params`） |

## 常见开发任务

| 任务 | 涉及文件 |
| ---- | -------- |
| 新增游戏服务端接入 | `packages/games/src/` 注册 → 如需题库/AI 改 `src/db/` 与 `src/ai/aiService.ts` → 如需开局或异步动作改 `src/app.ts` → 补充 `src/__tests__/*.test.ts` 与 `package.json` |
| 扩充内置题库 | `src/db/seed*.ts` → 如涉及新字段同步 `src/db/database.ts` 与对应 `*Repo.ts` |
| 变更 Socket/HTTP 契约 | `packages/shared/src/socket-events.ts` / `room-types.ts`（先 `build`）→ `src/app.ts` / `src/rooms/RoomManager.ts` → `src/__tests__/room-flow.test.ts` |
| 新增集成测试 | 新建 `src/__tests__/<name>.test.ts` → 注册到 [package.json](package.json) `scripts.test` |
