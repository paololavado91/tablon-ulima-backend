import jwt from 'jsonwebtoken';
import { randomBytes, createHash } from 'node:crypto';
import { Op } from 'sequelize';
import { usuarios, recuperaciones } from '../repositories/UsuariosRepository.js';
import { transaccion } from '../repositories/RepositoryBase.js';
import { exigir, texto, correo, clave, propio, publico, entero } from '../utils/validacion.js';
import { cifrar, verificar } from '../utils/contrasenas.js';
import { validarOpcion } from './PublicacionesService.js';

export async function registrar(body) {
  const datos = {
    nombres: texto(body.nombres, 'nombres'),
    apellidos: texto(body.apellidos, 'apellidos'),
    correo: correo(body.correo),
    contrasena: await cifrar(clave(body.contrasena)),
    carrera: await validarOpcion('carreras', body.carrera, undefined, 'carrera'),
    ciclo: await validarOpcion('ciclos', body.ciclo, undefined, 'ciclo'),
  };
  exigir(
    !(await usuarios.buscarUno({ where: { correo: datos.correo } })),
    'Este correo ya está registrado.',
    409,
    'correo',
  );
  return propio(await usuarios.crear(datos));
}
export async function iniciarSesion(body) {
  const email = correo(body.correo);
  exigir(
    typeof body.contrasena === 'string' && body.contrasena.length <= 128,
    'Ingresa tu contraseña.',
    400,
    'contrasena',
  );
  const row = await usuarios.buscarUno({ where: { correo: email } });
  exigir(!row?.bloqueado, 'Esta cuenta está bloqueada.', 403);
  exigir(
    !row?.bloqueadoHasta || row.bloqueadoHasta <= new Date(),
    'Demasiados intentos. Espera 30 segundos.',
    423,
  );
  const correcta = await verificar(body.contrasena, row?.contrasena);
  if (!correcta) {
    let bloqueo = false;
    if (row)
      await transaccion(async (t) => {
        const actual = await usuarios.buscarPorId(row.id, { transaction: t, lock: t.LOCK.UPDATE });
        if (actual.bloqueadoHasta && actual.bloqueadoHasta > new Date()) {
          bloqueo = true;
          return;
        }
        const intentos = actual.intentosFallidos + 1;
        bloqueo = intentos >= 3;
        await usuarios.actualizar(
          actual,
          {
            intentosFallidos: intentos >= 3 ? 0 : intentos,
            bloqueadoHasta: intentos >= 3 ? new Date(Date.now() + 30000) : null,
          },
          { transaction: t },
        );
      });
    exigir(!bloqueo, 'Demasiados intentos. Espera 30 segundos.', 423);
    exigir(false, 'El correo o la contraseña no coinciden.', 401);
  }
  await usuarios.actualizar(row, { intentosFallidos: 0, bloqueadoHasta: null });
  const token = jwt.sign({ id: row.id, version: row.versionSesion }, process.env.JWT_SECRET, {
    expiresIn: body.recordarme === true ? '7d' : '8h',
    algorithm: 'HS256',
  });
  return { token, usuario: propio(row) };
}
export async function autenticar(token) {
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    exigir(false, 'Tu sesión venció. Vuelve a ingresar.', 401);
  }
  const user = await usuarios.buscarPorId(payload.id);
  exigir(
    user && !user.bloqueado && user.versionSesion === payload.version,
    'Tu sesión ya no está disponible.',
    401,
  );
  return user;
}
export async function perfil(id) {
  const row = await usuarios.buscarPorId(entero(id));
  exigir(row, 'Usuario no encontrado.', 404);
  return publico(row);
}
export async function actualizarPerfil(body, usuario) {
  const cambios = {};
  for (const campo of ['nombres', 'apellidos'])
    if (body[campo] !== undefined) cambios[campo] = texto(body[campo], campo);
  for (const [campo, tipo] of [
    ['carrera', 'carreras'],
    ['ciclo', 'ciclos'],
    ['puntoEncuentro', 'puntos'],
  ])
    if (body[campo] !== undefined)
      cambios[campo] =
        body[campo] === '' && campo === 'puntoEncuentro'
          ? ''
          : await validarOpcion(tipo, body[campo], undefined, campo);
  if (body.telefono !== undefined) {
    exigir(
      typeof body.telefono === 'string' && (!body.telefono || /^9\d{8}$/.test(body.telefono)),
      'Ingresa un celular de nueve dígitos que empiece con 9.',
      400,
      'telefono',
    );
    cambios.telefono = body.telefono;
  }
  exigir(Object.keys(cambios).length, 'No hay cambios por guardar.');
  return propio(await usuarios.actualizar(usuario, cambios));
}
export async function cambiarContrasena(body, usuario) {
  clave(body.nueva, 'nueva');
  exigir(
    await verificar(body.actual, usuario.contrasena),
    'La contraseña actual no es correcta.',
    400,
    'actual',
  );
  exigir(body.actual !== body.nueva, 'La nueva contraseña debe ser distinta.', 400, 'nueva');
  await usuarios.actualizar(usuario, {
    contrasena: await cifrar(body.nueva),
    versionSesion: usuario.versionSesion + 1,
  });
}
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export async function solicitarRecuperacion(body, simulacionLocal) {
  const email = correo(body.correo);
  const row = await usuarios.buscarUno({ where: { correo: email } });
  const respuesta = {
    mensaje: 'Si el correo tiene una cuenta, se ha generado un enlace de recuperación.',
  };
  if (!row || row.bloqueado) return respuesta;
  const reciente = await recuperaciones.buscarUno({
    where: { usuarioId: row.id, createdAt: { [Op.gt]: new Date(Date.now() - 60000) } },
  });
  exigir(!reciente, 'Espera un minuto antes de solicitar otro enlace.', 429);
  const token = randomBytes(32).toString('hex');
  await transaccion(async (t) => {
    const usuario = await usuarios.buscarPorId(row.id, { transaction: t, lock: t.LOCK.UPDATE });
    for (const anterior of await recuperaciones.listar({
      where: { usuarioId: usuario.id, usadoEn: null },
      transaction: t,
    }))
      await recuperaciones.actualizar(anterior, { usadoEn: new Date() }, { transaction: t });
    await recuperaciones.crear(
      {
        usuarioId: usuario.id,
        tokenHash: hashToken(token),
        venceEn: new Date(Date.now() + 15 * 60000),
      },
      { transaction: t },
    );
  });
  // El enunciado no pide correo real. El enlace de demostración nunca se expone en Vercel.
  if (simulacionLocal)
    respuesta.enlaceSimulado = `${process.env.FRONTEND_URL}/recuperar-contrasena?token=${token}`;
  return respuesta;
}
export async function comprobarRecuperacion(token) {
  exigir(
    typeof token === 'string' && /^[a-f0-9]{64}$/.test(token),
    'El enlace no es válido o venció.',
    400,
    'token',
  );
  const row = await recuperaciones.buscarUno({ where: { tokenHash: hashToken(token) } });
  exigir(
    row && !row.usadoEn && row.venceEn > new Date(),
    'El enlace no es válido o venció.',
    410,
    'token',
  );
  return row;
}
export async function restablecerContrasena(body) {
  const referencia = await comprobarRecuperacion(body.token);
  clave(body.nueva);
  const cifrada = await cifrar(body.nueva);
  await transaccion(async (t) => {
    const usuario = await usuarios.buscarPorId(referencia.usuarioId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    const row = await recuperaciones.buscarPorId(referencia.id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(!row.usadoEn && row.venceEn > new Date(), 'El enlace no es válido o venció.', 410);
    exigir(usuario && !usuario.bloqueado, 'Esta cuenta no está disponible.', 403);
    await usuarios.actualizar(
      usuario,
      {
        contrasena: cifrada,
        versionSesion: usuario.versionSesion + 1,
        intentosFallidos: 0,
        bloqueadoHasta: null,
      },
      { transaction: t },
    );
    await recuperaciones.actualizar(row, { usadoEn: new Date() }, { transaction: t });
  });
}
