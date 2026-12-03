# @xigames/web

React 19 + React Router 7 + Vite 6 + Tailwind CSS v4 + Zustand 移动优先前端 SPA，继承根目录规范

## 架构

- **路由与视图**：入口 [src/App.tsx](src/App.tsx) 划分为公开引导页 `/`、房控嵌套路由 `/admin/*`（`AdminLayout`）、邀请入房 `/j/:code` 与对局大厅 `/room/:roomId`（`RoomPage` 管理 Socket 生命周期并按 `gameId` 分发 6 款游戏视图）
- **通信与代理**：HTTP 统一封装于 `src/lib/api.ts`（`credentials: 'include'`），实时通信走 `src/lib/socket.ts`（`createRoomSocket` + `emitAck`）；开发态经 `vite.config.ts` 将 `/api` 与 `/socket.io` 代理至 `127.0.0.1:3000`，生产态打包到 `apps/web/dist` 由服务端托管
- **状态与本地缓存**：房间快照由页面订阅权威推送，主题状态由 `src/stores/themeStore.ts` 管理，本地昵称/头像/`reconnectToken`/最近游玩统一通过 `src/lib/storage.ts` 读写

## 检查（修改后必须执行）

若同时修改了 `packages/shared` 或 `packages/games`，先在根目录执行对应包的 `build`

```bash
# 仓库根目录执行
pnpm --filter @xigames/web typecheck
pnpm --filter @xigames/web build   # 等价于 tsc --noEmit && vite build
# 或在 apps/web/ 目录下直接执行 pnpm typecheck / pnpm build
```

## UI、主题与交互规范

- **双主题唯一改点**：配色、表面层级与阴影仅在 [src/styles/themes.css](src/styles/themes.css) 维护（`cyber-board` 默认暗色、`warm-tabletop` 浅色）；组件必须使用语义 CSS 变量（`var(--bg-*)`、`var(--text-*)`、`var(--accent-*)`）及 `.cyber-card` / `.cyber-card-glow` / `.cyber-input`，禁止硬编码单主题死色值破坏换肤
- **移动优先与安全区**：复用 [src/styles/index.css](src/styles/index.css) 的 `.safe-x` / `.safe-pt` / `.safe-pb` / `.safe-pb-lg` 与自定义断点 `xs`（`24rem`）/ `fold`（`42rem`）/ `short-landscape`；保留 `<640px` 下 `.cyber-input { font-size: 16px }` 防止 iOS 自动缩放
- **中文排版与字重字号**：禁止使用小于 `12px` 的小号字体（如 `text-[10px]`/`text-[11px]`、SVG `fontSize < 12`）及任何加粗字重（`font-medium`、`font-semibold`、`font-bold`、`font-extrabold`、`font-black`、`fontWeight="700"`），以免影响中文渲染清晰度与视觉一致性；最小允许中文字号为 `12px`（最低使用 `text-xs`，正文推荐 `text-sm`），标题与强调改用字号层级（`text-base` / `text-lg`）或语义色区分，全局字重已在 [src/styles/index.css](src/styles/index.css) 锁定为 `400`（含 `b`、`strong`）
- **组件复用与防窥**：底牌、词卡、秘密身份展示必须复用 `src/components/SecretCard.tsx`（默认加密遮罩、长按查看）；动态参数表单复用 `DynamicConfigForm`，选游戏复用 `GamePicker`，邀请二维码复用 `QrInviteModal`
- **面向用户文案**：面向玩家与用户的界面及按钮文案禁止出现生硬的「管理员」字样，登录表单不预填默认账号或密码，界面短文案去除非必要末尾标点
- **产物分包**：`vite.config.ts` 通过 `manualChunks` 拆分 `vendor-react`、`vendor-ui`、`vendor-net`，引入重型三方依赖时核对构建分包体积

## 禁止

- 在首页 `/`（`src/pages/HomePage.tsx`）展示公开房间列表、邀请码或在线人数（违背零公开大厅安全原则）
- 绕过 `src/lib/storage.ts` 散写裸 `localStorage` 键名，或在前端代码内写死后端口令、Session Secret 或 AI Key
- 跳过 `typecheck` 或用 `any` 掩盖 `noUncheckedIndexedAccess` / `verbatimModuleSyntax` 报错

## 文档同步

| 变更 | 同步目标 |
| ---- | -------- |
| 新增游戏视图、公共组件、页面路由或存储键 | [CONTEXT.md](CONTEXT.md) |
| 新增或变更主题 ID | `packages/shared/src/themes.ts`、[src/styles/themes.css](src/styles/themes.css)、[docs/architecture.md](../../docs/architecture.md) |

模块导航 → [CONTEXT.md](CONTEXT.md)
