const express = require("express");
const pool = require("../db");
const authMiddleware = require("../middleware/auth");

const router = express.Router();
router.use(authMiddleware);

async function getOrCreateMatrixId(userId, dateISO) {
  await pool.query(
    "INSERT IGNORE INTO matrices (user_id, matrix_date) VALUES (?, ?)",
    [userId, dateISO]
  );
  const [rows] = await pool.query(
    "SELECT id FROM matrices WHERE user_id = ? AND matrix_date = ?",
    [userId, dateISO]
  );
  return rows[0].id;
}

async function recalculateMatrixStatus(matrixId) {
  const [rows] = await pool.query(
    "SELECT COUNT(*) AS total, COALESCE(SUM(is_completed), 0) AS done FROM tasks WHERE matrix_id = ?",
    [matrixId]
  );
  const total = Number(rows[0].total);
  const done = Number(rows[0].done);
  const isFullyClosed = total > 0 && total === done ? 1 : 0;

  await pool.query("UPDATE matrices SET is_fully_closed = ? WHERE id = ?", [isFullyClosed, matrixId]);
}

router.get("/matrices", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT m.matrix_date, t.id AS task_id, t.quadrant, t.title, t.is_completed
       FROM matrices m
       LEFT JOIN tasks t ON t.matrix_id = m.id
       WHERE m.user_id = ?
       ORDER BY m.matrix_date ASC, t.id ASC`,
      [req.user.id]
    );

    const grouped = {};
    for (const row of rows) {
      if (!grouped[row.matrix_date]) {
        grouped[row.matrix_date] = [];
      }
      if (row.task_id) {
        grouped[row.matrix_date].push({
          id: row.task_id,
          quadrant: Number(row.quadrant),
          title: row.title,
          completed: Boolean(row.is_completed),
        });
      }
    }

    res.json(grouped);
  } catch (err) {
    console.error("GET /matrices error:", err);
    res.status(500).json({ error: "Не вдалося завантажити матриці." });
  }
});

router.post("/tasks", async (req, res) => {
  try {
    const { date, quadrant, title } = req.body;
    const cleanTitle = (title || "").trim();
    const qNum = Number(quadrant);

    if (!date || !cleanTitle || qNum < 1 || qNum > 4) {
      return res.status(400).json({ error: "Некоректні дані завдання." });
    }

    const matrixId = await getOrCreateMatrixId(req.user.id, date);
    const [ins] = await pool.query(
      "INSERT INTO tasks (matrix_id, quadrant, title, is_completed) VALUES (?, ?, ?, 0)",
      [matrixId, qNum, cleanTitle]
    );

    await pool.query(
      `INSERT INTO task_templates (user_id, title, preferred_quadrant, usage_count)
       VALUES (?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         usage_count = usage_count + 1,
         preferred_quadrant = VALUES(preferred_quadrant)`,
      [req.user.id, cleanTitle, qNum]
    );

    await recalculateMatrixStatus(matrixId);

    res.status(201).json({
      id: ins.insertId,
      quadrant: qNum,
      title: cleanTitle,
      completed: false,
    });
  } catch (err) {
    console.error("POST /tasks error:", err);
    res.status(500).json({ error: "Помилка створення завдання." });
  }
});

router.patch("/tasks/:id/toggle", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.id, t.matrix_id, t.is_completed
       FROM tasks t
       JOIN matrices m ON t.matrix_id = m.id
       WHERE t.id = ? AND m.user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Завдання не знайдено." });
    }

    const task = rows[0];
    const nextState = task.is_completed ? 0 : 1;
    await pool.query("UPDATE tasks SET is_completed = ? WHERE id = ?", [nextState, task.id]);
    await recalculateMatrixStatus(task.matrix_id);

    res.json({ success: true, completed: Boolean(nextState) });
  } catch (err) {
    console.error("PATCH /tasks/:id/toggle error:", err);
    res.status(500).json({ error: "Помилка оновлення статусу." });
  }
});

router.patch("/tasks/:id/quadrant", async (req, res) => {
  try {
    const qNum = Number(req.body.quadrant);
    if (qNum < 1 || qNum > 4) {
      return res.status(400).json({ error: "Некоректний номер квадранта." });
    }

    const [rows] = await pool.query(
      `SELECT t.id FROM tasks t
       JOIN matrices m ON t.matrix_id = m.id
       WHERE t.id = ? AND m.user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Завдання не знайдено." });
    }

    await pool.query("UPDATE tasks SET quadrant = ? WHERE id = ?", [qNum, req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error("PATCH /tasks/:id/quadrant error:", err);
    res.status(500).json({ error: "Помилка переміщення завдання." });
  }
});

router.delete("/tasks/:id", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.id, t.matrix_id FROM tasks t
       JOIN matrices m ON t.matrix_id = m.id
       WHERE t.id = ? AND m.user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Завдання не знайдено." });
    }

    const matrixId = rows[0].matrix_id;
    await pool.query("DELETE FROM tasks WHERE id = ?", [req.params.id]);
    await recalculateMatrixStatus(matrixId);

    res.json({ success: true });
  } catch (err) {
    console.error("DELETE /tasks/:id error:", err);
    res.status(500).json({ error: "Помилка видалення завдання." });
  }
});

router.post("/matrices/carry-over", async (req, res) => {
  try {
    const { fromDate, toDate } = req.body;
    const [incomplete] = await pool.query(
      `SELECT t.quadrant, t.title
       FROM tasks t
       JOIN matrices m ON t.matrix_id = m.id
       WHERE m.user_id = ? AND m.matrix_date = ? AND t.is_completed = 0`,
      [req.user.id, fromDate]
    );

    if (incomplete.length === 0) {
      return res.json({ movedCount: 0 });
    }

    const targetMatrixId = await getOrCreateMatrixId(req.user.id, toDate);
    const [existingNext] = await pool.query(
      "SELECT quadrant, title FROM tasks WHERE matrix_id = ?",
      [targetMatrixId]
    );

    for (const item of incomplete) {
      const duplicate = existingNext.some(
        (ex) => ex.quadrant === item.quadrant && ex.title.toLowerCase() === item.title.toLowerCase()
      );
      if (!duplicate) {
        await pool.query(
          "INSERT INTO tasks (matrix_id, quadrant, title, is_completed) VALUES (?, ?, ?, 0)",
          [targetMatrixId, item.quadrant, item.title]
        );
      }
    }

    await recalculateMatrixStatus(targetMatrixId);
    res.json({ movedCount: incomplete.length });
  } catch (err) {
    console.error("POST /matrices/carry-over error:", err);
    res.status(500).json({ error: "Помилка перенесення завдань." });
  }
});

router.post("/matrices/batch", async (req, res) => {
  try {
    const { dates, templates } = req.body;
    if (!Array.isArray(dates) || dates.length === 0) {
      return res.status(400).json({ error: "Не вказано дати для планування." });
    }

    for (const dateISO of dates) {
      const matrixId = await getOrCreateMatrixId(req.user.id, dateISO);
      if (Array.isArray(templates) && templates.length > 0) {
        const [existing] = await pool.query(
          "SELECT quadrant, title FROM tasks WHERE matrix_id = ?",
          [matrixId]
        );

        for (const tpl of templates) {
          const qNum = Number(tpl.quadrant);
          const duplicate = existing.some(
            (ex) => ex.quadrant === qNum && ex.title.toLowerCase() === tpl.title.toLowerCase()
          );
          if (!duplicate) {
            await pool.query(
              "INSERT INTO tasks (matrix_id, quadrant, title, is_completed) VALUES (?, ?, ?, 0)",
              [matrixId, qNum, tpl.title]
            );
          }
        }
      }
      await recalculateMatrixStatus(matrixId);
    }

    res.json({ daysCount: dates.length });
  } catch (err) {
    console.error("POST /matrices/batch error:", err);
    res.status(500).json({ error: "Помилка пакетного створення матриць." });
  }
});

module.exports = router;
