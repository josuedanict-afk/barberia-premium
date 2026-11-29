-- UP
CREATE TABLE perfiles_cliente (
    usuario_id INT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
    consentimiento_datos BOOLEAN NOT NULL DEFAULT FALSE,
    consentimiento_fotos BOOLEAN NOT NULL DEFAULT FALSE,
    frecuencia_dias INT,
    preferencia_atencion VARCHAR(120),
    alergias_notas TEXT,
    fecha_nacimiento DATE
);

-- DOWN
DROP TABLE IF EXISTS perfiles_cliente;
