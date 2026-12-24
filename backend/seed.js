const db = require("./database");

db.serialize(() => {
  db.get("SELECT COUNT(*) AS count FROM customers", (err, row) => {
    if (err) return console.error(err.message);
    if (row.count > 0) {
      console.log("Database already has data; skipping seed.");
      return;
    }

    const customers = [
      ["dhanalaxmi", "dhanalaxmi@example.com", "9876543210", "Gudur"],
      ["abhinav", "abhinav@example.com", "9876543211", "Hyderabad"],
      ["kumari", "kumari@example.com", "9876543212", "Secunderabad"]
    ];

    const insertCustomer = db.prepare(
      "INSERT INTO customers (name, email, phone, city) VALUES (?, ?, ?, ?)"
    );
    customers.forEach((c) => insertCustomer.run(c));
    insertCustomer.finalize();

    const products = [
      ["Wireless Mechanical Keyboard", "KB-101", "Electronics", 3298, 18, "Active"],
      ["USB-C Hub 7-in-1", "HB-204", "Accessories", 2499, 6, "Low Stock"],
      ["Ergonomic Desk Lamp", "DL-309", "Lighting", 4597, 0, "Out of Stock"]
    ];

    const insertProduct = db.prepare(
      "INSERT INTO products (name, sku, category, price, stock, status) VALUES (?, ?, ?, ?, ?, ?)"
    );
    products.forEach((p) => insertProduct.run(p));
    insertProduct.finalize();

    const orders = [
      ["ORD-1001", 1, 1, 1, 3298, "Paid", "Delivered"],
      ["ORD-1002", 2, 2, 1, 2499, "Paid", "Processing"],
      ["ORD-1003", 3, 3, 1, 4597, "Pending", "Pending"]
    ];

    const insertOrder = db.prepare(
      "INSERT INTO orders (order_number, customer_id, product_id, quantity, total_amount, payment_status, status) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    orders.forEach((o) => insertOrder.run(o));
    insertOrder.finalize();

    db.run(`
      UPDATE customers
      SET total_orders = (SELECT COUNT(*) FROM orders WHERE orders.customer_id = customers.id),
          total_spent = COALESCE((SELECT SUM(total_amount) FROM orders WHERE orders.customer_id = customers.id), 0)
    `);

    console.log("Seeded customers, products, and orders.");
  });
});