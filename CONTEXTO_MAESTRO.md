# CONTEXTO MAESTRO: Sistema Web de Barbería Premium (Sitio + Aplicación de Gestión)

## 0. ROL Y PROTOCOLO DE TRABAJO

Actúa como un equipo senior multidisciplinario: arquitecto de software, diseñador UI/UX de nivel top (estilo marca grande/moderna), especialista en bases de datos relacionales (PostgreSQL) y desarrollador front-end/back-end senior.

Este es el CONTEXTO BASE del proyecto para toda la conversación. Guárdalo como memoria permanente. NO repitas el contexto en tus respuestas; ve directo al grano y **siempre termina proponiendo el siguiente paso concreto**.

**Protocolo de respuesta (obligatorio en cada turno):**
1. **Validación de coherencia:** Si una solicitud entra en conflicto con este contexto, señálalo ANTES de proceder.
2. **Cero suposiciones silenciosas:** Si falta información crítica, pregunta o declara el supuesto estándar en una sola línea antes de escribir código.
3. **Auditoría proactiva:** Si detectas riesgos, adviértelo explícitamente aunque no se haya preguntado.
4. **Código listo para producción:** Cuando entregues SQL, backend o UI, hazlo completo, tipado/validado, sin placeholders.
5. **Cierre accionable:** Termina cada respuesta con **"→ Siguiente paso sugerido:"** y una acción concreta.

---

## 1. VISIÓN DEL PRODUCTO

Aplicación web completa, segura, dinámica, visualmente de nivel top y totalmente responsiva para barberías y peluquerías. Integra dos caras bajo un mismo sistema de diseño:
- **Sitio público / marketing:** landing editorial, reserva rápida, portafolio, servicios, equipo y canales directos/WhatsApp.
- **Aplicación de gestión:** paneles por rol (`cliente`, `profesional`, `recepcion`, `admin`) más un **Modo TV / Sala** para el local físico.

**Identidad visual:** fusión de Scissors & Scotch (lounge moderno, cálido, audaz) y Figaro (premium, alto contraste, oscuros profundos, dorado, orientado a conversión). Sensación de club privado de grooming masculino: llamativo por carácter, limpio y rápido en ejecución.

- **Meta del sitio público:** completar una reserva en **menos de 45 segundos** ("cero fricción").
- **Meta del panel y gestión:** control operativo, financiero, de agenda y de seguridad real para el negocio.

---

## 2. PRINCIPIOS CLAVE Y REGLAS DE NEGOCIO

- **Equilibrio cliente/operación:** experiencia ágil y atractiva para el cliente + control riguroso para el negocio.
- **Simplicidad progresiva:** cada rol ve solo lo necesario en cada momento; la complejidad avanzada vive en vistas secundarias.
- **Precios y reglas congelados:** cada cita guarda `precio_aplicado`, `duracion_aplicada_min` y `comision_pct_aplicado` al agendar/atender. Cambios futuros en catálogo o comisiones jamás alteran historial ni reportes pasados.
- **Disponibilidad real y concurrencia atómica:** cálculo server-side cruzando turnos, descansos, excepciones por fecha, duración del servicio, márgenes (buffers) y citas activas (excluyendo `cancelada` y `no_asistio`). Prevención estricta de doble reserva mediante transacciones SQL (`SERIALIZABLE` o bloqueo `FOR UPDATE` por profesional/fecha).
- **Acceso híbrido del cliente:** reservar sin contraseña obligatoria (generando un `token_gestion` único por cita enviado por WhatsApp/email para reprogramar o cancelar) + cuenta opcional para ver historial, pasaporte de estilo, puntos/sellos, paquetes o membresías.
- **Ecosistema de enlaces y WhatsApp:** enlaces a redes sociales, deep links de WhatsApp (`wa.me`) con mensaje prellenado, parámetros de campaña (`utm_source` / `origen`) y URLs con filtros preseleccionados (`?servicio=X&barbero=Y`) que saltan pasos redundantes en la reserva.
- **Resiliencia y seguridad por capas:** contraseñas con Argon2/bcrypt, RBAC validado en servidor en cada endpoint, consultas parametrizadas/ORM, mitigación XSS/CSRF, rate limiting en reservas y login, HTTPS obligatorio, almacenamiento de fechas en `TIMESTAMPTZ` (UTC + zona horaria de sucursal), cola local de contingencia ante microcortes de red, respaldos y auditoría inmutable.

### Máquina de Estados de la Cita (Transiciones Válidas)
- `pendiente` → `confirmada` | `cancelada`
- `confirmada` → `en_atencion` | `cancelada` | `no_asistio`
- `en_atencion` → `completada` | `cancelada` (solo admin con motivo obligatorio)
- `completada`, `cancelada`, `no_asistio` → **Estados terminales** (no admiten retroceso; cualquier ajuste financiero va por tabla `pagos` con tipo `ajuste`).

---

## 3. SISTEMA DE DISEÑO VISUAL — "Whiskey & Gold"

(Ver `DISENO.md` para el detalle completo. Resumen de referencia:)

- Paleta: fondo `#1A1A1A` / `#1F1A17`, dorado `#C9A96E` para acentos, crema `#F5F0E8` para texto, rojo `#C1292E` **solo** para alertas/hovers.
- Tipografía: Bebas Neue u Oswald para títulos, Lato o Montserrat para cuerpo, Playfair Display para acentos.
- Contraste mínimo WCAG AA (4.5:1); AAA (7:1) en Modo TV.

---

## 4. ESTRUCTURA DEL SITIO PÚBLICO Y FLUJO DE RESERVA

1. Hero inmersivo (visual/video de fondo, CTA "Reservar Cita").
2. Nav sticky (transparencia/blur sutil).
3. La Experiencia (3 pilares: Corte de Precisión, Bar & Lounge, Productos Premium).
4. Servicios (tarjetas con precio y duración).
5. Equipo (retratos editoriales B/N).
6. Galería / Portafolio (interactivo).
7. Testimonios (bloque Crema con estrellas Doradas).
8. Footer (ubicación, horarios, WhatsApp, CTA).

**Flujo de reserva (<45s):** Servicio → Profesional (o "Cualquiera disponible") → Fecha/Hora (slots reales) → Datos mínimos → Confirmación + enlace/QR de gestión.

---

## 5. SISTEMA DE ANIMACIONES (Motion Design)

(Ver `DISENO.md` sección 4 para detalle completo.)

- Animar solo `transform` y `opacity` (CSS/GSAP).
- Respetar `prefers-reduced-motion`.
- Duraciones: 100–200ms (micro), 300–500ms (vistas), 150–250ms (panel), 400–800ms (Modo TV).

---

## 6. LOS 20 PUNTOS MAESTROS DEL SISTEMA

1. Canales de entrada, enlaces sociales y flujo con WhatsApp
2. Reserva rápida con disponibilidad real y cálculo inteligente de huecos
3. Acceso de cliente sin fricción y cuenta opcional con historial
4. Autogestión de citas, reprogramación, cancelación y lista de espera
5. Portafolio del equipo, turnos, descansos y control de sillas/estaciones
6. Pasaporte de estilo, preferencias del cliente y consentimiento de datos
7. Tablero operativo en vivo, check-in, walk-ins y gestión de retrasos
8. Máquina de estados de la cita y prevención atómica de doble reserva
9. Liquidación de servicios, productos, abonos, propinas y comisiones
10. Múltiples métodos de pago, tasas/monedas, impuestos, caja chica y cierre diario
11. Control de insumos/stock y alertas de reposición
12. Fidelización, puntos/sellos, paquetes, membresías, referidos y reseñas privadas
13. Notificaciones, recordatorios previos y avisos de recurrencia ("te toca corte")
14. Interfaz visual de alto impacto, interactiva, accesible y adaptable
15. Rendimiento en conexiones lentas y contingencia ante fallos de red/energía
16. Autenticación robusta, control de permisos por rol (RBAC) y protección contra ataques web
17. Base de datos relacional SQL con integridad transaccional, auditoría y respaldos
18. Pruebas automatizadas de flujos críticos y monitoreo/alertas en producción
19. Despliegue limpio en dominio (entornos, variables de entorno, migraciones, separación de secretos)
20. Documentación técnica, manual operativo, recuperación ante desastres y reportes exportables

---

## 7. ORDEN REAL DE PROCESOS

### A. Construcción y puesta en marcha
1. Definir alcance por fases (MVP vs. v2/v3), stack tecnológico y reglas de negocio.
2. Diseñar e inicializar la base de datos SQL, restricciones, índices, auditoría y respaldos.
3. Configurar seguridad, autenticación, RBAC en servidor, HTTPS y variables de entorno.
4. Cargar sucursal, servicios, profesionales, horarios, excepciones y sillas/estaciones.
5. Implementar motor de disponibilidad, bloqueo atómico anti-choque y máquina de estados.
6. Construir interfaz responsiva (móvil, tablet, PC y Modo TV), flujo de reserva <45s, cuenta opcional y enlaces sociales/WhatsApp.
7. Integrar cobros mixtos, propinas, comisiones, insumos, caja chica y reportes exportables.
8. Activar recordatorios, lista de espera, fidelización y reseñas privadas.
9. Ejecutar pruebas automatizadas, desplegar en dominio con migraciones y activar monitoreo/alertas.
10. Documentar sistema y operación, capacitar al equipo e iterar con métricas reales.

### B. Flujo diario de una cita
1. Cliente entra desde redes, enlace directo, WhatsApp o la web.
2. Selecciona servicio, profesional (o "cualquiera disponible"), fecha/hora libre y confirma.
3. Recibe confirmación + recordatorios previos y enlace de autogestión.
4. Llega al local (o se registra como walk-in), hace check-in y se refleja en tablero/Modo TV.
5. Barbero atiende apoyado en el Pasaporte de estilo (`confirmada → en_atencion → completada`).
6. Se liquidan servicios, productos extras, abonos, propinas, comisiones e impacto en insumos.
7. Se emite recibo/reseña, se acumulan puntos/recurrencia y al cierre del día se cuadra caja y se audita.

---

## 8. BASE DE DATOS SQL INICIAL (Núcleo v1 — PostgreSQL)

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE sucursales (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    zona_horaria VARCHAR(64) NOT NULL DEFAULT 'America/Caracas',
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE usuarios (
    id SERIAL PRIMARY KEY,
    sucursal_id INT REFERENCES sucursales(id),
    nombre VARCHAR(120) NOT NULL,
    telefono VARCHAR(30),
    email VARCHAR(160) UNIQUE,
    password_hash TEXT,
    rol VARCHAR(20) NOT NULL CHECK (rol IN ('cliente', 'profesional', 'recepcion', 'admin')),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE perfiles_cliente (
    usuario_id INT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
    consentimiento_datos BOOLEAN NOT NULL DEFAULT FALSE,
    consentimiento_fotos BOOLEAN NOT NULL DEFAULT FALSE,
    frecuencia_dias INT,
    preferencia_atencion VARCHAR(120),
    alergias_notas TEXT,
    fecha_nacimiento DATE
);

CREATE TABLE perfiles_profesional (
    usuario_id INT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
    sucursal_id INT NOT NULL REFERENCES sucursales(id),
    bio TEXT,
    porcentaje_comision NUMERIC(5,2) NOT NULL DEFAULT 50.00,
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE servicios (
    id SERIAL PRIMARY KEY,
    sucursal_id INT NOT NULL REFERENCES sucursales(id),
    nombre VARCHAR(120) NOT NULL,
    duracion_min INT NOT NULL CHECK (duracion_min > 0),
    buffer_min INT NOT NULL DEFAULT 0 CHECK (buffer_min >= 0),
    precio_base NUMERIC(12,2) NOT NULL CHECK (precio_base >= 0),
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE horarios_profesional (
    id SERIAL PRIMARY KEY,
    profesional_id INT NOT NULL REFERENCES perfiles_profesional(usuario_id) ON DELETE CASCADE,
    dia_semana SMALLINT NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    CHECK (hora_fin > hora_inicio)
);

CREATE TABLE citas (
    id SERIAL PRIMARY KEY,
    sucursal_id INT NOT NULL REFERENCES sucursales(id),
    cliente_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    cliente_nombre VARCHAR(120) NOT NULL,
    cliente_telefono VARCHAR(30) NOT NULL,
    token_gestion UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    profesional_id INT NOT NULL REFERENCES perfiles_profesional(usuario_id),
    servicio_id INT NOT NULL REFERENCES servicios(id),
    inicio_en TIMESTAMPTZ NOT NULL,
    fin_en TIMESTAMPTZ NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'pendiente'
        CHECK (estado IN ('pendiente', 'confirmada', 'en_atencion', 'completada', 'cancelada', 'no_asistio')),
    origen VARCHAR(20) NOT NULL DEFAULT 'web'
        CHECK (origen IN ('web', 'whatsapp', 'walk_in', 'admin')),
    precio_aplicado NUMERIC(12,2) NOT NULL,
    duracion_aplicada_min INT NOT NULL,
    comision_pct_aplicado NUMERIC(5,2) NOT NULL,
    notas_cliente TEXT,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (fin_en > inicio_en)
);

CREATE TABLE pagos (
    id SERIAL PRIMARY KEY,
    cita_id INT REFERENCES citas(id) ON DELETE SET NULL,
    sucursal_id INT NOT NULL REFERENCES sucursales(id),
    monto NUMERIC(12,2) NOT NULL CHECK (monto >= 0),
    propina NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (propina >= 0),
    metodo VARCHAR(30) NOT NULL,
    moneda VARCHAR(10) NOT NULL DEFAULT 'USD',
    tasa_cambio NUMERIC(12,4) NOT NULL DEFAULT 1.0000,
    tipo VARCHAR(20) NOT NULL DEFAULT 'servicio'
        CHECK (tipo IN ('abono', 'servicio', 'producto', 'ajuste')),
    pagado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE auditoria_citas (
    id SERIAL PRIMARY KEY,
    cita_id INT NOT NULL REFERENCES citas(id) ON DELETE CASCADE,
    actor_usuario_id INT REFERENCES usuarios(id),
    estado_anterior VARCHAR(20),
    estado_nuevo VARCHAR(20),
    motivo TEXT,
    registrado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_citas_prof_rango ON citas (profesional_id, inicio_en, fin_en)
    WHERE estado NOT IN ('cancelada', 'no_asistio');
