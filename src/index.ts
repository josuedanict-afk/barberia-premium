import "dotenv/config";
import express, { type ErrorRequestHandler } from "express";
import { pool } from "./config/db.js";
import { authRouter } from "./routes/auth.js";
import { availabilityRouter } from "./routes/availability.js";
import { appointmentsRouter } from "./routes/appointments.js";
import { catalogRouter } from "./routes/catalog.js";
import { adminRouter } from "./routes/admin.js";
import { barberRouter } from "./routes/barber.js";
import { publicQueueRouter } from "./routes/publicQueue.js";
import { meRouter } from "./routes/me.js";
import { operationsRouter } from "./routes/operations.js";
import { uploadRouter, uploadsDirectory } from "./routes/upload.js";
import { startAppointmentConfirmationJob } from "./jobs/appointmentConfirmation.js";
import { startAppointmentNoShowJob } from "./jobs/appointmentNoShows.js";
import { developmentOtpCode } from "./lib/otp.js";

const app = express();
app.use(express.json());
app.use("/api/auth", authRouter);
app.use("/api/availability", availabilityRouter);
app.use("/api/appointments", appointmentsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/admin", operationsRouter);
app.use("/api/barber", barberRouter);
app.use("/api/public/queue", publicQueueRouter);
app.use("/api/me", meRouter);
app.use("/api/upload", uploadRouter);
app.use("/uploads", express.static(uploadsDirectory, {
  index: false, dotfiles: "deny", maxAge: "1d",
  setHeaders(response) {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  },
}));
app.use("/api", catalogRouter);
// Los clientes de la API esperan JSON incluso cuando falla una consulta.
const apiError: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) return next(error);
  const failure = error as { status?: number; code?: string };
  const status = failure?.status;
  const clientError = typeof status === "number" && Number.isInteger(status) && status >= 400 && status < 500;
  if (!clientError) {
    console.error("Error interno de la API", { metodo: req.method, ruta: req.route?.path, codigo: failure?.code });
  }
  res.status(clientError ? status : 500).set("Cache-Control", "no-store").json({
    error: clientError ? "Solicitud inválida." : "El servidor no pudo completar la solicitud. Inténtalo de nuevo más tarde.",
  });
};
app.use("/api", apiError);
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

if (process.env.NODE_ENV !== "test") app.listen(port, () => {
  const testOtp = developmentOtpCode();
  if (testOtp !== undefined) console.log(`[Desarrollo] TEST_OTP_CODE=${testOtp}`);
  console.log(`Servidor backend corriendo en el puerto ${port}`);
  startAppointmentNoShowJob();
  startAppointmentConfirmationJob();
});

export { app };
