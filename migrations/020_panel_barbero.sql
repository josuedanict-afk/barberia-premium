-- UP
ALTER TABLE perfiles_profesional
  ADD COLUMN estado_disponibilidad VARCHAR(12) NOT NULL DEFAULT 'disponible'
    CHECK (estado_disponibilidad IN ('disponible', 'descanso', 'ocupado')),
  ADD COLUMN instagram_url VARCHAR(300),
  ADD COLUMN tiktok_url VARCHAR(300);

ALTER TABLE citas ADD COLUMN notas_barbero VARCHAR(2000);

-- DOWN
ALTER TABLE citas DROP COLUMN notas_barbero;
ALTER TABLE perfiles_profesional
  DROP COLUMN tiktok_url, DROP COLUMN instagram_url, DROP COLUMN estado_disponibilidad;
