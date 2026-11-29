# Proyecto: Sistema Web de Barbería Premium

## Stack y Comandos
- Backend: Node.js + Express (o el que definamos). Comando de desarrollo: `npm run dev`. Comando de tests: `npm test`.
- Base de datos: PostgreSQL. Las migraciones están en `/migrations`.

## Reglas de Negocio Clave
- **Precios congelados:** Toda cita guarda `precio_aplicado` y `comision_pct_aplicado` en el momento de su creación. Nunca se recalculan desde el catálogo.
- **Disponibilidad real:** El cálculo de huecos libres es siempre en el servidor, cruzando horarios, buffers y citas activas.
- **Estados de cita:** Las transiciones permitidas son las de la sección 2 del `DISENO.md`. Los estados terminales no se revierten.

## Reglas de Seguridad No Negociables
- Nunca hardcodear secretos, tokens o URLs de producción.
- Validar siempre en el servidor lo que venga del cliente.
- Usar consultas SQL parametrizadas.
- Respetar `prefers-reduced-motion` en todas las animaciones.

## Sistema de Diseño (resumen)
- Paleta: fondo `#1A1A1A`, dorado `#C9A96E` para acentos, texto crema `#F5F0E8`. El rojo `#C1292E` es solo para alertas/hovers.
- Tipografía: 'Bebas Neue' para títulos, 'Lato' para cuerpo.
- Los detalles completos están en `DISENO.md`.