## 登录接口

### 基本信息
- 方法：POST
- 路径：/login
- 描述：登录并返回 token；若用户不存在则先注册再登录

### 请求头
- Content-Type: application/json

### 请求体字段
- student_no：学号，字符串，必填（唯一）
- name：姓名，字符串，可为空
- class_name：班级名称，字符串，可为空
- major_name：专业名称，字符串，可为空
- college_name：学院名称，字符串，可为空
- campus_name：校区名称，字符串，可为空
- gender：性别，自由文本，可为空
- origin_place：生源地，自由文本，可为空
- qq：QQ 号，字符串，可为空
- role_code：角色码，数字，可为空，默认 1
- current_token_id：当前有效 token 的 ID，数字或空，默认 null
- status：状态，数字，可为空，默认 1

### 缺省处理规则
- 字符串字段缺失或空字符串时，按空串写入
- role_code/status 缺失或空值时，使用默认值 1
- current_token_id 缺失或空值时，写入 null

### 调试日志
- 服务端会在全局中间件里输出请求体、路径与查询参数，便于调试

### 登录/注册判定
- student_no 查询不到用户时：创建用户并返回 token
- student_no 查询到用户时：直接返回 token

### 请求示例
```json
{
  "student_no": "202308621",
  "name": "王小明",
  "class_name": "",
  "major_name": "计算机科学与技术",
  "college_name": "计算机学院",
  "campus_name": "雅安",
  "gender": "男",
  "origin_place": "",
  "qq": "123456789",
  "role_code": 1,
  "current_token_id": null,
  "status": 1
}
```

### 成功响应
- 状态码：200
- 响应体：
```json
{
  "status": "ok",
  "data": {
    "user_id": 123,
    "token": "123.456.abcdef1234567890",
    "is_new_user": true
  }
}
```

### 失败响应
- 状态码：500
- 说明：服务器错误
- 响应体：
```json
{
  "status": "error",
  "message": "错误信息"
}
```
