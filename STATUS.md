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

## Ticket 4: seed y disponibilidad

- `npm run seed` crea de forma idempotente 1 sucursal en `America/Caracas`, 3 servicios, 2 profesionales y horarios de lunes a sábado de 09:00 a 18:00. Dos ejecuciones confirmaron los mismos registros: 1 sucursal, 3 servicios, 2 profesionales y 12 horarios.
- `GET /api/availability` valida `service_id`, `date` y `professional_id`; calcula los huecos en servidor con duración, buffer, horarios y citas activas. Usa la zona horaria de la sucursal en PostgreSQL. Sin profesional, une los huecos disponibles de todos los profesionales activos de la sucursal.
- `npm run build`: correcto. `npm test`: 6 pruebas aprobadas, incluidas 2 de disponibilidad con inserciones reales en la base.
- Prueba HTTP manual: `GET /api/availability?service_id=1&date=2026-12-01` respondió 200 con horarios desde `09:00` hasta `17:00` en pasos de 40 minutos.
- Riesgo de alcance: el esquema actual no contiene descansos ni excepciones por fecha; deberán incorporarse cuando se definan esas tablas. La creación atómica de citas corresponde al Ticket 5.
- Siguiente paso sugerido: Ticket 5, creación de citas con bloqueo transaccional y reglas de estados.

## Ticket 5: creación transaccional de citas

- `POST /api/appointments` requiere un cliente autenticado y valida servicio, profesional e inicio ISO 8601 futuro. Dentro de `BEGIN`, bloquea el perfil profesional con `FOR UPDATE` para serializar también los huecos sin citas, verifica horario y solapamientos con `SELECT ... FOR UPDATE`, congela precio, duración y comisión, genera UUID de gestión e inserta la cita en estado `pendiente`. Ante conflicto ejecuta `ROLLBACK` y responde 409.
- `GET /api/appointments/:id` permite al cliente autenticado consultar únicamente su propia cita.
- Migración `012_citas_telefono_opcional.sql`: permite teléfono nulo porque el contrato de este endpoint solo recibe servicio, profesional e inicio; usa el nombre y teléfono existentes de la cuenta cuando están disponibles.
- `npm run migrate` aplicó la migración 012. `npm run build`: correcto. `npm test`: 7 pruebas aprobadas, incluida una reserva simultánea que confirma exactamente una cita y devuelve 409 a la otra.
- Prueba HTTP manual: registro 201, login 200, primera reserva 201, intento de la misma hora 409. Se eliminaron la cita y el usuario de prueba.
- Riesgo de alcance: siguen sin existir tablas de descansos y excepciones por fecha. El motor usa horarios semanales y citas activas; la prevención de doble reserva aplica a las reservas creadas por esta API.
- Siguiente paso sugerido: definir descansos y excepciones por fecha antes de ampliar el flujo de agenda.

## Ticket 6: catálogo público y base visual

- `GET /api/services` devuelve servicios activos de sucursales activas; `GET /api/professionals` devuelve id, nombre y bio de profesionales activos. Ambos son públicos y están conectados en `src/index.ts`.
- Se creó `client/` con React, TypeScript, Vite y Tailwind CSS. `tailwind.config.js` define carbon, whiskey, gold y cream, además de Bebas Neue y Lato.
- El Hero inicial es responsivo y centrado, con fondo carbon, título gold, subtítulo cream y CTA «Reservar Cita» con foco visible y hover de opacidad. El botón todavía no inicia el flujo de reserva, según el alcance del ticket.
- `npm run build` en la raíz: correcto. `npm test`: 7 pruebas aprobadas. `npm install` en `client/`: correcto, sin vulnerabilidades reportadas. `npm run build` en `client/`: correcto; la primera ejecución dentro del sandbox falló por acceso denegado de esbuild y la ejecución autorizada terminó correctamente.
- Prueba HTTP manual: `/api/services` respondió 200 con 3 registros y `/api/professionals` respondió 200 con 2 registros.
- Siguiente paso sugerido: conectar el CTA al flujo de reserva en un ticket posterior.

## Ticket 7: selección de servicio y profesional

- El CTA del Hero abre `client/src/pages/Booking.tsx` y oculta el Hero; hay navegación de regreso al inicio y al paso anterior.
- El paso 1 consulta `GET /api/services` y muestra tarjetas con nombre, duración y precio. El paso 2 consulta `GET /api/professionals` y muestra nombre, bio y la opción «Cualquiera disponible». Tras elegir, se conserva la selección y se muestra un resumen preparado para fecha y hora en el Ticket 8, sin implementar aún esos controles.
- Se añadieron skeletons, estados vacíos, errores con reintento y cancelación de fetch al cambiar de paso. La interfaz usa la paleta Whiskey & Gold, Bebas Neue, Lato y animaciones condicionadas por `motion-safe`.
- Vite redirige `/api` a `http://localhost:3000` durante desarrollo. `npm run build` en `client/`: correcto, sin errores de TypeScript ni Tailwind.
- Riesgo de alcance: el catálogo público de profesionales no filtra por sucursal del servicio; la compatibilidad se validará al incorporar disponibilidad y fecha/hora.
- Siguiente paso sugerido: Ticket 8, selección de fecha y hora con disponibilidad del servidor.

## Ticket 8: reserva completa para invitados

- `POST /api/appointments` acepta invitados mediante `optionalAuth` y datos `client_name`, `client_phone` y `client_email` opcional. Busca un cliente por email o teléfono; si no existe, crea una cuenta `cliente` con hash de contraseña aleatoria. El token inválido sigue devolviendo 401. Para clientes autenticados conserva el ID de su cuenta.
- La reserva mantiene `BEGIN`, bloqueo `FOR UPDATE` del profesional y de las citas conflictivas, precio/duración/comisión congelados y respuesta 409 si el horario ya no está libre. La opción «Cualquiera disponible» selecciona un profesional libre de la sucursal dentro de la misma transacción.
- `src/index.ts` informa en consola el puerto al iniciar el backend.
- El frontend contiene cinco pasos: servicio, profesional, fecha, hora y datos de contacto. Consulta disponibilidad en servidor, muestra carga y errores, recarga horarios después de un 409 y presenta una pantalla de éxito con el resumen y «¡Te esperamos!». Las fechas y horas visibles se interpretan en `America/Caracas`.
- `npm run build` en raíz y en `client/`: correctos. `npm test`: 8 pruebas aprobadas, incluida una reserva invitada con asignación de profesional y la prueba de concurrencia previa.
- Riesgo de seguridad pendiente: la búsqueda por email o teléfono solicitada vincula reservas invitadas con cuentas existentes sin verificar la propiedad del contacto. Debe revisarse antes de usar esa asociación para acceso o gestión de citas.
- Siguiente paso sugerido: definir verificación del contacto para la asociación segura de reservas invitadas.

## Ticket 9: panel de staff y citas del día

- `GET /api/admin/appointments/today` requiere JWT y rol `admin`, `recepcion` o `profesional`. Consulta únicamente la sucursal del usuario, usa su zona horaria para determinar hoy y ordena por inicio ascendente. Devuelve cliente, teléfono, servicio, profesional, inicio, fin y estado.
- La vista `/admin` ofrece login de staff, tabla de citas, estados con colores y un botón visual de check-in sin cambio de estado. Guarda el token durante la sesión del navegador.
- `npm run build` en raíz y en `client/`: correctos.
- Prueba manual con admin temporal y reserva pública para el 2026-12-03 a las 13:40: reserva 201, login 200, consulta del panel 200 con cita visible; sin token, 401. Se eliminaron la cita y los usuarios temporales.
- El login del panel necesita una cuenta de staff existente con `sucursal_id`; la prueba usó una cuenta temporal para evitar dejar credenciales de demostración activas.
- Siguiente paso sugerido: Ticket 10, conectar check-in a las transiciones autorizadas de cita.

## Ticket 10: máquina de estados y check-in

- `PATCH /api/admin/appointments/:id/status` exige JWT y rol de staff, valida la transición en el servidor, limita el acceso a la sucursal del actor, bloquea la cita con `FOR UPDATE` y registra el cambio en `auditoria_citas` dentro de la misma transacción.
- La cancelación requiere rol admin o recepción; desde `en_atencion` requiere admin y motivo. Los estados terminales no admiten transiciones.
- El panel muestra Confirmar, Check-in o Completar según el estado. Durante la solicitud deshabilita acciones y muestra carga; al responder actualiza la fila sin recarga completa y presenta errores visibles. Badges alineados con la paleta solicitada.
- `npm run build` en raíz y en `client/`: correctos.
- Prueba manual HTTP/BD con cita y admin temporales: salto directo a `completada` 400; Confirmar 200; Check-in 200; estado final `en_atencion`; dos registros de auditoría con el actor y las transiciones correctas. Se retiraron los datos temporales. No se efectuó una prueba de clic en navegador.
- Siguiente paso sugerido: comprobar visualmente la interacción en `/admin` con una cuenta de staff y una cita real del día.

## Ticket 11: Modo TV / Sala

- `GET /api/public/queue/today` es público y devuelve solo citas de hoy en `confirmada` o `en_atencion`, ordenadas por inicio. Calcula hoy con la zona horaria de cada sucursal y responde exclusivamente `nombre_privado`, `servicio`, `profesional`, `estado` y `hora_inicio`. El nombre del cliente se reduce a primer nombre e inicial del apellido.
- La vista `/tv` muestra la cola con tipografía grande, alto contraste y diseño responsivo, sin controles. Consulta la API al entrar y cada 30 segundos. Un cambio de `confirmada` a `en_atencion` activa un pulso breve, respetando `prefers-reduced-motion`.
- `npm run build` en raíz y en `client/`: correctos.
- Prueba manual HTTP/BD con cita temporal: no apareció en `pendiente`; apareció como `Josue C.` en `confirmada`; tras check-in apareció en `en_atencion`. La respuesta tenía exactamente los cinco campos permitidos, sin apellido completo, teléfono, email ni precio. Se retiraron los datos temporales. La verificación visual de `/tv` en navegador queda pendiente.
- Siguiente paso sugerido: comprobar la vista `/tv` en la pantalla de sala con una cita real y el panel abierto.
- Tras reiniciar el backend, `GET /api/public/queue/today` respondió 200 JSON; `/tv` en Vite respondió 200 HTML.

## Ticket 12: liquidación de citas

- `POST /api/admin/appointments/:id/pay` requiere staff de la sucursal de la cita. Acepta efectivo, tarjeta o transferencia y propina numérica no negativa con máximo dos decimales. Convierte la propina a texto decimal exacto para `NUMERIC(12,2)`; toma `precio_aplicado` y `comision_pct_aplicado` congelados de la cita. Dentro de una transacción bloquea la cita, registra el pago, la completa y crea la auditoría. Devuelve la comisión calculada con `NUMERIC`.
- `/status` conserva las transiciones y cancelaciones, pero ya no permite `en_atencion → completada` sin cobro.
- El panel muestra «Completar y Cobrar» en atención. El modal muestra el precio aplicado en USD, propina y método de pago; tras éxito actualiza la fila y cierra. Muestra carga y errores.
- `npm run build` en raíz y en `client/`: correctos.
- Prueba manual HTTP/BD con cita temporal: completar por `/status` devolvió 400; propina con tres decimales devolvió 400; cobro con propina 1.29 devolvió 201; segundo cobro devolvió 400. En `pagos` quedó un único registro con monto 24.35, propina 1.29 y método tarjeta; la cita quedó completada y se creó la auditoría. Se retiraron los datos temporales. No se hizo una prueba de clic en navegador.
- Siguiente paso sugerido: comprobar el modal en `/admin` con una cita real en atención.

## Bugfix: reservas después de completar una cita

- La disponibilidad y la verificación transaccional de solapamiento consideran ocupadas solo las citas `pendiente`, `confirmada` y `en_atencion`. Las citas `completada`, `cancelada` y `no_asistio` liberan el hueco. El solapamiento sigue limitado al mismo profesional y usa el rango con buffer.
- El frontend envía la hora de Caracas con offset `-04:00`; el backend la convierte a UTC antes de insertar en `TIMESTAMPTZ`. La prueba manual de 09:00 local guardó `13:00:00Z`, sin desfase incorrecto.
- Se añadió un log de diagnóstico de desarrollo con profesional, rango UTC y IDs de citas conflictivas, sin datos del cliente. El frontend ahora distingue un conflicto de contacto de un horario ocupado en lugar de mostrar el mismo mensaje para todo 409.
- `npm run build` en raíz y en `client/`: correctos. `npm test`: 9 pruebas aprobadas; la regresión confirma que una cita completada no bloquea el horario, una reserva nueva sí lo ocupa y el intento duplicado responde 409.
- Prueba manual HTTP contra el backend reiniciado: disponibilidad para mañana 2026-12-04 ofreció 09:00 y la reserva respondió 201; se guardó `2026-12-04T13:00:00.000Z`. Se eliminaron la cita y el cliente temporales.

## Revalidación del Ticket 12

- El endpoint de cobro y el modal «Completar y Cobrar» ya estaban implementados; la revisión no requirió cambios de lógica.
- `npm run build` en raíz y `client/`: correctos.
- Prueba HTTP/BD con cita y admin temporales en `en_atencion`: POST de cobro 201; un pago `servicio` de 24.35 con propina 1.29 y método tarjeta; cita `completada`; auditoría `en_atencion → completada`. Se eliminaron los datos temporales.
- No se realizó clic visual en el navegador; la verificación cubrió el endpoint, la base de datos y la compilación del panel.

## Ticket 13: landing pública completa

- `App.tsx` conserva `/admin`, `/tv` y el flujo existente de `<Booking />`; la portada ahora renderiza `Landing.tsx` con Hero, Experiencia (tres pilares e iconos SVG), Servicios, Equipo, Galería, Testimonios y Footer en ese orden.
- Servicios y nombres del equipo se cargan de los endpoints públicos existentes. Las tarjetas muestran carga, vacío y error. Las fotos editoriales de Unsplash y las reseñas están señaladas como material de muestra para no presentarlas como trabajos o testimonios reales de la barbería.
- La landing usa Bebas Neue, Lato y la paleta Whiskey & Gold. Sus cuadrículas responden a móvil, tablet y escritorio; no se añadieron animaciones complejas.
- El footer muestra el horario de referencia del seed y permite configurar dirección, WhatsApp e Instagram/Facebook mediante las variables de `client/.env.example`. Sin datos reales, el botón de WhatsApp queda deshabilitado y no se inventan enlaces de negocio.
- `npm run build` en `client/`: correcto. La inspección del código confirmó las seis secciones bajo el Hero y la consulta HTTP devolvió 3 servicios y 2 profesionales. No se realizó revisión visual en navegador.
- Siguiente paso sugerido: sustituir fotos/reseñas de muestra y configurar los datos de contacto reales antes de publicar.

## Ticket 14: motion design y scroll suave

- Se instalaron `lenis` y `gsap` en el cliente. La landing inicializa Lenis, sincroniza su scroll con GSAP ScrollTrigger y elimina ticker, triggers y la instancia al desmontarse.
- El Hero revela el título por bloques; los trazos SVG de Experiencia se dibujan al entrar en pantalla. Las tarjetas tienen un hover elástico y la galería hace zoom suave con overlay y nombre de profesional de referencia.
- `CustomCursor` muestra un punto dorado solo con puntero fino y hover. `prefers-reduced-motion` desactiva Lenis, GSAP y transiciones; los textos de la galería siguen disponibles sin animación en dispositivos táctiles o con movimiento reducido.
- `npm run build` en `client/`: correcto. Se revisó en código la inicialización y limpieza de los efectos. No se hizo una prueba visual en navegador.
- Siguiente paso sugerido: comprobar en navegador el scroll, los disparadores y la interacción táctil antes de sustituir las imágenes de referencia.

## Ajuste visual del Ticket 14

- Se hizo más visible la entrada del título del Hero y el efecto de scroll de Lenis. El cursor dorado ahora se monta en `document.body` con `z-index: 9999` y `pointer-events: none`.
- La consola muestra `GSAP y Lenis inicializados` cuando ambos se activan; si el sistema pide movimiento reducido, informa que están desactivados. `npm run build` en `client/`: correcto; Vite sirve la versión actual del componente. No se pudo inspeccionar una consola de navegador desde este entorno.

## Ticket 15: contacto y motion avanzado

- La landing añadió un botón flotante de WhatsApp con pulso dorado y enlace `wa.me`. Hasta configurar `VITE_WHATSAPP_NUMBER`, usa un número de demostración identificado en el enlace y el teléfono visible.
- La sección «Visítanos» muestra un mapa embebido de Google con tono oscuro, dirección, teléfono y horario. El footer incluye iconos SVG dorados de Instagram, TikTok y Facebook; sus enlaces y la ubicación se configuran con variables `VITE_*` de `client/.env.example`.
- El Hero usa reveal escalonado de cinco palabras; su imagen tiene parallax con ScrollTrigger. El CTA principal y el botón flotante responden con movimiento magnético al acercar el puntero.
- `prefers-reduced-motion` desactiva las animaciones nuevas. `gsap.context()` revierte el parallax y el reveal; el efecto limpia también listeners magnéticos, ticker y Lenis al desmontarse.
- `npm run build` en `client/`: correcto. Se comprobó en código la inicialización y limpieza de `useEffect`; no se realizó inspección visual en navegador.
- Siguiente paso sugerido: configurar número, dirección, mapa y enlaces reales antes de publicar.
## Ticket 16: rediseño del flujo de reserva y políticas de visita

- Booking ahora desvanece el paso saliente y desliza suavemente el entrante. Las tarjetas de servicio, profesional y hora muestran borde dorado y marca de selección; la grilla horaria se adapta a móvil, tablet y escritorio.
- La barra de progreso anima su avance. Teléfono y email muestran validación visual al tocar los campos; el envío conserva las rutas y datos originales de disponibilidad y creación de citas. Las animaciones respetan `prefers-reduced-motion`.
- La landing incluye «Antes de tu visita» con cancelación de 2 horas, tolerancia de 10 minutos y bebida de cortesía. La pantalla de éxito recuerda las dos primeras condiciones. Son textos operativos de referencia tomados de los ejemplos del ticket; conviene confirmarlos antes de publicar.
- `npm run build` en `client/`: correcto. La API devolvió catálogo y horarios; un POST de prueba creó la cita #29 para el 04-12-2026 en estado `pendiente`. No se realizó una prueba de clics en navegador.
- Siguiente paso sugerido: confirmar las políticas con la barbería y revisar el flujo visual en móvil.

## Ajuste de acceso de clientes en la Navbar

- La Navbar muestra «Iniciar Sesión» sin `client_token` y «Mi Cuenta» con token. El modal autentica con `/api/auth/login`, confirma el rol `cliente` mediante `/api/auth/me` y abre `/client-portal`.
- `/client-portal` muestra el perfil validado y permite cerrar sesión. El token de cliente usa `localStorage` y permanece separado del token de staff en `sessionStorage`.
- `npm run build` en `client/`: correcto. No se realizó una prueba visual en navegador ni un login con credenciales reales.

## Ticket 19: login premium y acceso por rol

- El login de la landing valida la cuenta con `/api/auth/me`: los clientes entran a `/client-portal`; `admin`, `recepcion` y `profesional` entran a `/admin` con `staff_token` en `sessionStorage` y un aviso de destino. El login propio del panel conserva su funcionamiento.
- El portal también redirige al panel si encuentra un token válido de staff guardado antes como `client_token`.
- El modal incorpora entrada con opacidad y escala, foco dorado, control para mostrar la contraseña, indicador «Verificando...» y enlace visual de recuperación. Las animaciones se desactivan con `prefers-reduced-motion`; la recuperación aún no tiene backend.
- `npm run build` en `client/` y en la raíz: correctos. No se probó un login real en navegador.
## Ticket 20: Portal VIP y cancelación de citas

- Se añadieron `GET /api/me/appointments` para listar solo las citas del cliente autenticado y `PATCH /api/me/appointments/:id/cancel` para cancelar una cita propia en `pendiente` o `confirmada` con más de 2 horas de anticipación. La actualización y el registro en `auditoria_citas` ocurren en una transacción con bloqueo de fila.
- El portal muestra tarjetas responsivas de citas, badges de estado, confirmación antes de cancelar y un pasaporte VIP visual con campos marcados como datos por completar. Los toasts de éxito/error se cierran tras 4 segundos; GSAP anima las tarjetas y `prefers-reduced-motion` desactiva la entrada animada.
- `npm run build` en raíz y `client/`: correctos. `npm test -- tests/me.test.ts`: 2 pruebas correctas para autenticación, pertenencia, ventana de 2 horas, estados y auditoría. El toast se revisó en código; no se ejecutó una prueba visual en navegador.
- Siguiente paso sugerido: revisar el portal en móvil y confirmar la política de cancelación con el negocio antes de publicar.
## Ticket 22: registro de clientes desde el modal

- `POST /api/auth/register` conserva bcrypt, exige contraseña de 8 caracteres y consentimiento para clientes, valida email y teléfono, rechaza duplicados, asigna `cliente` y sucursal 1 por defecto, guarda `consentimiento_datos` y devuelve un JWT en la respuesta de alta. La creación del usuario y del perfil se hace en una transacción.
- El modal alterna entre «Iniciar Sesión» y «Crear Cuenta» con transición suave. El registro incluye nombre, email, teléfono, contraseña con control de visibilidad y aceptación obligatoria. Los campos muestran validación visual mientras se escriben.
- El alta exitosa guarda `client_token`, cierra el modal y redirige a `/client-portal`, donde se muestra un toast de bienvenida. Las credenciales no se imprimen en consola; las solicitudes usan rutas relativas, por lo que el transporte hereda HTTPS cuando el sitio se sirve con HTTPS.
- `npm run build` en raíz y `client/`: correctos. 10 pruebas en `auth.test.ts`, `appointments.test.ts` y `me.test.ts`: correctas; incluyen hash, consentimiento, duplicados, token y acceso inmediato a `/api/auth/me`. La redirección y el toast se revisaron en código, sin prueba visual en navegador.
- Pendiente antes de publicar: enlazar el texto del consentimiento con una política de privacidad real y servir el sitio bajo HTTPS.
## Ajuste del registro: scroll y contraseña

- El diálogo de autenticación limita su altura al 90 % de la ventana y permite scroll interno, incluido en pantallas pequeñas; Lenis no intercepta el scroll dentro del modal.
- El registro muestra una lista dinámica para longitud mínima de 8 caracteres, una mayúscula y un número. El backend exige las mismas tres reglas y devuelve un mensaje claro si falla.
- `npm run build` en raíz y `client/`: correctos. `npm test -- tests/auth.test.ts`: 5 pruebas correctas, incluidos los casos sin mayúscula y sin número. No se realizó una inspección visual en navegador.
## Bugfix de registro: servidor antiguo y errores visibles

- Diagnóstico: el proceso local del puerto 3000 había arrancado antes del Ticket 22. El correo consultado existía como `cliente` con contraseña, pero sin sucursal ni perfil; esa versión respondía sin token, lo que activaba el mensaje genérico del frontend.
- Se reinició el backend con el build actual. El registro ahora firma el JWT antes del `COMMIT`; cualquier fallo previo revierte usuario y perfil. Los logs de registro identifican fase, código y restricción del error sin imprimir contraseñas ni datos de contacto.
- El correo duplicado devuelve HTTP 409 con «Este correo ya está registrado». El frontend muestra el texto exacto de `error` enviado por la API y distingue una respuesta 201 sin token de un error del servidor.
- Se reparó únicamente el registro existente afectado: sucursal 1 y perfil de cliente. `consentimiento_datos` quedó en `false` porque la versión anterior no registró esa aceptación; no se modificó la contraseña.
- `npm run build` en raíz y `client/`: correctos. `tests/auth.test.ts`: 5 pruebas correctas. Prueba HTTP local: alta temporal con token, usuario y perfil; segundo intento 409 con mensaje correcto. Se eliminó la cuenta temporal.
## Ticket 21: Dashboard premium de administración

- `GET /api/admin/stats/today` exige JWT de staff y calcula `total_citas_hoy`, `citas_pendientes` e `ingresos_estimados` por sucursal y zona horaria. La suma utiliza `precio_aplicado` y excluye citas canceladas.
- `/admin` muestra tres tarjetas de resumen, agenda con búsqueda inmediata por nombre, filas con entrada escalonada y vista de tarjetas en móvil. El modal de cobro usa selección rápida de Efectivo, Pago Móvil (`transferencia`) y Tarjeta; mantiene el contrato del endpoint existente. Check-in, confirmación, cobro y errores muestran toasts de cuatro segundos.
- Las animaciones nuevas de tarjetas, filas, modal y toasts solo se activan cuando el usuario no solicita movimiento reducido.
- `npm run build` en raíz y `client/`: correctos. `npm test -- tests/adminStats.test.ts`: 2 pruebas aprobadas, incluidas autorización, métricas por día y cobro con Pago Móvil. La búsqueda y el modal compilaron y se revisaron en código; no se realizó prueba de clic en navegador.
- Siguiente paso sugerido: comprobar en navegador móvil y escritorio la búsqueda y el cobro con una cuenta de staff y una cita real.

## Ticket 25: bloqueos, recordatorios y caja diaria

- La migración `013_operacion_diaria.sql` crea bloqueos de agenda, entregas únicas de recordatorios y cierres de caja; añade consentimiento de recordatorio a la cita. Se aplicó correctamente en PostgreSQL local.
- La disponibilidad pública y la reserva transaccional excluyen bloqueos de sucursal o profesional. La creación de bloqueos rechaza cruces con citas activas y comparte el bloqueo de sucursal con la reserva para evitar carreras.
- El panel permite crear, consultar y retirar bloqueos. Recepción y administración ven el resumen de pagos por método; solo administración puede cerrar la caja. El total cobrado y el efectivo esperado incluyen propinas. Un cierre confirmado es único e inmutable desde la API, y el cobro posterior del mismo día se rechaza.
- `npm run reminders:run` es un job separado para ejecutar cada 15 minutos. Prepara entregas a las 24 horas previas solo para citas con consentimiento; omite citas canceladas, completadas o no asistidas. Email usa Resend y WhatsApp usa plantilla de Meta cuando se configuran credenciales. No se envía nada si falta configuración. Los nombres de variables están en `.env.example`.
- Los recordatorios enlazan a `/manage/:token`, donde el cliente, incluso invitado, puede ver servicio, profesional, hora y estado, y cancelar según la regla de dos horas. La API no revela nombre, teléfono ni email en esa consulta.
- `npm run build` en raíz y `client/`: correctos. `npm test`: 20 pruebas aprobadas, incluidas bloqueo, autorización, aislamiento entre sucursales, cierre único, envío único simulado y gestión por token.
- No se probó la interfaz con clics en navegador ni se enviaron mensajes reales. WhatsApp requiere plantilla aprobada y número habilitado antes de activarlo. La entrega con estado `enviando` tras una caída debe conciliarse manualmente para evitar duplicados.
- Siguiente paso sugerido: probar el panel en móvil con una cuenta de staff y configurar el proveedor de email en un entorno de prueba antes del despliegue.

## Ticket 26: rediseño de la reserva pública y catálogo de muestra

- Se aplicó `014_perfil_publico_profesional.sql` y se ejecutó `npm run seed` en PostgreSQL local. El seed mantiene seis servicios entre $10.00 y $25.00 y cuatro profesionales con retratos de Unsplash, biografías, especialidades y horarios. La base local conserva además el servicio anterior «Afeitado». La actualización del catálogo no modifica las citas existentes.
- Booking presenta tarjetas de servicio con precio y duración, profesionales de la sucursal con retratos en blanco y negro y la opción «Cualquiera disponible». El calendario mensual empieza en lunes y bloquea fechas pasadas según Caracas. Los huecos del servidor se muestran en AM/PM, agrupados a partir del mediodía. Las transiciones de GSAP, el zoom y la barra de progreso respetan la preferencia de movimiento reducido.
- Compilaciones de raíz y de `client/` correctas. Pasaron las cinco pruebas de disponibilidad y creación de citas, incluida la reserva de invitado y la concurrencia sobre el mismo hueco. Se comprobaron por código medianoche, mediodía, febrero bisiesto, cambio de mes y año y cambio de día en Caracas.
- Recorrido en Brave a 390 px con el navegador en zona Asia/Tokyo: selección de Corte Clásico, Andrés Rodríguez, cambio de mes y selección de las 12:20 PM del 5 de enero de 2027. El resumen mantuvo la hora de Caracas, no hubo desbordamiento horizontal y al volver se conservó el día seleccionado. El POST se verificó con las pruebas de integración.

## Ticket 30: servicios, equipo, galería y scroll de la landing

- Se aplicó `015_descripcion_servicios.sql` y se ejecutó el seed. `GET /api/services` devolvió los siete servicios con descripción, incluido «Afeitado», que ya existía en la base local.
- Las tarjetas de servicio revelan la descripción al pasar el puntero y permiten reservar desde toda la tarjeta. Los retratos del equipo muestran las especialidades del catálogo en etiquetas doradas. En pantallas táctiles se ven los textos y el precio sin depender del hover.
- «Nuestro trabajo» presenta seis fotografías editoriales en una cuadrícula de una, dos o tres columnas. ScrollTrigger anima las tarjetas al entrar en pantalla. El botón «Volver arriba» comparte la instancia de Lenis y usa desplazamiento inmediato con movimiento reducido.
- Compilaciones de raíz y de `client/` correctas. En Brave a 1280 px se comprobaron las tres columnas, los hovers de servicios, equipo y galería y el regreso a cero con Lenis. A 390 px se comprobó una columna sin desbordamiento horizontal, textos visibles en modo táctil, botón oculto a 399 px y visible a 400 px, y regreso inmediato con movimiento reducido.

## Ticket 31: navegación y refinamiento editorial de la landing

- Los cuatro enlaces cambian a dorado y despliegan un subrayado de 2 px desde el centro. La sección activa conserva el subrayado y se identifica mediante `aria-current`. En móvil los enlaces tienen una segunda fila. El botón Reservar responde al puntero con un cambio de opacidad.
- Los títulos en Bebas Neue tienen espaciado adaptable y bajadas en Lato. En La Experiencia, el texto y la fotografía se revelan al entrar en pantalla. Los retratos del equipo muestran biografía y especialidades con puntero o foco, y directamente en pantallas táctiles. La galería conserva su cuadrícula y utiliza fotografías 4:5 con pies en Lato de peso 300.
- Se ajustó la respuesta de la rueda en Lenis, manteniendo el desplazamiento táctil nativo y un solo ciclo de animación con GSAP. El botón Volver arriba usa la instancia existente desde los 400 px. Con movimiento reducido el contenido se muestra directamente y el retorno es inmediato.
- `npm run build` en `client/` correcto. Se revisaron las clases Tailwind compiladas. En Brave a 1280 px se comprobaron el hover, el subrayado persistente, la posición del ancla bajo el navbar, el revelado de Experiencia, la biografía y la proporción 4:5. A 320 px se verificaron los enlaces sin desbordamiento horizontal, la lectura táctil de la biografía y el retorno inmediato con movimiento reducido.

## Ticket 36: identidad editorial e interacciones de la landing

- El logo combina tijeras doradas en SVG y Bebas Neue. El navbar se superpone al Hero y desde los 50 px muestra fondo carbón translúcido, desenfoque, borde y sombra con transición de 300 ms. Los enlaces subrayan en dorado desde el centro al pasar el puntero o al recibir foco.
- La landing incorpora grano SVG fijo al 3 %, títulos más espaciados y secciones con mayor margen vertical. «La Experiencia» muestra un comparador con control de rango y dos retratos locales de demostración generados con ImageGen. Las imágenes usan carga diferida.
- «Ver disponibilidad para hoy» preselecciona el día de Caracas en el calendario del flujo de reserva. El usuario puede elegir otro día y la disponibilidad se consulta en el servidor.
- Los testimonios de muestra se desplazan en bucle y se pueden pausar con el puntero o con un botón. Con movimiento reducido se muestran en cuadrícula. Lenis sigue sincronizado con GSAP, recalcula las dimensiones al cargar imágenes y controla el regreso al inicio. «Volver arriba» aparece a partir de 400 px con una transición de 300 ms.
- `npm run build` en `client/` correcto con TypeScript estricto. Brave headless verificó los umbrales del navbar y del botón, el regreso al inicio con Lenis y con movimiento reducido, el rango por teclado, la carga de los dos JPG, la pausa de testimonios y la preselección del calendario con datos simulados y navegador en la zona Asia/Tokyo.

## Ticket 37: sesión de staff, reservas verificadas y panel de gestión

- Los accesos de staff guardan `staff_token` en `localStorage`. Al abrir `/admin`, la API valida la sesión y devuelve el perfil con la sucursal. También se recuperan las sesiones válidas del almacenamiento anterior.
- `GET /api/admin/appointments/today` devuelve citas pasadas y futuras de la sucursal. La agenda muestra fecha y hora locales y permite filtrar por cliente y rango de fechas. El resumen de hoy conserva su cálculo diario.
- El panel incorpora Agenda, Finanzas / Cobros, Bloqueos, Caja y Perfil. El historial de cobros incluye pagos de la sucursal con cliente, servicio, fecha, método, monto y propina. Administración y recepción pueden consultarlo.
- El paso final de la reserva muestra «Reservando como» para clientes con sesión validada. La API vincula la cita a la cuenta y toma de ella los datos de contacto.
- La migración `016_otp_verificaciones.sql` crea el registro de OTP. El código de seis dígitos caduca a los 10 minutos, admite cinco intentos y se consume en la misma transacción que crea la cita. Se exige un minuto entre emisiones para un mismo contacto. El modal de invitado muestra avisos al solicitar el código y al crear la cita.
- El canal de entrega de este ticket es la consola de pruebas del backend. En producción, la emisión requiere integrar un proveedor de correo o SMS.
- Migración aplicada en PostgreSQL local. Builds de raíz y `client/` correctos. `npm test`: 21 pruebas aprobadas. En Brave headless con el backend y la base locales se comprobó la persistencia al recargar `/admin`, el filtro de fechas, las cinco vistas, el rechazo de OTP incorrecto, la reserva con el código de consola y la reserva autenticada. Se retiraron los registros temporales.

## Bugfix: validación de sesión en administración

- El proceso anterior del puerto 3000 devolvía `404 Cannot GET /api/admin/profile`. Se reinició el backend local con la compilación actual y la ruta respondió `200` con JWT de staff y `401` sin credenciales. El middleware valida el esquema Bearer, el JWT y el usuario activo. La ruta devuelve los errores internos en JSON.
- El panel elimina el token de staff y vuelve al formulario ante `401` o `403`. Los fallos de servidor o de red conservan el token para reintentar. La consola registra ruta, estado y respuesta sin incluir el encabezado de autorización. El aviso de inicio aparece tras validar el perfil.
- Builds de raíz y `client/` correctos. `npm test`: 22 pruebas aprobadas. Brave headless confirmó el almacenamiento del token antes de redirigir, el regreso al inicio de sesión ante `401` y `403`, y la recuperación al reintentar tras simular `500` y una desconexión.

## Ticket 38: tema, perfil y punto de venta del panel

- El panel usa colores semánticos para tema claro y oscuro. La elección se aplica a la clase de `<html>` y se conserva en `localStorage`. Lucide aporta los iconos y Framer Motion anima el cambio de vista y la entrada de tarjetas con la preferencia de movimiento reducido. El panel se descarga al acceder a `/admin`.
- Perfil muestra un avatar de iniciales y permite cambiar nombre, correo y teléfono con avisos de resultado. `PUT /api/admin/profile` valida los datos, limita la actualización al usuario autenticado y rechaza contactos asociados a otras cuentas.
- Caja muestra ingresos, efectivo esperado y diferencia respecto al efectivo contado, con indicador de faltante o sobrante. Finanzas imprime tickets de venta y Caja imprime cierres registrados. La vista de impresión oculta el panel y muestra solo el comprobante seleccionado.
- Agenda incorpora esqueletos de carga, énfasis dorado al pasar el puntero y estados legibles en ambos temas. Bloqueos usa un calendario de rango con horas de la sucursal y confirma el retiro antes de enviarlo a la API.
- Builds de raíz y `client/` correctos. `npm test`: 23 pruebas aprobadas. Brave headless verificó clases de tema, persistencia tras recargar, vista a 390 px, edición de perfil, cálculo y cierre de caja, impresión aislada y creación y retiro de bloqueos. Las pruebas usaron registros temporales de PostgreSQL local. Se reinició el backend del puerto 3000 para habilitar el nuevo endpoint.

## Ticket 39: portal del cliente, pasaporte editable y reserva repetida

- El portal comparte el tema claro y oscuro del panel. Las pestañas Mis citas, Pasaporte de estilo y Mi perfil admiten navegación por teclado. Lucide y Framer Motion se usan en los controles y las transiciones, con soporte para movimiento reducido.
- `GET /api/me/profile` carga el perfil autenticado y `PUT /api/me/profile` actualiza solo los campos enviados. Mi perfil edita nombre, teléfono y fecha de nacimiento y muestra el correo en solo lectura. El pasaporte guarda la preferencia de barbero y el campo existente de alergias y notas. Conserva los consentimientos ya registrados.
- Mis citas distingue próximas citas e historial, muestra esqueletos de carga y confirma la cancelación. El servidor mantiene la ventana de más de dos horas. «Volver a reservar» comprueba el catálogo vigente y salta a la fecha si el servicio y el profesional siguen disponibles.
- Builds de raíz y `client/` correctos. `npm test`: 25 pruebas aprobadas. Brave headless verificó a 390 px el tema tras recargar, la navegación por teclado, ambos formularios, la cancelación y una reserva repetida con el precio vigente. También verificó el regreso al paso correspondiente cuando se retira el barbero o el servicio. Se retiraron los registros de prueba y se reinició el backend local del puerto 3000.

## Ticket 40: avatares, tema público y recarga en desarrollo

- La migración `017_avatar_usuarios.sql` añade `avatar_url` a usuarios. `POST /api/upload/avatar` requiere JWT, valida JPG, PNG y WebP hasta 4 MB y normaliza la imagen a WebP sin metadatos. Los perfiles muestran la foto guardada y permiten previsualizar una nueva antes de subirla. Express sirve los archivos de `public/uploads` y elimina la foto anterior cuando se reemplaza.
- La landing comparte el selector Sol/Luna y la preferencia persistente con ambos portales. Las secciones, el Hero y los formularios adoptan colores semánticos, con contraste propio para el texto sobre fotografías.
- El acceso de staff guarda el token antes de redirigir y valida en `GET /api/admin/profile`. El panel borra el token y vuelve al login ante `401` o `403`. La agenda y Mis citas consultan datos al recuperar el foco. «Volver a la barbería» conserva la sesión de cliente.
- `npm run dev` ejecuta `tsx watch src/index.ts` y Vite usa polling en Windows con proxy para `/api` y `/uploads`. Se comprobó el reinicio de `tsx` al guardar y el HMR de CSS en el navegador. En este entorno, `tsx` se verificó fuera del sandbox debido a un error de Windows al consultar el usuario del proceso.
- Migración aplicada. Builds de raíz y `client/` correctos y 27 pruebas automatizadas aprobadas. Brave headless verificó el tema a 320 px, el login y la recarga de staff, la limpieza de tokens rechazados, la subida en ambos perfiles y las actualizaciones al recuperar el foco. Backend en modo watch en el puerto 3000 y Vite en el 5173.

## Ticket 41: favicon, avatar del cliente y navegación de staff

- La pestaña del navegador usa `/favicon.svg` con las tijeras doradas de la marca sobre fondo carbón. Vite lo sirvió con HTTP 200 y tipo `image/svg+xml`, y el build lo incluyó en `dist/`.
- El cliente gestiona su avatar únicamente en «Mi perfil». La foto o las iniciales aparecen en un círculo grande sobre «Cambiar Foto de Perfil». Brave comprobó que el selector abre y que la foto subida sigue visible al volver a la pestaña en el tema claro.
- «Ver sitio público» abre la landing desde la cabecera del panel. En Brave se comprobó que al volver manualmente a `/admin` se conserva el mismo token y se abre la agenda sin pedir contraseña.
- `npm run build` en `client/` correcto.

## Bugfix: sesión de staff persistente

- El login de staff emitía un JWT con vigencia de una hora. La migración `018_sesiones_staff.sql` añade sesiones persistentes con credenciales aleatorias y huellas almacenadas en PostgreSQL. Las nuevas sesiones de staff permanecen activas hasta el cierre explícito. La API sigue comprobando el rol y que la cuenta esté activa.
- «Ver sitio público» conserva la sesión y la landing muestra un enlace al panel. «Cerrar sesión» revoca la credencial en el servidor y elimina el token del navegador. Los JWT emitidos antes del cambio conservan su vencimiento original.
- Migración aplicada. Ambos builds correctos y 28 pruebas aprobadas. En Brave se recorrió `/admin` → sitio público → `/admin` con una sesión de prueba fechada dos días antes. Después de cerrar sesión, se comprobó que su credencial devolvía `401`.

## Ticket 42 · Confirmación obligatoria y horarios ocupados

- Se aplicó `019_confirmacion_citas.sql` en PostgreSQL local. El backend revisa cada 10 segundos qué citas necesitan el recordatorio de 30 minutos. Las reservas hechas dentro de esa ventana lo generan al crearse. El mensaje simulado aparece en consola y pide responder «SI».
- `POST /api/appointments/:id/confirm` valida el token de gestión y registra la confirmación dentro de los 10 minutos siguientes a la solicitud. La pantalla de gestión permite confirmar desde el enlace que se muestra al finalizar la reserva. Al vencer el plazo sin respuesta, el backend cancela la cita y registra el motivo en `auditoria_citas` en la misma operación.
- El paso 4 muestra los horarios del turno con base en la disponibilidad del servidor. Los no disponibles tienen candado, texto de ayuda y estilos para ambos temas. El paso 5 indica cuándo confirmar y cuánto dura el plazo.
- Builds de raíz y `client/` correctos. `npm test` aprobó 30 pruebas, incluidas la expiración con auditoría, la confirmación por enlace y la disponibilidad con horarios ocupados. Se comprobó que los estilos de ambos temas están en el CSS compilado. La interfaz queda pendiente de comprobación visual en navegador.

## Ticket 43 · Inasistencias, plazo de cancelación y confirmación manual

- Al arrancar y cada hora, el backend marca como `no_asistio` las citas pendientes o confirmadas cuya hora de inicio ya pasó. Guarda el motivo en `auditoria_citas` en la misma operación. La cancelación por falta de confirmación del Ticket 42 se aplica mientras la cita todavía es futura.
- El portal, el panel y el enlace de gestión aceptan cancelaciones con al menos dos horas de anticipación. Por debajo del límite, la API devuelve HTTP 400 con el mensaje de contacto y el portal muestra el botón deshabilitado con la explicación.
- La agenda muestra «Confirmar manualmente» para administradores. El código se configura como `ADMIN_SECRET_CODE` en el `.env` del servidor. El endpoint exige una sesión de administrador de la misma sucursal y registra quién confirmó la cita. El modal usa los colores de ambos temas.
- Builds de raíz y `client/` correctos. `npm test` aprobó 32 pruebas, con cobertura de la limpieza y su auditoría, el plazo de cancelación y el acceso a la confirmación manual. El modal y el botón del portal quedan pendientes de comprobación visual en navegador.

## Ticket 44 · OTP maestro de desarrollo y PIN administrativo

- El `.env` local configura `TEST_OTP_CODE` y el PIN numérico de `ADMIN_SECRET_CODE`. El OTP maestro permite reservar como invitado sin emitir ni consumir un OTP en PostgreSQL cuando el backend se ejecuta con `npm run dev` o `NODE_ENV=development`. La validación de disponibilidad sigue aplicándose.
- El campo de verificación acepta seis dígitos. El aviso con el código de prueba se muestra en Vite durante el desarrollo y queda fuera de la compilación de producción. El modal de confirmación manual y su API aceptan un PIN de cuatro a seis dígitos con sesión de administrador de la misma sucursal.
- Builds de raíz y `client/` correctos. `npm test` aprobó 33 pruebas. Se comprobó que la API acepta el OTP maestro en desarrollo, lo rechaza en producción y sigue rechazando una reserva duplicada. La comprobación de los formularios en navegador queda pendiente.

## Ticket 46 · Métricas de Agenda y confirmación manual sin PIN

- La Agenda abre en el día de la sucursal. La tabla y las tarjetas usan las mismas filas al filtrar por cliente o por fechas. «Por confirmar» cuenta las citas futuras en estado operativo pendiente o confirmada cuya confirmación del cliente sigue pendiente. El endpoint `/api/admin/stats/today` aplica ese mismo criterio al día de la sucursal.
- Administración y recepción pueden confirmar desde el diálogo de Agenda con su sesión de la misma sucursal. La actualización registra la confirmación de la cita y la asistencia del cliente en una sola operación, con auditoría del actor.
- Se verificó que `dotenv` carga el PIN local esperado. El mensaje anterior correspondía a una discrepancia con el valor recibido, que no se pudo recuperar. El PIN queda reservado para futuros usos del servidor, que deberán compararlo como texto con `process.env.ADMIN_SECRET_CODE`.
- Builds de raíz y `client/` correctos. `npm test` aprobó 34 pruebas, con cobertura del recuento de Agenda, permisos, confirmación sin PIN y auditoría. Queda pendiente la comprobación visual del diálogo en navegador.

## Ticket 47 · Catálogo y rediseño Vintage Editorial

- El seed incorpora «RITUAL FACIAL» (20 min, USD 12.00) y «TINTE DE BARBA» (30 min, USD 15.00), ambos con un buffer de 5 minutos. Se ejecutó en PostgreSQL local y `GET /api/services` devolvió HTTP 200 con exactamente nueve servicios. Se verificaron los nombres, las duraciones, los precios y las descripciones nuevas.
- La landing, la navegación, el pie y los diálogos públicos de cuenta y OTP usan la paleta semántica Vintage Editorial. El latón se usa en adornos y botones. El texto de acento en tema claro usa whiskey. Las combinaciones de texto verificadas sobre las superficies de la paleta alcanzaron al menos 4.5:1.
- El Hero se alinea a la izquierda en escritorio y combina Bebas Neue con Playfair Display en cursiva. La cuadrícula muestra tres columnas desde 768 px, con un desfase de 16 px en la segunda. Los precios, las descripciones y las acciones permanecen visibles. Ocho divisores SVG de latón separan las secciones y el pie.
- `npm run build` completado en la raíz y en `client/` con TypeScript estricto. Brave verificó en el build de producción la composición a 1280 px, la ausencia de desbordamiento horizontal a 320 px, la cuadrícula 3×3, los divisores y el diálogo de inicio de sesión en ambos temas.

## Ticket 48 · Corrección del diseño editorial

- El Hero de escritorio usa una cuadrícula de 12 columnas con siete para el texto y cinco para la fotografía. En móvil se apila. Se conservó la toma original en un JPEG local, con un encuadre fijo centrado en el perfil y las tijeras. El borde izquierdo de la foto se funde con el fondo en escritorio. Bebas Neue y Playfair Display en cursiva se sirven localmente con sus licencias.
- La landing utiliza las nuevas superficies espresso y pergamino, con dorado `#C5A880`. La frase del Hero usa un dorado más oscuro en tema claro para mantener el contraste. Se aplicó un grano fijo al 4 % y se amplió el espaciado vertical de las secciones en escritorio.
- Las nueve tarjetas tienen filas de igual altura, padding uniforme y borde dorado superior. El hover destaca el borde y eleva la tarjeta 3 px cuando está permitido el movimiento.
- `npm run build` en `client/` completado con TypeScript estricto. Brave verificó la carga de la fotografía y las fuentes locales, la composición 7/5 y las tarjetas en ambos temas a 320, 768, 1024 y 1280 px. El contraste de las combinaciones de texto medidas en la paleta fue de al menos 4.77:1.

## Ticket 49 · Degradado de la fotografía del Hero

- En escritorio, el degradado usa `from-background` y se atenúa de forma progresiva en el borde izquierdo de la foto. Toma el color pergamino en tema claro y espresso en tema oscuro. La fotografía conserva su posición, tamaño y encuadre.
- `npm run build` en `client/` completado con TypeScript estricto. Se revisó visualmente la transición en ambos temas en Brave sobre el build de producción.

## Ticket 51 · Foto del Hero a borde completo

- En escritorio, la foto ocupa toda la altura del Hero y llega hasta el borde derecho de la ventana. La capa de color se sustituyó por una máscara CSS aplicada a la propia imagen, que suaviza el borde izquierdo y mantiene opaco el derecho. En móvil, la foto se apila bajo el texto dentro de los márgenes.
- `npm run build` en `client/` completado con TypeScript estricto. Brave confirmó el ancho, la altura y la máscara en ambos temas a 1024, 1280 y 1920 px, y el apilado sin desbordamiento a 320 y 768 px. Se revisaron capturas de escritorio en ambos temas.

## Ticket 52 · Selector de horas de la reserva

- El paso 4 agrupa los horarios de Caracas en Mañana y Tarde, con el mediodía en Tarde. Las filas se centran y se ajustan al ancho disponible. El reloj identifica las horas libres, el candado las no disponibles y el check la selección dorada. La disponibilidad sigue llegando del servidor.
- Framer Motion se carga al abrir el selector. Las horas aparecen de forma escalonada y la selección hace un pulso breve antes de avanzar al resumen. Con movimiento reducido, las horas se muestran de inmediato y la selección avanza sin animación.
- `npm run build` en `client/` completado con TypeScript estricto. Con disponibilidad simulada, Brave verificó dos horas por fila a 320 px sin desbordamiento, la selección con teclado, el pulso, el regreso desde el resumen y el avance con movimiento reducido en tema claro. El contraste mínimo calculado para los estados evaluados fue de 4.90:1.

## Ticket 53 · Panel del barbero

- Los profesionales entran en `/barber`; administración y recepción usan `/admin`. `BarberDashboard` incluye Mi Día con hora de Caracas y próximo cliente, Mi Agenda, Mis Ganancias y Mi Perfil. Las transiciones, las tarjetas, el pasaporte y el interruptor respetan la preferencia de movimiento reducido.
- Se aplicó `020_panel_barbero.sql` en PostgreSQL. `GET /api/barber/appointments/today`, `GET /api/barber/appointments/:id/passport` y `PATCH /api/barber/appointments/:id/status` limitan el acceso a las citas propias. El cierre guarda la nota privada en la cita y la incorpora al historial del pasaporte del mismo cliente para ese barbero. La transición, la nota y la auditoría se escriben de forma atómica.
- `GET/PUT /api/barber/profile` consulta y edita biografía, especialidades y enlaces de Instagram y TikTok. La foto usa `ProfileAvatar` y `POST /api/upload/avatar`. `PUT /api/barber/status` guarda el estado operativo que muestra el interruptor. Ese estado es informativo en el panel. Los huecos de reserva siguen calculándose con los horarios y bloqueos del servidor.
- `GET /api/barber/stats` devuelve citas y estimaciones del día, cortes finalizados y comisiones del día y de la semana desde el lunes. Los importes usan el precio y porcentaje congelados en la cita. Recepción y administración pueden cobrar después de que el profesional finalice el corte.
- Builds de raíz y `client/` correctos. `npm test` aprobó 36 pruebas, incluidas privacidad entre profesionales y concurrencia de cierre y cobro. Brave verificó con PostgreSQL el acceso por rol, el descanso tras recargar, el pasaporte, el cierre, las ganancias, los cambios de perfil, la subida de foto y la disponibilidad del cobro en recepción. Se eliminaron los datos temporales.

## Ticket 54 · Alta de barberos y agenda por fecha

- Administración puede usar **Perfil → Agregar Barbero** para registrar nombre, correo, teléfono y contraseña inicial. `POST /api/auth/register` crea en la misma transacción la cuenta, el perfil activo con biografía inicial y comisión del 50 %, y seis turnos de lunes a sábado, de 09:00 a 18:00, en la sucursal del administrador. Se aplicó `021_alta_profesionales.sql`, que también prepara el perfil al cambiar el rol a profesional y conserva los horarios ya configurados.
- `GET /api/barber/appointments?date=YYYY-MM-DD` consulta la fecha en la zona horaria de la sucursal y usa hoy por defecto. Excluye citas canceladas y solo devuelve citas propias. **Mi Agenda** permite elegir días anteriores o futuros. **Mi Día** consulta `GET /api/barber/appointments/upcoming` para mostrar hasta cinco citas futuras pendientes o confirmadas, en orden cronológico.
- Builds de raíz y `client/` correctos. `npm test` aprobó 38 pruebas. Brave comprobó el alta desde Perfil, los seis turnos en PostgreSQL, la agenda de hoy y de fechas pasadas y futuras, la exclusión de cancelaciones y la lista de próximas citas.

## Bugfix · Citas pendientes en la agenda de administración

- El filtro inicial de la interfaz mostraba solo el día actual aunque la API devolvía las citas futuras. En la base local había dos citas pendientes futuras y ninguna pendiente para hoy. La Agenda abre en «Hoy y próximas», con estado «Todas». «Hoy» y los campos de fecha permiten acotar el periodo.
- `GET /api/admin/appointments/today` admite `date` o un rango `from`/`to` en la zona horaria de la sucursal. Devuelve todos los estados del periodo salvo que se envíe `status`. Las citas pendientes conservan la insignia dorada y las futuras permiten confirmación manual.
- Builds de raíz y `client/` correctos. `npm test` aprobó 38 pruebas, con cobertura del filtrado por fecha y estado y del aislamiento por sucursal. Brave verificó una cita pendiente futura visible al entrar y su cambio a «Confirmada» mediante el diálogo de confirmación manual.

## Cancelación desde las agendas de staff

- Administración y recepción pueden cancelar citas pendientes o confirmadas de su sucursal desde Agenda. El barbero puede cancelar sus citas propias en esos estados desde Mi Agenda mediante `PATCH /api/barber/appointments/:id/cancel`. Antes de iniciar la atención se exige un mínimo de dos horas de anticipación. Una cita en atención solo la puede cancelar administración con motivo obligatorio.
- La cancelación registra el actor y el motivo en auditoría. Ambas compilaciones y 39 pruebas pasaron. Brave verificó la cancelación de una cita futura desde cada panel.

## Ticket 55 · Paleta Vintage Editorial y cierre de sesión en administración

- Agenda, Finanzas, Caja, Bloqueos, Perfil y los diálogos usan los colores semánticos de la paleta compartida. Los fondos cambian entre espresso y pergamino; tarjetas, tablas, campos y estados responden al tema guardado. Los títulos principales usan Bebas Neue y los comprobantes mantienen la presentación para impresión.
- «Cerrar sesión» elimina el token de staff y vuelve de inmediato a la landing. La petición de revocación continúa durante la navegación mediante `keepalive`.
- `npm run build` en `client/` correcto. Brave verificó superficies y campos en ambos temas, las cinco vistas, confirmación manual, cancelación, cobro e impresión. Con una demora simulada de 2.6 segundos en la revocación, el navegador volvió a la landing antes de la respuesta y el token anterior terminó devolviendo HTTP 401.

## Ticket 56 · Gestión de clientes y barberos

- `GET /api/admin/users?role=cliente|profesional`, `PUT /api/admin/users/:id` y `PATCH /api/admin/users/:id/status` requieren una cuenta activa con rol `admin`. El listado incluye clientes sin sucursal. La API valida los campos, los contactos duplicados y la precisión de la comisión.
- La sección Usuarios de `/admin` incluye las pestañas Barberos y Clientes, búsqueda inmediata, edición y confirmación de baja. Los diálogos respetan la preferencia de movimiento reducido y el panel muestra notificaciones de éxito o error.
- La baja solo cambia `usuarios.activo`, bloquea el acceso con esa cuenta y la excluye de las reservas nuevas. Las citas existentes conservan sus vínculos y la comisión que se guardó al reservar.
- `npm run build` pasó en la raíz y en `client/`. `npm test` aprobó 42 pruebas, incluidas las de permisos en las tres rutas, edición, duplicados, baja, reactivación e historial de citas. La comprobación visual quedó pendiente porque Brave en modo sin interfaz agotó el tiempo de espera.

## Ticket 57 · Contacto, Visítanos, pie de página y OTP

- La landing usa Barinas, Venezuela, y el teléfono `0412-522 3360` como valores predeterminados. El teléfono se puede marcar desde Visítanos y el pie de página. El enlace flotante y el del pie abren `https://wa.me/584125223360`. Los valores públicos están en `client/.env.example`.
- Visítanos muestra el mapa de Barinas en una tarjeta con borde, esquinas redondeadas, sombra y un enlace a Google Maps. El pie usa un degradado radial tenue y alinea el logotipo, el texto y el botón de reserva.
- Los iconos de redes muestran un tooltip al pasar el puntero o enfocarlos con el teclado. El dorado se aplica en ambos casos y la escala respeta la preferencia de movimiento reducido. Las URLs oficiales se configuran con las variables `VITE_*_URL`. Hasta entonces, cada icono abre la página principal de su plataforma.
- El diálogo OTP omite el aviso de prueba en todos los entornos. `npm run build` pasó en `client/`. Se comprobaron los enlaces y el destino del iframe en el HTML renderizado, el CSS generado y la ausencia del aviso en los archivos de producción.

## Ticket 58 · Acentos de color en los paneles y la landing

- Las agendas de administración y del barbero usan dorado para Pendiente, salvia para Confirmada, oxblood para Cancelada y No asistió, y gris cálido para Completada. Los avisos de éxito usan salvia y los errores usan oxblood. Los botones destructivos llevan borde oxblood y la confirmación manual conserva el dorado.
- La landing conserva el dorado en los iconos sociales y añade terracota en sus tooltips y en una línea bajo «La Experiencia». El botón flotante de WhatsApp usa verde bosque con icono crema.
- `npm run build` pasó en `client/`. El contraste calculado de las combinaciones evaluadas fue de al menos 5.01:1 en ambos temas.

## Bugfix visual · Acentos visibles y botón flotante de WhatsApp

- Las agendas comparten un componente de insignias con clases Tailwind estáticas. Confirmada usa salvia sólido, Cancelada y No asistió usan oxblood sólido, y Completada usa gris oscuro. El borde izquierdo terracota aparece al pasar el puntero o enfocar un control de la fila.
- WhatsApp usa fondo esmeralda `#128C7E` e icono blanco. El hover aclara el fondo y amplía el botón con movimiento habilitado. La landing registra «Colores de acento cargados» al montarse.
- `npm run build` pasó en `client/`. Se verificaron las clases en el CSS de producción, las insignias en el HTML renderizado y los estilos de color de los controles. El contraste mínimo calculado fue de 5.36:1 para el texto de las insignias y de 3.74:1 para el icono de WhatsApp.

## Bugfix visual · Botón de WhatsApp en dorado

- El botón flotante usa el dorado `#C5A880`, un icono oscuro centrado, esquinas suaves y una sombra difusa. Se retiró el pulso exterior. El tooltip «Escríbenos» aparece a la izquierda con el puntero o el foco de teclado. La escala al 105 % respeta la preferencia de movimiento reducido.
- `npm run build` pasó en `client/`. Se comprobó el centrado del SVG en el HTML renderizado y la ausencia del pulso en el CSS de producción. El contraste calculado del icono fue de 8.18:1.

- Ajuste posterior: se restauró el diseño circular dorado original, con borde oscuro, sombra, efecto magnético y pulso dorado. `npm run build` volvió a pasar en `client/`.

## Ticket 62 · Experiencia móvil

- La portada móvil usa un Hero más corto con la foto limitada al 38 % de la altura visible y a 256 px. Las secciones tienen menos espacio vertical, la galería muestra dos fotos cuadradas por fila y las tarjetas del equipo usan retratos compactos y biografías desplegables. La composición de escritorio conserva el Hero de 7/5 y las cuadrículas de tres columnas para Servicios y Galería.
- El menú móvil se abre desde el botón hamburguesa, deja «Reservar» visible y se cierra al navegar o pulsar Escape. Servicios permite deslizar dentro de su propio carril y muestra alrededor de una tarjeta y media. En pantallas pequeñas o táctiles se usa el desplazamiento nativo con entradas más breves.
- El selector de horas mantiene los grupos Mañana y Tarde, muestra dos horarios por fila en pantallas estrechas y tres a partir de 360 px dentro del rango móvil comprobado. Cada botón mide al menos 44 × 48 px.
- `npm run build` pasó en `client/`. Brave verificó la portada entre 320 y 1280 px y la reserva con datos simulados, con animaciones activas y con movimiento reducido. Se comprobó la ausencia de desbordamiento horizontal, la navegación por teclado del menú y el avance al resumen al seleccionar una hora.

## Ticket 63 · Reserva y paneles adaptados a móvil

- La reserva móvil usa una barra inferior con «Siguiente» y «Reservar cita», espacio para el área segura y un botón Volver de 44 px. El calendario cabe a 320 px y los campos de contacto tienen 48 px de alto con texto de 16 px. En escritorio, seleccionar una opción sigue avanzando al siguiente paso.
- Administración y Barbero usan navegación inferior en móvil y menú lateral desde 768 px. Las agendas, Finanzas y Usuarios muestran tarjetas con sus acciones en móvil. El portal del cliente usa pestañas desplazables con navegación por teclado.
- Los diálogos de cobro, confirmación, cancelación y verificación se abren desde abajo en móvil y se centran en escritorio. Las animaciones respetan la preferencia de movimiento reducido. Las listas de agenda, cobros y usuarios muestran esqueletos con el formato de tarjeta en móvil.
- `npm run build` pasó en `client/`. Brave verificó a 320 px las vistas de los tres paneles y los cinco pasos de reserva, incluido el OTP y el comprobante, con datos simulados. También se comprobó el avance directo de la reserva y el diálogo de cobro centrado en escritorio.

## Ticket 64 · Escala y densidad móvil

- La reserva reduce los márgenes del encabezado y del progreso. Servicios usa filas compactas, Barberos usa retratos circulares de 64 px y Horas muestra tres columnas con botones de 44 px a 320 px. Se conserva la selección y el avance directo de escritorio.
- En el portal del cliente, las pestañas son más discretas. Las citas presentan servicio y fecha en la misma línea cuando hay espacio y el Pasaporte de Estilo muestra sus campos en dos columnas. En el panel del barbero, «Mi Día» reúne los indicadores para dejar la próxima cita a la vista. La agenda compacta el selector de fecha y la barra inferior mide 57 px más el área segura.
- Las tarjetas móviles usan radios más amplios, bordes suaves y sombras discretas. Las hojas inferiores usan menos relleno y añaden un cierre de 44 px cuando no tenían uno en el encabezado.
- `npm run build` pasó en `client/`. Brave comparó ambas compilaciones a 320 px con los mismos datos simulados, con movimiento reducido y con animaciones activas. En esa prueba, una tarjeta de servicio pasó de 160 a 74 px y el pasaporte de 413 a 187 px. Se verificaron las vistas y diálogos sin desbordamiento horizontal y la disposición de la reserva en escritorio.

## Ticket 65 · Refinamiento móvil y animaciones de scroll

- El Hero móvil funde la fotografía con el fondo. La navegación móvil abre un panel lateral con fondo desenfocado, cierre con Escape y bloqueo del desplazamiento de la página.
- Framer Motion revela las secciones bajo el Hero una sola vez al entrar el 20 % en pantalla, con 20 px de desplazamiento y 500 ms de duración. Servicios y Equipo escalonan las tarjetas cada 80 ms.
- Servicios tiene márgenes de texto asimétricos. Los rombos centrados ganan espacio vertical y WhatsApp pasa de 64 a 57,6 px en móvil. La galería revela el título al tocar la imagen y aplica un zoom de 1,03. Los botones principales de la portada y la reserva se comprimen a 0,96 al pulsarlos. El movimiento reducido conserva los títulos sin zoom y muestra el contenido de inmediato.
- Pasó `npm run build` en `client/`. Vite advierte que el paquete principal pesa 602,44 kB antes de gzip. Brave con datos simulados a 320 × 568 px verificó el menú, las cinco secciones solicitadas y la galería con y sin movimiento reducido. La foto comienza a 403 px y no hubo desbordamiento horizontal. A 1280 px se comprobó la navegación de escritorio y el botón de WhatsApp de 64 px.

## Ticket 66 · Confirmación de reserva

- El paso 5 presenta el recordatorio de confirmación como una nota con reloj. La tarjeta muestra servicio, barbero y fecha en filas separadas, con la hora de Caracas debajo de la fecha. Se eliminó el resumen duplicado del encabezado.
- El formulario usa los colores del tema, foco dorado y etiquetas discretas. Conserva el título móvil de 30 px y los campos de 48 px. La barra inferior incorpora sombra superior y el botón mantiene el dorado sólido, el texto oscuro y la respuesta táctil de TapButton. Se conserva el bloqueo del envío hasta que los datos sean válidos.
- Pasó `npm run build` en `client/` con el aviso de tamaño del paquete principal (603,96 kB). Brave a 320 px en modo claro y oscuro verificó el resumen, el foco, el bloqueo con email inválido y el flujo de invitado hasta la pantalla de éxito con API y código simulados, sin desbordamiento horizontal. El contraste del texto del botón fue de 8,04 a 1.

## Ticket 67 · Acceso móvil y portal del cliente

- El acceso y el registro reducen el espaciado y sitúan el cambio de formulario junto al botón principal. A 400 px de alto o menos, los campos se distribuyen en dos columnas. El diálogo admite desplazamiento interno si aparecen errores o se reduce el espacio disponible.
- Las pestañas del portal usan una píldora dorada y transiciones de Framer Motion sin rebote. El pasaporte tiene degradado, textura, brillo de entrada y bloques para el barbero favorito y el campo conjunto de alergias y notas. Las citas separan los datos del servicio y la fecha con una línea perforada. El perfil incorpora un avatar de 144 px en móvil, anillo dorado y campos adaptados a cada tema.
- Pasó `npm run build` en `client/` con el aviso de Vite por el paquete principal de 603,96 kB. Brave verificó ambos formularios iniciales sin desplazamiento en nueve tamaños, con movimiento normal y reducido. A 320 × 320 px el acceso midió 232 px y el registro 296 px. A 320 × 568 px midieron 330 y 512 px. Con datos simulados se probaron navegación por teclado, apertura y cierre de cancelación, edición del pasaporte sin guardar, perfil y cambio de tema. No se probó el teclado virtual de un dispositivo físico.

## Portal del cliente · Reserva directa y colores compartidos

- «Explorar servicios» abre la reserva en el selector de servicios y conserva la sesión. «Volver a mis citas» regresa al portal y actualiza el listado. Se mantiene la opción de repetir una cita anterior.
- El portal usa la paleta clara y oscura de administración y barbería, sus insignias de estado y el dorado para la acción principal.
- Pasó `npm run build` en `client/`. Brave verificó la entrada y el regreso a 320 px en tema oscuro y 1100 px en tema claro, sin desbordamiento en las tres pestañas. En móvil se completó la reserva con sesión y API simuladas.

## Ticket 68 · Acciones del Hero

- Se retiró «Ver disponibilidad para hoy». El botón dorado «Reservar cita» abre la selección de servicio. El enlace secundario «Descubre la experiencia» lleva una flecha hacia abajo y usa Lenis o desplazamiento nativo según el dispositivo. Ambas acciones quedan centradas con 24 px de separación.
- La entrada animada se aplica al contenido de Experiencia para mantener estable el destino del enlace. Con movimiento reducido el salto es inmediato.
- Pasó `npm run build` en `client/` con el aviso de tamaño del paquete principal (604 kB). En Brave a 320 y 1280 px, con y sin movimiento reducido, se verificaron las dos acciones, la alineación y el acceso al catálogo simulado. El ancla quedó a 64 px del borde superior en móvil y a 56 px en escritorio en ambos modos.

## Ticket 69 · Alineación del Hero en escritorio

- Desde 1024 px, el botón y el enlace se alinean a la izquierda con el título y el párrafo. El margen superior pasa de 32 a 24 px y la separación entre acciones de 24 a 16 px. Se conservan los tamaños, colores y la disposición centrada por debajo de 1024 px.
- Brave midió el mismo borde izquierdo para los cuatro elementos a 1024, 1280 y 1440 px, y el mismo centro a 320, 768 y 1023 px. Pasó `npm run build` en `client/` con el aviso de Vite por el paquete principal de 604,04 kB.

## Ticket 70 · Reasignación de barberos en la agenda

- Administración y recepción pueden reasignar citas pendientes o confirmadas desde las tarjetas y la tabla. El diálogo muestra el resumen, el barbero actual y los demás profesionales activos. Ante un conflicto permite elegir otro barbero. Al guardar se actualiza la agenda y aparece la confirmación.
- `PATCH /api/admin/appointments/:id/reassign` valida sucursal, estado, profesional, turno, bloqueos y solapamientos con margen dentro de una transacción. Conserva el precio, la duración y el horario. Actualiza la comisión del nuevo barbero y registra el actor y ambos IDs en la auditoría, sin migración.
- Pasaron las dos compilaciones y las 43 pruebas. Dos reasignaciones simultáneas al mismo horario produjeron un éxito y un HTTP 409. Brave verificó el conflicto, el reintento y la actualización con API simulada a 320 y 1280 px, sin desbordamiento. Vite mantiene el aviso por el paquete principal de 604,04 kB.

## Ticket 75 · Migraciones y datos iniciales para Neon

- `scripts/neon_full_migration.sql` reúne los bloques de avance de las migraciones 001 a 021 en una transacción. Consulta y actualiza `schema_migrations` con los mismos nombres de archivo que el ejecutor del backend.
- Incluye la sucursal de muestra, nueve servicios, cuatro profesionales y 24 horarios. Como el seed original no incluye administrador, el SQL crea uno si la sucursal aún no tiene ninguno y el correo está libre. Se puede sustituir `admin.seed@example.test` antes de ejecutar. Hay que guardar `correo_admin_nuevo` y `clave_inicial` al crear la cuenta. Solo se persiste el hash bcrypt.
- En PostgreSQL local se verificaron las 15 tablas, el acceso con bcrypt y la repetición sin duplicados ni cambios de contraseña, tanto con el historial vacío como con las primeras 14 migraciones aplicadas. Queda pendiente ejecutar el archivo completo en el editor SQL de Neon.

## Ticket 76 · Rutas de React en Vercel

- En `client/vercel.json`, la primera regla envía `/api/*` a Render. La segunda sirve `/index.html` para que React resuelva las rutas al abrir o recargar el panel.
- Se validaron el JSON y el orden de las reglas con pruebas locales para `/admin`, `/barber`, `/client-portal`, `/api/auth/login` y `/api/services`.

## Ticket 77 · Reservas de invitados sin proveedor de correo o SMS

- En producción, `POST /api/auth/send-otp` registra el código público de prueba y devuelve HTTP 200 con `generated: true` y `sent: false`. El diálogo permite continuar con `000000` aunque el envío falle o tarde más de diez segundos.
- El código permite ocupar horarios reales sin comprobar el contacto. La cita queda pendiente, sin asociar una cuenta ni activar recordatorios adicionales. Se mantienen las validaciones de datos, turnos y solapamientos. La ruta de prueba no consulta ni consume códigos de `otp_verificaciones`, incluida en la migración 016 del SQL unificado.
- Pasaron ambas compilaciones y las 43 pruebas. Con el entorno de producción simulado se comprobó la reserva sin OTP previo, el aislamiento de una cuenta existente y el rechazo de un horario duplicado. Brave completó el flujo de invitado en ambos temas con respuestas simuladas 503 y 200.
