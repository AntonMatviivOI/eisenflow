const path = require("path");
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const pool = require("./db");
const authRoutes = require("./routes/auth");
const matricesRoutes = require("./routes/matrices");
const archiveRoutes = require("./routes/archive");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api", matricesRoutes);
app.use("/api/archive", archiveRoutes);

const publicRoot = path.join(__dirname, "..");
app.use(express.static(publicRoot));

app.get("*", (req, res) => {
  res.sendFile(path.join(publicRoot, "index.html"));
});

async function startServer() {
  try {
    const conn = await pool.getConnection();
    console.log("✅ Успішне підключення до бази даних MySQL (eisenhower_flow)");
    conn.release();

    app.listen(PORT, () => {
      console.log(`🚀 Сервер запущено: http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("❌ Помилка підключення до MySQL:", err.message);
    process.exit(1);
  }
}

startServer();
