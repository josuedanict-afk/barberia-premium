# Estado del proyecto

- Ticket 1: backend Node.js + TypeScript y 11 archivos SQL iniciales preparados.
- Ticket 2: conexión PostgreSQL mediante `DATABASE_URL`, ejecutor de migraciones y `GET /health/db` completados.
- `npm run migrate` aplicó las 11 migraciones a la base local sin errores; una segunda ejecución omitió correctamente las ya aplicadas. El ejecutor registra el historial en `schema_migrations`.
- `npm run build` finalizó correctamente. `npm run dev` inició el servidor; `curl http://localhost:3000/health/db` respondió HTTP 200 con `{"status":"ok","db":"connected"}`. El servidor de prueba se detuvo.
- `npm test`: no hay archivos de pruebas; Vitest finaliza con código 1 por ese motivo.
- En este entorno, `tsx` falla al iniciar con `uv_os_get_passwd returned ENOMEM`; los comandos `dev` y `migrate` compilan con `tsc` y ejecutan el JavaScript resultante. `dev` no recarga automáticamente los cambios.
- Riesgo pendiente del Ticket 1: `npm install` reportó 6 vulnerabilidades transitivas (4 moderadas y 2 críticas), aún sin revisar.
- Siguiente paso sugerido: Ticket 3, seguridad y autenticación según el orden de `CONTEXTO_MAESTRO.md`.

## Ticket 3: autenticación y RBAC

- Implementados `POST /api/auth/register`, `POST /api/auth/login` y `GET /api/auth/me` con bcrypt, JWT y consultas mediante el pool de `db.ts`.
- El registro público crea únicamente clientes; registrar otros roles requiere un token de admin. `requireAuth` valida el token y consulta que el usuario siga activo y conserve su rol; `requireRole` devuelve 403 cuando el rol no está permitido.
- `JWT_SECRET` debe configurarse en el entorno para emitir y validar tokens. Nunca se devuelve `password_hash`.
- `npm run build`: correcto. `npm test`: 4 pruebas de auth aprobadas.
- Prueba HTTP manual: registro 201, login 200, `/api/auth/me` con token 200 y sin token 401. El usuario de prueba se eliminó.
- Riesgo pendiente previo: `npm install` sigue reportando 6 vulnerabilidades transitivas (4 moderadas y 2 críticas), fuera del alcance de este ticket.
- Siguiente paso sugerido: configurar `JWT_SECRET` en el entorno de despliegue antes de exponer la API.
