-- UP
CREATE FUNCTION preparar_profesional(p_usuario INT, p_sucursal INT)
RETURNS void LANGUAGE sql AS $$
  WITH perfil_nuevo AS (
    INSERT INTO perfiles_profesional (usuario_id, sucursal_id, bio, porcentaje_comision, activo)
    VALUES (p_usuario, p_sucursal, 'Profesional de Barbería Premium.', 50.00, TRUE)
    ON CONFLICT (usuario_id) DO NOTHING
    RETURNING usuario_id
  )
  INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin)
  SELECT usuario_id, dia, TIME '09:00:00', TIME '18:00:00'
  FROM perfil_nuevo CROSS JOIN generate_series(1, 6) AS dias(dia);
$$;

CREATE FUNCTION preparar_profesional_al_cambiar_rol()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM preparar_profesional(NEW.id, NEW.sucursal_id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER usuarios_preparar_profesional
AFTER UPDATE OF rol ON usuarios
FOR EACH ROW
WHEN (OLD.rol IS DISTINCT FROM NEW.rol AND NEW.rol = 'profesional')
EXECUTE FUNCTION preparar_profesional_al_cambiar_rol();

-- DOWN
DROP TRIGGER usuarios_preparar_profesional ON usuarios;
DROP FUNCTION preparar_profesional_al_cambiar_rol();
DROP FUNCTION preparar_profesional(INT, INT);
