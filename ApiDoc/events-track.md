## 埋点上报接口

### 基本信息
- 方法：POST
- 路径：/events/track
- 描述：批量上报埋点事件并写入 event_logs 表

### 请求头
- Content-Type: application/json
- Authorization：Bearer {token}
- token：直接传 token 字符串（可选）

### 请求体字段
- events：数组，必填

### 处理规则
- 服务端通过 event_uuid 做幂等去重，重复上报不会报错

### events 字段说明
- event_uuid：字符串，必填，客户端事件唯一ID
- event_type：字符串，必填，事件类型
- event_time：字符串或时间，必填，事件发生时间
- day_date：字符串，必填，事件发生日期（未传会从 event_time 生成）
- user_id：数字，可选，登录用户ID，未登录为0
- device_info：字符串，可选，设备信息
- page_name：字符串，可选，页面名称
- element_name：字符串，可选，控件名称
- duration_ms：数字，可选，耗时（毫秒）
- properties：对象或字符串，可选，事件扩展属性

### 请求示例
```json
{
  "events": [
    {
      "event_uuid": "a7b1d0c2-1b9f-4f9d-8d5c-9df2f2f3c001",
      "event_type": "user_enter_page",
      "event_time": "2026-02-23 10:12:30",
      "day_date": "2026-02-23",
      "user_id": 123,
      "device_info": "iPhone15,3 iOS 17.2",
      "page_name": "home",
      "element_name": "",
      "duration_ms": 420,
      "properties": {
        "from": "push"
      }
    }
  ]
}
```

### 成功响应
- 状态码：200
- 响应体：
```json
{
  "status": "ok",
  "data": {
    "inserted": 1
  }
}
```

### 失败响应
- 状态码：400
- 说明：请求参数不合法
- 响应体：
```json
{
  "status": "error",
  "message": "events 不能为空"
}
```

- 状态码：400
- 说明：事件字段不完整
- 响应体：
```json
{
  "status": "error",
  "message": "事件字段不完整"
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
