# 嘻游宝盒 · XiGames

面向多人线下聚会场景的移动端优先 Web 桌游宝盒：扫码开盒、零下载安装，由服务端充当发牌器、裁判/法官与 AI 主持人

## 核心特性

- **邀请入房**：零公开大厅，登录用户可以建房和管理自己的房间，支持 10 位邀请短链、二维码、人齐锁房与一键重置邀请码
- **断线重连**：原设备在锁房后仍可恢复座位。固定席位对局需要全员在线才能开局，开始后不能直接踢人。《波长》房主可跳过离线出题人。《聚会工具箱》支持中途加入和移出
- **房内无缝换游戏**：原班人马一局结束后直接切换游戏，无需重新扫码加房
- **暖木桌游视觉与防窥体验**：统一采用温暖胡桃木与羊皮纸色调的暖木桌游风格（含长按防窥词卡），基于语义 CSS Token 维护
- **插件化游戏底座（14 款）**：内置推理博弈（**《谁是卧底》**、**《一夜终极狼人杀》**）、暖场辅助（**《数字炸弹》**、**《聚会工具箱》**）、经典聚会整活（**《真心话大冒险》**、**《害你在心口难开》**、**《卧底画画》**、**《波长》**）以及扩展轻聚会与长时伴玩（**《今晚谁最像》**、**《全桌撒谎局》**、**《默契拷问》**、**《秘密任务》**、**《少数派之夜》**、**《谁说的》**），完整玩法、模式与配置见 [游戏完整图鉴与平台赋能](./docs/games.md)
- **AI 与多模型容灾赋能**：支持实时出题/出词、流式裁判、夜晚复盘战报、聚会总结与后台题库扩充（覆盖推理、整活与全部 6 款扩展轻聚会玩法）；内置多渠道/多模型池热更新、熔断顺延、混合分流与本地词库无感兜底
- **全站聚会公屏投屏**：支持 `/screen/:code` 免入座只读大屏，覆盖全部 14 款游戏专属视图，自动执行隐私护盾裁剪（隐藏底牌与私密词）并可一键全屏接管全房语音与音效公放
- **聚会模式与今晚聚会战报**：支持不散房建立有序游戏队列（内置饭局热身、老友互损、夫妻同场、酒局尽兴、推理专场、深夜畅聊 6 套可编辑预设与人数超限一键替代）；自动按场次汇总同场战报与 7 项趣味称号，支持细粒度脱敏公开分享、模板/AI 总结与暖木风 PNG 海报导出
- **统一惩罚池与语音法官**：内置 5 大主题惩罚池（含一键非酒精替代文案与房主自定义），全站 14 款玩法全面联动（手机与公屏同步展示），并为《一夜终极狼人杀》配备预生成静态中文语音法官音频包

## 界面预览

### 桌面端总览

| 欢迎首页 | 游戏库与建房 |
| :---: | :---: |
| ![欢迎首页](./docs/images/home.png) | ![游戏库与建房](./docs/images/game-library.png) |

### 移动端核心体验

| 扫码邀请 | 房间大厅 |
| :---: | :---: |
| ![扫码邀请](./docs/images/room-invite-mobile.png) | ![房间大厅](./docs/images/room-lobby-mobile.png) |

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

- [游戏完整图鉴与平台赋能](./docs/games.md)
- [系统架构设计](./docs/architecture.md)
- [生产部署指南](./docs/deployment.md)
