-- UP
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

-- DOWN
DROP INDEX idx_citas_confirmacion_pendiente;
DROP INDEX idx_citas_recordatorio_pendiente;
ALTER TABLE citas
    DROP COLUMN estado_confirmacion,
    DROP COLUMN confirmacion_solicitada_en,
    DROP COLUMN recordatorio_enviado;
