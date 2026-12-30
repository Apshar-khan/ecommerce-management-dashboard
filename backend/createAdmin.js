require("dotenv").config();

const bcrypt = require("bcryptjs");
const db = require("./database");

async function createAdmin() {
  try {
    const name = "EasyMart Admin";
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;

    if (!email || !password) {
      throw new Error(
        "ADMIN_EMAIL and ADMIN_PASSWORD are required in .env"
      );
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    db.get(
      "SELECT * FROM users WHERE email = ?",
      [email],
      (err, user) => {
        if (err) {
          console.error(err.message);
          db.close();
          return;
        }

        if (user) {
  if (user.role !== "admin") {
    console.error("Email belongs to a non-admin account.");
    db.close();
    return;
  }

  db.run(
    "UPDATE users SET password = ? WHERE email = ?",
    [hashedPassword, email],
    function (err) {
      if (err) {
        console.error(err.message);
      } else {
        console.log("Admin password updated successfully!");
      }
      db.close();
    }
  );
  return;
}

        db.run(
          `INSERT INTO users
           (name, email, password, role)
           VALUES (?, ?, ?, ?)`,
          [name, email, hashedPassword, "admin"],
          function (err) {
            if (err) {
              console.error(
                "Failed to create admin:",
                err.message
              );
            } else {
              console.log("Admin created successfully!");
              console.log("Admin email:", email);
            }

            db.close();
          }
        );
      }
    );
  } catch (err) {
    console.error(err.message);
    db.close();
  }
}

createAdmin();