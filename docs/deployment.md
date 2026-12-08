# 嘻游宝盒（XiGames）生产部署指南

嘻游宝盒（XiGames）生产环境采用 **单容器 + 宿主机反向代理（HTTPS）** 架构：Fastify 统一托管前端静态产物、REST API、Socket.IO 实时通信与本地 SQLite 题库

---

## 1. 环境变量配置（`.env`）

在项目根目录复制并修改配置：

```bash
cp .env.example .env
```

必填及核心配置项说明：

| 变量名 | 示例值 | 说明 |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | 生产环境固定为 `production`（Docker Compose 已内置） |
| `PUBLIC_ORIGIN` | `https://games.example.com` | **生产建议强配**，用于校验跨域 Origin 白名单并准确生成邀请短链与二维码；生产环境管理员 Cookie 默认开启 `Secure`（仅当显式配置 `http://` 时关闭） |
| `TRUST_PROXY` | `1`（或网关内网 IP / CIDR） | 反向代理信任策略：`production` 默认 `1`（仅信最外层 1 跳代理，防伪造 `X-Forwarded-For`）；支持 `loopback`、`linklocal`、`uniquelocal`、内网 IP 或 CIDR（逗号分隔）。**若无反向代理直连公网，必须显式设置 `TRUST_PROXY=false`** |
| `ADMIN_USERNAME` | `admin` | 全站唯一管理员账号，默认 `admin` |
| `ADMIN_PASSWORD` | `admin@Password` | 可选，仅作初始密码写入（未设置时默认 `admin@Password`），后续可在页面修改 |
| `ADMIN_SESSION_SECRET` | 32 位以上随机字符串 | 可选（推荐 `openssl rand -hex 32`）；未设置或不足 16 位时每次重启将随机生成临时密钥，导致已登录 Cookie 失效 |
| `DATABASE_PATH` | `/app/data/xigames.sqlite` | SQLite 持久化路径（Docker Compose 已内置 `/app/data/xigames.sqlite`） |
| `AI_BASE_URL` | `https://api.deepseek.com/v1` | 主节点 OpenAI 兼容接口地址 |
| `AI_API_KEY` | `sk-xxxx` | 主节点 AI Key（主备均留空则自动全部走本地精选词库/题库） |
| `AI_MODEL` | `deepseek-flash` | 主节点使用的模型名称 |
| `AI_DISABLE_THINKING` | `true` | 主备通用：默认 `true`，请求体附带 `thinking: { type: "disabled" }`（`agnes` 节点为 `chat_template_kwargs.enable_thinking: false`）以关闭推理模型思考输出；严格 OpenAI 上游可设为 `false` |
| `AI_TIMEOUT_MS` | `25000` | 主备通用：单次 AI 请求超时时间（毫秒，范围 `1000`–`120000`，默认 `25000`） |
| `AI_BACKUP_BASE_URL` | 空（回退 `AI_BASE_URL`） | 备节点 OpenAI 兼容接口地址 |
| `AI_BACKUP_API_KEY` | 空 | 备节点 AI Key（留空时不启用备节点容灾） |
| `AI_BACKUP_MODEL` | 空（回退 `AI_MODEL`） | 备节点使用的模型名称 |
| `AI_FAILOVER_THRESHOLD` | `2` | 主节点连续失败多少次触发熔断冷却（范围 `1`–`20`，默认 `2`） |
| `AI_FAILOVER_COOLDOWN_MS` | `60000` | 主节点冷却时间（毫秒，范围 `1000`–`3600000`，默认 `60000`，到期后自动探活回切） |

宿主机默认仅映射 `127.0.0.1:3000`（可在 `.env` 中通过 `PORT` 调整宿主机监听端口）

---

## 2. Docker Compose 一键部署

### 启动服务

```bash
mkdir -p data
docker compose up -d --build
```

默认仅监听 `127.0.0.1:3000`（推荐由宿主机 Nginx / Caddy 终结 HTTPS 后转发）。

> **容器最小权限与隔离说明**：`Dockerfile` 运行阶段仅安装 `@xigames/server...` 生产依赖，并以非特权用户 `node` 运行；`/app` 代码与静态产物目录对运行用户保持只读，仅 `/app/data` 数据卷目录归属 `node` 可写。`docker-compose.yaml` 默认启用 `cap_drop: ALL`、`no-new-privileges:true`、`pids_limit: 256` 与 `mem_limit: 512m`。

### 查看日志与健康状态

```bash
docker compose ps
docker compose logs -f xigames
curl -fsS http://127.0.0.1:3000/api/health
```

### 更新发版与数据备份

```bash
# 拉取新代码后重新构建重启（./data 题库数据卷会保留）
git pull && docker compose up -d --build

# 在线安全备份（SQLite WAL 模式下推荐，避免直接复制遗漏 -wal/-shm）
sqlite3 ./data/xigames.sqlite ".backup './data/xigames.sqlite.bak.$(date +%F)'"

# 或停服后冷备份
docker compose stop xigames && cp ./data/xigames.sqlite ./data/xigames.sqlite.bak.$(date +%F) && docker compose start xigames
```

### GHCR 镜像发布与自动回滚部署（CI/CD）

除源码构建外，推送 `v*` tag 后 GitHub Actions 会构建并推送镜像至 `ghcr.io/<owner>/<repo>`，可通过 [`scripts/deploy-prod.sh`](../scripts/deploy-prod.sh) 或手动触发工作流 [`.github/workflows/deploy.yaml`](../.github/workflows/deploy.yaml) 执行安全上线：

- **自动健康检查与失败回滚**：升级前记录旧容器的不可变镜像 ID；`docker compose up -d xigames` 或健康检查失败时，自动打 `rollback-<时间戳>` 标签回滚至旧镜像，部署成功后仅保留最近 3 个回滚镜像
- **前置检查**：脚本会前置校验 `.env` 文件存在与 `docker compose config -q` 语法有效
- **手动触发 `Deploy Prod` 所需仓库 Secrets**：
  - `PROD_HOST`、`PROD_SSH_PRIVATE_KEY`、`PROD_SSH_HOST_KEY`（必填，严格校验主机指纹）
  - `PROD_SSH_USER`（可选，默认 `root`）、`PROD_SSH_PORT`（可选，默认 `22`）、`PROD_COMPOSE_DIR`（可选，默认 `/opt/xigames`）

---

## 3. 反向代理配置（必须开启 HTTPS 与 WebSocket）

> 微信内置浏览器、一键复制链接、PWA 添加到主屏幕均强依赖 **HTTPS**

### 方案 A：Nginx 配置模板

```nginx
server {
    listen 80;
    server_name games.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name games.example.com;

    ssl_certificate     /etc/letsencrypt/live/games.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/games.example.com/privkey.pem;

    # Socket.IO 长连接与 WebSocket 升级（关键）
    location /socket.io/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
    }

    # REST API 与前端静态页面
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 方案 B：Caddy 配置模板（自动申请 HTTPS 证书）

```caddyfile
games.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

---

## 4. 上线前自检清单

1. 访问 `https://你的域名/` 确认页面显示欢迎引导（不暴露任何房间列表）
2. 访问 `https://你的域名/admin` 使用 `.env` 中的唯一管理员 `ADMIN_USERNAME` 与初始密码 `ADMIN_PASSWORD` 登录（首次登录后可在「个人资料」页修改密码），进入「系统设置」确认「AI 服务」状态与「沉淀词库」计数
3. 创建一个《谁是卧底》房间，使用手机微信扫二维码进房：
   - 测试长按词卡防窥
   - 切出微信聊天 10 秒后切回页面，确认自动重连且原座位保留
   - 在邀请弹窗中开启「人齐锁房」，确认新手机扫码被拒绝而原手机刷新仍可重连
