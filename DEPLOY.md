# 农屿后端服务部署指南 (CentOS 7)

本文档介绍如何将农屿后端服务（Node.js + MySQL）部署到 **CentOS 7** 云服务器。

## 1. 准备工作

### 1.1 云服务器环境要求
- **操作系统**: CentOS 7.x
- **Node.js**: 版本 >= 20 (推荐使用 LTS 版本)
- **MySQL**: 版本 8.0 (已在云端部署，直接连接即可)
- **进程管理工具**: PM2 (用于保持服务后台运行)
- **Web 服务器**: Nginx (用于反向代理和 SSL 配置，可选但推荐)

### 1.2 基础工具安装
CentOS 7 可能需要先安装一些基础工具：
```bash
sudo yum install -y git curl wget nano
```

### 1.3 获取代码
将本地代码上传至服务器，推荐使用 git：
```bash
# 创建目录（如果不存在）
sudo mkdir -p /var/www/nongyu-server
# 更改目录权限（假设当前用户是 root，如果不是请更改为对应用户）
sudo chown -R $USER:$USER /var/www/nongyu-server

# 克隆代码
git clone <your-repo-url> /var/www/nongyu-server
cd /var/www/nongyu-server
```

## 2. 环境配置

### 2.1 安装 Node.js
使用 `nvm` (Node Version Manager) 安装 Node.js 是最灵活的方式：

1. 安装 nvm：
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   ```
2. 使 nvm 生效：
   ```bash
   source ~/.bashrc
   ```
3. 安装 Node.js 21：
   ```bash
   nvm install 21
   nvm use 21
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
PM2 是一个生产环境下的 Node.js 进程管理器。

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

4. 设置开机自启（CentOS 7 使用 systemd）：
   ```bash
   pm2 startup systemd
   # 执行上一条命令输出的 sudo 命令，例如：
   # sudo env PATH=$PATH:/root/.nvm/versions/node/v20.x.x/bin/pm2 startup systemd -u <username> --hp /home/<username>
   pm2 save
   ```

## 4. 配置 Nginx 反向代理（推荐）

为了更安全地暴露服务，建议使用 Nginx 作为反向代理。

### 4.1 安装 Nginx
CentOS 7 默认源可能不包含 Nginx，需要先添加 EPEL 源：

```bash
sudo yum install -y epel-release
sudo yum install -y nginx
sudo systemctl start nginx
sudo systemctl enable nginx
```

### 4.2 配置 Nginx
1. 创建配置文件：
   ```bash
   sudo nano /etc/nginx/conf.d/nongyu.conf
   ```
   **注意**：CentOS 的 Nginx 配置习惯通常放在 `/etc/nginx/conf.d/` 下，以 `.conf` 结尾。

   内容示例：
   ```nginx
   server {
       listen 80;
       server_name api.yourdomain.com; # 替换为你的域名或服务器公网IP

       location / {
           proxy_pass http://localhost:3000; # 对应 .env 中的 PORT
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
           
           # 获取真实IP
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       }
   }
   ```

2. 检查配置并重载 Nginx：
   ```bash
   sudo nginx -t
   sudo systemctl reload nginx
   ```

## 6. 常见问题排查

- **无法连接数据库**：
  - 检查 `.env` 中的数据库配置。
  - 确保云服务器安全组允许出站连接（通常默认允许）。

- **服务无法访问**：
  - 检查云服务器**安全组**是否放行了 80 端口（如果用了 Nginx）或 3000 端口。
  - 检查内部防火墙 `sudo firewall-cmd --list-all`。
  - 检查 Nginx 状态 `sudo systemctl status nginx`。
  - 检查 PM2 日志 `pm2 logs nongyu-server`。

- **更新代码**：
  ```bash
  cd /var/www/nongyu-server
  git pull
  npm install
  pm2 restart nongyu-server
  ```
