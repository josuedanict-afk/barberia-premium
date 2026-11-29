-- UP
CREATE TABLE perfiles_profesional (
    usuario_id INT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
    sucursal_id INT NOT NULL REFERENCES sucursales(id),
    bio TEXT,
    porcentaje_comision NUMERIC(5,2) NOT NULL DEFAULT 50.00,
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

-- DOWN
DROP TABLE IF EXISTS perfiles_profesional;
