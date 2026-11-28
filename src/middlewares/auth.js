import { autenticar } from '../services/UsuariosService.js';
import { exigir } from '../utils/validacion.js';
export async function sesion(req, res, next) {
  const header = req.get('Authorization') || '';
  exigir(header.startsWith('Bearer '), 'Inicia sesión para continuar.', 401);
  req.usuario = await autenticar(header.slice(7));
  next();
}
export async function sesionOpcional(req, res, next) {
  const header = req.get('Authorization') || '';
  if (header.startsWith('Bearer ')) {
    try {
      req.usuario = await autenticar(header.slice(7));
    } catch {
      /* Las vistas públicas también funcionan con una sesión vencida. */
    }
  }
  next();
}
export function usuario(req, res, next) {
  exigir(
    req.usuario?.rol === 'usuario',
    'Esta función corresponde a una cuenta de usuario.',
    403,
  );
  next();
}
export function administrador(req, res, next) {
  exigir(req.usuario?.rol === 'admin', 'Esta función corresponde al administrador.', 403);
  next();
}
