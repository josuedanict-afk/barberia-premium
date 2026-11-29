-- UP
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

-- DOWN
DROP TABLE IF EXISTS usuarios;
