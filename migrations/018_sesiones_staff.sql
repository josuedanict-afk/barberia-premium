-- UP
CREATE TABLE sesiones_staff (
    token_hash CHAR(64) PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    rol VARCHAR(20) NOT NULL CHECK (rol IN ('admin', 'recepcion', 'profesional')),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sesiones_staff_usuario ON sesiones_staff (usuario_id);

-- DOWN
DROP TABLE sesiones_staff;
