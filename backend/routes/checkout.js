const express = require("express");
const path = require("path");
const sqlite3 = require("sqlite3");
const { randomUUID } = require("crypto");

const db = require("../database");

const router = express.Router();

const dbPath = path.join(
  __dirname,
  "..",
  "ecommerce.db"
);

// =====================================
// DATABASE HELPER FUNCTIONS
// =====================================

function runAsync(connection, sql, params = []) {
  return new Promise((resolve, reject) => {
    connection.run(sql, params, function (err) {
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
}

function getAsync(connection, sql, params = []) {
  return new Promise((resolve, reject) => {
    connection.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

function allAsync(connection, sql, params = []) {
  return new Promise((resolve, reject) => {
    connection.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

// =====================================
// DEDICATED TRANSACTION CONNECTION
// =====================================

function openConnection() {
  return new Promise((resolve, reject) => {
    const connection = new sqlite3.Database(
      dbPath,
      sqlite3.OPEN_READWRITE,
      (err) => {
        if (err) {
          reject(err);
        } else {
          connection.configure("busyTimeout", 5000);
          resolve(connection);
        }
      }
    );
  });
}

function closeConnection(connection) {
  return new Promise((resolve, reject) => {
    connection.close((err) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

// =====================================
// INITIALIZE CHECKOUT DATABASE TABLES
// =====================================

async function initializeCheckout() {
  db.configure("busyTimeout", 5000);

  await runAsync(db, "PRAGMA foreign_keys = ON");

  // Customer delivery and checkout details
  await runAsync(
    db,
    `
    CREATE TABLE IF NOT EXISTS order_checkout (
      order_id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL,
      request_key TEXT NOT NULL,

      delivery_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      pincode TEXT NOT NULL,

      payment_method TEXT NOT NULL
        DEFAULT 'Cash on Delivery',

      UNIQUE (user_id, request_key),

      FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE CASCADE,

      FOREIGN KEY (user_id)
        REFERENCES users(id)
    )
    `
  );

  // Multiple products in a single order
  await runAsync(
    db,
    `
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,

      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,

      product_name TEXT NOT NULL,

      quantity INTEGER NOT NULL
        CHECK (quantity > 0),

      unit_price REAL NOT NULL
        CHECK (unit_price >= 0),

      FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE CASCADE,

      FOREIGN KEY (product_id)
        REFERENCES products(id)
    )
    `
  );

  // Indexes
  await runAsync(
    db,
    `
    CREATE INDEX IF NOT EXISTS
      idx_checkout_user
    ON order_checkout(user_id)
    `
  );

  await runAsync(
    db,
    `
    CREATE INDEX IF NOT EXISTS
      idx_order_items_order
    ON order_items(order_id)
    `
  );

  // Protect existing order history
  await runAsync(
    db,
    `
    CREATE TRIGGER IF NOT EXISTS
      protect_product_order_history

    BEFORE DELETE ON products

    WHEN EXISTS (
      SELECT 1
      FROM orders
      WHERE product_id = OLD.id
    )
    OR EXISTS (
      SELECT 1
      FROM order_items
      WHERE product_id = OLD.id
    )

    BEGIN
      SELECT RAISE(
        ABORT,
        'Cannot delete product used in order history'
      );
    END
    `
  );

  console.log(
    "Checkout database tables initialized successfully"
  );
}

// =====================================
// ERROR HELPER
// =====================================

function createError(status, message) {
  const error = new Error(message);

  error.status = status;

  return error;
}

// =====================================
// CURRENCY HELPER
// =====================================

// Convert rupees into paise for calculations
function toPaise(value) {
  if (
    value == null ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    ) ||
    String(value).trim() === ""
  ) {
    throw createError(400, "Invalid product price");
  }

  const amount = Number(value);
  const paise = Math.round(amount * 100);

  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isSafeInteger(paise)
  ) {
    throw createError(400, "Invalid product price");
  }

  return paise;
}

// =====================================
// READ ORDERS
// =====================================

async function readOrders(
  connection = db,
  userId = null,
  orderId = null
) {
  const conditions = [];
  const params = [];

  // Customers can only view their own orders
  if (userId !== null) {
    conditions.push("oc.user_id = ?");
    params.push(userId);
  }

  // Read a specific order when required
  if (orderId !== null) {
    conditions.push("o.id = ?");
    params.push(orderId);
  }

  const whereClause =
    conditions.length > 0
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

  const rows = await allAsync(
    connection,
    `
    SELECT
      o.id,
      o.order_number,
      o.customer_id,
      o.product_id,
      o.quantity,
      o.total_amount,
      o.payment_status,
      o.status,
      o.order_date,

      c.name AS account_name,
      c.email AS customer_email,
      c.phone AS customer_phone,
      c.city AS customer_city,

      p.name AS legacy_product_name,

      oc.user_id,
      oc.delivery_name,
      oc.phone AS delivery_phone,
      oc.address,
      oc.city AS delivery_city,
      oc.pincode,
      oc.payment_method,

      oi.id AS item_id,
      oi.product_id AS item_product_id,
      oi.product_name AS item_product_name,
      oi.quantity AS item_quantity,
      oi.unit_price AS item_price

    FROM orders o

    JOIN customers c
      ON c.id = o.customer_id

    JOIN products p
      ON p.id = o.product_id

    LEFT JOIN order_checkout oc
      ON oc.order_id = o.id

    LEFT JOIN order_items oi
      ON oi.order_id = o.id

    ${whereClause}

    ORDER BY o.id DESC, oi.id ASC
    `,
    params
  );

  const orderMap = new Map();

  for (const row of rows) {
    if (!orderMap.has(row.id)) {
      orderMap.set(row.id, {
        id: row.id,

        order_number: row.order_number,
        orderId: row.order_number,

        customer_id: row.customer_id,

        customer_name:
          row.delivery_name || row.account_name,

        customer:
          row.delivery_name || row.account_name,

        customerName:
          row.delivery_name || row.account_name,

        customerEmail: row.customer_email,

        product_id: row.product_id,

        product_name: row.legacy_product_name,

        product: row.legacy_product_name,

        quantity: Number(row.quantity),

        total_amount: Number(row.total_amount),

        total: Number(row.total_amount),

        payment_status: row.payment_status,

        payment: row.payment_status,

        paymentMethod:
          row.payment_method || "N/A",

        status: row.status,

        order_date: row.order_date,

        date: row.order_date,

        phone:
          row.delivery_phone ||
          row.customer_phone ||
          "",

        address: row.address || "",

        city:
          row.delivery_city ||
          row.customer_city ||
          "",

        pincode: row.pincode || "",

        items: [],
      });
    }

    const order = orderMap.get(row.id);

    if (row.item_id !== null) {
      order.items.push({
        id: row.item_id,

        productId: row.item_product_id,

        name: row.item_product_name,

        quantity: Number(row.item_quantity),

        price: Number(row.item_price),
      });
    }
  }

  const orders = Array.from(orderMap.values());

  // Support previously existing single-product orders
  for (const order of orders) {
    if (order.items.length === 0) {
      order.items.push({
        productId: order.product_id,

        name: order.product_name,

        quantity: order.quantity,

        price:
          order.quantity > 0
            ? order.total / order.quantity
            : 0,
      });
    }

    order.product_name = order.items
      .map((item) => item.name)
      .join(", ");

    order.product = order.product_name;
  }

  return orders;
}

// =====================================
// GET CUSTOMER ORDER HISTORY
// =====================================

router.get("/orders", async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const orders = await readOrders(db, userId);

    res.json(orders);

  } catch (error) {
    console.error(
      "Customer order history error:",
      error
    );

    res.status(500).json({
      message: "Unable to load your orders",
      error: "Unable to load your orders",
    });
  }
});

// =====================================
// PLACE CUSTOMER ORDER
// =====================================

router.post("/orders", async (req, res) => {
  let connection = null;
  let transactionStarted = false;

  try {
    const userId = req.user?.id;

    if (!userId) {
      throw createError(
        401,
        "Authentication required"
      );
    }

    const {
      items,
      delivery,
      requestKey,
    } = req.body || {};

    // Validate request key
    if (
      typeof requestKey !== "string" ||
      !requestKey.trim() ||
      requestKey.length > 128
    ) {
      throw createError(
        400,
        "Invalid checkout request"
      );
    }

    // Validate cart
    if (
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 100
    ) {
      throw createError(
        400,
        "Your shopping cart is empty or invalid"
      );
    }

    // Validate delivery information
    if (
      !delivery ||
      typeof delivery !== "object"
    ) {
      throw createError(
        400,
        "Delivery details are required"
      );
    }

    const deliveryName =
      String(delivery.name || "").trim();

    const phone =
      String(delivery.phone || "").trim();

    const address =
      String(delivery.address || "").trim();

    const city =
      String(delivery.city || "").trim();

    const pincode =
      String(delivery.pincode || "").trim();

    if (
      !deliveryName ||
      !address ||
      !city ||
      deliveryName.length > 120 ||
      address.length > 500 ||
      city.length > 120
    ) {
      throw createError(
        400,
        "Please enter valid delivery details"
      );
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      throw createError(
        400,
        "Enter a valid 10-digit mobile number"
      );
    }

    if (!/^[1-9]\d{5}$/.test(pincode)) {
      throw createError(
        400,
        "Enter a valid 6-digit PIN code"
      );
    }

    // =====================================
    // VALIDATE ORDER ITEMS
    // =====================================

    const validatedItems = [];
    const productIds = new Set();

    for (const item of items) {
      if (!item || typeof item !== "object") {
        throw createError(
          400,
          "Invalid cart item"
        );
      }

      const productId = Number(item.productId);
      const quantity = Number(item.quantity);

      if (
        item.productId == null ||
        item.quantity == null ||
        !Number.isSafeInteger(productId) ||
        productId <= 0 ||
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 ||
        quantity > 100000
      ) {
        throw createError(
          400,
          "Invalid product or quantity"
        );
      }

      if (productIds.has(productId)) {
        throw createError(
          400,
          "Duplicate product in shopping cart"
        );
      }

      productIds.add(productId);

      validatedItems.push({
        productId,
        quantity,
        expectedPrice: toPaise(item.price),
      });
    }

    // =====================================
    // START DATABASE TRANSACTION
    // =====================================

    connection = await openConnection();

    await runAsync(
      connection,
      "PRAGMA foreign_keys = ON"
    );

    await runAsync(
      connection,
      "BEGIN IMMEDIATE TRANSACTION"
    );

    transactionStarted = true;

    // Verify the authenticated customer account
    const user = await getAsync(
      connection,
      `
      SELECT id, name, email, role
      FROM users
      WHERE id = ?
      `,
      [userId]
    );

    if (!user || user.role !== "customer") {
      throw createError(
        403,
        "Customer access only"
      );
    }

    // Prevent duplicate orders on retries
    const existingCheckout = await getAsync(
      connection,
      `
      SELECT order_id
      FROM order_checkout
      WHERE user_id = ?
        AND request_key = ?
      `,
      [userId, requestKey]
    );

    if (existingCheckout) {
      const previousOrders = await readOrders(
        connection,
        userId,
        existingCheckout.order_id
      );

      await runAsync(connection, "COMMIT");

      transactionStarted = false;

      return res.status(200).json({
        message: "Order already placed successfully",

        order: previousOrders[0],

        order_number:
          previousOrders[0]?.order_number,
      });
    }

    // =====================================
    // CHECK ACTUAL PRODUCT STOCK AND PRICE
    // =====================================

    let totalPaise = 0;
    let totalQuantity = 0;

    const purchasedItems = [];

    for (const item of validatedItems) {
      const product = await getAsync(
        connection,
        `
        SELECT id, name, price, stock
        FROM products
        WHERE id = ?
        `,
        [item.productId]
      );

      if (!product) {
        throw createError(
          404,
          "A product in your cart is no longer available"
        );
      }

      const availableStock =
        Number(product.stock);

      if (
        !Number.isSafeInteger(availableStock) ||
        availableStock < item.quantity
      ) {
        throw createError(
          409,
          `Insufficient stock for ${product.name}`
        );
      }

      const actualPrice =
        toPaise(product.price);

      if (
        actualPrice !== item.expectedPrice
      ) {
        throw createError(
          409,
          `Price changed for ${product.name}. Please review your cart.`
        );
      }

      const lineTotal =
        actualPrice * item.quantity;

      if (
        !Number.isSafeInteger(lineTotal) ||
        !Number.isSafeInteger(
          totalPaise + lineTotal
        )
      ) {
        throw createError(
          400,
          "Order amount exceeds allowed limits"
        );
      }

      totalPaise += lineTotal;
      totalQuantity += item.quantity;

      purchasedItems.push({
        productId: product.id,

        name: product.name,

        price: actualPrice / 100,

        quantity: item.quantity,
      });
    }

    const totalAmount = totalPaise / 100;

    // =====================================
    // FIND OR CREATE CUSTOMER RECORD
    // =====================================

    const email =
      user.email.trim().toLowerCase();

    let customer = await getAsync(
      connection,
      `
      SELECT id
      FROM customers
      WHERE email = ? COLLATE NOCASE
      ORDER BY id ASC
      LIMIT 1
      `,
      [email]
    );

    if (!customer) {
      const customerResult = await runAsync(
        connection,
        `
        INSERT INTO customers
        (
          name,
          email,
          phone,
          city,
          total_orders,
          total_spent
        )
        VALUES (?, ?, ?, ?, 0, 0)
        `,
        [
          user.name,
          email,
          phone,
          city,
        ]
      );

      customer = {
        id: customerResult.id,
      };
    }

    // =====================================
    // GENERATE UNIQUE ORDER NUMBER
    // =====================================

    const orderNumber =
      `ORD-${randomUUID().toUpperCase()}`;

    // =====================================
    // SAVE MAIN ORDER
    // =====================================

    const orderResult = await runAsync(
      connection,
      `
      INSERT INTO orders
      (
        order_number,
        customer_id,
        product_id,
        quantity,
        total_amount,
        payment_status,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [
        orderNumber,

        customer.id,

        purchasedItems[0].productId,

        totalQuantity,

        totalAmount,

        "Pending",

        "Pending",
      ]
    );

    const orderId = orderResult.id;

    // =====================================
    // SAVE DELIVERY INFORMATION
    // =====================================

    await runAsync(
      connection,
      `
      INSERT INTO order_checkout
      (
        order_id,
        user_id,
        request_key,
        delivery_name,
        phone,
        address,
        city,
        pincode,
        payment_method
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        orderId,
        userId,
        requestKey,
        deliveryName,
        phone,
        address,
        city,
        pincode,
        "Cash on Delivery",
      ]
    );

    // =====================================
    // SAVE ITEMS AND UPDATE INVENTORY
    // =====================================

    for (const item of purchasedItems) {
      await runAsync(
        connection,
        `
        INSERT INTO order_items
        (
          order_id,
          product_id,
          product_name,
          quantity,
          unit_price
        )
        VALUES (?, ?, ?, ?, ?)
        `,
        [
          orderId,
          item.productId,
          item.name,
          item.quantity,
          item.price,
        ]
      );

      // Automatically reduce the stock
      const stockResult = await runAsync(
        connection,
        `
        UPDATE products

        SET
          stock = stock - ?,

          status = CASE

            WHEN stock - ? = 0
              THEN 'Out of Stock'

            WHEN stock - ? <= 10
              THEN 'Low Stock'

            ELSE 'Active'

          END

        WHERE id = ?
          AND stock >= ?
        `,
        [
          item.quantity,
          item.quantity,
          item.quantity,
          item.productId,
          item.quantity,
        ]
      );

      if (stockResult.changes !== 1) {
        throw createError(
          409,
          `Unable to reserve stock for ${item.name}`
        );
      }
    }

    // =====================================
    // UPDATE CUSTOMER ORDER COUNT
    // =====================================

    await runAsync(
      connection,
      `
      UPDATE customers

      SET total_orders =
        COALESCE(total_orders, 0) + 1

      WHERE id = ?
      `,
      [customer.id]
    );

    // =====================================
    // CONFIRM TRANSACTION
    // =====================================

    await runAsync(connection, "COMMIT");

    transactionStarted = false;

    // Retrieve the saved customer order
    const createdOrders = await readOrders(
      connection,
      userId,
      orderId
    );

    res.status(201).json({
      message: "Order placed successfully",

      order: createdOrders[0],

      order_number: orderNumber,
    });

  } catch (error) {
    // Roll back if anything fails
    if (connection && transactionStarted) {
      try {
        await runAsync(
          connection,
          "ROLLBACK"
        );
      } catch (rollbackError) {
        console.error(
          "Rollback error:",
          rollbackError
        );
      }
    }

    console.error(
      "Checkout error:",
      error
    );

    const status =
      error.status ||
      (
        error.code === "SQLITE_BUSY"
          ? 503
          : 500
      );

    const message =
      error.status
        ? error.message
        : status === 503
          ? "Order service is busy. Please try again."
          : "Unable to place order. Please try again.";

    return res.status(status).json({
      message,
      error: message,
    });

  } finally {
    // Always close the transaction connection
    if (connection) {
      try {
        await closeConnection(connection);
      } catch (closeError) {
        console.error(
          "Database close error:",
          closeError
        );
      }
    }
  }
});

// =====================================
// EXPORT CHECKOUT FUNCTIONS
// =====================================

module.exports = {
  router,
  initializeCheckout,
  readOrders,
};