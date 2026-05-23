require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();

app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173",
  credentials: true
}));

app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "bida_manager",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

function ok(res, data = null, message = "OK") {
  return res.json({ success: true, message, data });
}

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role
    },
    process.env.JWT_SECRET || "change_this_secret_key",
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

async function auth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;

    if (!token) {
      return fail(res, 401, "Chưa đăng nhập");
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || "change_this_secret_key");

    const [rows] = await pool.query(
      "SELECT id, username, full_name, role, created_at FROM users WHERE id = ?",
      [decoded.id]
    );

    if (!rows.length) {
      return fail(res, 401, "Token không hợp lệ");
    }

    req.user = rows[0];
    next();
  } catch (err) {
    return fail(res, 401, "Phiên đăng nhập hết hạn hoặc không hợp lệ");
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== "admin") {
    return fail(res, 403, "Chỉ admin được phép thao tác");
  }

  next();
}

function parseMoney(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parsePositiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

async function recalculateSession(conn, sessionId, discount = null) {
  const [[session]] = await conn.query(
    `SELECT s.*, t.hourly_rate
     FROM sessions s
     JOIN billiard_tables t ON t.id = s.table_id
     WHERE s.id = ?`,
    [sessionId]
  );

  if (!session) {
    throw new Error("Không tìm thấy phiên chơi");
  }

  const endTime = session.end_time ? new Date(session.end_time) : new Date();
  const startTime = new Date(session.start_time);
  const minutes = Math.max(0, Math.ceil((endTime - startTime) / 60000));
  const hours = minutes / 60;

  const tableTotal = Math.round(hours * Number(session.hourly_rate));

  const [[productRow]] = await conn.query(
    "SELECT COALESCE(SUM(total), 0) AS product_total FROM session_items WHERE session_id = ?",
    [sessionId]
  );

  const productTotal = Number(productRow.product_total || 0);
  const finalDiscount = discount === null ? Number(session.discount || 0) : parseMoney(discount);
  const grandTotal = Math.max(0, tableTotal + productTotal - finalDiscount);

  await conn.query(
    `UPDATE sessions
     SET table_total = ?, product_total = ?, discount = ?, grand_total = ?
     WHERE id = ?`,
    [tableTotal, productTotal, finalDiscount, grandTotal, sessionId]
  );

  const [[updated]] = await conn.query(
    `SELECT s.*, t.name AS table_name, c.name AS customer_name, u.full_name AS user_name
     FROM sessions s
     JOIN billiard_tables t ON t.id = s.table_id
     LEFT JOIN customers c ON c.id = s.customer_id
     JOIN users u ON u.id = s.user_id
     WHERE s.id = ?`,
    [sessionId]
  );

  return updated;
}

app.get("/api/health", async (req, res) => {
  const [[row]] = await pool.query("SELECT NOW() AS now");
  return ok(res, row, "API đang chạy");
});

/**
 * AUTH
 */
app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return fail(res, 400, "Vui lòng nhập username và password");
    }

    const [rows] = await pool.query(
      "SELECT * FROM users WHERE username = ?",
      [username]
    );

    if (!rows.length) {
      return fail(res, 401, "Sai tài khoản hoặc mật khẩu");
    }

    const user = rows[0];
    const matched = await bcrypt.compare(password, user.password_hash);

    if (!matched) {
      return fail(res, 401, "Sai tài khoản hoặc mật khẩu");
    }

    const safeUser = {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role
    };

    return ok(res, {
      token: signToken(user),
      user: safeUser
    }, "Đăng nhập thành công");
  } catch (err) {
    return fail(res, 500, err.message);
  }
});

app.get("/api/auth/me", auth, async (req, res) => {
  return ok(res, req.user);
});

app.post("/api/auth/register", auth, adminOnly, async (req, res) => {
  try {
    const { username, password, full_name, role = "staff" } = req.body;

    if (!username || !password || !full_name) {
      return fail(res, 400, "Thiếu username, password hoặc full_name");
    }

    if (!["admin", "staff"].includes(role)) {
      return fail(res, 400, "Role không hợp lệ");
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      `INSERT INTO users (username, password_hash, full_name, role)
       VALUES (?, ?, ?, ?)`,
      [username, passwordHash, full_name, role]
    );

    return ok(res, { id: result.insertId }, "Tạo tài khoản thành công");
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return fail(res, 409, "Username đã tồn tại");
    }

    return fail(res, 500, err.message);
  }
});

/**
 * TABLES
 */
app.get("/api/tables", auth, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT *
     FROM billiard_tables
     WHERE name REGEXP '^(VIP|A|B)-[0-9]+$'
     ORDER BY
       CASE
         WHEN name LIKE 'VIP-%' THEN 1
         WHEN name LIKE 'A-%' THEN 2
         WHEN name LIKE 'B-%' THEN 3
         ELSE 4
       END,
       CAST(SUBSTRING_INDEX(name, '-', -1) AS UNSIGNED) ASC`
  );

  return ok(res, rows);
});

app.post("/api/tables", auth, adminOnly, async (req, res) => {
  try {
    const { name, hourly_rate = 0, status = "available" } = req.body;

    if (!name) {
      return fail(res, 400, "Tên bàn không được trống");
    }

    if (!["available", "playing", "maintenance"].includes(status)) {
      return fail(res, 400, "Trạng thái bàn không hợp lệ");
    }

    const [result] = await pool.query(
      `INSERT INTO billiard_tables (name, hourly_rate, status)
       VALUES (?, ?, ?)`,
      [name, parseMoney(hourly_rate), status]
    );

    return ok(res, { id: result.insertId }, "Tạo bàn thành công");
  } catch (err) {
    return fail(res, 500, err.message);
  }
});

app.put("/api/tables/:id", auth, adminOnly, async (req, res) => {
  try {
    const id = parsePositiveInt(Number(req.params.id));
    const { name, hourly_rate, status } = req.body;

    if (!id) {
      return fail(res, 400, "ID không hợp lệ");
    }

    if (!name) {
      return fail(res, 400, "Tên bàn không được trống");
    }

    if (!["available", "playing", "maintenance"].includes(status)) {
      return fail(res, 400, "Trạng thái bàn không hợp lệ");
    }

    await pool.query(
      `UPDATE billiard_tables
       SET name = ?, hourly_rate = ?, status = ?
       WHERE id = ?`,
      [name, parseMoney(hourly_rate), status, id]
    );

    return ok(res, null, "Cập nhật bàn thành công");
  } catch (err) {
    return fail(res, 500, err.message);
  }
});

app.delete("/api/tables/:id", auth, adminOnly, async (req, res) => {
  try {
    const id = parsePositiveInt(Number(req.params.id));

    if (!id) {
      return fail(res, 400, "ID không hợp lệ");
    }

    await pool.query("DELETE FROM billiard_tables WHERE id = ?", [id]);

    return ok(res, null, "Xóa bàn thành công");
  } catch (err) {
    return fail(res, 500, "Không thể xóa bàn đã có dữ liệu liên quan");
  }
});

/**
 * CUSTOMERS
 */
app.get("/api/customers", auth, async (req, res) => {
  const keyword = `%${req.query.q || ""}%`;

  const [rows] = await pool.query(
    `SELECT *
     FROM customers
     WHERE name LIKE ? OR phone LIKE ?
     ORDER BY id DESC`,
    [keyword, keyword]
  );

  return ok(res, rows);
});

app.post("/api/customers", auth, async (req, res) => {
  try {
    const { name, phone = "", note = "" } = req.body;

    if (!name) {
      return fail(res, 400, "Tên khách hàng không được trống");
    }

    const [result] = await pool.query(
      `INSERT INTO customers (name, phone, note)
       VALUES (?, ?, ?)`,
      [name, phone, note]
    );

    return ok(res, { id: result.insertId }, "Tạo khách hàng thành công");
  } catch (err) {
    return fail(res, 500, err.message);
  }
});

app.put("/api/customers/:id", auth, async (req, res) => {
  try {
    const id = parsePositiveInt(Number(req.params.id));
    const { name, phone = "", note = "" } = req.body;

    if (!id) {
      return fail(res, 400, "ID không hợp lệ");
    }

    if (!name) {
      return fail(res, 400, "Tên khách hàng không được trống");
    }

    await pool.query(
      `UPDATE customers
       SET name = ?, phone = ?, note = ?
       WHERE id = ?`,
      [name, phone, note, id]
    );

    return ok(res, null, "Cập nhật khách hàng thành công");
  } catch (err) {
    return fail(res, 500, err.message);
  }
});

app.delete("/api/customers/:id", auth, adminOnly, async (req, res) => {
  try {
    const id = parsePositiveInt(Number(req.params.id));

    if (!id) {
      return fail(res, 400, "ID không hợp lệ");
    }

    await pool.query("DELETE FROM customers WHERE id = ?", [id]);

    return ok(res, null, "Xóa khách hàng thành công");
  } catch (err) {
    return fail(res, 500, "Không thể xóa khách hàng đã có dữ liệu liên quan");
  }
});

/**
 * PRODUCTS
 */
app.post("/api/products", auth, adminOnly, async (req, res) => {
  try {
    const {
      name,
      category = "Food & Beverage",
      price = 0,
      stock = 0,
      unit = "item",
      min_stock = 5,
      active = 1
    } = req.body;

    if (!name) {
      return fail(res, 400, "Ten san pham khong duoc trong");
    }

    const [result] = await pool.query(
      `INSERT INTO products
       (name, category, price, stock, unit, min_stock, active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        category,
        parseMoney(price),
        Number(stock || 0),
        unit,
        Number(min_stock || 0),
        active ? 1 : 0
      ]
    );

    return ok(res, { id: result.insertId }, "Tao san pham thanh cong");
  } catch (err) {
    return fail(res, 500, err.message);
  }
});

app.post("/api/products", auth, adminOnly, async (req, res) => {
  try {
    const { name, price = 0, stock = 0, unit = "item", active = 1 } = req.body;

    if (!name) {
      return fail(res, 400, "Tên sản phẩm không được trống");
    }

    const [result] = await pool.query(
      `INSERT INTO products (name, price, stock, unit, active)
       VALUES (?, ?, ?, ?, ?)`,
      [name, parseMoney(price), Number(stock || 0), unit, active ? 1 : 0]
    );

    return ok(res, { id: result.insertId }, "Tạo sản phẩm thành công");
  } catch (err) {
    return fail(res, 500, err.message);
  }
});

app.put("/api/products/:id", auth, adminOnly, async (req, res) => {
  try {
    const id = parsePositiveInt(Number(req.params.id));

    const {
      name,
      category = "Food & Beverage",
      price = 0,
      stock = 0,
      unit = "item",
      min_stock = 5,
      active = 1
    } = req.body;

    if (!id) {
      return fail(res, 400, "ID khong hop le");
    }

    if (!name) {
      return fail(res, 400, "Ten san pham khong duoc trong");
    }

    await pool.query(
      `UPDATE products
       SET name = ?,
           category = ?,
           price = ?,
           stock = ?,
           unit = ?,
           min_stock = ?,
           active = ?
       WHERE id = ?`,
      [
        name,
        category,
        parseMoney(price),
        Number(stock || 0),
        unit,
        Number(min_stock || 0),
        active ? 1 : 0,
        id
      ]
    );

    return ok(res, null, "Cap nhat san pham thanh cong");
  } catch (err) {
    return fail(res, 500, err.message);
  }
});

app.delete("/api/products/:id", auth, adminOnly, async (req, res) => {
  try {
    const id = parsePositiveInt(Number(req.params.id));

    if (!id) {
      return fail(res, 400, "ID không hợp lệ");
    }

    await pool.query("UPDATE products SET active = 0 WHERE id = ?", [id]);

    return ok(res, null, "Đã ẩn sản phẩm");
  } catch (err) {
    return fail(res, 500, err.message);
  }
});

/**
 * SESSIONS
 */
app.get("/api/sessions", auth, async (req, res) => {
  const status = req.query.status;

  const params = [];
  let where = "";

  if (status && ["open", "closed"].includes(status)) {
    where = "WHERE s.status = ?";
    params.push(status);
  }

  const [rows] = await pool.query(
    `SELECT s.*, t.name AS table_name, c.name AS customer_name, u.full_name AS user_name
     FROM sessions s
     JOIN billiard_tables t ON t.id = s.table_id
     LEFT JOIN customers c ON c.id = s.customer_id
     JOIN users u ON u.id = s.user_id
     ${where}
     ORDER BY s.id DESC`,
    params
  );

  return ok(res, rows);
});

app.get("/api/sessions/:id", auth, async (req, res) => {
  const id = parsePositiveInt(Number(req.params.id));

  if (!id) {
    return fail(res, 400, "ID không hợp lệ");
  }

  const [[session]] = await pool.query(
    `SELECT s.*, t.name AS table_name, c.name AS customer_name, u.full_name AS user_name
     FROM sessions s
     JOIN billiard_tables t ON t.id = s.table_id
     LEFT JOIN customers c ON c.id = s.customer_id
     JOIN users u ON u.id = s.user_id
     WHERE s.id = ?`,
    [id]
  );

  if (!session) {
    return fail(res, 404, "Không tìm thấy phiên chơi");
  }

  const [items] = await pool.query(
    `SELECT si.*, p.name AS product_name, p.unit
     FROM session_items si
     JOIN products p ON p.id = si.product_id
     WHERE si.session_id = ?
     ORDER BY si.id DESC`,
    [id]
  );

  return ok(res, { session, items });
});

app.post("/api/sessions/start", auth, async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const { table_id, customer_id = null } = req.body;

    if (!parsePositiveInt(Number(table_id))) {
      return fail(res, 400, "table_id không hợp lệ");
    }

    await conn.beginTransaction();

    const [[table]] = await conn.query(
      "SELECT * FROM billiard_tables WHERE id = ? FOR UPDATE",
      [table_id]
    );

    if (!table) {
      await conn.rollback();
      return fail(res, 404, "Không tìm thấy bàn");
    }

    if (table.status !== "available") {
      await conn.rollback();
      return fail(res, 409, "Bàn hiện không trống");
    }

    const [result] = await conn.query(
      `INSERT INTO sessions (table_id, customer_id, user_id, start_time, status)
       VALUES (?, ?, ?, NOW(), 'open')`,
      [table_id, customer_id || null, req.user.id]
    );

    await conn.query(
      "UPDATE billiard_tables SET status = 'playing' WHERE id = ?",
      [table_id]
    );

    await conn.commit();

    return ok(res, { id: result.insertId }, "Bắt đầu phiên chơi thành công");
  } catch (err) {
    await conn.rollback();
    return fail(res, 500, err.message);
  } finally {
    conn.release();
  }
});

app.post("/api/sessions/:id/items", auth, async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const sessionId = parsePositiveInt(Number(req.params.id));
    const productId = parsePositiveInt(Number(req.body.product_id));
    const quantity = parsePositiveInt(Number(req.body.quantity || 1));

    if (!sessionId || !productId || !quantity) {
      return fail(res, 400, "session_id, product_id hoặc quantity không hợp lệ");
    }

    await conn.beginTransaction();

    const [[session]] = await conn.query(
      "SELECT * FROM sessions WHERE id = ? AND status = 'open' FOR UPDATE",
      [sessionId]
    );

    if (!session) {
      await conn.rollback();
      return fail(res, 404, "Không tìm thấy phiên đang mở");
    }

    const [[product]] = await conn.query(
      "SELECT * FROM products WHERE id = ? AND active = 1 FOR UPDATE",
      [productId]
    );

    if (!product) {
      await conn.rollback();
      return fail(res, 404, "Không tìm thấy sản phẩm");
    }

    if (product.stock < quantity) {
      await conn.rollback();
      return fail(res, 409, "Không đủ tồn kho");
    }

    const price = Number(product.price);
    const total = price * quantity;

    await conn.query(
      `INSERT INTO session_items (session_id, product_id, quantity, price, total)
       VALUES (?, ?, ?, ?, ?)`,
      [sessionId, productId, quantity, price, total]
    );

    await conn.query(
      "UPDATE products SET stock = stock - ? WHERE id = ?",
      [quantity, productId]
    );

    const updated = await recalculateSession(conn, sessionId);

    await conn.commit();

    return ok(res, updated, "Thêm món thành công");
  } catch (err) {
    await conn.rollback();
    return fail(res, 500, err.message);
  } finally {
    conn.release();
  }
});

app.delete("/api/sessions/:sessionId/items/:itemId", auth, async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const sessionId = parsePositiveInt(Number(req.params.sessionId));
    const itemId = parsePositiveInt(Number(req.params.itemId));

    if (!sessionId || !itemId) {
      return fail(res, 400, "ID không hợp lệ");
    }

    await conn.beginTransaction();

    const [[item]] = await conn.query(
      `SELECT *
       FROM session_items
       WHERE id = ? AND session_id = ?
       FOR UPDATE`,
      [itemId, sessionId]
    );

    if (!item) {
      await conn.rollback();
      return fail(res, 404, "Không tìm thấy món");
    }

    await conn.query(
      "DELETE FROM session_items WHERE id = ?",
      [itemId]
    );

    await conn.query(
      "UPDATE products SET stock = stock + ? WHERE id = ?",
      [item.quantity, item.product_id]
    );

    const updated = await recalculateSession(conn, sessionId);

    await conn.commit();

    return ok(res, updated, "Xóa món thành công");
  } catch (err) {
    await conn.rollback();
    return fail(res, 500, err.message);
  } finally {
    conn.release();
  }
});

app.post("/api/sessions/:id/close", auth, async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const sessionId = parsePositiveInt(Number(req.params.id));
    const discount = parseMoney(req.body.discount || 0);

    if (!sessionId) {
      return fail(res, 400, "ID không hợp lệ");
    }

    await conn.beginTransaction();

    const [[session]] = await conn.query(
      "SELECT * FROM sessions WHERE id = ? AND status = 'open' FOR UPDATE",
      [sessionId]
    );

    if (!session) {
      await conn.rollback();
      return fail(res, 404, "Không tìm thấy phiên đang mở");
    }

    await conn.query(
      `UPDATE sessions
       SET end_time = NOW(), status = 'closed', discount = ?
       WHERE id = ?`,
      [discount, sessionId]
    );

    const updated = await recalculateSession(conn, sessionId, discount);

    await conn.query(
      "UPDATE billiard_tables SET status = 'available' WHERE id = ?",
      [session.table_id]
    );

    await conn.commit();

    return ok(res, updated, "Thanh toán thành công");
  } catch (err) {
    await conn.rollback();
    return fail(res, 500, err.message);
  } finally {
    conn.release();
  }
});

/**
 * DASHBOARD
 */
app.get("/api/dashboard/summary", auth, async (req, res) => {
  const [[today]] = await pool.query(
    `SELECT
       COUNT(*) AS closed_sessions,
       COALESCE(SUM(grand_total), 0) AS revenue
     FROM sessions
     WHERE status = 'closed'
       AND DATE(end_time) = CURDATE()`
  );

  const [[open]] = await pool.query(
    "SELECT COUNT(*) AS open_sessions FROM sessions WHERE status = 'open'"
  );

  const [[tables]] = await pool.query(
    `SELECT
       COUNT(*) AS total_tables,
       SUM(status = 'available') AS available_tables,
       SUM(status = 'playing') AS playing_tables,
       SUM(status = 'maintenance') AS maintenance_tables
     FROM billiard_tables`
  );

  const [recentSessions] = await pool.query(
    `SELECT s.*, t.name AS table_name, c.name AS customer_name
     FROM sessions s
     JOIN billiard_tables t ON t.id = s.table_id
     LEFT JOIN customers c ON c.id = s.customer_id
     ORDER BY s.id DESC
     LIMIT 10`
  );

  return ok(res, {
    today,
    open,
    tables,
    recent_sessions: recentSessions
  });
});
app.get("/api/employees", auth, async (req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM employees ORDER BY id DESC"
  );

  return ok(res, rows);
});

app.post("/api/employees", auth, adminOnly, async (req, res) => {
  const { name, position } = req.body;

  if (!name || !position) {
    return fail(res, 400, "Missing name or position");
  }

  const [result] = await pool.query(
    "INSERT INTO employees (name, position) VALUES (?, ?)",
    [name, position]
  );

  return ok(res, { id: result.insertId }, "Employee created");
});

app.delete("/api/employees/:id", auth, adminOnly, async (req, res) => {
  const id = Number(req.params.id);

  await pool.query(
    "DELETE FROM employee_assignments WHERE employee_id = ?",
    [id]
  );

  await pool.query(
    "DELETE FROM salaries WHERE employee_id = ?",
    [id]
  );

  await pool.query(
    "DELETE FROM employees WHERE id = ?",
    [id]
  );

  return ok(res, null, "Employee deleted");
});

app.get("/api/employee-assignments", auth, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT
       employee_id AS employeeId,
       table_id AS tableId
     FROM employee_assignments
     ORDER BY employee_id ASC`
  );

  return ok(res, rows);
});

app.post("/api/employee-assignments", auth, async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const employeeId = Number(req.body.employeeId);
    const tableIds = Array.isArray(req.body.tableIds)
      ? req.body.tableIds.map(Number)
      : [];

    if (!employeeId) {
      return fail(res, 400, "Invalid employeeId");
    }

    await conn.beginTransaction();

    await conn.query(
      "DELETE FROM employee_assignments WHERE employee_id = ?",
      [employeeId]
    );

    for (const tableId of tableIds) {
      await conn.query(
        `INSERT INTO employee_assignments (employee_id, table_id)
         VALUES (?, ?)`,
        [employeeId, tableId]
      );
    }

    await conn.commit();

    return ok(res, null, "Assignment saved");
  } catch (err) {
    await conn.rollback();
    return fail(res, 500, err.message);
  } finally {
    conn.release();
  }
});

app.delete("/api/employee-assignments/:employeeId", auth, async (req, res) => {
  await pool.query(
    "DELETE FROM employee_assignments WHERE employee_id = ?",
    [Number(req.params.employeeId)]
  );

  return ok(res, null, "Assignment cleared");
});

app.get("/api/salaries", auth, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT
       employee_id AS employeeId,
       base_salary AS baseSalary,
       hours_worked AS hoursWorked,
       bonus,
       total_salary AS totalSalary
     FROM salaries
     ORDER BY employee_id ASC`
  );

  return ok(res, rows);
});

app.post("/api/salaries", auth, async (req, res) => {
  const {
    employeeId,
    baseSalary,
    hoursWorked,
    bonus,
    totalSalary,
  } = req.body;

  if (!employeeId) {
    return fail(res, 400, "Invalid employeeId");
  }

  await pool.query(
    `INSERT INTO salaries
     (employee_id, base_salary, hours_worked, bonus, total_salary)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       base_salary = VALUES(base_salary),
       hours_worked = VALUES(hours_worked),
       bonus = VALUES(bonus),
       total_salary = VALUES(total_salary)`,
    [
      employeeId,
      Number(baseSalary || 0),
      Number(hoursWorked || 0),
      Number(bonus || 0),
      Number(totalSalary || 0),
    ]
  );

  return ok(res, null, "Salary saved");
});

app.post("/api/command", auth, adminOnly, async (req, res) => {
  return ok(res, {
    output: "Command API disabled for safety",
    commands: req.body.commands || [],
  });
});
app.use((req, res) => {
  return fail(res, 404, "Không tìm thấy API");
});

const port = Number(process.env.PORT || 5000);

app.listen(port, () => {
  console.log(`Bida Manager API running at http://localhost:${port}`);
});