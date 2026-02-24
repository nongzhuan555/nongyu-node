const express = require("express");
const cors = require("cors");
const env = require("./config/env");
const pool = require("./db/pool");
const aiRouter = require("./Ai");
const loginRouter = require("./Login");

const app = express();
const PORT = env.port;

app.use(cors());
app.use(express.json());
app.use((req, res, next) => {
  console.log("[request]", {
    method: req.method,
    path: req.originalUrl,
    query: req.query,
    body: req.body,
    headers: req.headers
  });
  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);
  let responseLogged = false;

  const logResponse = (body) => {
    if (responseLogged) {
      return;
    }
    responseLogged = true;
    console.log("[response]", {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      body
    });
  };

  res.json = (body) => {
    logResponse(body);
    return originalJson(body);
  };

  res.send = (body) => {
    logResponse(body);
    return originalSend(body);
  };

  res.on("finish", () => {
    if (!responseLogged) {
      console.log("[response]", {
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode
      });
    }
  });
  next();
});
app.use(loginRouter);

// Mount Admin Router (Public login, protected others handled internally or via order)
// However, admin router has its own auth middleware for protected routes.
// But we want to ensure /admin routes don't fall through to global authGateway if they are public.
// Actually, global authGateway protects everything BELOW it.
// So if we mount admin router BEFORE it, the admin router can handle its routes.
// If admin router calls next(), it goes to authGateway.
app.use("/admin", require("./admin"));

app.post("/events/track", async (req, res) => {
  try {
    const body = req.body || {};
    const events = Array.isArray(body.events) ? body.events : [];

    if (events.length === 0) {
      res.status(400).json({ status: "error", message: "events 不能为空" });
      return;
    }

    const values = [];
    const placeholders = [];

    for (const item of events) {
      const eventUuid = item?.event_uuid ? String(item.event_uuid).trim() : "";
      const eventType = item?.event_type ? String(item.event_type).trim() : "";
      const eventTimeRaw = item?.event_time ? new Date(item.event_time) : null;
      const eventTime = eventTimeRaw && !Number.isNaN(eventTimeRaw.getTime()) ? eventTimeRaw : null;
      const dayDate =
        item?.day_date && String(item.day_date).trim()
          ? String(item.day_date).trim()
          : eventTime
            ? eventTime.toISOString().slice(0, 10)
            : "";
      const userId = Number.isInteger(item?.user_id) ? item.user_id : 0;
      const deviceInfo = item?.device_info ? String(item.device_info) : "";
      const pageName = item?.page_name ? String(item.page_name) : "";
      const elementName = item?.element_name ? String(item.element_name) : "";
      const durationMs = Number.isFinite(item?.duration_ms) ? Number(item.duration_ms) : 0;
      let properties = item?.properties;

      if (!eventUuid || !eventType || !eventTime || !dayDate) {
        res.status(400).json({ status: "error", message: "事件字段不完整" });
        return;
      }

      if (typeof properties === "string") {
        try {
          properties = JSON.parse(properties);
        } catch {
          properties = { raw: properties };
        }
      }

      if (!properties || typeof properties !== "object") {
        properties = {};
      }

      placeholders.push("(?,?,?,?,?,?,?,?,?,?)");
      values.push(
        eventUuid,
        eventType,
        eventTime,
        dayDate,
        userId,
        deviceInfo,
        pageName,
        elementName,
        durationMs,
        JSON.stringify(properties)
      );
    }

    const [result] = await pool.execute(
      `INSERT IGNORE INTO event_logs (event_uuid, event_type, event_time, day_date, user_id, device_info, page_name, element_name, duration_ms, properties) VALUES ${placeholders.join(
        ","
      )}`,
      values
    );

    res.status(200).json({ status: "ok", data: { inserted: result.affectedRows } });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

app.get("/health", (req, res) => {
  res.json({ status: "ok", uptime: process.uptime(), timestamp: new Date().toISOString() });
});

app.get("/db/ping", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT 1 AS ok");
    res.json({ status: "ok", db: rows[0].ok === 1 });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

const { authGateway } = require("./middleware/auth");

app.use(authGateway);

app.get("/metrics/dau", async (req, res) => {
  try {
    // 默认使用北京时间 (UTC+8) 的日期
    const getBeijingDate = () => {
      const now = new Date();
      // 直接基于 UTC 时间戳加 8 小时，得到北京时间的时间值
      // toISOString() 总是输出 UTC 时间，所以我们把时间戳平移 8 小时，
      // 这样输出的字符串就是北京时间
      const beijingTime = new Date(now.getTime() + 8 * 60 * 60 * 1000);
      return beijingTime.toISOString().slice(0, 10);
    };

    const date = req.query.date
      ? String(req.query.date).trim()
      : getBeijingDate();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ status: "error", message: "date 格式不正确，应为 YYYY-MM-DD" });
      return;
    }

    // 统计日活：只要当天有任何日志记录的用户都算活跃，不再限制 event_type
    const [rows] = await pool.query(
      `SELECT COUNT(DISTINCT CASE
        WHEN user_id > 0 THEN CONCAT('u', user_id)
        WHEN device_info <> '' THEN CONCAT('d', device_info)
        ELSE NULL
      END) AS dau
      FROM event_logs
      WHERE day_date = ?`,
      [date]
    );

    res.json({ status: "ok", data: { date, dau: rows[0]?.dau || 0 } });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

app.use(aiRouter);

app.post("/logout", async (req, res) => {
  let connection;
  let inTransaction = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    inTransaction = true;

    const { id: userId, token_id: tokenId } = req.user;
    const token = req.token;

    // 退出登录：清空 current_token_id 并使 token 失效
    await connection.execute(
      "UPDATE users SET current_token_id = NULL WHERE id = ? AND current_token_id = ?",
      [userId, tokenId]
    );
    await connection.execute("DELETE FROM auth_tokens WHERE id = ? AND token = ?", [
      tokenId,
      token
    ]);

    await connection.commit();
    res.json({ status: "ok" });
  } catch (e) {
    if (connection && inTransaction) {
      await connection.rollback();
    }
    res.status(500).json({ status: "error", message: e.message });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

app.get("/auth/verify", (req, res) => {
  res.json({ status: "ok", data: { user_id: req.user.id, token_id: req.user.token_id } });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server is running`);
});
