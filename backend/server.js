const express = require("express");
const cors = require("cors");
const db = require("./database");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const runAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });

const allAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });

const getAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/dashboard", async (req, res) => {
  try {
    const [revenueRow] = await allAsync(
      "SELECT COALESCE(SUM(total_amount), 0) AS totalRevenue, COUNT(*) AS totalOrders FROM orders"
    );
    const [customerRow] = await allAsync(
      "SELECT COUNT(*) AS totalCustomers FROM customers"
    );
    const [stockRow] = await allAsync(`
      SELECT
        COUNT(*) AS totalProducts,
        COALESCE(SUM(stock), 0) AS totalStock,
        SUM(CASE WHEN stock > 0 AND stock <= 10 THEN 1 ELSE 0 END) AS lowStock,
        SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END) AS outOfStock
      FROM products
    `);

    const recentOrders = await allAsync(`
      SELECT o.id, o.order_number, c.name AS customer_name, p.name AS product_name,
             o.quantity, o.total_amount, o.payment_status, o.status, o.order_date
      FROM orders o
      JOIN customers c ON c.id = o.customer_id
      JOIN products p ON p.id = o.product_id
      ORDER BY o.id DESC
      LIMIT 10
    `);

    res.json({
      kpis: {
        totalRevenue: revenueRow.totalRevenue,
        totalOrders: revenueRow.totalOrders,
        totalCustomers: customerRow.totalCustomers,
        totalProducts: stockRow.totalProducts,
        totalStock: stockRow.totalStock,
        lowStock: stockRow.lowStock || 0,
        outOfStock: stockRow.outOfStock || 0
      },
      recentOrders
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/products", async (req, res) => {
  try {
    const rows = await allAsync("SELECT * FROM products ORDER BY id DESC");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/products", async (req, res) => {
  try {
    const { name, sku, category, price, stock = 0, status = "Active" } = req.body;
    if (!name || !sku || !category || price == null) {
      return res.status(400).json({ error: "name, sku, category, and price are required" });
    }
    const result = await runAsync(
      "INSERT INTO products (name, sku, category, price, stock, status) VALUES (?, ?, ?, ?, ?, ?)",
      [name, sku, category, Number(price), Number(stock), status]
    );
    const created = await getAsync("SELECT * FROM products WHERE id = ?", [result.id]);
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put("/api/products/:id", async (req, res) => {
  try {
    const existing = await getAsync("SELECT * FROM products WHERE id = ?", [req.params.id]);
    if (!existing) return res.status(404).json({ error: "Product not found" });

    const { name, sku, category, price, stock, status } = req.body;
    const nextStock = stock != null ? Number(stock) : existing.stock;
    const computedStatus =
      status ?? (nextStock === 0 ? "Out of Stock" : nextStock <= 10 ? "Low Stock" : "Active");

    await runAsync(
      `UPDATE products
       SET name = ?, sku = ?, category = ?, price = ?, stock = ?, status = ?
       WHERE id = ?`,
      [
        name ?? existing.name,
        sku ?? existing.sku,
        category ?? existing.category,
        price != null ? Number(price) : existing.price,
        nextStock,
        computedStatus,
        req.params.id
      ]
    );
    const updated = await getAsync("SELECT * FROM products WHERE id = ?", [req.params.id]);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete("/api/products/:id", async (req, res) => {
  try {
    const result = await runAsync("DELETE FROM products WHERE id = ?", [req.params.id]);
    if (result.changes === 0) return res.status(404).json({ error: "Product not found" });
    res.json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/customers", async (req, res) => {
  try {
    const rows = await allAsync("SELECT * FROM customers ORDER BY id DESC");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/customers", async (req, res) => {
  try {
    const { name, email, phone = "", city = "" } = req.body;
    if (!name || !email) {
      return res.status(400).json({ error: "name and email are required" });
    }
    const result = await runAsync(
      "INSERT INTO customers (name, email, phone, city) VALUES (?, ?, ?, ?)",
      [name, email, phone, city]
    );
    const created = await getAsync("SELECT * FROM customers WHERE id = ?", [result.id]);
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/orders", async (req, res) => {
  try {
    const rows = await allAsync(`
      SELECT o.*, c.name AS customer_name, p.name AS product_name
      FROM orders o
      JOIN customers c ON c.id = o.customer_id
      JOIN products p ON p.id = o.product_id
      ORDER BY o.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch("/api/orders/:id/status", async (req, res) => {
  try {
    const { status, payment_status } = req.body;
    const existing = await getAsync("SELECT * FROM orders WHERE id = ?", [req.params.id]);
    if (!existing) return res.status(404).json({ error: "Order not found" });

    await runAsync(
      "UPDATE orders SET status = ?, payment_status = ? WHERE id = ?",
      [status ?? existing.status, payment_status ?? existing.payment_status, req.params.id]
    );
    const updated = await getAsync("SELECT * FROM orders WHERE id = ?", [req.params.id]);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});