-- UP
CREATE TABLE horarios_profesional (
    id SERIAL PRIMARY KEY,
    profesional_id INT NOT NULL REFERENCES perfiles_profesional(usuario_id) ON DELETE CASCADE,
    dia_semana SMALLINT NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    CHECK (hora_fin > hora_inicio)
);

-- DOWN
DROP TABLE IF EXISTS horarios_profesional;
