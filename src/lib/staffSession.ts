import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import type { AuthUser } from "../middleware/auth.js";

export function staffSessionHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function isStaffSessionToken(token: string) {
  return /^staff\.[a-f0-9]{64}$/.test(token);
}

export async function issueStaffSession(db: Pick<PoolClient, "query">, user: AuthUser) {
  // Solo se guarda la huella de la credencial persistente.
  const token = `staff.${randomBytes(32).toString("hex")}`;
  await db.query("INSERT INTO sesiones_staff (token_hash, usuario_id, rol) VALUES ($1, $2, $3)",
    [staffSessionHash(token), user.id, user.rol]);
  return token;
}
