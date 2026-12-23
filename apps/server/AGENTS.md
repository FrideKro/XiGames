# @xigames/server

Fastify 5 + Socket.IO 4 + Node 24 原生 `node:sqlite` 权威游戏服务端，继承根目录规范

## 架构与核心不变式

- **分层入口**：`src/app.ts`（HTTP 路由、Socket 分发、AI 异步协调与 `apps/web/dist` 生产静态托管）→ `src/rooms/RoomManager.ts`（内存房间状态机）→ `src/auth/adminAuth.ts`（HMAC-SHA256 Cookie 鉴权与 IP 限流）→ `src/ai/aiService.ts`（OpenAI 兼容 HTTP/SSE + 限流降级）→ `src/db/`（WAL SQLite + Repo + Seed）
- **权威状态裁剪（安全红线）**：完整游戏状态仅存服务端内存；推送快照必须经 `broadcastRoomSnapshots` → `roomManager.buildSnapshotForPlayer(room, player.id)` → `mod.projectState(state, playerId)` 逐人裁剪，严禁广播未裁剪的完整 `gameState`
- **鉴权与锁房兼容**：建房与房控 HTTP 接口必须走 `auth.verifyRequest(req)`；房控 Socket 事件必须经 `app.ts` 的 `hasValidHostSession()` 校验房主登录态，并在 `RoomManager` 内通过 `requireAdmin` 二次校验；玩家凭 `reconnectToken` 即使在锁房状态下也必须能恢复原座位
- **零公开大厅**：禁止新增暴露房间列表或在线人数的公开接口

## 检查（修改后必须执行）

若同时修改了 `packages/shared` 或 `packages/games`，先在根目录执行对应包的 `build`

```bash
# 仓库根目录执行
pnpm --filter @xigames/server typecheck
pnpm --filter @xigames/server test
pnpm --filter @xigames/server build
# 或在 apps/server/ 目录下直接执行 pnpm typecheck / pnpm test / pnpm build
```

> **防漏跑护栏**：[package.json](package.json) 的 `test` 脚本**显式枚举测试文件**（非通配符）；新增 `src/__tests__/*.test.ts` 时必须同步追加到 `scripts.test`，否则 `pnpm test` 会静默跳过新用例

## 测试规范

- 使用 Node 原生 `node:test` + `tsx --test` + `socket.io-client` 驱动真实 `createApp` 端到端流程
- 测试必须通过 `envOverrides` 注入 `NODE_ENV: 'test'`、`HOST: '127.0.0.1'`、`PORT: '0'`、`DATABASE_PATH: ':memory:'`、`AI_API_KEY: ''`，并用 `createApp({ aiFetcher })` mock 外部请求；严禁直连真实 AI 接口或读写本地磁盘库
- 涉及房间与对局改动必须覆盖视角裁剪防泄密、未鉴权拦截、锁房与断线重连恢复路径

## AI 与数据库保护护栏

- **零原生编译驱动**：SQLite 统一使用 Node 24 内置 `node:sqlite`（`DatabaseSync` + `WAL` + `busy_timeout = 5000`），禁止引入 `better-sqlite3` 等需原生 C++ 编译的包
- **AI 额度与并发锁**：`AI_API_KEY` 仅驻留服务端；禁止移除 `src/app.ts` 中的 `launchingRooms` / `aiBusyRooms` 房间级并发锁，以及 `src/ai/aiService.ts` 的房间滑动窗口限流、请求超时与本地 SQLite 词库自动降级
- **ESM 后缀**：内部相对导入必须带 `.js` 后缀（`NodeNext`）

## 禁止

- 绕过 `projectState` 广播原始状态，或向客户端泄露 `AI_API_KEY` / `adminSessionSecret`
- 削弱 `xigames_admin` Cookie 的 `HttpOnly` / `SameSite` 属性或移除登录失败 IP 限流
- 未经用户确认破坏性修改 `src/db/database.ts` 既有表结构

## 文档同步

| 变更 | 同步目标 |
| ---- | -------- |
| 新增/变更 HTTP 路由、Socket 事件、DB 表或 AI 流程 | [CONTEXT.md](CONTEXT.md)、[docs/architecture.md](../../docs/architecture.md) |
| 变更环境变量或默认值 | [.env.example](../../.env.example)、[docs/deployment.md](../../docs/deployment.md) |

模块导航 → [CONTEXT.md](CONTEXT.md)
