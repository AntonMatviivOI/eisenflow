const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../db");

const router = express.Router();

function signUserToken(user) {
  const payload = { id: user.id, name: user.name, email: user.email };
  const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "7d" });
  return { token, user: payload };
}

function formatDateLocal(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function offsetDate(days) {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  return formatDateLocal(dt);
}

router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 4) {
      return res.status(400).json({ error: "Заповніть усі поля (пароль мін. 4 символи)." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const [existing] = await pool.query("SELECT id FROM users WHERE email = ?", [cleanEmail]);
    if (existing.length > 0) {
      return res.status(400).json({ error: "Користувач із такою поштою вже існує." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
      [name.trim(), cleanEmail, passwordHash]
    );

    const authData = signUserToken({ id: result.insertId, name: name.trim(), email: cleanEmail });
    res.status(201).json(authData);
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ error: "Помилка сервера під час реєстрації." });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Введіть електронну пошту та пароль." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const [rows] = await pool.query("SELECT * FROM users WHERE email = ?", [cleanEmail]);
    if (rows.length === 0) {
      return res.status(401).json({ error: "Невірний email або пароль." });
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: "Невірний email або пароль." });
    }

    res.json(signUserToken(user));
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Помилка сервера під час входу." });
  }
});

router.post("/demo", async (req, res) => {
  try {
    const demoEmail = "demo@eisenhower.ua";
    let [rows] = await pool.query("SELECT * FROM users WHERE email = ?", [demoEmail]);
    let demoUser;

    if (rows.length === 0) {
      const hash = await bcrypt.hash("demo1234", 10);
      const [ins] = await pool.query(
        "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
        ["Демо-користувач", demoEmail, hash]
      );
      demoUser = { id: ins.insertId, name: "Демо-користувач", email: demoEmail };
    } else {
      demoUser = rows[0];
    }

    const [matrices] = await pool.query("SELECT id FROM matrices WHERE user_id = ?", [demoUser.id]);
    if (matrices.length === 0) {
      const seedDays = [
        {
          date: offsetDate(-2),
          closed: 1,
          tasks: [
            [1, "Здати звіт з лабораторної роботи", 1],
            [2, "Спроєктувати ER-діаграму бази даних", 1],
            [3, "Відповісти на листи в пошті", 1],
          ],
        },
        {
          date: offsetDate(-1),
          closed: 0,
          tasks: [
            [1, "Виправити помилку авторизації", 1],
            [2, "Написати розділ 1 пояснювальної записки", 1],
            [2, "Підготувати презентацію", 0],
          ],
        },
        {
          date: offsetDate(0),
          closed: 0,
          tasks: [
            [1, "Завершити верстку матриці Ейзенхауера", 1],
            [1, "Перевірити адаптивність на мобільному", 1],
            [2, "Підключити серверну частину Node.js та MySQL", 0],
            [3, "Узгодити час консультації з керівником", 1],
            [4, "Переглянути стрічку новин", 0],
          ],
        },
        {
          date: offsetDate(1),
          closed: 0,
          tasks: [[2, "Провести функціональне тестування системи", 0]],
        },
      ];

      for (const item of seedDays) {
        const [mRes] = await pool.query(
          "INSERT INTO matrices (user_id, matrix_date, is_fully_closed) VALUES (?, ?, ?)",
          [demoUser.id, item.date, item.closed]
        );
        for (const [q, title, done] of item.tasks) {
          await pool.query(
            "INSERT INTO tasks (matrix_id, quadrant, title, is_completed) VALUES (?, ?, ?, ?)",
            [mRes.insertId, q, title, done]
          );
        }
      }

      const seedTemplates = [
        ["Написати розділ пояснювальної записки", 2, 5],
        ["Перевірити робочу пошту та повідомлення", 3, 8],
        ["Підготувати звіт за результатами тестування", 1, 4],
        ["Ранкове планування пріоритетів дня", 2, 10],
        ["Резервне копіювання коду в репозиторій", 2, 6],
        ["Прибирання робочого столу", 4, 3],
      ];

      for (const [title, q, count] of seedTemplates) {
        await pool.query(
          "INSERT IGNORE INTO task_templates (user_id, title, preferred_quadrant, usage_count) VALUES (?, ?, ?, ?)",
          [demoUser.id, title, q, count]
        );
      }
    }

    res.json(signUserToken(demoUser));
  } catch (err) {
    console.error("Demo login error:", err);
    res.status(500).json({ error: "Помилка запуску демо-режиму." });
  }
});

module.exports = router;
