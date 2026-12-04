-- UP
CREATE TABLE bloqueos_agenda (
  id BIGSERIAL PRIMARY KEY,
  sucursal_id INT NOT NULL REFERENCES sucursales(id),
  profesional_id INT REFERENCES perfiles_profesional(usuario_id),
  inicio_en TIMESTAMPTZ NOT NULL,
  fin_en TIMESTAMPTZ NOT NULL,
  motivo VARCHAR(240) NOT NULL,
  actor_usuario_id INT NOT NULL REFERENCES usuarios(id),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  retirado_en TIMESTAMPTZ,
  retirado_por INT REFERENCES usuarios(id),
  CHECK (fin_en > inicio_en)
);
CREATE INDEX bloqueos_agenda_activos_idx ON bloqueos_agenda (sucursal_id, inicio_en, fin_en) WHERE retirado_en IS NULL;

CREATE TABLE recordatorios_citas (
  id BIGSERIAL PRIMARY KEY,
  cita_id INT NOT NULL REFERENCES citas(id) ON DELETE CASCADE,
  canal VARCHAR(12) NOT NULL CHECK (canal IN ('email', 'whatsapp')),
  tipo VARCHAR(16) NOT NULL DEFAULT '24h' CHECK (tipo = '24h'),
  previsto_en TIMESTAMPTZ NOT NULL,
  estado VARCHAR(16) NOT NULL CHECK (estado IN ('pendiente', 'enviando', 'enviado', 'fallido', 'omitido')),
  intentos SMALLINT NOT NULL DEFAULT 0 CHECK (intentos BETWEEN 0 AND 3),
  proveedor_id TEXT,
  error_resumido VARCHAR(240),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cita_id, canal, tipo)
);

ALTER TABLE citas ADD COLUMN consentimiento_recordatorio BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE cierres_caja (
  id BIGSERIAL PRIMARY KEY,
  sucursal_id INT NOT NULL REFERENCES sucursales(id),
  fecha_local DATE NOT NULL,
  efectivo_esperado NUMERIC(12,2) NOT NULL,
  efectivo_contado NUMERIC(12,2) NOT NULL CHECK (efectivo_contado >= 0),
  diferencia NUMERIC(12,2) NOT NULL,
  total_cobrado NUMERIC(12,2) NOT NULL,
  observacion VARCHAR(1000),
  actor_usuario_id INT NOT NULL REFERENCES usuarios(id),
  cerrado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (sucursal_id, fecha_local)
);

-- DOWN
ALTER TABLE citas DROP COLUMN IF EXISTS consentimiento_recordatorio;
DROP TABLE IF EXISTS cierres_caja;
DROP TABLE IF EXISTS recordatorios_citas;
DROP TABLE IF EXISTS bloqueos_agenda;
