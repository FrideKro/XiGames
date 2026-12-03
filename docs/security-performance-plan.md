# XiGames 安全与性能分阶段修复方案

本文档汇总安全与性能专项审查的全部整改项，拆分为 6 个可独立验证、按序提交的实施阶段。当前 **阶段 1–3 已完成并提交至 `main`**，**阶段 4–6 留待后续新会话按本文档继续实施**。

---

## 1. 全局约束与工程前提

- **协议兼容**：不修改 `packages/shared` 公共类型契约与既有 Socket.IO 事件名，不删减现有游戏玩法
- **零新增依赖**：全方案仅使用 Node.js 24 内置模块（`node:net`、`node:zlib`、`node:sqlite` 等）与现有依赖（`zod`、React 19 等）
- **跨包构建顺序**：改动 `packages/games` 后须先执行 `pnpm --filter @xigames/games build`，再对 `apps/*` 进行 `typecheck` 或集成测试
- **ESM 规范**：`packages/games` 与 `apps/server` 使用 `NodeNext`，相对导入必须带 `.js` 后缀，纯类型使用 `import type`
- **WSL 工具链注意**：若终端环境同时存在 Windows `corepack` 路径，执行命令请显式使用 `/home/fride/.local/bin/pnpm`
- **已授权扩展范围**：允许向后兼容地新增 SQLite 索引与 `revoked_admin_tokens` 表，允许优化 `Dockerfile` 与 `docker-compose.yml`

---

## 2. 总体进度总览

| 阶段 | 主题 | 目标子包 / 文件 | 状态 | 提交 Hash |
| :--- | :--- | :--- | :--- | :--- |
| **阶段 1** | 游戏领域插件安全加固 | `@xigames/games` | 已完成 | `20574f0` |
| **阶段 2** | SQLite 索引优化与鉴权持久化 | `@xigames/server`（`db/`、`auth/`） | 已完成 | `1431359` |
| **阶段 3** | 房间状态机、AI 边界、Socket 校验与 HTTP 压缩缓存 | `@xigames/server`（`rooms/`、`ai/`、`app.ts`、`index.ts`） | 已完成 | `270ca1d` |
| **阶段 4** | 前端路由/视图懒加载、防重连与流式渲染隔离 | `@xigames/web` | 待实施 | — |
| **阶段 5** | 容器最小权限加固与运维文档同步 | `Dockerfile`、`docker-compose.yml`、`docs/`、`CONTEXT.md` | 待实施 | — |
| **阶段 6** | 新增安全回归测试与全量构建验收 | `apps/server/src/__tests__/security-hardening.test.ts` | 待实施 | — |

---

## 3. 已完成阶段明细（阶段 1–3）

### 阶段 1：游戏领域插件安全加固（`20574f0`）
- [packages/games/src/undercover/index.ts](file:///home/fride/projects/XiGames/packages/games/src/undercover/index.ts)：在 `submit-blank-guess` 中对 `guess.trim()` 增加 `.slice(0, 32)` 截断，防止超大字符串写入对局历史并全房广播
- [packages/games/src/truth-or-dare/index.ts](file:///home/fride/projects/XiGames/packages/games/src/truth-or-dare/index.ts)：在 `set-prompt` 中补充 `!state.selectedPlayerId` 防御检查，并按 `isReroll` 严格校验 `prompt` / `choosing` 阶段，避免与异步取消产生状态回拉
- 已完成 `@xigames/games` 构建产出更新

### 阶段 2：SQLite 索引优化与鉴权持久化（`1431359`）
- [apps/server/src/db/database.ts](file:///home/fride/projects/XiGames/apps/server/src/db/database.ts)：非 `:memory:` 模式启用 `PRAGMA synchronous = NORMAL;`；新增 `revoked_admin_tokens` 表（含 `expires_at` 索引）及 4 张题库表的 `used_count` 复合索引（`idx_word_pairs_used`、`idx_turtle_soups_genre_used`、`idx_turtle_soups_used`、`idx_bluff_questions_type_used`、`idx_bluff_questions_used`、`idx_tod_lookup_used`、`idx_tod_choice_used`）
- [wordPairRepo.ts](file:///home/fride/projects/XiGames/apps/server/src/db/wordPairRepo.ts)、[turtleSoupRepo.ts](file:///home/fride/projects/XiGames/apps/server/src/db/turtleSoupRepo.ts)、[bluffQuestionRepo.ts](file:///home/fride/projects/XiGames/apps/server/src/db/bluffQuestionRepo.ts)、[truthOrDareRepo.ts](file:///home/fride/projects/XiGames/apps/server/src/db/truthOrDareRepo.ts)：
  - 构造器预编译全部常用 `StatementSync`
  - 移除全表 `ORDER BY RANDOM()`，改为索引 `LIMIT` 候选窗口（`Math.min(300, Math.max(48, excludeSize + 32))`）+ JS 最小 `used_count` 同档随机挑选
  - AI 生成入库增加每表 `MAX_AI_ROWS = 2000` 自动清理；瞎掰王批量更新使用 `BEGIN IMMEDIATE / COMMIT` 事务
- [apps/server/src/auth/adminAuth.ts](file:///home/fride/projects/XiGames/apps/server/src/auth/adminAuth.ts)：
  - `parseCookieHeader` 改用 `Object.create(null)` 防原型污染
  - 支持可选 `AppDatabase` 将已登出令牌持久化到 `revoked_admin_tokens`
  - 新增账号级全局登录限流（15 分钟 40 次失败锁定 5 分钟）；`pruneAttempts` 优先淘汰未锁定记录，避免新 IP 刷满表提前解封锁定 IP

### 阶段 3：服务端状态机、AI 边界、Socket 校验与 HTTP 压缩缓存（`270ca1d`）
- [apps/server/src/rooms/RoomManager.ts](file:///home/fride/projects/XiGames/apps/server/src/rooms/RoomManager.ts)：
  - 新增 `sessionEpoch`（开局/切游戏/回大厅/删房自增）用于拦截过期异步 AI 回调
  - 导出 `addToBoundedSet` 将 4 个已用去重 `Set` 上限约束为 500 条
  - 新增 `ROOM_HARD_TTL_MS = 24h` 房间硬过期清理，并通过 `onRoomDeleted(roomId, socketIds)` 联动清理连接
  - `joinRoom` 对入参类型做防御校验并返回 `detachedRoom`，支持切房时正确退出旧房
  - `startGame` / `restartGame` / `applyInternalGameAction` 支持 `expectedEpoch` 校验；`buildSnapshotForPlayer` 根据 `isAdminSessionValid` 裁剪 `isSelfAdmin` 与 `inviteCode`
- [apps/server/src/ai/aiService.ts](file:///home/fride/projects/XiGames/apps/server/src/ai/aiService.ts)：
  - 修复 `consumeAiQuota` 先同时检查房间桶与全局桶后再扣减配额
  - 非流式响应体上限 256 KB；SSE 流总字节上限 128 KB、单行缓冲上限 32 KB，并在 `finally` 中 `reader.cancel()`
  - 卧底出词 `theme` 做 `sanitizePromptInput(theme, 30)` 清洗
  - 海龟汤流式 `onDelta` 对 `REPLY:` 文本限制 `.slice(0, 80)` 并按 60ms 节流
  - 真心话大冒险彻底移除 Prompt 中的 `targetPlayerName`，避免昵称注入（同时保留 `allowPersist?: boolean` 能力，在无不可信输入前提下保持正常题库沉淀以兼容既有对局流程）
- [apps/server/src/app.ts](file:///home/fride/projects/XiGames/apps/server/src/app.ts) 与 [apps/server/src/index.ts](file:///home/fride/projects/XiGames/apps/server/src/index.ts)：
  - `AdminAuthService(env, database)` 接入持久化令牌吊销；登出时即时刷新在连管理员房间快照
  - 使用 `node:net`（`BlockList` + `isIP`）预编译 `createTrustedProxyMatcher`，统一 HTTP 与 Socket.IO 对 `loopback`/`linklocal`/`uniquelocal`/CIDR/精确 IP 的解析
  - 生产环境非 `http://` 下发 `Strict-Transport-Security`；创建房间接口对 `req.headers.host` 做正则校验
  - `@fastify/static` 对 `/assets/` 设置 1 年 `immutable` 缓存、对 `index.html` 与 `manifest.webmanifest` 设置 `no-cache`；`onSend` 零依赖启用 Brotli/Gzip 响应压缩（兼容 `Vary` 头与 `Readable` 流）
  - 全部 Socket.IO 事件接入 Zod 载荷校验、`toSafeAck` 防重入与 `runSafeSocketHandler` 异常兜底；`room:join` 处理 `detachedRoom` 离开旧房；3 个异步 AI 钩子全程校验 `sessionEpoch` 并补齐 `catch` 错误回包
  - `index.ts` 生产未显式配置 `TRUST_PROXY` 时输出提醒日志，停机钩子增加幂等锁与 5 秒强制退出保底
- **验证情况**：阶段 3 提交前已通过 `/home/fride/.local/bin/pnpm typecheck`（4 个子包全过）与 `/home/fride/.local/bin/pnpm test`（7 个测试套件 22/22 全部通过）

---

## 4. 待实施阶段细化方案（阶段 4–6）

### 阶段 4：前端性能与弱网健壮性（`@xigames/web`）

> 建议拆为 4 个子任务顺序修改，完成后单独提交一次 `perf(web): ...`

#### 4.1 弱网请求健壮性（`socket.ts` & `api.ts`）
- **目标文件**：
  - [apps/web/src/lib/socket.ts](file:///home/fride/projects/XiGames/apps/web/src/lib/socket.ts)
  - [apps/web/src/lib/api.ts](file:///home/fride/projects/XiGames/apps/web/src/lib/api.ts)
- **具体改法**：
  1. `emitAck` 增加可选参数 `timeoutMs = 20_000` 与 `settled` 防重入标志；超时后 `reject(new Error('请求超时，请检查网络后重试'))`，收到响应时 `clearTimeout(timer)`
  2. `requestJson` 中用 `try { data = await res.json(); } catch { ... }` 包裹 JSON 解析；当反代返回 502/503 HTML 报错页导致非 JSON 响应时，抛出可读错误 `new Error(\`请求失败 (${res.status})\`)` 而非 `SyntaxError`

#### 4.2 路由级代码分割（`App.tsx`）
- **目标文件**：[apps/web/src/App.tsx](file:///home/fride/projects/XiGames/apps/web/src/App.tsx)
- **具体改法**：
  1. 保留 `HomePage` 同步加载，使用 `React.lazy` 动态导入 `AdminLayout`、`AdminIndexRedirect`、`AdminRoomsPage`、`CreateGameSelectPage`、`CreateRoomConfigPage`、`JoinPage`、`RoomPage`
  2. 用 `<Suspense fallback={...}>` 包裹 `<Routes>`，提供与主题变量一致的居中加载占位提示

#### 4.3 修复入房双重连接 & 游戏视图/二维码懒加载（`RoomPage.tsx`）
- **目标文件**：[apps/web/src/pages/RoomPage.tsx](file:///home/fride/projects/XiGames/apps/web/src/pages/RoomPage.tsx)
- **具体改法**：
  1. **消除双重 Socket 握手**：
     - 定义 `initialInviteRef = useRef(inviteFromUrl)`、`initialShowQrRef = useRef(showQrInitial)`、`setSearchParamsRef = useRef(setSearchParams)`（每次渲染同步更新 `setSearchParamsRef.current = setSearchParams`）
     - `performJoin` 改为读取 `initialInviteRef.current`；加入成功并清理 URL 参数后，将 `initialInviteRef.current = undefined` 与 `initialShowQrRef.current = false` 置空
     - 将 Socket 生命周期 `useEffect` 依赖数组精简为 `[roomId, showToast]`，彻底避免 `setSearchParams({}, { replace: true })` 触发销毁重建
  2. **懒加载游戏视图与二维码弹窗**：
     - 使用 `lazy(() => import('../games/...'))` 懒加载 6 款游戏视图（`UndercoverView`、`TurtleSoupView`、`BluffView`、`NumberBombView`、`TruthOrDareView`、`PartyToolboxView`）以及 `QrInviteModal`
     - 对游戏主视图区域包裹 `<Suspense>`
     - 将 `QrInviteModal` 渲染条件收紧为 `{isAdmin && snapshot.inviteCode && qrOpen && (<Suspense fallback={null}><QrInviteModal ... /></Suspense>)}`，确保普通玩家和未点击「拉人」按钮的管理员首屏不下载 `qrcode` 分包

#### 4.4 隔离流式输出状态，消除 `RoomPage` 整页高频重渲染（`RoomPage.tsx` & `TurtleSoupView.tsx`）
- **目标文件**：
  - [apps/web/src/pages/RoomPage.tsx](file:///home/fride/projects/XiGames/apps/web/src/pages/RoomPage.tsx)
  - [apps/web/src/games/TurtleSoupView.tsx](file:///home/fride/projects/XiGames/apps/web/src/games/TurtleSoupView.tsx)
- **具体改法**：
  1. 在 `RoomPage.tsx` 中移除 `const [streamState, setStreamState] = useState<ActiveStreamState | null>(null)`，改为：
     - `streamListenersRef = useRef(new Set<(next: ActiveStreamState | null) => void>())`
     - `latestStreamRef = useRef<ActiveStreamState | null>(null)`
     - 稳定的 `subscribeStream = useCallback((listener) => { ... }, [])`，注册时同步推送当前 `latestStreamRef.current`
     - `socket.on('game:stream', ...)` 仅更新 `latestStreamRef.current` 并遍历通知 `streamListenersRef.current`，不再调用 `RoomPage` 自身 `setState`
     - `RoomPage` 向 `TurtleSoupView` 传入 `subscribeStream={subscribeStream}`（可同时保留 `streamState?: ActiveStreamState | null` 可选兼容）
  2. 在 `TurtleSoupView.tsx` 中抽离独立的 `<TurtleSoupStreamBanner subscribeStream={subscribeStream} />` 子组件，仅该局部卡片随 `game:stream` 事件更新渲染，彻底隔离 60Hz 流式文本推送对房间页其余 UI 的重渲染开销
- **阶段 4 验收标准**：
  - `/home/fride/.local/bin/pnpm --filter @xigames/web typecheck` 与 `pnpm --filter @xigames/web build` 通过
  - 检查 `apps/web/dist/assets/` 已拆分出独立的路由、`*View` 与 `QrInviteModal`/`qrcode` chunk，首屏主包显著减小

---

### 阶段 5：容器最小权限加固与运维文档同步

> 完成后单独提交一次 `chore(docker): ...` 或拆分为容器提交 + 文档提交

#### 5.1 容器镜像与运行时权限收敛
- **目标文件**：
  - [Dockerfile](file:///home/fride/projects/XiGames/Dockerfile)
  - [docker-compose.yml](file:///home/fride/projects/XiGames/docker-compose.yml)
- **具体改法**：
  1. `Dockerfile` `runner` 阶段：
     - 将 `RUN pnpm install --prod --frozen-lockfile` 替换为 `RUN pnpm install --prod --frozen-lockfile --filter @xigames/server...`（保留 `COPY apps/web/package.json` 以保证 lockfile 完整性，但仅安装服务端及其 `@xigames/shared`、`@xigames/games` 依赖，剔除 React/Motion/QRCode 等前端生产依赖）
     - 将 `RUN mkdir -p /app/data && chown -R node:node /app` 改为 `RUN mkdir -p /app/data && chown -R node:node /app/data`，使代码与静态产物目录对运行用户保持只读
  2. `docker-compose.yml`：
     - 新增 `security_opt: ["no-new-privileges:true"]`
     - 新增 `cap_drop: ["ALL"]`
     - 新增 `pids_limit: 256`、`mem_limit: 512m`

#### 5.2 模块导航与部署文档同步
- **目标文件**：
  - [apps/server/CONTEXT.md](file:///home/fride/projects/XiGames/apps/server/CONTEXT.md)
  - [docs/deployment.md](file:///home/fride/projects/XiGames/docs/deployment.md)
- **具体改法**：
  1. `apps/server/CONTEXT.md`：在 SQLite 表清单中补充 `revoked_admin_tokens` 表及各题库 `used_count` 复合索引说明，同步 `RoomManager` / `app.ts` 中的压缩缓存与 `sessionEpoch` 机制说明
  2. `docs/deployment.md`：在 `TRUST_PROXY` 表格与安全说明中明确提示「无反向代理直连公网时必须显式设置 `TRUST_PROXY=false`」，并补充容器非特权只读代码目录与 `cap_drop: ALL` 运行说明
- **阶段 5 验收标准**：
  - 若本机有 Docker 守护进程，执行 `docker compose config` 校验编排语法无误；若测试 `docker build`，验证 `runner` 镜像内不存在 `react` / `motion` 等前端包且 `/app/apps/server/dist` 归属 `root`、`/app/data` 归属 `node`

---

### 阶段 6：安全与性能专项回归测试与全量验收

> 在阶段 4–5 完成后实施，单独提交 `test(server): ...`

#### 6.1 扩充 `apps/server/src/__tests__/security-hardening.test.ts`
在 [apps/server/src/__tests__/security-hardening.test.ts](file:///home/fride/projects/XiGames/apps/server/src/__tests__/security-hardening.test.ts) 中新增以下 8 项回归用例：
1. **畸形 Socket 载荷防崩溃**：向 `room:join` 传 `{ inviteCode: 123 }`、向 `room:update-profile` 传 `{ name: 123 }`、向 `game:action` 传 `{ type: 999 }` 及 `null`，均返回结构化 `{ ok: false, code: 'INVALID_PAYLOAD' }` 且进程与后续正常请求保持健康
2. **管理员登出后 `truth-or-dare` 隔离与快照不泄漏新码**：管理员登出后，旧 Socket 调用 `pick-choice` / `reroll-prompt` 被 `FORBIDDEN` 拦截；另一已登录管理员重置邀请码后，旧已吊销 Socket 收到的 `room:snapshot` 不包含 `inviteCode` 且 `isSelfAdmin === false`
3. **SQLite 吊销令牌跨实例持久化**：共享同一临时 SQLite 文件路径先后实例化两个 `AdminAuthService`，第一个实例吊销的令牌在第二个实例中仍判定无效
4. **Socket 跨房切换退出旧房**：同一 Socket 先加入房间 A 再加入房间 B 后，在房间 A 触发 `room:toast` / `game:stream`，该 Socket 不再收到房间 A 事件且房间 A 快照显示该玩家离线
5. **`TRUST_PROXY` CIDR / `loopback` 解析一致**：配置 `TRUST_PROXY: '127.0.0.0/8'`（或 `'loopback'`）时，HTTP 与 Socket.IO 均按 `X-Forwarded-For` 中的真实客户端 IP 计数与限流
6. **异步 AI TOCTOU 竞态与流式截断**：海龟汤提问期间流式注入超过 150 字文本时，`game:stream` 的 `delta` 仅广播 `<= 80` 字；在异步裁判未返回前切游戏/重开，旧 AI 回调被丢弃（返回 `STALE_ACTION`）且不污染新局状态
7. **卧底白板猜词超长截断**：白板提交 200 字猜词后，写入对局 `history` 的 `guess` 长度 `<= 32`
8. **响应压缩与静态缓存头**：携带 `Accept-Encoding: gzip` 请求可压缩大 JSON 或静态资源时正确返回 `Content-Encoding: gzip` 与 `Vary`；`WEB_DIST_DIR` 存在时 `/assets/*.js` 携带 `max-age=31536000, immutable`、`index.html` 携带 `no-cache`

#### 6.2 全量终验收清单
在仓库根目录使用 `/home/fride/.local/bin/pnpm` 执行：
```bash
/home/fride/.local/bin/pnpm typecheck
/home/fride/.local/bin/pnpm test
/home/fride/.local/bin/pnpm build
ls -lh apps/web/dist/assets
```
全部通过且零工作区残留即宣告本次安全与性能全量修复闭环完成。

---

## 5. 新会话继续执行提示词模板

后续在新的会话中继续时，可直接发送以下指令：

> 请阅读 [docs/security-performance-plan.md](docs/security-performance-plan.md)，阶段 1–3 已提交到 `main`，请严格按照文档中的阶段 4、阶段 5、阶段 6 细化方案逐阶段实施、验收并按阶段提交。注意运行 pnpm 时使用 `/home/fride/.local/bin/pnpm`。
