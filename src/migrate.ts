import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./config/db.js";

const directory = fileURLToPath(new URL("../migrations/", import.meta.url));

async function migrate(): Promise<void> {
  const files = (await readdir(directory))
    .filter((file) => /^\d+_[\w-]+\.sql$/.test(file))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

  if (files.length === 0) {
    throw new Error("No se encontraron migraciones SQL");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Dos despliegues simultáneos deben consultar el historial por turnos.
    await client.query("SELECT pg_advisory_xact_lock(74073)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    for (const file of files) {
      const applied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE filename = $1",
        [file],
      );
      if (applied.rowCount) {
        console.log(`Omitida: ${file}`);
        continue;
      }

      const content = await readFile(join(directory, file), "utf8");
      const up = content.split(/^-- DOWN\s*$/m)[0]?.replace(/^-- UP\s*$/m, "").trim();
      if (!up) {
        throw new Error(`Migración sin bloque UP: ${file}`);
      }

      await client.query(up);
      await client.query(
        "INSERT INTO schema_migrations (filename) VALUES ($1)",
        [file],
      );
      console.log(`Aplicada: ${file}`);
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

migrate()
  .catch((error: unknown) => {
    console.error("Error al ejecutar las migraciones", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
