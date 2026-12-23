# XiGames AI 开发规范

子目录 `AGENTS.md` 继承本文件，冲突时以最近的规范为准

## 项目概览

pnpm workspace Monorepo（Node `>=24.22.0`，`.node-version` 为 `24.22.2`，`pnpm@12.6.0`，原生 ESM），共 4 个子包；核心链路：`@xigames/web (React SPA) → (HTTP + Socket.IO) → @xigames/server (Fastify 5) → node:sqlite (WAL) / OpenAI 兼容 AI`

| 子包 | 路径 | 技术栈 | 职责 |
| ---- | ---- | ------ | ---- |
| `@xigames/shared` | `packages/shared/` | TypeScript + Zod | 共享游戏、房间类型与 Socket 事件契约（零运行时业务） |
| `@xigames/games` | `packages/games/` | TypeScript + Zod | 内置游戏纯函数插件与 `GAME_REGISTRY`（当前 14 款，以 registry 为准） |
| `@xigames/server` | `apps/server/` | Fastify 5 + Socket.IO 4 + `node:sqlite` | 鉴权、内存房间状态机、AI 编排、词库持久化与生产静态托管 |
| `@xigames/web` | `apps/web/` | React 19 + Router 7 + Vite 6 + Tailwind v4 + Zustand | 移动优先 SPA、暖木桌游视觉、各玩法交互视图与房控台 |

## 目标受众与内容调性

- **场景与受众**：面向成年人好友聚会、饭局与酒局（含熟人老友与已婚伴侣同场），**不需要常规保守或全年龄/企业团建式克制**
- **词库、惩罚与 AI Prompt 口径**：默认采用成年人熟人局调性，全面覆盖「饭局/酒局互损与罚酒起哄」「婚恋/夫妻日常吐槽、私房钱与前任八卦」「成年人荤素搭配与深夜直白两性话题」三类风格（在支持分级的玩法中按档位或主题标签清晰分层）；避免幼稚化惩罚（如喝口水、做深蹲、比心等）或说教式回避，仅保留不违法、不造成人身安全伤害的现实底线

## 工作原则

- 动手前先读目标子项目 `AGENTS.md`，再按需读对应模块导航（`apps/*/CONTEXT.md`）定位文件；保持最小修改范围
- **包管理器**：仅使用 `pnpm`，禁止混用 `npm` 或 `yarn`
- **跨包构建前置（防踩坑）**：`packages/shared` 与 `packages/games` 的 `exports` 均指向各自 `dist` 产物目录，修改任一包后必须先执行对应包 `build`（或根目录 `pnpm build`），否则 `apps/*` 的 `typecheck`、开发服务与测试会继续读取旧产物
- **ESM 与 TypeScript**：全局开启 `strict`、`noUncheckedIndexedAccess`、`verbatimModuleSyntax`；`packages/*` 与 `apps/server` 采用 `NodeNext`（相对导入必须带 `.js` 后缀，纯类型用 `import type`）；`apps/web` 采用 `bundler` 省略扩展名
- **Git 提交**：Conventional Commits 前缀 + 简体中文（`feat:`、`fix:`、`refactor:`、`docs:`、`chore:`）；提交钩子 [scripts/git-hooks/pre-commit](scripts/git-hooks/pre-commit) 会强制运行 `format:check` 与 `lint`

## 常用检查命令（仓库根目录执行）

```bash
pnpm --filter @xigames/shared build   # 改动 packages/shared 后先执行
pnpm --filter @xigames/games build    # 改动 packages/games 后先执行
pnpm format:check                     # Prettier 格式检查（pre-commit 与 CI 门禁）
pnpm lint                             # ESLint 规范检查（pre-commit 与 CI 门禁）
pnpm typecheck                        # 全仓库类型检查（pnpm -r typecheck）
pnpm test                             # 全仓库测试（games + web Vitest、server node:test）
pnpm build                            # 按 shared → games → server → web 顺序全量构建
```

## 本地调试凭据

- 运行配置仅存于本地未入库 `.env`，变量定义见 [.env.example](.env.example)；严禁将真实密钥、密码或 `.env` 内容写入代码、测试或文档
- 关键变量：`ADMIN_USERNAME`、`ADMIN_PASSWORD`、`ADMIN_SESSION_SECRET`、`DATABASE_PATH`、`AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL`、`AI_DISABLE_THINKING`、`PUBLIC_ORIGIN`、`TRUST_PROXY`
- 未配置 `ADMIN_PASSWORD` 时由 `apps/server/src/config/env.ts` 自动回退默认初始密码 `admin@Password`（可在页面个人资料修改）

## 禁止（未经明确要求）

- 改动 SQLite 表结构、`packages/shared` 公共协议结构或 Socket 事件名
- 升级核心依赖、修改 `Dockerfile` / `docker-compose.yaml` / `pnpm-workspace.yaml`
- 改动顶层目录结构、重命名公共包名或破坏向后兼容的路由
- 删除已有游戏玩法、重写稳定模块或引入未使用的依赖

> **开发期例外**：当前处于开发期，若优化方案需突破上述限制，必须先向用户说明改动范围与理由，经明确确认后方可实施，该授权仅对当次任务有效

## 文档同步

| 变更 | 同步目标 |
| ---- | -------- |
| 新增/下线游戏或核心特性 | [README.md](README.md)、[docs/games.md](docs/games.md)、[docs/architecture.md](docs/architecture.md)、对应子项目模块导航（`apps/*/CONTEXT.md`） |
| 环境变量或默认配置 | [.env.example](.env.example)、[README.md](README.md)、[docs/deployment.md](docs/deployment.md) |
| HTTP/Socket 接口、DB 表或核心模块 | [apps/server/CONTEXT.md](apps/server/CONTEXT.md)、[docs/architecture.md](docs/architecture.md) |
| 前端路由、公共组件或主题 Token | [apps/web/CONTEXT.md](apps/web/CONTEXT.md) |

## Context 按需加载

| 子项目 | 规范 | 模块导航 |
| ------ | ---- | -------- |
| `@xigames/server` | [apps/server/AGENTS.md](apps/server/AGENTS.md) | [apps/server/CONTEXT.md](apps/server/CONTEXT.md) |
| `@xigames/web` | [apps/web/AGENTS.md](apps/web/AGENTS.md) | [apps/web/CONTEXT.md](apps/web/CONTEXT.md) |

深入文档按主题查阅：系统架构 → [docs/architecture.md](docs/architecture.md)；生产部署 → [docs/deployment.md](docs/deployment.md)
