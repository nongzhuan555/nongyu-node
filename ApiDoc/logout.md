## 退出登录接口

### 基本信息
- 方法：POST
- 路径：/logout
- 描述：使当前 token 失效并清空用户当前 token

### 请求头
- Authorization：Bearer {token}
- token：直接传 token 字符串（可选）

### token 结构
- {userId}.{tokenId}.{signature}

### 成功响应
- 状态码：200
- 响应体：
```json
{
  "status": "ok"
}
```

### 失败响应
- 状态码：401
- 说明：未认证或 token 无效
- 响应体：
```json
{
  "status": "error",
  "message": "未认证"
}
```

- 状态码：500
- 说明：服务器错误
- 响应体：
```json
{
  "status": "error",
  "message": "错误信息"
}
```
