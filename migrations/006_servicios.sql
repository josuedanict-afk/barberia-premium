-- UP
CREATE TABLE servicios (
    id SERIAL PRIMARY KEY,
    sucursal_id INT NOT NULL REFERENCES sucursales(id),
    nombre VARCHAR(120) NOT NULL,
    duracion_min INT NOT NULL CHECK (duracion_min > 0),
    buffer_min INT NOT NULL DEFAULT 0 CHECK (buffer_min >= 0),
    precio_base NUMERIC(12,2) NOT NULL CHECK (precio_base >= 0),
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

-- DOWN
DROP TABLE IF EXISTS servicios;
