-- UP
CREATE TABLE otp_verificaciones (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    contacto VARCHAR(160) NOT NULL UNIQUE,
    codigo CHAR(64) NOT NULL,
    expira_en TIMESTAMPTZ NOT NULL,
    usado BOOLEAN NOT NULL DEFAULT FALSE,
    emitido_en TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    intentos SMALLINT NOT NULL DEFAULT 0 CHECK (intentos BETWEEN 0 AND 5)
);

-- DOWN
DROP TABLE otp_verificaciones;
