-- UP
CREATE INDEX idx_citas_prof_rango ON citas (profesional_id, inicio_en, fin_en)
    WHERE estado NOT IN ('cancelada', 'no_asistio');

-- DOWN
DROP INDEX IF EXISTS idx_citas_prof_rango;
