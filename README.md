# Barbería App

Backend inicial con Node.js, TypeScript, Express y PostgreSQL.

## Requisitos

- Node.js y npm.
- PostgreSQL para una etapa posterior. Este ticket no ejecuta migraciones.

## Instalación y ejecución

1. Ejecutar `npm install`.
2. Copiar `.env.example` a `.env` y ajustar `PORT` si se necesita otro puerto. Configurar `DATABASE_URL` o las variables `PG*` cuando exista una base de datos.
3. Ejecutar `npm run dev` para desarrollo, `npm run build` para compilar y `npm start` para ejecutar la versión compilada.
4. Ejecutar `npm test` cuando se agreguen pruebas.

`GET /health` responde con `status` y una marca de tiempo ISO. Los archivos SQL de `migrations/` contienen secciones `UP` y `DOWN`; todavía no hay un comando configurado para aplicarlos.
# Operación diaria (Ticket 25)

Aplica `npm run migrate` antes de iniciar la versión actual. Los bloqueos de agenda y el cierre de caja se gestionan desde `/admin` con una cuenta de staff.

Ejecuta `npm run reminders:run` en un job separado cada 15 minutos; el comando termina después de procesar las entregas pendientes. Configura las variables de `.env.example` en el servicio del job. El email usa Resend. WhatsApp usa una plantilla aprobada de Meta cuyo cuerpo tenga, en orden, tres parámetros de texto: fecha/hora local, servicio y enlace de gestión. Si un canal no está configurado, sus entregas permanecen pendientes. Revisa las entregas en estado `enviando` después de una interrupción antes de repetir el envío.

