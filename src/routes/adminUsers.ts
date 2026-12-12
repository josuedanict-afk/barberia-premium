import { Router, type ErrorRequestHandler } from "express";
import { pool } from "../config/db.js";
import { emailPattern, phonePattern } from "../lib/otp.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";

export const adminUsersRouter = Router();
adminUsersRouter.use(requireAuth, requireRole(["admin"]), (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

const managedRoles = "u.rol IN ('cliente', 'profesional')";
const userFields = "u.id, u.nombre, u.email, u.telefono, u.rol, u.activo, u.creado_en";
const professionalFields = "p.bio, p.especialidades, p.porcentaje_comision";

function userId(value: string): number | null {
  const id = Number(value);
  return /^[1-9]\d*$/.test(value) && id <= 2_147_483_647 ? id : null;
}

function textField(value: unknown, maxLength: number): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string" || value.includes("\0")) return undefined;
  const clean = value.trim();
  return clean.length <= maxLength ? clean || null : undefined;
}

adminUsersRouter.get("/", async (req, res) => {
  const { role } = req.query;
  if (role !== "cliente" && role !== "profesional") {
    res.status(400).json({ error: "Indica si quieres consultar clientes o barberos." }); return;
  }
  const { rows } = await pool.query(
    `SELECT ${userFields}${role === "profesional" ? `, ${professionalFields}` : ""}
     FROM usuarios u LEFT JOIN perfiles_profesional p ON p.usuario_id = u.id
     WHERE u.rol = $1 ORDER BY lower(u.nombre), u.id`, [role]);
  res.json({ users: rows });
});

adminUsersRouter.put("/:id", async (req, res) => {
  const id = userId(req.params.id);
  const input = req.body as Record<string, unknown> | undefined;
  const fields = ["nombre", "email", "telefono", "bio", "especialidades", "porcentaje_comision"];
  if (id === null || !input || typeof input !== "object" || Array.isArray(input) ||
      !Object.keys(input).length || Object.keys(input).some(field => !fields.includes(field))) {
    res.status(400).json({ error: "Revisa el usuario y los campos enviados." }); return;
  }

  const name = textField(input.nombre, 120);
  const emailField = textField(input.email, 160);
  const email = emailField?.toLowerCase();
  const phone = textField(input.telefono, 30);
  const phoneKey = phone?.replace(/\D/g, "");
  const bio = textField(input.bio, 2000);
  const specialties = textField(input.especialidades, 300);
  const commission = input.porcentaje_comision;
  if ((input.nombre !== undefined && !name) ||
      (input.email !== undefined && emailField === undefined) ||
      (email && (email.length > 160 || !emailPattern.test(email))) ||
      (input.telefono !== undefined && phone === undefined) ||
      (phone && (!phonePattern.test(phone) || (phoneKey?.length ?? 0) < 7)) ||
      (input.bio !== undefined && bio === undefined) ||
      (input.especialidades !== undefined && specialties === undefined) ||
      (commission !== undefined && (typeof commission !== "number" || commission < 0 || commission > 100 ||
        !/^\d+(?:\.\d{1,2})?$/.test(String(commission))))) {
    res.status(400).json({ error: "Revisa los datos de contacto y del perfil. La comisión debe estar entre 0 y 100, con hasta dos decimales." }); return;
  }

  const editProfile = bio !== undefined || specialties !== undefined || commission !== undefined;
  const client = await pool.connect();
  let inTransaction = false;
  try {
    await client.query("BEGIN");
    inTransaction = true;
    // Se respeta el orden de bloqueos de la reserva: perfil, contacto y cuenta.
    const profile = await client.query("SELECT 1 FROM perfiles_profesional WHERE usuario_id = $1 FOR UPDATE", [id]);
    if (phoneKey) await client.query("SELECT pg_advisory_xact_lock(74008, hashtext($1))", [phoneKey]);
    if (email) await client.query("SELECT pg_advisory_xact_lock(74009, hashtext($1))", [email]);
    const { rows: [current] } = await client.query<{ rol: string; telefono: string | null }>(
      `SELECT u.rol, u.telefono FROM usuarios u WHERE u.id = $1 AND ${managedRoles} FOR UPDATE`, [id]);
    if (!current) { res.status(404).json({ error: "Usuario no encontrado." }); return; }
    if (editProfile && current.rol !== "profesional") {
      res.status(400).json({ error: "Los campos del perfil profesional solo se pueden editar para barberos." }); return;
    }
    if (editProfile && !profile.rowCount) {
      res.status(409).json({ error: "Esta cuenta no tiene un perfil profesional." }); return;
    }

    const newPhone = phoneKey && phoneKey !== current.telefono?.replace(/\D/g, "") ? phoneKey : null;
    if (email || newPhone) {
      const duplicate = await client.query(`SELECT 1 FROM usuarios WHERE id <> $1 AND
        (lower(email) = $2 OR ($3::text IS NOT NULL AND regexp_replace(telefono, '[^0-9]', '', 'g') = $3)) LIMIT 1`,
        [id, email ?? null, newPhone]);
      if (duplicate.rowCount) {
        res.status(409).json({ error: "El correo o teléfono ya pertenece a otra cuenta." }); return;
      }
    }
    await client.query(`UPDATE usuarios SET nombre = COALESCE($2, nombre),
      email = CASE WHEN $3 THEN $4 ELSE email END, telefono = CASE WHEN $5 THEN $6 ELSE telefono END
      WHERE id = $1`, [id, name, input.email !== undefined, email, phone !== undefined, phone]);
    if (editProfile) {
      await client.query(`UPDATE perfiles_profesional SET bio = CASE WHEN $2 THEN $3 ELSE bio END,
        especialidades = CASE WHEN $4 THEN $5 ELSE especialidades END,
        porcentaje_comision = COALESCE($6, porcentaje_comision) WHERE usuario_id = $1`,
        [id, bio !== undefined, bio, specialties !== undefined, specialties, commission]);
    }
    const { rows } = await client.query(
      `SELECT ${userFields}${current.rol === "profesional" ? `, ${professionalFields}` : ""}
       FROM usuarios u LEFT JOIN perfiles_profesional p ON p.usuario_id = u.id WHERE u.id = $1`, [id]);
    await client.query("COMMIT");
    inTransaction = false;
    res.json({ user: rows[0] });
  } finally {
    try {
      if (inTransaction) await client.query("ROLLBACK");
    } finally { client.release(); }
  }
});

adminUsersRouter.patch("/:id/status", async (req, res) => {
  const id = userId(req.params.id);
  const { activo } = req.body ?? {};
  if (id === null || typeof activo !== "boolean") {
    res.status(400).json({ error: "Indica un usuario válido y su estado de activación." }); return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Las reservas en curso leen el estado después de bloquear el perfil.
    await client.query("SELECT 1 FROM perfiles_profesional WHERE usuario_id = $1 FOR UPDATE", [id]);
    const { rows } = await client.query(`UPDATE usuarios u SET activo = $2 WHERE u.id = $1 AND ${managedRoles}
      RETURNING u.id, u.activo`, [id, activo]);
    await client.query("COMMIT");
    if (!rows[0]) { res.status(404).json({ error: "Usuario no encontrado." }); return; }
    res.json({ user: rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
});

const usersError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) { next(error); return; }
  if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
    res.status(409).json({ error: "El correo ya pertenece a otra cuenta." }); return;
  }
  console.error("Error en la gestión de usuarios:", error);
  res.status(500).json({ error: "No se pudo completar la operación de usuarios." });
};
adminUsersRouter.use(usersError);
