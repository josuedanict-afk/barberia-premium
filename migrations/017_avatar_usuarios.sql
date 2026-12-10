-- UP
ALTER TABLE usuarios ADD COLUMN avatar_url VARCHAR(255);

-- DOWN
ALTER TABLE usuarios DROP COLUMN avatar_url;
