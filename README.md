# 嘻游宝盒 · XiGames

面向多人线下聚会场景的移动端优先 Web 桌游宝盒：扫码开盒、零下载安装，由服务端充当发牌器、裁判/法官与 AI 主持人

## 核心特性

- **安全闭环准入**：零公开大厅，仅支持管理员账号口令建房与管理；10 位高熵不可枚举邀请短链/二维码；支持人齐锁房与一键重置邀请码
- **断线无感重连**：玩家无需注册，自动保留原座位，即使在锁房状态下刷新或切后台也能恢复身份
- **房内无缝换游戏**：原班人马一局结束后直接切换游戏，无需重新扫码加房
- **暖木桌游视觉与防窥体验**：统一采用温暖胡桃木与羊皮纸色调的暖木桌游风格（含长按防窥词卡），基于语义 CSS Token 维护
- **插件化游戏底座**：内置 **《谁是卧底》**、**《灵魂同步》**、**《心动拍卖会》**、**《双人密码锁》**、**《深夜篝火》**、**《心动猜猜看》**、**《桌面微操合集》**、**《双盲欲望单》**、**《微醺三面骰》**、**《忍住别动心》**、**《寸步不让》**、**《真假诱惑》**、**《微醺步步惊心》**、**《波长》**、**《传话涂鸦》**、**《卧底画画》**、**《行动代号》**、**《一夜终极狼人杀》**、**《海龟汤》**、**《瞎掰王》** 与 **《害你在心口难开》** 等 25 款聚会与双人游戏，支持 AI 实时出题/流式裁判/复盘战报与本地 SQLite 词库兜底

## 界面预览

### 桌面端总览

| 欢迎首页 | 游戏库与建房 |
| :---: | :---: |
| ![欢迎首页](./docs/images/home.png) | ![游戏库与建房](./docs/images/game-library.png) |

### 移动端核心体验

| 扫码邀请 | 房间大厅 | 灵魂同步（180° 分屏） | 深夜篝火 |
| :---: | :---: | :---: | :---: |
| ![扫码邀请](./docs/images/room-invite-mobile.png) | ![房间大厅](./docs/images/room-lobby-mobile.png) | ![灵魂同步](./docs/images/game-sync-pick-mobile.png) | ![深夜篝火](./docs/images/game-deep-talk-mobile.png) |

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

无需克隆源码或预先配置 `.env`，开箱即用（默认管理员 `admin` / `admin@Password`，AI 留空时自动使用本地词库）

### 方式一：Docker Compose 预构建镜像（推荐）

新建目录并保存以下 `docker-compose.yaml`（按需取消注释 `environment` 及其子项）：

```yaml
services:
  xigames:
    container_name: XiGames
    image: ghcr.io/fridekro/xigames:latest
    restart: unless-stopped
    ports:
      - '3000:3000' # 公网搭配宿主机反代时建议改为 '127.0.0.1:3000:3000'
    volumes:
      - ./data:/app/data
    # environment:
      # ADMIN_PASSWORD: change-to-strong-password
      # ADMIN_SESSION_SECRET: change-to-32-char-random-secret
      # PUBLIC_ORIGIN: https://games.example.com
      # AI_BASE_URL: https://api.deepseek.com/v1
      # AI_API_KEY: sk-xxxx
      # AI_MODEL: deepseek-flash
```

```bash
mkdir -p data
docker compose up -d

# 后续更新镜像
docker compose pull && docker compose up -d
```

### 方式二：本地源码构建部署

在仓库根目录执行（基于 `docker-compose.yaml` 中的 `build: .`）：

```bash
mkdir -p data
docker compose up -d --build
```

完整反代（Nginx / Caddy HTTPS + WebSocket）、安全加固参数与 `.env` 全量配置说明见 [生产部署指南](./docs/deployment.md)

## 常用命令

```bash
pnpm typecheck   # 全仓库类型检查
pnpm build       # 按依赖顺序构建所有子包与前后端产物
pnpm test        # 运行服务端全套端到端集成测试
```

## 文档

- [系统架构设计](./docs/architecture.md)
- [生产部署指南](./docs/deployment.md)
