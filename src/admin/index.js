const express = require("express");
const crypto = require("crypto");
const pool = require("../db/pool");
const { authGateway } = require("../middleware/auth");

const router = express.Router();

// Admin Login
router.post("/login", async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const { student_no } = req.body;

    if (!student_no) {
      return res.status(400).json({ status: "error", message: "请输入学号" });
    }

    const [users] = await connection.execute(
      "SELECT id, role_code, name FROM users WHERE student_no = ? LIMIT 1",
      [student_no]
    );

    if (users.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "请您先在农屿app端登录，系统会自动注册您的帐号"
      });
    }

    const user = users[0];

    if (user.role_code === 1) {
      return res.status(403).json({
        status: "error",
        message: "普通用户无法进入管理后台"
      });
    }

    let message = "农屿管理员用户登录成功";
    if (user.role_code === 3) {
      message = "农屿超级管理员登录";
    }

    // Generate Token
    const tempToken = `pending-${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
    const [tokenInsertResult] = await connection.execute(
      "INSERT INTO auth_tokens (token) VALUES (?)",
      [tempToken]
    );
    const tokenId = tokenInsertResult.insertId;
    const signature = crypto.randomBytes(24).toString("hex");
    const token = `${user.id}.${tokenId}.${signature}`;

    await connection.execute("UPDATE auth_tokens SET token = ? WHERE id = ?", [token, tokenId]);
    await connection.execute("UPDATE users SET current_token_id = ? WHERE id = ?", [
      tokenId,
      user.id
    ]);

    res.json({
      status: "ok",
      message,
      data: {
        user_id: user.id,
        name: user.name,
        role_code: user.role_code,
        token
      }
    });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  } finally {
    if (connection) connection.release();
  }
});

// Notifications: List (Public) - Supports getting latest
router.get("/notifications", async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const pageSize = parseInt(req.query.pageSize) || 10;
    const offset = (page - 1) * pageSize;
    const type = req.query.type ? parseInt(req.query.type) : null;
    const latest = req.query.latest === 'true'; // New parameter

    // If latest=true, force pageSize=1 and order by created_at DESC
    if (latest) {
        const [rows] = await pool.query(
            `SELECT n.id, n.title, n.content, n.type, n.status, n.created_at, u.name as publisher_name 
             FROM official_notifications n 
             LEFT JOIN users u ON n.publisher_id = u.id 
             WHERE n.status = 1 
             ORDER BY n.created_at DESC 
             LIMIT 1`
        );
        
        return res.json({
            status: "ok",
            data: rows.length > 0 ? rows[0] : null
        });
    }

    let query = `
      SELECT n.id, n.title, n.content, n.type, n.status, n.created_at, u.name as publisher_name 
      FROM official_notifications n 
      LEFT JOIN users u ON n.publisher_id = u.id 
      WHERE n.status = 1
    `;
    let countQuery = "SELECT COUNT(*) as total FROM official_notifications WHERE status = 1";
    let params = [];

    if (type) {
      const whereClause = " AND n.type = ?";
      query += whereClause;
      countQuery += " AND type = ?";
      params.push(type);
    }

    query += " ORDER BY n.created_at DESC LIMIT ? OFFSET ?";
    const listParams = [...params, pageSize, offset];

    const [rows] = await pool.query(query, listParams);
    const [countRows] = await pool.query(countQuery, params);

    res.json({
      status: "ok",
      data: {
        list: rows,
        total: countRows[0].total,
        page,
        pageSize
      }
    });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

// Middleware: Verify Token
router.use(authGateway);

// Middleware: Verify Admin Access (Role >= 2)
router.use((req, res, next) => {
  if (req.user.role_code < 2) {
    return res.status(403).json({ status: "error", message: "普通用户无法进入管理后台" });
  }
  next();
});

// User Management: List Users
router.get("/users", async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const pageSize = parseInt(req.query.pageSize) || 10;
    const offset = (page - 1) * pageSize;
    const keyword = req.query.keyword ? `%${req.query.keyword.trim()}%` : null;

    let query = "SELECT id, student_no, name, role_code, status, created_at FROM users";
    let countQuery = "SELECT COUNT(*) as total FROM users";
    let params = [];

    if (keyword) {
      const whereClause = " WHERE name LIKE ? OR student_no LIKE ?";
      query += whereClause;
      countQuery += whereClause;
      params.push(keyword, keyword);
    }

    query += " ORDER BY id DESC LIMIT ? OFFSET ?";
    const listParams = [...params, pageSize, offset];

    const [rows] = await pool.query(query, listParams);
    const [countRows] = await pool.query(countQuery, params);

    res.json({
      status: "ok",
      data: {
        list: rows,
        total: countRows[0].total,
        page,
        pageSize
      }
    });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

// User Management: Update Role (Super Admin Only)
router.put("/users/:id/role", async (req, res) => {
  if (req.user.role_code !== 3) {
    return res.status(403).json({ status: "error", message: "权限不足，需要超级管理员权限" });
  }

  try {
    const userId = req.params.id;
    const { role_code } = req.body;

    if (![1, 2, 3].includes(role_code)) {
      return res.status(400).json({ status: "error", message: "无效的角色代码" });
    }

    await pool.execute("UPDATE users SET role_code = ? WHERE id = ?", [role_code, userId]);
    res.json({ status: "ok", message: "角色修改成功" });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

// Stats: Feature Usage
router.get("/stats/features", async (req, res) => {
  try {
    // Top 10 used features (pages and elements)
    const [pageRows] = await pool.query(
      "SELECT page_name as name, COUNT(*) as count FROM event_logs WHERE event_type = 'user_enter_page' AND page_name != '' GROUP BY page_name ORDER BY count DESC LIMIT 10"
    );
    const [elementRows] = await pool.query(
      "SELECT element_name as name, COUNT(*) as count FROM event_logs WHERE event_type = 'user_click_button' AND element_name != '' GROUP BY element_name ORDER BY count DESC LIMIT 10"
    );

    res.json({
      status: "ok",
      data: {
        pages: pageRows,
        elements: elementRows
      }
    });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

// Stats: Dashboard
router.get("/stats/dashboard", async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);

    // Total Users
    const [userCount] = await pool.query("SELECT COUNT(*) as total FROM users");
    
    // DAU (Today)
    const [dauCount] = await pool.query(
      "SELECT COUNT(DISTINCT user_id) as dau FROM event_logs WHERE day_date = ? AND event_type = 'user_enter_app'",
      [today]
    );

    // User Growth Trend (Last 7 days)
    // Since we don't have a reliable daily snapshot of total users history, we can show new users per day based on created_at
    // Or just return total users as a single number.
    // Requirement says: "User quantity, User active quantity, User growth trend"
    // "Growth trend" usually means a line chart. I'll return new users count for last 7 days.
    const [growthRows] = await pool.query(
      `SELECT DATE(created_at) as date, COUNT(*) as count 
       FROM users 
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) 
       GROUP BY DATE(created_at) 
       ORDER BY date ASC`
    );

    res.json({
      status: "ok",
      data: {
        total_users: userCount[0].total,
        dau: dauCount[0].dau || 0,
        growth_trend: growthRows
      }
    });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

// Stats: User Distribution
router.get("/stats/user-distribution", async (req, res) => {
  try {
    const [collegeRows] = await pool.query("SELECT college_name as name, COUNT(*) as count FROM users WHERE college_name != '' GROUP BY college_name ORDER BY count DESC");
    const [majorRows] = await pool.query("SELECT major_name as name, COUNT(*) as count FROM users WHERE major_name != '' GROUP BY major_name ORDER BY count DESC");
    const [campusRows] = await pool.query("SELECT campus_name as name, COUNT(*) as count FROM users WHERE campus_name != '' GROUP BY campus_name ORDER BY count DESC");
    const [genderRows] = await pool.query("SELECT gender as name, COUNT(*) as count FROM users WHERE gender != '' GROUP BY gender ORDER BY count DESC");
    
    // Grade: extract year from student_no (first 4 chars)
    const [gradeRows] = await pool.query("SELECT LEFT(student_no, 4) as name, COUNT(*) as count FROM users WHERE LENGTH(student_no) >= 4 GROUP BY LEFT(student_no, 4) ORDER BY name DESC");

    res.json({
      status: "ok",
      data: {
        college: collegeRows,
        major: majorRows,
        campus: campusRows,
        gender: genderRows,
        grade: gradeRows
      }
    });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

// Stats: Active User Portrait
router.get("/stats/active-user-portrait", async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);

    // Helper function to get active stats by dimension
    const getActiveStats = async (dimension) => {
      // 1. Get total users per group
      const [totalRows] = await pool.query(
        `SELECT ${dimension} as name, COUNT(*) as total FROM users WHERE ${dimension} != '' GROUP BY ${dimension}`
      );
      
      // 2. Get active users per group
      const [activeRows] = await pool.query(
        `SELECT u.${dimension} as name, COUNT(DISTINCT e.user_id) as active 
         FROM event_logs e 
         JOIN users u ON e.user_id = u.id 
         WHERE e.day_date = ? AND u.${dimension} != ''
         GROUP BY u.${dimension}`,
        [date]
      );

      // 3. Merge results
      const activeMap = new Map(activeRows.map(r => [r.name, r.active]));
      const result = totalRows.map(r => {
        const active = activeMap.get(r.name) || 0;
        return {
          name: r.name,
          active_count: active,
          total_count: r.total,
          active_rate: r.total > 0 ? parseFloat((active / r.total).toFixed(4)) : 0
        };
      });
      
      // Sort by active count desc
      return result.sort((a, b) => b.active_count - a.active_count);
    };

    // Grade special handling
    const getGradeActiveStats = async () => {
       const [totalRows] = await pool.query(
        `SELECT LEFT(student_no, 4) as name, COUNT(*) as total FROM users WHERE LENGTH(student_no) >= 4 GROUP BY LEFT(student_no, 4)`
      );
       const [activeRows] = await pool.query(
        `SELECT LEFT(u.student_no, 4) as name, COUNT(DISTINCT e.user_id) as active 
         FROM event_logs e 
         JOIN users u ON e.user_id = u.id 
         WHERE e.day_date = ? AND LENGTH(u.student_no) >= 4
         GROUP BY LEFT(u.student_no, 4)`,
        [date]
      );
      
      const activeMap = new Map(activeRows.map(r => [r.name, r.active]));
      const result = totalRows.map(r => {
        const active = activeMap.get(r.name) || 0;
        return {
          name: r.name,
          active_count: active,
          total_count: r.total,
          active_rate: r.total > 0 ? parseFloat((active / r.total).toFixed(4)) : 0
        };
      });
      return result.sort((a, b) => b.active_count - a.active_count);
    }

    const [collegeStats, majorStats, gradeStats] = await Promise.all([
      getActiveStats('college_name'),
      getActiveStats('major_name'),
      getGradeActiveStats()
    ]);

    res.json({
      status: "ok",
      data: {
        college_active: collegeStats,
        major_active: majorStats,
        grade_active: gradeStats
      }
    });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

// Notifications: Create
router.post("/notifications", async (req, res) => {
  if (req.user.role_code < 2) {
    return res.status(403).json({ status: "error", message: "权限不足，需要管理员权限" });
  }

  try {
    const { title, content, type } = req.body;
    const publisher_id = req.user.id;

    if (!title || !content || !type) {
      return res.status(400).json({ status: "error", message: "请提供标题、内容和类型" });
    }

    if (![1, 2, 3, 4].includes(type)) {
      return res.status(400).json({ status: "error", message: "无效的通知类型" });
    }

    const [result] = await pool.execute(
      "INSERT INTO official_notifications (title, content, type, publisher_id) VALUES (?, ?, ?, ?)",
      [title, content, type, publisher_id]
    );

    res.json({
      status: "ok",
      message: "通知发布成功",
      data: { id: result.insertId }
    });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});



// Notifications: Delete (Soft Delete)
router.delete("/notifications/:id", async (req, res) => {
  if (req.user.role_code < 2) {
    return res.status(403).json({ status: "error", message: "权限不足，需要管理员权限" });
  }

  try {
    const notificationId = req.params.id;
    await pool.execute("UPDATE official_notifications SET status = 0 WHERE id = ?", [notificationId]);
    res.json({ status: "ok", message: "通知已撤回" });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

module.exports = router;
