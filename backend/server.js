require("dotenv").config();

const express = require("express");
const cors = require("cors");
const db = require("./database");
const { rateLimit } = require("express-rate-limit");

const authRoutes = require("./routes/auth");

const {
  router: checkoutRoutes,
  initializeCheckout,
  readOrders,
} = require("./routes/checkout");

const {
  authenticateToken,
  isAdmin,
  isCustomer,
} = require("./middleware/authMiddleware");

const app = express();
const PORT = process.env.PORT || 5000;

// =====================================
// CHECK ENVIRONMENT VARIABLES
// =====================================

if (!process.env.JWT_SECRET) {
  throw new Error(
    "JWT_SECRET is missing in .env file"
  );
}

// =====================================
// MIDDLEWARE
// =====================================

app.use(cors());
app.use(express.json());

// Authentication rate limiter
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: {
    message: "Too many attempts. Try again later.",
  },
});

// =====================================
// PUBLIC APIs
// =====================================

// Authentication
app.use("/api/auth", authLimiter, authRoutes);

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "EasyMart backend is running",
  });
});

// =====================================
// AUTHENTICATION PROTECTION
// =====================================

app.use("/api", authenticateToken);

// Customer checkout and order history
app.use(
  "/api/customer",
  isCustomer,
  checkoutRoutes
);

// Admin and customer permissions
app.use("/api", (req, res, next) => {
  // Both admin and customer can view products
  if (
    req.method === "GET" &&
    req.path === "/products" &&
    ["admin", "customer"].includes(req.user?.role)
  ) {
    return next();
  }

  // Remaining APIs require admin access
  return isAdmin(req, res, next);
});

// =====================================
// DATABASE HELPER FUNCTIONS
// =====================================

const runAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) {
        reject(err);
      } else {
        resolve({
          id: this.lastID,
          changes: this.changes,
        });
      }
    });
  });

const allAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });

const getAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });

// =====================================
// STOCK STATUS HELPER
// =====================================

function getStockStatus(stock) {
  if (stock === 0) return "Out of Stock";
  if (stock <= 10) return "Low Stock";
  return "Active";
}

// =====================================
// DASHBOARD API
// =====================================

app.get("/api/dashboard", async (req, res) => {
  try {
    const revenueRow = await getAsync(`
      SELECT
        COALESCE(SUM(total_amount), 0) AS totalRevenue,
        COUNT(*) AS totalOrders
      FROM orders
    `);

    const customerRow = await getAsync(`
      SELECT COUNT(*) AS totalCustomers
      FROM customers
    `);

    const stockRow = await getAsync(`
      SELECT
        COUNT(*) AS totalProducts,

        COALESCE(SUM(stock), 0) AS totalStock,

        COALESCE(
          SUM(
            CASE
              WHEN stock > 0 AND stock <= 10
              THEN 1 ELSE 0
            END
          ), 0
        ) AS lowStock,

        COALESCE(
          SUM(
            CASE
              WHEN stock = 0
              THEN 1 ELSE 0
            END
          ), 0
        ) AS outOfStock

      FROM products
    `);

    const allOrders = await readOrders(db);

    const recentOrders = allOrders
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, 10);

    res.json({
      kpis: {
        totalRevenue: revenueRow.totalRevenue,
        totalOrders: revenueRow.totalOrders,
        totalCustomers: customerRow.totalCustomers,
        totalProducts: stockRow.totalProducts,
        totalStock: stockRow.totalStock,
        lowStock: stockRow.lowStock,
        outOfStock: stockRow.outOfStock,
      },
      recentOrders,
    });

  } catch (err) {
    console.error("Dashboard error:", err);

    res.status(500).json({
      error: "Failed to load dashboard",
    });
  }
});

// =====================================
// PRODUCTS APIs
// =====================================

// GET ALL PRODUCTS

app.get("/api/products", async (req, res) => {
  try {
    const rows = await allAsync(`
      SELECT *
      FROM products
      ORDER BY id DESC
    `);

    res.json(rows);

  } catch (err) {
    console.error("Products error:", err);

    res.status(500).json({
      error: "Failed to load products",
    });
  }
});

// ADD PRODUCT

app.post("/api/products", async (req, res) => {
  try {
    const {
      name,
      sku,
      category,
      price,
      stock = 0,
      status,
    } = req.body;

    if (
      typeof name !== "string" ||
      typeof sku !== "string" ||
      typeof category !== "string" ||
      !name.trim() ||
      !sku.trim() ||
      !category.trim() ||
      price == null ||
      String(price).trim() === ""
    ) {
      return res.status(400).json({
        error: "Name, SKU, category and price are required",
      });
    }

    const productPrice = Number(price);
    const productStock = Number(stock);

    if (
      !Number.isFinite(productPrice) ||
      productPrice < 0 ||
      !Number.isSafeInteger(productStock) ||
      productStock < 0
    ) {
      return res.status(400).json({
        error: "Invalid price or stock",
      });
    }

    const productStatus =
      status || getStockStatus(productStock);

    const result = await runAsync(
      `INSERT INTO products
       (name, sku, category, price, stock, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        sku.trim(),
        category.trim(),
        productPrice,
        productStock,
        productStatus,
      ]
    );

    const created = await getAsync(
      "SELECT * FROM products WHERE id = ?",
      [result.id]
    );

    res.status(201).json(created);

  } catch (err) {
    console.error("Create product error:", err);

    if (err.code === "SQLITE_CONSTRAINT") {
      return res.status(409).json({
        error: "Product SKU already exists or data is invalid",
      });
    }

    res.status(500).json({
      error: "Unable to create product",
    });
  }
});

// UPDATE PRODUCT

app.put("/api/products/:id", async (req, res) => {
  try {
    const existing = await getAsync(
      "SELECT * FROM products WHERE id = ?",
      [req.params.id]
    );

    if (!existing) {
      return res.status(404).json({
        error: "Product not found",
      });
    }

    const {
      name,
      sku,
      category,
      price,
      stock,
      status,
    } = req.body;

    const nextName = name ?? existing.name;
    const nextSku = sku ?? existing.sku;
    const nextCategory = category ?? existing.category;

    if (
      typeof nextName !== "string" ||
      typeof nextSku !== "string" ||
      typeof nextCategory !== "string" ||
      !nextName.trim() ||
      !nextSku.trim() ||
      !nextCategory.trim()
    ) {
      return res.status(400).json({
        error: "Invalid product details",
      });
    }

    const nextStock =
      stock != null
        ? Number(stock)
        : Number(existing.stock);

    const nextPrice =
      price != null
        ? Number(price)
        : Number(existing.price);

    if (
      !Number.isSafeInteger(nextStock) ||
      nextStock < 0 ||
      !Number.isFinite(nextPrice) ||
      nextPrice < 0
    ) {
      return res.status(400).json({
        error: "Invalid price or stock",
      });
    }

    const nextStatus =
      status ?? getStockStatus(nextStock);

    await runAsync(
      `UPDATE products
       SET
         name = ?,
         sku = ?,
         category = ?,
         price = ?,
         stock = ?,
         status = ?
       WHERE id = ?`,
      [
        nextName.trim(),
        nextSku.trim(),
        nextCategory.trim(),
        nextPrice,
        nextStock,
        nextStatus,
        req.params.id,
      ]
    );

    const updated = await getAsync(
      "SELECT * FROM products WHERE id = ?",
      [req.params.id]
    );

    res.json(updated);

  } catch (err) {
    console.error("Update product error:", err);

    if (err.code === "SQLITE_CONSTRAINT") {
      return res.status(409).json({
        error: "Product SKU already exists or data is invalid",
      });
    }

    res.status(500).json({
      error: "Unable to update product",
    });
  }
});

// =====================================
// INVENTORY STOCK ADJUSTMENT API
// =====================================

app.patch(
  "/api/products/:id/stock",
  async (req, res) => {
    try {
      const { amount } = req.body;

      if (
        !Number.isSafeInteger(amount) ||
        amount === 0 ||
        Math.abs(amount) > 100000
      ) {
        return res.status(400).json({
          error: "Enter a valid stock adjustment quantity",
        });
      }

      const result = await runAsync(
        `UPDATE products
         SET
           stock = stock + ?,

           status = CASE
             WHEN stock + ? = 0
               THEN 'Out of Stock'

             WHEN stock + ? <= 10
               THEN 'Low Stock'

             ELSE 'Active'
           END

         WHERE id = ?
           AND stock + ? >= 0
           AND stock + ? <= 9007199254740991`,
        [
          amount,
          amount,
          amount,
          req.params.id,
          amount,
          amount,
        ]
      );

      if (result.changes === 0) {
        const product = await getAsync(
          "SELECT id FROM products WHERE id = ?",
          [req.params.id]
        );

        if (!product) {
          return res.status(404).json({
            error: "Product not found",
          });
        }

        return res.status(400).json({
          error: "Stock adjustment exceeds allowed limits",
        });
      }

      const updated = await getAsync(
        "SELECT * FROM products WHERE id = ?",
        [req.params.id]
      );

      res.json(updated);

    } catch (err) {
      console.error("Stock adjustment error:", err);

      res.status(500).json({
        error: "Unable to update inventory",
      });
    }
  }
);

// DELETE PRODUCT

app.delete("/api/products/:id", async (req, res) => {
  try {
    const result = await runAsync(
      "DELETE FROM products WHERE id = ?",
      [req.params.id]
    );

    if (result.changes === 0) {
      return res.status(404).json({
        error: "Product not found",
      });
    }

    res.json({
      deleted: true,
      id: Number(req.params.id),
    });

  } catch (err) {
    console.error("Delete product error:", err);

    if (err.code === "SQLITE_CONSTRAINT") {
      return res.status(409).json({
        error: "Cannot delete a product used in order history",
      });
    }

    res.status(500).json({
      error: "Unable to delete product",
    });
  }
});

// =====================================
// CUSTOMERS APIs
// =====================================

// GET ALL CUSTOMERS

// GET ALL CUSTOMERS WITH LIVE ORDER STATISTICS

app.get("/api/customers", async (req, res) => {
  try {
    const rows = await allAsync(`
      SELECT
        c.id,
        c.name,
        c.email,
        c.phone,
        c.city,
        c.created_at,

        COUNT(o.id) AS total_orders,

        COALESCE(
          ROUND(
            SUM(
              CASE
                WHEN o.payment_status = 'Paid'
                  AND o.status != 'Cancelled'
                THEN o.total_amount
                ELSE 0
              END
            ), 2
          ), 0
        ) AS total_spent

      FROM customers c

      LEFT JOIN orders o
        ON o.customer_id = c.id

      GROUP BY
        c.id,
        c.name,
        c.email,
        c.phone,
        c.city,
        c.created_at

      ORDER BY c.id DESC
    `);

 

    res.json(rows);

  } catch (err) {
    console.error("Customers error:", err);

    res.status(500).json({
      error: "Failed to load customers",
    });
  }
});

// ADD CUSTOMER

app.post("/api/customers", async (req, res) => {
  try {
    const {
      name,
      email,
      phone = "",
      city = "",
    } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      !name.trim() ||
      !email.trim()
    ) {
      return res.status(400).json({
        error: "Name and email are required",
      });
    }

    const normalizedEmail =
      email.trim().toLowerCase();

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        normalizedEmail
      )
    ) {
      return res.status(400).json({
        error: "Enter a valid email address",
      });
    }

    const result = await runAsync(
      `INSERT INTO customers
       (name, email, phone, city)
       VALUES (?, ?, ?, ?)`,
      [
        name.trim(),
        normalizedEmail,
        String(phone).trim(),
        String(city).trim(),
      ]
    );

    const created = await getAsync(
      `SELECT
         id,
         name,
         email,
         phone,
         city,
         total_orders,
         total_spent,
         created_at
       FROM customers
       WHERE id = ?`,
      [result.id]
    );

    res.status(201).json(created);

  } catch (err) {
    console.error("Create customer error:", err);

    if (err.code === "SQLITE_CONSTRAINT") {
      return res.status(409).json({
        error: "Customer email already exists",
      });
    }

    res.status(500).json({
      error: "Unable to create customer",
    });
  }
});

// =====================================
// ADMIN ORDERS APIs
// =====================================

// GET ALL ORDERS

app.get("/api/orders", async (req, res) => {
  try {
    const orders = await readOrders(db);

    res.json(orders);

  } catch (err) {
    console.error("Orders error:", err);

    res.status(500).json({
      error: "Failed to load orders",
    });
  }
});

// UPDATE ORDER STATUS AND PAYMENT

app.patch(
  "/api/orders/:id/status",
  async (req, res) => {
    try {
      const {
        status,
        payment_status,
      } = req.body;

      const existing = await getAsync(
        "SELECT * FROM orders WHERE id = ?",
        [req.params.id]
      );

      if (!existing) {
        return res.status(404).json({
          error: "Order not found",
        });
      }

      const allowedStatuses = [
        "Pending",
        "Processing",
        "Shipped",
        "Delivered",
        "Cancelled",
      ];

      const allowedPaymentStatuses = [
        "Pending",
        "Paid",
        "Failed",
        "Refunded",
      ];

      if (
        status != null &&
        !allowedStatuses.includes(status)
      ) {
        return res.status(400).json({
          error: "Invalid order status",
        });
      }

      if (
        payment_status != null &&
        !allowedPaymentStatuses.includes(payment_status)
      ) {
        return res.status(400).json({
          error: "Invalid payment status",
        });
      }

      if (
        status == null &&
        payment_status == null
      ) {
        return res.status(400).json({
          error: "No status change provided",
        });
      }

      await runAsync(
        `UPDATE orders
         SET
           status = COALESCE(?, status),
           payment_status = COALESCE(?, payment_status)
         WHERE id = ?`,
        [
          status ?? null,
          payment_status ?? null,
          req.params.id,
        ]
      );

      const updated = await getAsync(
        "SELECT * FROM orders WHERE id = ?",
        [req.params.id]
      );

      res.json(updated);

    } catch (err) {
      console.error("Update order error:", err);

      res.status(500).json({
        error: "Unable to update order status",
      });
    }
  }
);

// DELETE ORDER

app.delete("/api/orders/:id", async (req, res) => {
  try {
    const result = await runAsync(
      "DELETE FROM orders WHERE id = ?",
      [req.params.id]
    );

    if (result.changes === 0) {
      return res.status(404).json({
        error: "Order not found",
      });
    }

    res.json({
      deleted: true,
      id: Number(req.params.id),
    });

  } catch (err) {
    console.error("Delete order error:", err);

    res.status(500).json({
      error: "Unable to delete order",
    });
  }
});

// =====================================
// ROUTE NOT FOUND
// =====================================

app.use((req, res) => {
  res.status(404).json({
    error: "API route not found",
  });
});

// =====================================
// GLOBAL ERROR HANDLING
// =====================================

app.use((err, req, res, next) => {
  console.error("Server error:", err);

  if (res.headersSent) {
    return next(err);
  }

  if (
    err instanceof SyntaxError &&
    err.status === 400
  ) {
    return res.status(400).json({
      error: "Invalid JSON request",
    });
  }

  res.status(500).json({
    error: "Internal server error",
  });
});

// =====================================
// INITIALIZE DATABASE AND START SERVER
// =====================================

initializeCheckout()
  .then(() => {
    app.listen(PORT, () => {
      console.log(
        "======================================"
      );

      console.log(
        "EasyMart Backend Started Successfully"
      );

      console.log(
        `Server: http://localhost:${PORT}`
      );

      console.log(
        "SQLite database connected"
      );

      console.log(
        "Admin and Customer APIs are ready"
      );

      console.log(
        "======================================"
      );
    });
  })
  .catch((err) => {
    console.error(
      "Failed to initialize checkout database:",
      err
    );

    process.exit(1);
  });