import "dotenv/config";
import { pool } from "../config/db.js";

const services = [
  { nombre: "Corte Clásico", duracion: 30, buffer: 10, precio: "20.00" },
  { nombre: "Corte + Barba", duracion: 45, buffer: 10, precio: "30.00" },
  { nombre: "Afeitado", duracion: 20, buffer: 5, precio: "15.00" },
];
const professionals = [
  { nombre: "Diego Martínez", email: "diego.seed@example.test" },
  { nombre: "Andrés Rodríguez", email: "andres.seed@example.test" },
];

async function seed(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(74004)");
    let branch = await client.query<{ id: number }>("SELECT id FROM sucursales WHERE nombre = $1 AND zona_horaria = $2 ORDER BY id LIMIT 1", ["Barbería Premium Demo", "America/Caracas"]);
    if (!branch.rows[0]) branch = await client.query<{ id: number }>("INSERT INTO sucursales (nombre, zona_horaria) VALUES ($1, $2) RETURNING id", ["Barbería Premium Demo", "America/Caracas"]);
    const branchId = branch.rows[0]!.id;

    for (const service of services) {
      const existing = await client.query("SELECT id FROM servicios WHERE sucursal_id = $1 AND nombre = $2 LIMIT 1", [branchId, service.nombre]);
      if (!existing.rows[0]) await client.query("INSERT INTO servicios (sucursal_id, nombre, duracion_min, buffer_min, precio_base) VALUES ($1, $2, $3, $4, $5)", [branchId, service.nombre, service.duracion, service.buffer, service.precio]);
    }

    for (const professional of professionals) {
      let user = await client.query<{ id: number; rol: string }>("SELECT id, rol FROM usuarios WHERE email = $1", [professional.email]);
      if (!user.rows[0]) user = await client.query<{ id: number; rol: string }>("INSERT INTO usuarios (sucursal_id, nombre, email, rol) VALUES ($1, $2, $3, 'profesional') RETURNING id, rol", [branchId, professional.nombre, professional.email]);
      if (user.rows[0]!.rol !== "profesional") throw new Error(`El email ${professional.email} pertenece a otro rol`);
      const userId = user.rows[0]!.id;
      await client.query("INSERT INTO perfiles_profesional (usuario_id, sucursal_id) VALUES ($1, $2) ON CONFLICT (usuario_id) DO NOTHING", [userId, branchId]);
      for (let day = 1; day <= 6; day++) {
        const schedule = await client.query("SELECT id FROM horarios_profesional WHERE profesional_id = $1 AND dia_semana = $2 AND hora_inicio = $3 AND hora_fin = $4 LIMIT 1", [userId, day, "09:00", "18:00"]);
        if (!schedule.rows[0]) await client.query("INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin) VALUES ($1, $2, $3, $4)", [userId, day, "09:00", "18:00"]);
      }
    }
    await client.query("COMMIT");
    console.log(`Seed completado: sucursal ${branchId}, 3 servicios y 2 profesionales`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); await pool.end(); }
}

seed().catch((error: unknown) => { console.error("Error al ejecutar seed", error); process.exitCode = 1; });
