-- UP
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

-- DOWN
DROP TABLE IF EXISTS citas;
