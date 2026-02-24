const crypto = require("crypto");
const express = require("express");
const pool = require("../db/pool");

const router = express.Router();

const normalizeText = (value) => {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? "" : value;
  }
  return String(value);
};

const normalizeNumber = (value, defaultValue) => {
  if (value === undefined || value === null) {
    return defaultValue;
  }
  if (typeof value === "string" && value.trim() === "") {
    return defaultValue;
  }
  const numberValue = Number(value);
  return Number.isNaN(numberValue) ? defaultValue : numberValue;
};

const normalizeNullableNumber = (value) => {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === "string" && value.trim() === "") {
    return null;
  }
  const numberValue = Number(value);
  return Number.isNaN(numberValue) ? null : numberValue;
};

router.post("/login", async (req, res) => {
  let connection;
  let inTransaction = false;
  try {
    connection = await pool.getConnection();
    const body = req.body || {};
    const payload = {
      student_no: normalizeText(body.student_no),
      name: normalizeText(body.name),
      class_name: normalizeText(body.class_name),
      major_name: normalizeText(body.major_name),
      college_name: normalizeText(body.college_name),
      campus_name: normalizeText(body.campus_name),
      gender: normalizeText(body.gender),
      origin_place: normalizeText(body.origin_place),
      qq: normalizeText(body.qq),
      role_code: normalizeNumber(body.role_code, 1),
      current_token_id: normalizeNullableNumber(body.current_token_id),
      status: normalizeNumber(body.status, 1)
    };

    await connection.beginTransaction();
    inTransaction = true;

    const [foundRows] = await connection.execute(
      "SELECT id FROM users WHERE student_no = ? LIMIT 1 FOR UPDATE",
      [payload.student_no]
    );

    let userId = null;
    let isNewUser = false;

    if (foundRows.length === 0) {
      const [insertResult] = await connection.execute(
        "INSERT INTO users (student_no, name, class_name, major_name, college_name, campus_name, gender, origin_place, qq, role_code, current_token_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          payload.student_no,
          payload.name,
          payload.class_name,
          payload.major_name,
          payload.college_name,
          payload.campus_name,
          payload.gender,
          payload.origin_place,
          payload.qq,
          payload.role_code,
          payload.current_token_id,
          payload.status
        ]
      );
      userId = insertResult.insertId;
      isNewUser = true;
    } else {
      userId = foundRows[0].id;
    }

    const tempToken = `pending-${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
    const [tokenInsertResult] = await connection.execute(
      "INSERT INTO auth_tokens (token) VALUES (?)",
      [tempToken]
    );
    const tokenId = tokenInsertResult.insertId;
    const signature = crypto.randomBytes(24).toString("hex");
    const token = `${userId}.${tokenId}.${signature}`;

    await connection.execute("UPDATE auth_tokens SET token = ? WHERE id = ?", [token, tokenId]);
    await connection.execute("UPDATE users SET current_token_id = ? WHERE id = ?", [
      tokenId,
      userId
    ]);

    await connection.commit();

    res.status(200).json({
      status: "ok",
      data: {
        user_id: userId,
        token,
        is_new_user: isNewUser
      }
    });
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

module.exports = router;
