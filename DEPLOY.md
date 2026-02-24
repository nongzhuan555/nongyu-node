# 农屿后端服务部署指南

本文档介绍如何将农屿后端服务（Node.js + MySQL）部署到云服务器（如阿里云、腾讯云等）。

## 1. 准备工作

### 1.1 云服务器环境要求
- **操作系统**: 推荐 Ubuntu 20.04/22.04 LTS 或 CentOS 7/8
- **Node.js**: 版本 >= 20 (推荐使用 LTS 版本)
- **MySQL**: 版本 8.0 (已在云端部署，直接连接即可)
- **进程管理工具**: PM2 (用于保持服务后台运行)
- **Web 服务器**: Nginx (用于反向代理和 SSL 配置，可选但推荐)

### 1.2 获取代码
将本地代码上传至服务器，推荐使用 git 或 scp/ftp 工具。
```bash
# 示例：使用 git
git clone <your-repo-url> /var/www/nongyu-server
cd /var/www/nongyu-server
```

## 2. 环境配置

### 2.1 安装 Node.js
如果服务器尚未安装 Node.js，请使用以下命令安装（以 Ubuntu 为例）：
```bash
# 安装 nvm (Node Version Manager)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc

# 安装 Node.js 20
nvm install 20
nvm use 20
```

### 2.2 安装依赖
在项目根目录下执行：
```bash
npm install
```

### 2.3 配置环境变量
1. 复制示例配置文件：
   ```bash
   cp .env.example .env
   ```
2. 编辑 `.env` 文件，填入生产环境配置：
   ```bash
   nano .env
   ```
   **注意**：
   - 确保数据库连接信息正确（使用云端数据库 IP 和密码）。
   - `PORT` 设置为希望监听的端口（如 3000）。
   - `NODE_ENV` 设置为 `production`。

## 3. 启动服务

### 3.1 使用 PM2 启动（推荐）
PM2 是一个生产环境下的 Node.js 进程管理器，带有负载均衡、日志管理等功能。

1. 全局安装 PM2：
   ```bash
   npm install pm2 -g
   ```

2. 启动应用：
   ```bash
   # 在项目根目录执行
   pm2 start src/index.js --name "nongyu-server"
   ```

3. 查看状态：
   ```bash
   pm2 status
   pm2 logs nongyu-server
   ```

4. 设置开机自启：
   ```bash
   pm2 startup
   pm2 save
   ```

## 4. 配置 Nginx 反向代理（推荐）

为了更安全地暴露服务，建议使用 Nginx 作为反向代理，并配置 HTTPS。

1. 安装 Nginx：
   ```bash
   sudo apt update
   sudo apt install nginx
   ```

2. 创建配置文件：
   ```bash
   sudo nano /etc/nginx/sites-available/nongyu.conf
   ```
   内容示例：
   ```nginx
   server {
       listen 80;
       server_name api.yourdomain.com; # 替换为你的域名

       location / {
           proxy_pass http://localhost:3000; # 对应 .env 中的 PORT
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```

3. 启用配置并重启 Nginx：
   ```bash
   sudo ln -s /etc/nginx/sites-available/nongyu.conf /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl restart nginx
   ```

## 5. 常见问题排查

- **无法连接数据库**：
  - 检查云服务器防火墙（安全组）是否放行了 3306 端口。
  - 检查 `.env` 中的数据库密码是否正确。

- **服务无法访问**：
  - 检查云服务器安全组是否放行了 80/443 或 3000 端口。
  - 检查 PM2 日志：`pm2 logs nongyu-server`。

- **更新代码**：
  ```bash
  git pull
  npm install
  pm2 restart nongyu-server
  ```
