# @xigames/server — 模块导航

> 按需读取，用于快速定位服务端路由、状态机、AI 编排与数据仓储文件

## 架构与目录结构

入口 `src/index.ts` 启动 `createApp()`（`src/app.ts`），串联配置加载、SQLite 建表与初始化种子、鉴权服务、房间管理器与 Socket.IO 事件分发：

```text
apps/server/src/
├── index.ts          # 进程入口与 SIGINT/SIGTERM 优雅停机
├── app.ts            # Fastify HTTP、Socket.IO 绑定、AI 异步流式调度、静态托管
├── config/env.ts     # 环境变量 Zod 校验与开发态口令回退
├── auth/adminAuth.ts # HMAC-SHA256 Cookie 签发校验与 IP 失败锁定
├── rooms/RoomManager.ts # 内存房间、玩家座位/重连、游戏插件驱动与视角裁剪
├── ai/aiService.ts   # OpenAI 兼容 HTTP/SSE 裁判、去重入库与限流降级
├── db/               # node:sqlite 建表、4 个 Repo 与 4 个 Seed
├── utils/id.ts       # 10 位高熵邀请码、roomId/playerId/reconnectToken 生成
└── __tests__/        # node:test + socket.io-client 端到端集成测试
```

## 核心模块导航

| 模块 | 路径 | 职责与说明 |
| ---- | ---- | ---------- |
| 应用装配 | [src/app.ts](src/app.ts) | `createApp()`、HTTP/Socket 注册（Zod 载荷校验与统一 `TRUST_PROXY` 匹配）、异步 AI 协调、零依赖 Brotli/Gzip 压缩、`WEB_DIST_DIR` 缓存托管 |
| 房间状态机 | [src/rooms/RoomManager.ts](src/rooms/RoomManager.ts) | 房间生命周期（`ROOM_HARD_TTL_MS = 24h` 硬过期）、`sessionEpoch` 防异步 AI 竞态、有界去重 `Set`（上限 500）、`buildSnapshotForPlayer` |
| 鉴权服务 | [src/auth/adminAuth.ts](src/auth/adminAuth.ts) | `xigames_admin` Cookie（7 天 TTL、SQLite 持久化登出吊销 `revoked_admin_tokens`）、IP（15 分钟 10 次）与全局（15 分钟 40 次）失败锁定 5 分钟 |
| 环境配置 | [src/config/env.ts](src/config/env.ts) | `loadServerEnv()`，含 `TRUST_PROXY` 解析与生产口令护栏，支持测试期 `envOverrides` |
| AI 编排 | [src/ai/aiService.ts](src/ai/aiService.ts) | 卧底出词、海龟汤出题/流式裁判/猜底评分、瞎掰王/真心话出题 |
| 标识工具 | [src/utils/id.ts](src/utils/id.ts) | `generateInviteCode(10)`（剔除 `0/O/1/I/l`）与高熵重连令牌 |
| 数据库基座 | [src/db/database.ts](src/db/database.ts) | `AppDatabase`，WAL 模式建表迁移 |
| 数据仓储与种子 | `src/db/*Repo.ts`、`src/db/seed*.ts` | 分别对应 `wordPairRepo`、`turtleSoupRepo`、`bluffQuestionRepo`、`truthOrDareRepo`、`siteSettingsRepo` |
| 集成测试 | `src/__tests__/*.test.ts` | `room-flow`、`undercover-flow`、`turtle-soup-flow`、`bluff-flow`、`warmup-tools-flow`、`ai-service`、`security-hardening`、`site-settings` |

## HTTP 路由速查（`src/app.ts`）

| 路由 | 鉴权 | 用途 |
| ---- | ---- | ---- |
| `GET /api/health` | 公开 | 健康检查（Docker `HEALTHCHECK` 使用） |
| `GET /api/games` | 公开 | 返回 `GAME_LIST` 与每款游戏配置 Schema |
| `GET /api/invite/:code` | 公开 | 校验 10 位邀请码状态（锁房/满员/房间标题） |
| `GET /api/admin/me` | 读取 Cookie | 检查当前管理员登录态与默认密码提醒标志 |
| `POST /api/admin/login` | 公开（IP 限流） | 校验账号口令并签发 `HttpOnly` Cookie |
| `POST /api/admin/logout` | 公开 | 清除 `xigames_admin` Cookie |
| `GET /api/admin/rooms` | 需管理员 Cookie | 列出管理员名下活跃房间摘要 |
| `GET /api/admin/stats` | 需管理员 Cookie | 统计题库总量、内置/AI 占比与使用热度 |
| `GET /api/admin/settings` | 需管理员 Cookie | 读取站点级设置（含 `hideSite` 开关） |
| `PATCH /api/admin/settings` | 需管理员 Cookie | 更新站点级设置（实时切换隐藏站点模式） |
| `POST /api/admin/rooms` | 需管理员 Cookie | 创建房间并分配初始游戏与邀请码 |
| `DELETE /api/admin/rooms/:roomId` | 需管理员 Cookie | 解散房间并广播 `room:closed` |

## Socket.IO 事件与异步 AI 钩子

- **客户端 → 服务端（12 个 + 断连）**：`room:join`、`room:update-profile`、`room:toggle-ready`、`room:update-config`、`room:switch-game`、`room:toggle-lock`、`room:reset-invite`、`room:kick`、`room:start`、`room:restart`、`room:return-lobby`、`game:action`、`disconnect`
- **服务端 → 客户端（5 个）**：`room:snapshot`、`room:kicked`、`room:closed`、`room:toast`、`game:stream`
- **异步 AI 钩子（`src/app.ts`）**：`handleLaunchGame`（开局出题）、`handleTurtleSoupAsyncAction`（`ask-question` / `submit-guess` 流式裁判）、`handleTruthOrDareAsyncAction`（`pick-choice` / `reroll-prompt` 出题）

## SQLite 表清单（`src/db/database.ts`）

| 表名 | 索引 | 对应 Repo / Seed / 服务 |
| ---- | ---- | ---------------------- |
| `word_pairs` | `idx_word_pairs_theme`、`idx_word_pairs_used` | `src/db/wordPairRepo.ts` / `src/db/seedUndercoverWords.ts` |
| `turtle_soups` | `idx_turtle_soups_genre`、`idx_turtle_soups_genre_used`、`idx_turtle_soups_used` | `src/db/turtleSoupRepo.ts` / `src/db/seedTurtleSoups.ts` |
| `bluff_questions` | `idx_bluff_questions_type`、`idx_bluff_questions_type_used`、`idx_bluff_questions_used` | `src/db/bluffQuestionRepo.ts` / `src/db/seedBluffQuestions.ts` |
| `truth_or_dare_prompts` | `idx_tod_lookup`、`idx_tod_lookup_used`、`idx_tod_choice_used` | `src/db/truthOrDareRepo.ts` / `src/db/seedTruthOrDare.ts` |
| `revoked_admin_tokens` | `idx_revoked_admin_tokens_exp` | `src/auth/adminAuth.ts`（持久化已登出吊销的管理员令牌哈希与过期时间） |
| `site_settings` | 主键 `key` | `src/db/siteSettingsRepo.ts`（持久化隐藏站点等站点级配置） |

## 常见开发任务

| 任务 | 涉及文件 |
| ---- | -------- |
| 新增游戏服务端接入 | `packages/games/src/` 注册 → 如需题库/AI 改 `src/db/` 与 `src/ai/aiService.ts` → 如需开局或异步动作改 `src/app.ts` → 补充 `src/__tests__/*.test.ts` 与 `package.json` |
| 扩充内置题库 | `src/db/seed*.ts` → 如涉及新字段同步 `src/db/database.ts` 与对应 `*Repo.ts` |
| 变更 Socket/HTTP 契约 | `packages/shared/src/socket-events.ts` / `room-types.ts`（先 `build`）→ `src/app.ts` / `src/rooms/RoomManager.ts` → `src/__tests__/room-flow.test.ts` |
| 新增集成测试 | 新建 `src/__tests__/<name>.test.ts` → 注册到 [package.json](package.json) `scripts.test` |
