# nongyu-server 项目描述文档

## 技术架构总览
- 架构形态：模块化单体（Modular Monolith），明确分层，便于后续平滑拆分服务，例如用户和认证是一个模块
- 部署环境：阿里云（2核2GB，40GB ESSD云盘，200M峰值带宽）
- 单机部署： 1台ECS实例上既要运行Node.js应用，又要运行MySQL数据库
- 目标规模：近期 DAU 300-1k、峰值 TPS < 50，按高可用与可观察性基线设计
- 业务优先：用户与认证板块优先落地

### 规模指标解释
- DAU（Daily Active Users，日活）：每天至少产生一次有效行为的独立用户数（去重后人数）。用于衡量活跃规模与增长趋势，本项目近期目标区间为 300-1k。
- 峰值 TPS（Transactions Per Second，每秒事务/请求数）：系统在峰值时段处理的每秒请求量上限。对本项目等 API 场景，可近似视为 QPS。当前目标峰值 < 50，意味着高峰每秒不超过 50 次 API 请求。

## 技术栈
- Node.js （v24.13.1）
- Express
- MySQL
- Docker（开发与部署阶段统一容器化）

## 架构与分层
- Web 层：路由与控制器（入参校验、认证授权、响应封装）
- 应用层：用例服务（业务流程编排与跨模块协作）
- 领域层：核心业务规则（实体/值对象/领域服务）
- 基础设施层：数据库访问、配置与日志

## 核心模块（进行中）
- common：配置、日志、错误码/异常、通用中间件
- auth：自定义鉴权
- users：用户信息管理、角色/权限（RBAC 初版）

## API 设计规范
- 前缀与版本：/api/v1
- 响应模型：{ code, message, data?, traceId }
- 分页：page、limit（限制最大值），total 与排序/筛选白名单
- 文档：写在项目根目录下的 API.md 文件，使用 Markdown 格式，包含接口描述、请求示例、响应示例、错误码说明等。

## 认证与授权
- 登录流程（手机号验证码）：
  - POST /auth/sms/send：生成验证码（哈希存 Redis），同手机号/IP 限流
  - POST /auth/sms/verify：校验成功后签发 Token
- Token 策略：
  - Access Token：JWT（短效 15–30 分钟，最小信息集）
  - Refresh Token：服务端保存哈希（可轮换/可吊销）
- 授权模型：RBAC（role 为主），接口中间件校验角色/权限

## 配置与环境变量（示例）
- NODE_ENV、PORT
- DATABASE_URL（RDS MySQL 连接串）
- REDIS_URL（Redis 连接串）
- JWT_PRIVATE_KEY / JWT_PUBLIC_KEY（或密钥服务下发）
- SMS_ACCESS_KEY / SMS_ACCESS_SECRET、OSS 相关配置

## 运行与健康检查
- /healthz：进程健康
- /readyz：外部依赖（DB/Redis）就绪
- 统一错误处理与标准响应，所有请求关联 traceId 便于排查

## 可观察性与安全基线
- 日志：结构化日志（JSON）接入 SLS，设置 5xx 与登录失败率告警
- 指标：接口耗时、限流触发次数、验证码通过率等
- 安全：helmet/CORS 白名单/hpp，输入校验与 XSS/SQL 注入防护；依赖安全扫描与版本锁定

## 路线图（建议）
- M1：项目基线（Express、配置/日志/错误、OpenAPI、Docker 开发环境）
- M2：用户与认证（发码、登录、JWT/Refresh、RBAC 初版、限流风控）
- M3：运维与稳定性（容器化上线、SLB、SLS 告警、健康检查/灰度发布）
- M4：扩展（微信绑定/通知中心/内容模块等）

> 本文档描述当前“单体 + Docker 化 + 阿里云”的技术架构与落地路径，后续会随实现进展持续细化接口契约与运维细节。
