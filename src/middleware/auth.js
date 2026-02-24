const pool = require("../db/pool");

const extractToken = (req) => {
  const authorization = req.headers.authorization;
  if (authorization) {
    const text = String(authorization);
    if (text.toLowerCase().startsWith("bearer ")) {
      return text.slice(7).trim();
    }
    return text.trim();
  }
  const headerToken = req.headers.token || req.headers["x-token"];
  if (headerToken) {
    return String(headerToken).trim();
  }
  return "";
};

const authGateway = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) {
      res.status(401).json({ status: "error", message: "未认证" });
      return;
    }

    const parts = token.split(".");
    if (parts.length !== 3) {
      res.status(401).json({ status: "error", message: "未认证" });
      return;
    }

    const userId = Number(parts[0]);
    const tokenId = Number(parts[1]);
    if (!Number.isInteger(userId) || !Number.isInteger(tokenId)) {
      res.status(401).json({ status: "error", message: "未认证" });
      return;
    }

    const [tokenRows] = await pool.query("SELECT id FROM auth_tokens WHERE token = ? LIMIT 1", [
      token
    ]);
    if (tokenRows.length === 0 || tokenRows[0].id !== tokenId) {
      res.status(401).json({ status: "error", message: "未认证" });
      return;
    }

    const [userRows] = await pool.query(
      "SELECT id, role_code FROM users WHERE id = ? AND current_token_id = ? LIMIT 1",
      [userId, tokenId]
    );
    if (userRows.length === 0) {
      res.status(401).json({ status: "error", message: "未认证" });
      return;
    }

    // Add role_code to user object for easier access
    req.user = { id: userId, token_id: tokenId, role_code: userRows[0].role_code };
    req.token = token;
    next();
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
};

module.exports = {
  extractToken,
  authGateway
};
