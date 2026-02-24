const path = require("path");
const fs = require("fs");

const envPath = path.resolve(process.cwd(), ".env");
const envExamplePath = path.resolve(process.cwd(), ".env.example");

if (fs.existsSync(envPath)) {
  require("dotenv").config({ path: envPath });
} else if (fs.existsSync(envExamplePath)) {
  require("dotenv").config({ path: envExamplePath });
}

const cfg = {
  port: parseInt(process.env.PORT || "3000", 10),
  db: {
    host: process.env.DB_HOST || "127.0.0.1",
    port: parseInt(process.env.DB_PORT || "3306", 10),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "nongyu",
    connectionLimit: parseInt(process.env.DB_POOL_LIMIT || "10", 10)
  },
  ai: {
    zhipuApiKey: process.env.ZHIPU_API_KEY || "",
    zhipuBaseUrl: process.env.ZHIPU_BASE_URL || "https://open.bigmodel.cn/api/paas/v4",
    zhipuTimeoutMs: parseInt(process.env.ZHIPU_TIMEOUT_MS || "30000", 10)
  }
};

module.exports = cfg;
