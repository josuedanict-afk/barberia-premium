-- UP
CREATE TABLE pagos (
    id SERIAL PRIMARY KEY,
    cita_id INT REFERENCES citas(id) ON DELETE SET NULL,
    sucursal_id INT NOT NULL REFERENCES sucursales(id),
    monto NUMERIC(12,2) NOT NULL CHECK (monto >= 0),
    propina NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (propina >= 0),
    metodo VARCHAR(30) NOT NULL,
    moneda VARCHAR(10) NOT NULL DEFAULT 'USD',
    tasa_cambio NUMERIC(12,4) NOT NULL DEFAULT 1.0000,
    tipo VARCHAR(20) NOT NULL DEFAULT 'servicio'
        CHECK (tipo IN ('abono', 'servicio', 'producto', 'ajuste')),
    pagado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- DOWN
DROP TABLE IF EXISTS pagos;
