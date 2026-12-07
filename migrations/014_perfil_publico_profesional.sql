-- UP
ALTER TABLE perfiles_profesional
    ADD COLUMN foto_url VARCHAR,
    ADD COLUMN especialidades VARCHAR;

-- DOWN
ALTER TABLE perfiles_profesional
    DROP COLUMN especialidades,
    DROP COLUMN foto_url;
