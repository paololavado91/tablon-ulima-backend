import * as servicio from '../services/UsuariosService.js';
import { propio } from '../utils/validacion.js';
export const registrar = async (req, res) =>
  res
    .status(201)
    .json({ data: await servicio.registrar(req.body), msg: 'Cuenta creada. Ya puedes ingresar.' });
export const ingresar = async (req, res) =>
  res.json({ data: await servicio.iniciarSesion(req.body) });
export const perfil = (req, res) => res.json({ data: propio(req.usuario) });
export const actualizar = async (req, res) =>
  res.json({
    data: await servicio.actualizarPerfil(req.body, req.usuario),
    msg: 'Datos actualizados.',
  });
export const cambiarClave = async (req, res) => {
  await servicio.cambiarContrasena(req.body, req.usuario);
  res.json({ msg: 'Contraseña actualizada. Vuelve a ingresar.' });
};
export const solicitarRecuperacion = async (req, res) => {
  const local =
    process.env.NODE_ENV !== 'production' &&
    !process.env.VERCEL &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  res.json({ data: await servicio.solicitarRecuperacion(req.body, local) });
};
export const verificarRecuperacion = async (req, res) => {
  await servicio.comprobarRecuperacion(req.query.token);
  res.json({ data: { valido: true } });
};
export const restablecer = async (req, res) => {
  await servicio.restablecerContrasena(req.body);
  res.json({ msg: 'Contraseña restablecida. Ya puedes ingresar.' });
};
export const publico = async (req, res) => res.json({ data: await servicio.perfil(req.params.id) });
