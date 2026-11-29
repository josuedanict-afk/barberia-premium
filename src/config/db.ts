import "dotenv/config";
import pg from "pg";

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL?.trim();

export const pool = new Pool(
  connectionString ? { connectionString } : undefined,
);
