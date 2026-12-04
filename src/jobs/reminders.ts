import "dotenv/config";
import { pool } from "../config/db.js";

type Reminder = { id: string; cita_id: number; canal: "email" | "whatsapp"; inicio_en: Date; zona_horaria: string; servicio: string; email: string | null; telefono: string | null; token_gestion: string };

function configured(channel: Reminder["canal"]) {
  return channel === "email" ? Boolean(process.env.RESEND_API_KEY && process.env.REMINDER_FROM_EMAIL) : Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE_NAME);
}

async function send(reminder: Reminder): Promise<string> {
  const local = new Intl.DateTimeFormat("es-VE", { timeZone: reminder.zona_horaria, dateStyle: "full", timeStyle: "short" }).format(reminder.inicio_en);
  const base = process.env.PUBLIC_APP_URL?.replace(/\/$/, "");
  if (!base || !/^https:\/\//.test(base)) throw new Error("PUBLIC_APP_URL no configurada");
  const link = `${base}/manage/${reminder.token_gestion}`;
  if (reminder.canal === "email") {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `cita-${reminder.cita_id}-24h-email` },
      body: JSON.stringify({ from: process.env.REMINDER_FROM_EMAIL, to: [reminder.email], subject: "Recordatorio de tu cita", text: `Te esperamos ${local} para ${reminder.servicio}. Gestiona tu cita en ${link}` }),
    });
    if (!response.ok) throw new Error(`Proveedor email: ${response.status}`);
    const data = await response.json() as { id?: string };
    return data.id ?? "aceptado";
  }
  const phone = reminder.telefono?.replace(/\D/g, "");
  if (!phone || phone.length < 8) throw new Error("Teléfono no apto para WhatsApp");
  const response = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID!)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: phone, type: "template", template: { name: process.env.WHATSAPP_TEMPLATE_NAME, language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? "es" }, components: [{ type: "body", parameters: [{ type: "text", text: local }, { type: "text", text: reminder.servicio }, { type: "text", text: link }] }] } }),
  });
  if (!response.ok) throw new Error(`Proveedor WhatsApp: ${response.status}`);
  const data = await response.json() as { messages?: { id?: string }[] };
  return data.messages?.[0]?.id ?? "aceptado";
}

export async function runReminders() {
  // Se crean entregas únicas únicamente cuando el cliente aceptó recordatorios.
  await pool.query(`INSERT INTO recordatorios_citas (cita_id, canal, previsto_en, estado)
    SELECT c.id, channel.canal, c.inicio_en - INTERVAL '24 hours', 'pendiente'
    FROM citas c CROSS JOIN (VALUES ('email'), ('whatsapp')) AS channel(canal)
    LEFT JOIN usuarios u ON u.id = c.cliente_id
    WHERE c.consentimiento_recordatorio AND c.estado IN ('pendiente', 'confirmada')
      AND c.inicio_en > NOW() + INTERVAL '23 hours' AND c.inicio_en <= NOW() + INTERVAL '25 hours'
      AND ((channel.canal = 'email' AND u.email IS NOT NULL) OR (channel.canal = 'whatsapp' AND c.cliente_telefono IS NOT NULL))
    ON CONFLICT (cita_id, canal, tipo) DO NOTHING`);
  const candidates = await pool.query<Reminder>(`SELECT r.id, r.cita_id, r.canal, c.inicio_en, s.zona_horaria,
    sv.nombre AS servicio, u.email, c.cliente_telefono AS telefono, c.token_gestion
    FROM recordatorios_citas r JOIN citas c ON c.id = r.cita_id
    JOIN sucursales s ON s.id = c.sucursal_id JOIN servicios sv ON sv.id = c.servicio_id
    LEFT JOIN usuarios u ON u.id = c.cliente_id
    WHERE r.estado IN ('pendiente', 'fallido') AND r.intentos < 3 AND r.previsto_en <= NOW()
    ORDER BY r.previsto_en, r.id LIMIT 100`);
  for (const reminder of candidates.rows) {
    const client = await pool.connect();
    let claimed = false;
    try {
      await client.query("BEGIN");
      const row = await client.query<{ estado: string }>(`SELECT r.estado FROM recordatorios_citas r JOIN citas c ON c.id = r.cita_id
        WHERE r.id = $1 AND r.estado IN ('pendiente', 'fallido') AND r.intentos < 3
          AND c.consentimiento_recordatorio AND c.estado IN ('pendiente', 'confirmada') AND c.inicio_en > NOW()
        FOR UPDATE OF r`, [reminder.id]);
      if (row.rowCount && configured(reminder.canal)) {
        await client.query("UPDATE recordatorios_citas SET estado = 'enviando', intentos = intentos + 1, actualizado_en = NOW() WHERE id = $1", [reminder.id]);
        claimed = true;
      } else if (!row.rowCount) {
        await client.query("UPDATE recordatorios_citas SET estado = 'omitido', actualizado_en = NOW() WHERE id = $1 AND estado IN ('pendiente', 'fallido')", [reminder.id]);
      }
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
    if (!claimed) continue;
    try {
      const providerId = await send(reminder);
      await pool.query("UPDATE recordatorios_citas SET estado = 'enviado', proveedor_id = $2, error_resumido = NULL, actualizado_en = NOW() WHERE id = $1", [reminder.id, providerId]);
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 240) : "Error de envío";
      await pool.query("UPDATE recordatorios_citas SET estado = 'fallido', error_resumido = $2, actualizado_en = NOW() WHERE id = $1", [reminder.id, message]);
    }
  }
}

if (process.env.NODE_ENV !== "test") runReminders().then(() => pool.end()).catch((error) => { console.error("Falló el job de recordatorios", error); void pool.end().finally(() => { process.exitCode = 1; }); });
