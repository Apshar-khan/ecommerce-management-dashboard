const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../database");

const router = express.Router();

// =============================
// CUSTOMER REGISTRATION
// =============================

router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "All fields are required"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        message: "Enter a valid email address"
      });
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        message: "Password must be at least 8 characters and at most 72 bytes"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    db.run(
      `INSERT INTO users
       (name, email, password, role)
       VALUES (?, ?, ?, ?)`,
      [
        name.trim(),
        normalizedEmail,
        hashedPassword,
        "customer"
      ],
      function (err) {
        if (err) {
          if (err.code === "SQLITE_CONSTRAINT") {
            return res.status(409).json({
              message: "Email already registered"
            });
          }

          return res.status(500).json({
            message: "Registration failed"
          });
        }

        return res.status(201).json({
          message: "Registration successful",
          user: {
            id: this.lastID,
            name: name.trim(),
            email: normalizedEmail,
            role: "customer"
          }
        });
      }
    );

  } catch (error) {
    console.error("Registration error:", error.message);

    return res.status(500).json({
      message: "Internal server error"
    });
  }
});

// =============================
// ADMIN AND CUSTOMER LOGIN
// =============================

router.post("/login", (req, res) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({
      message: "Email and password are required"
    });
  }

  db.get(
    "SELECT * FROM users WHERE email = ?",
    [email.trim().toLowerCase()],
    async (err, user) => {
      try {
        if (err) {
          return res.status(500).json({
            message: "Database error"
          });
        }

        if (!user) {
          return res.status(401).json({
            message: "Invalid email or password"
          });
        }

        const isMatch = await bcrypt.compare(
          password,
          user.password
        );

        if (!isMatch) {
          return res.status(401).json({
            message: "Invalid email or password"
          });
        }

        if (!["admin", "customer"].includes(user.role)) {
          return res.status(403).json({
            message: "Access denied"
          });
        }

        if (!process.env.JWT_SECRET) {
          return res.status(500).json({
            message: "Server configuration error"
          });
        }

        const token = jwt.sign(
          {
            id: user.id,
            email: user.email,
            role: user.role
          },
          process.env.JWT_SECRET,
          {
            expiresIn: "8h",
            algorithm: "HS256"
          }
        );

        return res.status(200).json({
          message: "Login successful",
          token,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role
          }
        });

      } catch (error) {
        console.error("Login error:", error.message);

        return res.status(500).json({
          message: "Internal server error"
        });
      }
    }
  );
});

module.exports = router;