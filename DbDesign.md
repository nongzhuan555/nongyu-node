# 数据库设计文档（需求->SQL 表）

## 数据库所在服务器信息（开发阶段供agent使用）
公网 IP：47.108.74.61
root用户 密码： 17318269035Tl
数据库端口：3306
数据库密码：17318269035Tl@
数据库用户：root

## 范围（当前阶段）
- 仅设计“用户表（users）”，满足以下业务：
  - 系统用户规模不超过 50,000，使用自增主键作为唯一标识
  - 学号字段（如 202308596）唯一且必填，保留前导零
  - 用户姓名字段 name 必填，用于保存中文姓名
  - 班级、专业、学院、校区使用文本字段存储
  - 性别与生源地使用自由文本
  - QQ 号作为文本字段存储
  - 角色使用 users 表中的 role_code（1 普通用户、2 普通管理员、3 超级管理员）

## 关键建模决策
- 主键类型：INT UNSIGNED 自增。理由：50,000 规模下 SMALLINT UNSIGNED 上限 65,535 较紧张，不利于未来增长与数据迁移；INT UNSIGNED 更稳妥且存储紧凑。
- 学号：使用 VARCHAR 保存，唯一且必填，避免数值类型导致前导零丢失。
- 姓名：使用 VARCHAR(64) 存储用户姓名，NOT NULL，默认空串，便于快速录入与查询。
- 组织字段（班级/专业/学院/校区）：现阶段使用 VARCHAR 存储名称，后续可平滑迁移到字典表并以外键替代。
- 性别与生源地：按业务选择自由文本，便于灵活录入；后续如需统计可迁移至枚举/行政区划编码。
- 角色：在 users 表内使用 TINYINT UNSIGNED 的 role_code 字段，默认 1。与管理系统共用账号时，通过该字段进行权限区分；后续若升级 RBAC，可新增 roles 与 user_roles 而不破坏兼容。

## 可执行建表 SQL（MySQL 8）
```sql
CREATE DATABASE IF NOT EXISTS `nongyu`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
USE `nongyu`;
```

## 鉴权表设计（纯 MySQL，无 Redis）
### auth_tokens
```sql
CREATE TABLE IF NOT EXISTS `auth_tokens` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `token` VARCHAR(255) NOT NULL COMMENT '令牌内容：userId.tokenId.签名',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_auth_tokens_token` (`token`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
COMMENT='用户访问令牌表（仅存token内容）';
```
### 鉴权说明
本方案不使用过期机制，依赖 `users.current_token_id` 与 token 中解析出的 `tokenId` 是否一致来判定有效性。

### users
```sql
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `student_no` VARCHAR(20) NOT NULL COMMENT '学号（唯一，保留前导零）',
  `name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '姓名',
  `class_name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '班级名称',
  `major_name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '专业名称',
  `college_name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '学院名称',
  `campus_name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '校区名称',
  `gender` VARCHAR(16) NOT NULL DEFAULT '' COMMENT '性别（自由文本）',
  `origin_place` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '生源地（自由文本）',
  `qq` VARCHAR(20) NOT NULL DEFAULT '' COMMENT 'QQ 号',
  `role_code` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '角色：1=普通用户，2=普通管理员，3=超级管理员',
  `current_token_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '当前有效token的ID，用于快速判断是否匹配',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '状态：1=启用，0=禁用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_student_no` (`student_no`),
  KEY `idx_users_role_code` (`role_code`),
  KEY `idx_users_current_token_id` (`current_token_id`),
  KEY `idx_users_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
COMMENT='用户表（含姓名、学号与角色码）';
```

### official_notifications
```sql
CREATE TABLE IF NOT EXISTS `official_notifications` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `title` VARCHAR(128) NOT NULL COMMENT '通知标题',
  `content` TEXT NOT NULL COMMENT '通知内容',
  `type` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '类型：1=系统更新，2=系统维护，3=安全通知，4=日常通知',
  `publisher_id` INT UNSIGNED NOT NULL COMMENT '发布人ID（关联users.id）',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '状态：1=已发布，0=已撤回',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '发布时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_notifications_type` (`type`),
  KEY `idx_notifications_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
COMMENT='官方通知表';
```

## SQL（mock 数据 - users 表，含 name 字段）
```sql
USE `nongyu`;
INSERT INTO `users` (
  `student_no`,
  `name`,
  `class_name`,
  `major_name`,
  `college_name`,
  `campus_name`,
  `gender`,
  `origin_place`,
  `qq`,
  `role_code`,
  `current_token_id`
) VALUES
('202308601','张伟','计科2201','计算机科学与技术','计算机学院','雅安','男','四川 成都','245678901',1,NULL),
('202308602','李娜','软工2202','软件工程','信息工程学院','成都','女','四川 雅安','312345678',1,NULL),
('202308603','王强','大数据2201','数据科学与大数据技术','大数据学院','都江堰','男','四川 德阳','403456789',1,NULL),
('202308604','刘洋','网工2201','网络工程','信息工程学院','成都','男','四川 绵阳','567890123',1,NULL),
('202308605','陈杰','信管2201','信息管理与信息系统','管理学院','雅安','男','重庆','678901234',1,NULL),
('202308606','杨敏','通工2201','通信工程','信息工程学院','都江堰','女','四川 南充','789012345',1,NULL),
('202308607','赵磊','人工智能2201','人工智能','计算机学院','成都','男','贵州 贵阳','890123456',2,NULL),
('202308608','黄婷','计科2202','计算机科学与技术','计算机学院','雅安','女','云南 昆明','901234567',1,NULL),
('202308609','周鑫','软工2201','软件工程','信息工程学院','都江堰','男','四川 达州','123450987',1,NULL),
('202308610','吴静','大数据2202','数据科学与大数据技术','大数据学院','成都','女','四川 广元','234561098',1,NULL),
('202308611','郑凯','网工2202','网络工程','信息工程学院','雅安','男','陕西 西安','345672109',1,NULL),
('202308612','孙悦','信管2202','信息管理与信息系统','管理学院','都江堰','女','湖北 武汉','456783210',1,NULL),
('202308613','朱磊','计科2101','计算机科学与技术','计算机学院','成都','男','四川 自贡','567894321',1,NULL),
('202308614','马丽','软工2101','软件工程','信息工程学院','雅安','女','四川 攀枝花','678905432',1,NULL),
('202308615','胡鹏','大数据2101','数据科学与大数据技术','大数据学院','都江堰','男','四川 泸州','789016543',1,NULL),
('202308616','郭颖','网工2101','网络工程','信息工程学院','成都','女','四川 眉山','890127654',1,NULL),
('202308617','何军','人工智能2101','人工智能','计算机学院','雅安','男','四川 乐山','901238765',1,NULL),
('202308618','高洁','计科2301','计算机科学与技术','计算机学院','都江堰','女','四川 内江','112233445',1,NULL),
('202308619','林峰','软工2301','软件工程','信息工程学院','成都','男','四川 遂宁','223344556',2,NULL),
('202308620','罗霞','大数据2301','数据科学与大数据技术','大数据学院','雅安','女','四川 宜宾','334455667',3,NULL);
```
