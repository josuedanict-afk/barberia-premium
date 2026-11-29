-- UP
CREATE TABLE auditoria_citas (
    id SERIAL PRIMARY KEY,
    cita_id INT NOT NULL REFERENCES citas(id) ON DELETE CASCADE,
    actor_usuario_id INT REFERENCES usuarios(id),
    estado_anterior VARCHAR(20),
    estado_nuevo VARCHAR(20),
    motivo TEXT,
    registrado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- DOWN
DROP TABLE IF EXISTS auditoria_citas;
