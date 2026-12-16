const express = require("express");
const pool = require("../db");
const authMiddleware = require("../middleware/auth");

const router = express.Router();
router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, title, preferred_quadrant AS preferredQuadrant, usage_count AS usageCount
       FROM task_templates
       WHERE user_id = ?
       ORDER BY usage_count DESC, id DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error("GET /archive error:", err);
    res.status(500).json({ error: "Помилка завантаження архіву." });
  }
});

router.post("/", async (req, res) => {
  try {
    const cleanTitle = (req.body.title || "").trim();
    const qNum = Number(req.body.preferredQuadrant) || 2;

    if (!cleanTitle || qNum < 1 || qNum > 4) {
      return res.status(400).json({ error: "Некоректні дані шаблону." });
    }

    await pool.query(
      `INSERT INTO task_templates (user_id, title, preferred_quadrant, usage_count)
       VALUES (?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         usage_count = usage_count + 1,
         preferred_quadrant = VALUES(preferred_quadrant)`,
      [req.user.id, cleanTitle, qNum]
    );

    res.status(201).json({ success: true });
  } catch (err) {
    console.error("POST /archive error:", err);
    res.status(500).json({ error: "Помилка збереження шаблону." });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    await pool.query("DELETE FROM task_templates WHERE id = ? AND user_id = ?", [
      req.params.id,
      req.user.id,
    ]);
    res.json({ success: true });
  } catch (err) {
    console.error("DELETE /archive/:id error:", err);
    res.status(500).json({ error: "Помилка видалення запису з архіву." });
  }
});

router.delete("/", async (req, res) => {
  try {
    await pool.query("DELETE FROM task_templates WHERE user_id = ?", [req.user.id]);
    res.json({ success: true });
  } catch (err) {
    console.error("DELETE /archive error:", err);
    res.status(500).json({ error: "Помилка очищення архіву." });
  }
});

module.exports = router;
