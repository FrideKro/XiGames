# 嘻游宝盒 · XiGames

面向多人线下聚会场景的移动端优先 Web 桌游宝盒：扫码开盒、零下载安装，由服务端充当发牌器、裁判/法官与 AI 主持人

## 核心特性

- **安全闭环准入**：零公开大厅，仅支持管理员账号口令建房与管理；10 位高熵不可枚举邀请短链/二维码；支持人齐锁房与一键重置邀请码
- **断线无感重连**：玩家无需注册，自动保留原座位，即使在锁房状态下刷新或切后台也能恢复身份
- **房内无缝换游戏**：原班人马一局结束后直接切换游戏，无需重新扫码加房
- **双主题可换肤**：内置深空赛博暗黑与暖木桌游浅色双主题（含长按防窥词卡），基于语义 CSS Token 扩展
- **插件化游戏底座**：内置 **《谁是卧底》**、**《传话涂鸦》**、**《卧底画画》**、**《行动代号》**、**《一夜终极狼人杀》**、**《海龟汤》**、**《瞎掰王》** 与 **《害你在心口难开》** 等 11 款聚会游戏，支持 AI 实时出题/流式裁判/复盘战报与本地 SQLite 词库兜底

## 环境要求

- Node.js `>= 24.22.0`（项目 `.node-version` 指定 `24.22.2`）
- pnpm `12.x`
- 生产容器化部署可选 Docker + Docker Compose

## 快速开始（本地开发）

```bash
# 1. 安装依赖
pnpm install

# 2. 配置环境变量（按需修改 ADMIN_PASSWORD 与 AI_API_KEY）
cp .env.example .env

# 3. 启动本地开发（后端 :3000 + 前端 Vite :5173）
pnpm dev
```

访问 `http://localhost:5173/admin` 使用 `.env` 中配置的唯一管理员 `ADMIN_USERNAME`（默认 `admin`）与初始密码 `ADMIN_PASSWORD`（未配置时默认 `admin@Password`，登录后可在个人资料页修改）登录并创建房间

## 生产部署（Docker）

```bash
cp .env.example .env   # 务必设置强口令 ADMIN_PASSWORD 与 ADMIN_SESSION_SECRET
mkdir -p data
docker compose up -d --build
```

完整反代（Nginx / Caddy HTTPS + WebSocket）配置与自检步骤见 [生产部署指南](./docs/deployment.md)

## 常用命令

```bash
pnpm typecheck   # 全仓库类型检查
pnpm build       # 按依赖顺序构建所有子包与前后端产物
pnpm test        # 运行服务端全套端到端集成测试
```

## 文档

- [系统架构设计](./docs/architecture.md)
- [生产部署指南](./docs/deployment.md)
- [后续聚会游戏规划清单](./docs/game-backlog.md)
