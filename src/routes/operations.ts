import { Router, type NextFunction, type Request, type Response } from "express";
import { pool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";

export const operationsRouter = Router();
class MixedCurrencyError extends Error {}
const staff = ["admin", "recepcion", "profesional"] as const;
const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
const money = /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/;

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

async function branchFor(userId: number) {
  const result = await pool.query<{ sucursal_id: number; zona_horaria: string }>("SELECT u.sucursal_id, s.zona_horaria FROM usuarios u JOIN sucursales s ON s.id = u.sucursal_id WHERE u.id = $1", [userId]);
  return result.rows[0];
}

operationsRouter.get("/operations/context", requireAuth, requireRole([...staff]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const branch = await branchFor(req.user!.id);
    if (!branch) { res.status(403).json({ error: "Sucursal requerida" }); return; }
    const professionals = await pool.query<{ id: number; nombre: string }>(`SELECT u.id, u.nombre FROM perfiles_profesional p JOIN usuarios u ON u.id = p.usuario_id
      WHERE p.sucursal_id = $1 AND p.activo AND u.activo ORDER BY u.nombre`, [branch.sucursal_id]);
    res.json({ zona_horaria: branch.zona_horaria, rol: req.user!.rol, professionals: professionals.rows });
  } catch (error) { next(error); }
});

operationsRouter.get("/blocks", requireAuth, requireRole([...staff]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const branch = await branchFor(req.user!.id);
    if (!branch) { res.status(403).json({ error: "Sucursal requerida" }); return; }
    const result = await pool.query(`SELECT b.id, b.profesional_id, p.nombre AS profesional_nombre, b.inicio_en, b.fin_en, b.motivo, b.creado_en
      FROM bloqueos_agenda b LEFT JOIN usuarios p ON p.id = b.profesional_id
      WHERE b.sucursal_id = $1 AND b.retirado_en IS NULL AND b.fin_en > NOW()
      ORDER BY b.inicio_en, b.id`, [branch.sucursal_id]);
    res.json({ blocks: result.rows });
  } catch (error) { next(error); }
});

operationsRouter.post("/blocks", requireAuth, requireRole(["admin", "recepcion"]), async (req: Request, res: Response, next: NextFunction) => {
  const { profesional_id, inicio_en, fin_en, motivo } = req.body ?? {};
  if ((profesional_id !== null && profesional_id !== undefined && (!Number.isSafeInteger(profesional_id) || profesional_id < 1)) || typeof inicio_en !== "string" || !iso.test(inicio_en) || typeof fin_en !== "string" || !iso.test(fin_en) || !Number.isFinite(Date.parse(inicio_en)) || !Number.isFinite(Date.parse(fin_en)) || Date.parse(fin_en) <= Date.parse(inicio_en) || typeof motivo !== "string" || !motivo.trim() || motivo.trim().length > 240) {
    res.status(400).json({ error: "Datos de bloqueo inválidos" }); return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const branch = await client.query<{ sucursal_id: number }>("SELECT sucursal_id FROM usuarios WHERE id = $1", [req.user!.id]);
    const branchId = branch.rows[0]?.sucursal_id;
    if (!branchId) { await client.query("ROLLBACK"); res.status(403).json({ error: "Sucursal requerida" }); return; }
    await client.query("SELECT id FROM sucursales WHERE id = $1 FOR UPDATE", [branchId]);
    if (profesional_id != null) {
      const professional = await client.query("SELECT 1 FROM perfiles_profesional WHERE usuario_id = $1 AND sucursal_id = $2", [profesional_id, branchId]);
      if (!professional.rowCount) { await client.query("ROLLBACK"); res.status(400).json({ error: "Profesional inválido" }); return; }
    }
    const existing = await client.query(`SELECT id FROM citas WHERE sucursal_id = $1 AND estado IN ('pendiente', 'confirmada', 'en_atencion')
      AND ($2::int IS NULL OR profesional_id = $2) AND inicio_en < $4::timestamptz AND fin_en > $3::timestamptz LIMIT 1`, [branchId, profesional_id ?? null, inicio_en, fin_en]);
    if (existing.rowCount) { await client.query("ROLLBACK"); res.status(409).json({ error: "Hay citas activas en ese horario" }); return; }
    const result = await client.query(`INSERT INTO bloqueos_agenda (sucursal_id, profesional_id, inicio_en, fin_en, motivo, actor_usuario_id)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, profesional_id, inicio_en, fin_en, motivo`, [branchId, profesional_id ?? null, inicio_en, fin_en, motivo.trim(), req.user!.id]);
    await client.query("COMMIT");
    res.status(201).json({ block: result.rows[0] });
  } catch (error) { await client.query("ROLLBACK"); next(error); } finally { client.release(); }
});

operationsRouter.delete("/blocks/:id", requireAuth, requireRole(["admin", "recepcion"]), async (req: Request, res: Response, next: NextFunction) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) { res.status(400).json({ error: "ID inválido" }); return; }
  try {
    const result = await pool.query(`UPDATE bloqueos_agenda b SET retirado_en = NOW(), retirado_por = $2
      FROM usuarios staff WHERE b.id = $1 AND b.retirado_en IS NULL AND staff.id = $2 AND staff.sucursal_id = b.sucursal_id RETURNING b.id`, [id, req.user!.id]);
    if (!result.rowCount) { res.status(404).json({ error: "Bloqueo no encontrado" }); return; }
    res.json({ block: result.rows[0] });
  } catch (error) { next(error); }
});

async function cashSummary(client: { query: typeof pool.query }, branchId: number, date: string) {
  const foreign = await client.query(`SELECT 1 FROM pagos p JOIN sucursales s ON s.id = p.sucursal_id
    WHERE p.sucursal_id = $1 AND (p.pagado_en AT TIME ZONE s.zona_horaria)::date = $2::date AND p.moneda <> 'USD' LIMIT 1`, [branchId, date]);
  if (foreign.rowCount) throw new MixedCurrencyError("La caja contiene pagos en otra moneda; se requiere conciliación antes del cierre");
  const result = await client.query<{ metodo: string; cantidad: number; monto: string; propinas: string }>(`SELECT p.metodo, COUNT(*)::int AS cantidad,
    COALESCE(SUM(p.monto), 0)::numeric(12,2) AS monto,
    COALESCE(SUM(p.propina), 0)::numeric(12,2) AS propinas
    FROM pagos p JOIN sucursales s ON s.id = p.sucursal_id
    WHERE p.sucursal_id = $1 AND (p.pagado_en AT TIME ZONE s.zona_horaria)::date = $2::date
    GROUP BY p.metodo ORDER BY p.metodo`, [branchId, date]);
  const methods = result.rows;
  const totalCents = methods.reduce((sum, row) => sum + Math.round(Number(row.monto) * 100) + Math.round(Number(row.propinas) * 100), 0);
  const cashCents = methods.filter((row) => row.metodo === "efectivo").reduce((sum, row) => sum + Math.round(Number(row.monto) * 100) + Math.round(Number(row.propinas) * 100), 0);
  return { methods, total_cobrado: (totalCents / 100).toFixed(2), efectivo_esperado: (cashCents / 100).toFixed(2) };
}

operationsRouter.get("/cash/:date", requireAuth, requireRole(["admin", "recepcion"]), async (req: Request, res: Response, next: NextFunction) => {
  if (!validDate(req.params.date)) { res.status(400).json({ error: "Fecha inválida" }); return; }
  try {
    const branch = await branchFor(req.user!.id);
    if (!branch) { res.status(403).json({ error: "Sucursal requerida" }); return; }
    const [summary, closed] = await Promise.all([
      cashSummary(pool, branch.sucursal_id, req.params.date),
      pool.query("SELECT id, fecha_local, efectivo_esperado, efectivo_contado, diferencia, total_cobrado, observacion, cerrado_en FROM cierres_caja WHERE sucursal_id = $1 AND fecha_local = $2", [branch.sucursal_id, req.params.date]),
    ]);
    res.json({ ...summary, closure: closed.rows[0] ?? null });
  } catch (error) { if (error instanceof MixedCurrencyError) res.status(409).json({ error: error.message }); else next(error); }
});

operationsRouter.post("/cash/:date/close", requireAuth, requireRole(["admin"]), async (req: Request, res: Response, next: NextFunction) => {
  const { efectivo_contado, observacion } = req.body ?? {};
  if (!validDate(req.params.date) || typeof efectivo_contado !== "string" || !money.test(efectivo_contado) || (observacion !== undefined && (typeof observacion !== "string" || observacion.length > 1000))) {
    res.status(400).json({ error: "Datos de cierre inválidos" }); return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const branch = await client.query<{ sucursal_id: number }>("SELECT sucursal_id FROM usuarios WHERE id = $1", [req.user!.id]);
    const branchId = branch.rows[0]?.sucursal_id;
    if (!branchId) { await client.query("ROLLBACK"); res.status(403).json({ error: "Sucursal requerida" }); return; }
    await client.query("SELECT id FROM sucursales WHERE id = $1 FOR UPDATE", [branchId]);
    const summary = await cashSummary(client, branchId, req.params.date);
    const result = await client.query(`INSERT INTO cierres_caja (sucursal_id, fecha_local, efectivo_esperado, efectivo_contado, diferencia, total_cobrado, observacion, actor_usuario_id)
      VALUES ($1, $2, $3, $4, ($4::numeric - $3::numeric), $5, $6, $7)
      ON CONFLICT (sucursal_id, fecha_local) DO NOTHING
      RETURNING id, fecha_local, efectivo_esperado, efectivo_contado, diferencia, total_cobrado, observacion, cerrado_en`,
      [branchId, req.params.date, summary.efectivo_esperado, efectivo_contado, summary.total_cobrado, observacion?.trim() || null, req.user!.id]);
    if (!result.rowCount) { await client.query("ROLLBACK"); res.status(409).json({ error: "La caja de ese día ya está cerrada" }); return; }
    await client.query("COMMIT");
    res.status(201).json({ closure: result.rows[0] });
  } catch (error) { await client.query("ROLLBACK"); if (error instanceof MixedCurrencyError) res.status(409).json({ error: error.message }); else next(error); } finally { client.release(); }
});
