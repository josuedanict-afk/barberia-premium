import "dotenv/config";
import { pool } from "../config/db.js";

const services = [
  { nombre: "Corte Clásico", duracion: 30, buffer: 10, precio: "15.00", descripcion: "Tijera y peine siguen la caída de tu cabello para darle forma sin quitarle movimiento." },
  { nombre: "Fade Premium", duracion: 40, buffer: 10, precio: "18.00", descripcion: "De la piel al volumen, un degradado trabajado por capas y rematado con contornos precisos." },
  { nombre: "Arreglo de Barba", duracion: 20, buffer: 5, precio: "10.00", descripcion: "Equilibramos el largo y perfilamos mejillas y cuello para darle definición a tu barba." },
  { nombre: "Corte + Barba", duracion: 45, buffer: 10, precio: "22.00", descripcion: "Unimos patillas, corte y barba en una sola línea para que el conjunto enmarque tu rostro." },
  { nombre: "Afeitado Navaja", duracion: 30, buffer: 5, precio: "14.00", descripcion: "Toalla caliente, espuma y pasadas cortas de navaja en la dirección de tu barba." },
  { nombre: "Paquete VIP", duracion: 60, buffer: 10, precio: "25.00", descripcion: "Una hora en el sillón para cuidar el corte, dar forma a la barba y afinar el peinado." },
  { nombre: "Afeitado", duracion: 20, buffer: 5, precio: "15.00", descripcion: "Un afeitado al ras para empezar de nuevo, con un acabado suave en mejillas y cuello." },
  { nombre: "RITUAL FACIAL", duracion: 20, buffer: 5, precio: "12.00", descripcion: "Limpieza profunda, mascarilla negra y toalla caliente." },
  { nombre: "TINTE DE BARBA", duracion: 30, buffer: 5, precio: "15.00", descripcion: "Cobertura de canas y uniformidad del color con productos de alta gama." },
];
const professionals = [
  { nombre: "Andrés Rodríguez", email: "andres.seed@example.test", foto: "photo-1500648767791-00dcc994a43e",
    bio: "Trabaja a tijera para dar movimiento y conservar la caída natural del cabello.", especialidades: "Tijera, Corte clásico, Textura" },
  { nombre: "Diego Martínez", email: "diego.seed@example.test", foto: "photo-1506794778202-cad84cf45f1d",
    bio: "Construye degradados suaves y perfiles definidos con máquina y navaja.", especialidades: "Fades, Contornos, Diseños" },
  { nombre: "Carlos Medina", email: "carlos.seed@example.test", foto: "photo-1519085360753-af0119f7cbe7",
    bio: "Da forma a la barba y termina cada afeitado con toalla caliente.", especialidades: "Barba, Navaja, Afeitado clásico" },
  { nombre: "Gabriel Suárez", email: "gabriel.seed@example.test", foto: "photo-1535713875002-d1d0cf377fde",
    bio: "Combina capas y cortes a mano para resaltar ondas y rizos.", especialidades: "Rizos, Capas, Tijera" },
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
      if (existing.rows[0]) {
        await client.query("UPDATE servicios SET duracion_min = $2, buffer_min = $3, precio_base = $4, descripcion = $5 WHERE id = $1",
          [existing.rows[0].id, service.duracion, service.buffer, service.precio, service.descripcion]);
      } else {
        await client.query("INSERT INTO servicios (sucursal_id, nombre, duracion_min, buffer_min, precio_base, descripcion) VALUES ($1, $2, $3, $4, $5, $6)", [branchId, service.nombre, service.duracion, service.buffer, service.precio, service.descripcion]);
      }
    }

    for (const professional of professionals) {
      const fotoUrl = `https://images.unsplash.com/${professional.foto}?auto=format&fit=crop&crop=faces&w=600&h=600&q=85&sat=-100`;
      // Conserva el avatar que el profesional haya subido después del alta.
      const user = await client.query<{ id: number }>(`INSERT INTO usuarios (sucursal_id, nombre, email, rol, avatar_url)
        VALUES ($1, $2, $3, 'profesional', $4)
        ON CONFLICT (email) DO UPDATE SET avatar_url = COALESCE(usuarios.avatar_url, EXCLUDED.avatar_url)
        WHERE usuarios.rol = 'profesional' AND usuarios.sucursal_id = EXCLUDED.sucursal_id
        RETURNING id`, [branchId, professional.nombre, professional.email, fotoUrl]);
      if (!user.rows[0]) throw new Error(`El email ${professional.email} pertenece a otro rol o sucursal`);
      const userId = user.rows[0].id;
      await client.query(`INSERT INTO perfiles_profesional (usuario_id, sucursal_id, bio, foto_url, especialidades)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (usuario_id) DO UPDATE
        SET bio = EXCLUDED.bio, foto_url = EXCLUDED.foto_url, especialidades = EXCLUDED.especialidades`,
        [userId, branchId, professional.bio, fotoUrl, professional.especialidades]);
      for (let day = 1; day <= 6; day++) {
        const schedule = await client.query("SELECT id FROM horarios_profesional WHERE profesional_id = $1 AND dia_semana = $2 AND hora_inicio = $3 AND hora_fin = $4 LIMIT 1", [userId, day, "09:00", "18:00"]);
        if (!schedule.rows[0]) await client.query("INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin) VALUES ($1, $2, $3, $4)", [userId, day, "09:00", "18:00"]);
      }
    }
    await client.query("COMMIT");
    console.log(`Seed completado: sucursal ${branchId}, ${services.length} servicios y ${professionals.length} profesionales de muestra`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); await pool.end(); }
}

seed().catch((error: unknown) => { console.error("Error al ejecutar seed", error); process.exitCode = 1; });
