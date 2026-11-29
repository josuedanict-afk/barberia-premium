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
