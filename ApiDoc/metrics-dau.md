## 日活统计接口

### 基本信息
- 方法：GET
- 路径：/metrics/dau
- 描述：基于 user_enter_app 事件统计日活（DAU）

### 请求头
- Authorization：Bearer {token}
- token：直接传 token 字符串（可选）

### 查询参数
- date：日期，格式 YYYY-MM-DD，可选，不传默认当天

### 统计规则
- user_id > 0 时以 user_id 去重
- user_id = 0 时以 device_info 去重（device_info 为空则忽略）

### 请求示例
```
GET /metrics/dau?date=2026-02-24
```

### 成功响应
- 状态码：200
- 响应体：
```json
{
  "status": "ok",
  "data": {
    "date": "2026-02-24",
    "dau": 128
  }
}
```

### 失败响应
- 状态码：400
- 说明：参数不合法
- 响应体：
```json
{
  "status": "error",
  "message": "date 格式不正确，应为 YYYY-MM-DD"
}
```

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
