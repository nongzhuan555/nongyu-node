## AI 对话接口

### 基本信息
- 方法：POST
- 路径：/ai/chat
- 描述：调用智谱 GLM-4.7-Flash 模型生成回复

### 请求头
- Content-Type: application/json
- Authorization：Bearer {token}
- token：直接传 token 字符串（可选）

### 请求体字段
- name：姓名，字符串，必填
- weather：天气信息，字符串，必填
- time_period：时段（如午后、凌晨），字符串，必填
- temperature：数字，可选
- max_tokens：数字，可选
- top_p：数字，可选
- thinking：对象，可选

### 说明
- 使用环境变量 ZHIPU_API_KEY 作为上游模型鉴权
- 模型固定为 glm-4.7-flash
- 提示词模板：xxx同学所在的校区天气为xxx，现在是xxx时段，请你结合这些信息生成一段用户打开此app首页时的问候语，要求语言简练，富有诗意和高级感，字数不少于25字且不超过35字，并且文案中必须包含用户名字
- 默认 max_tokens=128
- 推理模式下 max_tokens 上限=1024
- 默认 thinking.type=disabled，可通过传 thinking.type=enabled 开启

### 请求示例
```json
{
  "name": "小明",
  "weather": "多云转小雨，18℃",
  "time_period": "午后",
  "temperature": 0.7,
  "max_tokens": 512
}
```

### 成功响应
- 状态码：200
- 响应体：
```json
{
  "status": "ok",
  "data": {
    "content": "小明，午后云轻，心亦从容。",
    "raw": {}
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
  "message": "name、weather、time_period 不能为空"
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
- 说明：服务端或上游错误
- 响应体：
```json
{
  "status": "error",
  "message": "错误信息"
}
```

- 状态码：504
- 说明：上游请求超时
- 响应体：
```json
{
  "status": "error",
  "message": "AI 请求超时"
}
```
