-- UP
ALTER TABLE servicios ADD COLUMN descripcion TEXT;

-- DOWN
ALTER TABLE servicios DROP COLUMN descripcion;
