-- Neon · Ejecuta el archivo completo en la base de datos de la aplicación.
-- Guarda la clave del administrador del resultado final. Solo aparece al crear la cuenta.
-- Para usar tu correo, sustituye admin.seed@example.test en la sección de administración.
BEGIN;
SELECT pg_advisory_xact_lock(74073);

CREATE TABLE IF NOT EXISTS schema_migrations (
    filename TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Solo se aplican los bloques de avance pendientes, como en src/migrate.ts.
DO $migraciones$
BEGIN
    -- 001_extension_pgcrypto.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '001_extension_pgcrypto.sql') THEN
        CREATE EXTENSION IF NOT EXISTS pgcrypto;
        INSERT INTO schema_migrations (filename) VALUES ('001_extension_pgcrypto.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 002_sucursales.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '002_sucursales.sql') THEN
        CREATE TABLE sucursales (
            id SERIAL PRIMARY KEY,
            nombre VARCHAR(120) NOT NULL,
            zona_horaria VARCHAR(64) NOT NULL DEFAULT 'America/Caracas',
            activa BOOLEAN NOT NULL DEFAULT TRUE,
            creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        INSERT INTO schema_migrations (filename) VALUES ('002_sucursales.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 003_usuarios.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '003_usuarios.sql') THEN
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
        INSERT INTO schema_migrations (filename) VALUES ('003_usuarios.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 004_perfiles_cliente.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '004_perfiles_cliente.sql') THEN
        CREATE TABLE perfiles_cliente (
            usuario_id INT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
            consentimiento_datos BOOLEAN NOT NULL DEFAULT FALSE,
            consentimiento_fotos BOOLEAN NOT NULL DEFAULT FALSE,
            frecuencia_dias INT,
            preferencia_atencion VARCHAR(120),
            alergias_notas TEXT,
            fecha_nacimiento DATE
        );
        INSERT INTO schema_migrations (filename) VALUES ('004_perfiles_cliente.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 005_perfiles_profesional.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '005_perfiles_profesional.sql') THEN
        CREATE TABLE perfiles_profesional (
            usuario_id INT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
            sucursal_id INT NOT NULL REFERENCES sucursales(id),
            bio TEXT,
            porcentaje_comision NUMERIC(5,2) NOT NULL DEFAULT 50.00,
            activo BOOLEAN NOT NULL DEFAULT TRUE
        );
        INSERT INTO schema_migrations (filename) VALUES ('005_perfiles_profesional.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 006_servicios.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '006_servicios.sql') THEN
        CREATE TABLE servicios (
            id SERIAL PRIMARY KEY,
            sucursal_id INT NOT NULL REFERENCES sucursales(id),
            nombre VARCHAR(120) NOT NULL,
            duracion_min INT NOT NULL CHECK (duracion_min > 0),
            buffer_min INT NOT NULL DEFAULT 0 CHECK (buffer_min >= 0),
            precio_base NUMERIC(12,2) NOT NULL CHECK (precio_base >= 0),
            activo BOOLEAN NOT NULL DEFAULT TRUE
        );
        INSERT INTO schema_migrations (filename) VALUES ('006_servicios.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 007_horarios_profesional.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '007_horarios_profesional.sql') THEN
        CREATE TABLE horarios_profesional (
            id SERIAL PRIMARY KEY,
            profesional_id INT NOT NULL REFERENCES perfiles_profesional(usuario_id) ON DELETE CASCADE,
            dia_semana SMALLINT NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
            hora_inicio TIME NOT NULL,
            hora_fin TIME NOT NULL,
            CHECK (hora_fin > hora_inicio)
        );
        INSERT INTO schema_migrations (filename) VALUES ('007_horarios_profesional.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 008_citas.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '008_citas.sql') THEN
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
        INSERT INTO schema_migrations (filename) VALUES ('008_citas.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 009_pagos.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '009_pagos.sql') THEN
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
        INSERT INTO schema_migrations (filename) VALUES ('009_pagos.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 010_auditoria_citas.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '010_auditoria_citas.sql') THEN
        CREATE TABLE auditoria_citas (
            id SERIAL PRIMARY KEY,
            cita_id INT NOT NULL REFERENCES citas(id) ON DELETE CASCADE,
            actor_usuario_id INT REFERENCES usuarios(id),
            estado_anterior VARCHAR(20),
            estado_nuevo VARCHAR(20),
            motivo TEXT,
            registrado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        INSERT INTO schema_migrations (filename) VALUES ('010_auditoria_citas.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 011_indices.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '011_indices.sql') THEN
        CREATE INDEX idx_citas_prof_rango ON citas (profesional_id, inicio_en, fin_en)
            WHERE estado NOT IN ('cancelada', 'no_asistio');
        INSERT INTO schema_migrations (filename) VALUES ('011_indices.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 012_citas_telefono_opcional.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '012_citas_telefono_opcional.sql') THEN
        ALTER TABLE citas ALTER COLUMN cliente_telefono DROP NOT NULL;
        INSERT INTO schema_migrations (filename) VALUES ('012_citas_telefono_opcional.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 013_operacion_diaria.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '013_operacion_diaria.sql') THEN
        CREATE TABLE bloqueos_agenda (
          id BIGSERIAL PRIMARY KEY,
          sucursal_id INT NOT NULL REFERENCES sucursales(id),
          profesional_id INT REFERENCES perfiles_profesional(usuario_id),
          inicio_en TIMESTAMPTZ NOT NULL,
          fin_en TIMESTAMPTZ NOT NULL,
          motivo VARCHAR(240) NOT NULL,
          actor_usuario_id INT NOT NULL REFERENCES usuarios(id),
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          retirado_en TIMESTAMPTZ,
          retirado_por INT REFERENCES usuarios(id),
          CHECK (fin_en > inicio_en)
        );
        CREATE INDEX bloqueos_agenda_activos_idx ON bloqueos_agenda (sucursal_id, inicio_en, fin_en) WHERE retirado_en IS NULL;

        CREATE TABLE recordatorios_citas (
          id BIGSERIAL PRIMARY KEY,
          cita_id INT NOT NULL REFERENCES citas(id) ON DELETE CASCADE,
          canal VARCHAR(12) NOT NULL CHECK (canal IN ('email', 'whatsapp')),
          tipo VARCHAR(16) NOT NULL DEFAULT '24h' CHECK (tipo = '24h'),
          previsto_en TIMESTAMPTZ NOT NULL,
          estado VARCHAR(16) NOT NULL CHECK (estado IN ('pendiente', 'enviando', 'enviado', 'fallido', 'omitido')),
          intentos SMALLINT NOT NULL DEFAULT 0 CHECK (intentos BETWEEN 0 AND 3),
          proveedor_id TEXT,
          error_resumido VARCHAR(240),
          actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (cita_id, canal, tipo)
        );

        ALTER TABLE citas ADD COLUMN consentimiento_recordatorio BOOLEAN NOT NULL DEFAULT FALSE;

        CREATE TABLE cierres_caja (
          id BIGSERIAL PRIMARY KEY,
          sucursal_id INT NOT NULL REFERENCES sucursales(id),
          fecha_local DATE NOT NULL,
          efectivo_esperado NUMERIC(12,2) NOT NULL,
          efectivo_contado NUMERIC(12,2) NOT NULL CHECK (efectivo_contado >= 0),
          diferencia NUMERIC(12,2) NOT NULL,
          total_cobrado NUMERIC(12,2) NOT NULL,
          observacion VARCHAR(1000),
          actor_usuario_id INT NOT NULL REFERENCES usuarios(id),
          cerrado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (sucursal_id, fecha_local)
        );
        INSERT INTO schema_migrations (filename) VALUES ('013_operacion_diaria.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 014_perfil_publico_profesional.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '014_perfil_publico_profesional.sql') THEN
        ALTER TABLE perfiles_profesional
            ADD COLUMN foto_url VARCHAR,
            ADD COLUMN especialidades VARCHAR;
        INSERT INTO schema_migrations (filename) VALUES ('014_perfil_publico_profesional.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 015_descripcion_servicios.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '015_descripcion_servicios.sql') THEN
        ALTER TABLE servicios ADD COLUMN descripcion TEXT;
        INSERT INTO schema_migrations (filename) VALUES ('015_descripcion_servicios.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 016_otp_verificaciones.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '016_otp_verificaciones.sql') THEN
        CREATE TABLE otp_verificaciones (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            contacto VARCHAR(160) NOT NULL UNIQUE,
            codigo CHAR(64) NOT NULL,
            expira_en TIMESTAMPTZ NOT NULL,
            usado BOOLEAN NOT NULL DEFAULT FALSE,
            emitido_en TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            intentos SMALLINT NOT NULL DEFAULT 0 CHECK (intentos BETWEEN 0 AND 5)
        );
        INSERT INTO schema_migrations (filename) VALUES ('016_otp_verificaciones.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 017_avatar_usuarios.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '017_avatar_usuarios.sql') THEN
        ALTER TABLE usuarios ADD COLUMN avatar_url VARCHAR(255);
        INSERT INTO schema_migrations (filename) VALUES ('017_avatar_usuarios.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 018_sesiones_staff.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '018_sesiones_staff.sql') THEN
        CREATE TABLE sesiones_staff (
            token_hash CHAR(64) PRIMARY KEY,
            usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
            rol VARCHAR(20) NOT NULL CHECK (rol IN ('admin', 'recepcion', 'profesional')),
            creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX idx_sesiones_staff_usuario ON sesiones_staff (usuario_id);
        INSERT INTO schema_migrations (filename) VALUES ('018_sesiones_staff.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 019_confirmacion_citas.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '019_confirmacion_citas.sql') THEN
        ALTER TABLE citas
            ADD COLUMN recordatorio_enviado BOOLEAN NOT NULL DEFAULT FALSE,
            ADD COLUMN confirmacion_solicitada_en TIMESTAMPTZ,
            ADD COLUMN estado_confirmacion VARCHAR(20) NOT NULL DEFAULT 'pendiente'
                CHECK (estado_confirmacion IN ('pendiente', 'confirmada', 'expirada'));

        CREATE INDEX idx_citas_recordatorio_pendiente ON citas (inicio_en)
            WHERE estado IN ('pendiente', 'confirmada')
                AND estado_confirmacion = 'pendiente' AND NOT recordatorio_enviado;

        CREATE INDEX idx_citas_confirmacion_pendiente ON citas (confirmacion_solicitada_en)
            WHERE estado IN ('pendiente', 'confirmada')
                AND estado_confirmacion = 'pendiente' AND recordatorio_enviado;
        INSERT INTO schema_migrations (filename) VALUES ('019_confirmacion_citas.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 020_panel_barbero.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '020_panel_barbero.sql') THEN
        ALTER TABLE perfiles_profesional
          ADD COLUMN estado_disponibilidad VARCHAR(12) NOT NULL DEFAULT 'disponible'
            CHECK (estado_disponibilidad IN ('disponible', 'descanso', 'ocupado')),
          ADD COLUMN instagram_url VARCHAR(300),
          ADD COLUMN tiktok_url VARCHAR(300);

        ALTER TABLE citas ADD COLUMN notas_barbero VARCHAR(2000);
        INSERT INTO schema_migrations (filename) VALUES ('020_panel_barbero.sql') ON CONFLICT DO NOTHING;
    END IF;

    -- 021_alta_profesionales.sql
    IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE filename = '021_alta_profesionales.sql') THEN
        CREATE FUNCTION preparar_profesional(p_usuario INT, p_sucursal INT)
        RETURNS void LANGUAGE sql AS $$
          WITH perfil_nuevo AS (
            INSERT INTO perfiles_profesional (usuario_id, sucursal_id, bio, porcentaje_comision, activo)
            VALUES (p_usuario, p_sucursal, 'Profesional de Barbería Premium.', 50.00, TRUE)
            ON CONFLICT (usuario_id) DO NOTHING
            RETURNING usuario_id
          )
          INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin)
          SELECT usuario_id, dia, TIME '09:00:00', TIME '18:00:00'
          FROM perfil_nuevo CROSS JOIN generate_series(1, 6) AS dias(dia);
        $$;

        CREATE FUNCTION preparar_profesional_al_cambiar_rol()
        RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          PERFORM preparar_profesional(NEW.id, NEW.sucursal_id);
          RETURN NEW;
        END;
        $$;

        CREATE TRIGGER usuarios_preparar_profesional
        AFTER UPDATE OF rol ON usuarios
        FOR EACH ROW
        WHEN (OLD.rol IS DISTINCT FROM NEW.rol AND NEW.rol = 'profesional')
        EXECUTE FUNCTION preparar_profesional_al_cambiar_rol();
        INSERT INTO schema_migrations (filename) VALUES ('021_alta_profesionales.sql') ON CONFLICT DO NOTHING;
    END IF;
END;
$migraciones$;

-- Datos iniciales de src/lib/seed.ts. Se respetan precios, perfiles y turnos existentes.
SELECT pg_advisory_xact_lock(74004);

DO $catalogo$
DECLARE
    sede INTEGER;
    persona RECORD;
    profesional INTEGER;
BEGIN
    SELECT id INTO sede FROM sucursales
    WHERE nombre = 'Barbería Premium Demo' AND zona_horaria = 'America/Caracas'
    ORDER BY id LIMIT 1;

    IF sede IS NULL THEN
        INSERT INTO sucursales (nombre, zona_horaria)
        VALUES ('Barbería Premium Demo', 'America/Caracas')
        ON CONFLICT DO NOTHING RETURNING id INTO sede;
    END IF;

    INSERT INTO servicios (sucursal_id, nombre, duracion_min, buffer_min, precio_base, descripcion)
    SELECT sede, s.nombre, s.duracion, s.margen, s.precio::numeric, s.descripcion
    FROM (VALUES
    ('Corte Clásico', 30, 10, '15.00', 'Tijera y peine siguen la caída de tu cabello para darle forma sin quitarle movimiento.'),
    ('Fade Premium', 40, 10, '18.00', 'De la piel al volumen, un degradado trabajado por capas y rematado con contornos precisos.'),
    ('Arreglo de Barba', 20, 5, '10.00', 'Equilibramos el largo y perfilamos mejillas y cuello para darle definición a tu barba.'),
    ('Corte + Barba', 45, 10, '22.00', 'Unimos patillas, corte y barba en una sola línea para que el conjunto enmarque tu rostro.'),
    ('Afeitado Navaja', 30, 5, '14.00', 'Toalla caliente, espuma y pasadas cortas de navaja en la dirección de tu barba.'),
    ('Paquete VIP', 60, 10, '25.00', 'Una hora en el sillón para cuidar el corte, dar forma a la barba y afinar el peinado.'),
    ('Afeitado', 20, 5, '15.00', 'Un afeitado al ras para empezar de nuevo, con un acabado suave en mejillas y cuello.'),
    ('RITUAL FACIAL', 20, 5, '12.00', 'Limpieza profunda, mascarilla negra y toalla caliente.'),
    ('TINTE DE BARBA', 30, 5, '15.00', 'Cobertura de canas y uniformidad del color con productos de alta gama.')
    ) AS s(nombre, duracion, margen, precio, descripcion)
    WHERE NOT EXISTS (
        SELECT 1 FROM servicios existente WHERE existente.sucursal_id = sede AND existente.nombre = s.nombre
    )
    ON CONFLICT DO NOTHING;

    FOR persona IN SELECT * FROM (VALUES
    ('Andrés Rodríguez', 'andres.seed@example.test', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&crop=faces&w=600&h=600&q=85&sat=-100', 'Trabaja a tijera para dar movimiento y conservar la caída natural del cabello.', 'Tijera, Corte clásico, Textura'),
    ('Diego Martínez', 'diego.seed@example.test', 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&crop=faces&w=600&h=600&q=85&sat=-100', 'Construye degradados suaves y perfiles definidos con máquina y navaja.', 'Fades, Contornos, Diseños'),
    ('Carlos Medina', 'carlos.seed@example.test', 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&crop=faces&w=600&h=600&q=85&sat=-100', 'Da forma a la barba y termina cada afeitado con toalla caliente.', 'Barba, Navaja, Afeitado clásico'),
    ('Gabriel Suárez', 'gabriel.seed@example.test', 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&crop=faces&w=600&h=600&q=85&sat=-100', 'Combina capas y cortes a mano para resaltar ondas y rizos.', 'Rizos, Capas, Tijera')
    ) AS p(nombre, email, foto, bio, especialidades)
    LOOP
        INSERT INTO usuarios (sucursal_id, nombre, email, rol, avatar_url)
        VALUES (sede, persona.nombre, persona.email, 'profesional', persona.foto)
        ON CONFLICT (email) DO NOTHING;

        SELECT id INTO profesional FROM usuarios
        WHERE email = persona.email AND rol = 'profesional' AND sucursal_id = sede;
        IF profesional IS NULL THEN
            RAISE EXCEPTION 'El correo % pertenece a otro rol o sucursal', persona.email;
        END IF;

        INSERT INTO perfiles_profesional (usuario_id, sucursal_id, bio, foto_url, especialidades)
        VALUES (profesional, sede, persona.bio, persona.foto, persona.especialidades)
        ON CONFLICT (usuario_id) DO NOTHING;

        INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin)
        SELECT profesional, dia, TIME '09:00', TIME '18:00'
        FROM generate_series(1, 6) AS dias(dia)
        WHERE NOT EXISTS (
            SELECT 1 FROM horarios_profesional h WHERE h.profesional_id = profesional AND h.dia_semana = dia
        )
        ON CONFLICT DO NOTHING;
    END LOOP;
END;
$catalogo$;

-- Administración inicial. Nunca se cambia la contraseña ni el rol de una cuenta existente.
WITH sede AS (
    SELECT id FROM sucursales
    WHERE nombre = 'Barbería Premium Demo' AND zona_horaria = 'America/Caracas'
    ORDER BY id LIMIT 1
), credencial AS MATERIALIZED (
    SELECT id, 'admin.seed@example.test' AS email, encode(gen_random_bytes(24), 'hex') AS clave
    FROM sede WHERE NOT EXISTS (
        SELECT 1 FROM usuarios u WHERE u.sucursal_id = sede.id AND u.rol = 'admin'
    )
), alta AS (
    INSERT INTO usuarios (sucursal_id, nombre, email, rol, password_hash)
    SELECT id, 'Administración', email, 'admin', crypt(clave, gen_salt('bf', 12))
    FROM credencial
    ON CONFLICT (email) DO NOTHING
    RETURNING email
)
SELECT (SELECT count(*) FROM schema_migrations) AS migraciones,
       (SELECT count(*) FROM servicios WHERE sucursal_id = sede.id) AS servicios,
       (SELECT count(*) FROM perfiles_profesional WHERE sucursal_id = sede.id) AS profesionales,
       (SELECT count(*) FROM horarios_profesional h JOIN perfiles_profesional p
        ON p.usuario_id = h.profesional_id WHERE p.sucursal_id = sede.id) AS horarios,
       CASE WHEN alta.email IS NOT NULL THEN 'Administrador creado'
            WHEN credencial.email IS NULL THEN 'Administrador existente'
            ELSE 'Correo ocupado. No se creó el administrador.' END AS estado_admin,
       alta.email AS correo_admin_nuevo,
       CASE WHEN alta.email IS NOT NULL THEN credencial.clave END AS clave_inicial
FROM sede LEFT JOIN credencial ON credencial.id = sede.id LEFT JOIN alta ON alta.email = credencial.email;

COMMIT;
