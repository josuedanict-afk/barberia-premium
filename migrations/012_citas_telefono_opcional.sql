-- UP
ALTER TABLE citas ALTER COLUMN cliente_telefono DROP NOT NULL;

-- DOWN
ALTER TABLE citas ALTER COLUMN cliente_telefono SET NOT NULL;
