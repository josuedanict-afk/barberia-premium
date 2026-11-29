import "dotenv/config";
import express from "express";
import { pool } from "./config/db.js";

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.get("/health", (_request, response) => {
  response.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/health/db", async (_request, response) => {
  try {
    await pool.query("SELECT 1");
    response.json({ status: "ok", db: "connected" });
  } catch (error) {
    console.error("Error al comprobar la conexión con la base de datos", error);
    response.status(500).json({ status: "error", db: "disconnected" });
  }
});

app.listen(port);
