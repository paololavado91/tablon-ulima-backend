import { Op } from 'sequelize';
import {
  calificaciones,
  buscarCalificacion,
  guardarCualidades,
  listarCalificaciones,
  puntajesRecibidos,
} from '../repositories/CalificacionesRepository.js';
import {
  acuerdos,
  resumenAcuerdos,
  acuerdosCalificables,
} from '../repositories/AcuerdosRepository.js';
import { cualidades } from '../repositories/CatalogosRepository.js';
import { usuarios } from '../repositories/UsuariosRepository.js';
import { transaccion } from '../repositories/RepositoryBase.js';
import { exigir, entero, texto, paginacion, pagina, publico, dias } from '../utils/validacion.js';
import { esParte } from './OfertasService.js';
import { presentarAcuerdo } from './AcuerdosService.js';

export const entregado = (a) =>
  a.estado === 'Entregado' &&
  a.confirmoComprador &&
  a.confirmoVendedor &&
  a.fechaEntrega &&
  a.fechaEntrega <= new Date();
export const editable = (a) =>
  Boolean(entregado(a) && Date.now() <= new Date(a.fechaEntrega).getTime() + dias(7));
function presentar(row, usuarioId) {
  const r = row.toJSON();
  return {
    id: r.id,
    acuerdoId: r.agreementId,
    autor: publico(r.autor),
    receptor: publico(r.receptor),
    puntaje: r.puntaje,
    comentario: r.comentario || '',
    destacados: (r.qualities || []).map((c) => c.clave),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    puedeEditar: r.autorId === usuarioId && editable(row.agreement),
    puedeEliminar: r.autorId === usuarioId && editable(row.agreement),
    editableHasta: new Date(new Date(r.agreement.fechaEntrega).getTime() + dias(7)),
    acuerdo: {
      id: r.agreement.id,
      codigo: r.agreement.codigo,
      producto: r.agreement.listing.titulo,
      fechaEntrega: r.agreement.fechaEntrega,
    },
  };
}
async function datosCalificacion(body, transaction) {
  exigir(
    typeof body.puntaje === 'number' &&
      Number.isInteger(body.puntaje) &&
      body.puntaje >= 1 &&
      body.puntaje <= 5,
    'Selecciona entre una y cinco estrellas.',
    400,
    'puntaje',
  );
  const comentario =
    body.comentario == null || body.comentario === ''
      ? ''
      : texto(body.comentario, 'comentario', 1, 300);
  const destacados = body.destacados ?? [];
  exigir(
    Array.isArray(destacados) &&
      destacados.length <= 4 &&
      new Set(destacados).size === destacados.length,
    'Las cualidades no son válidas.',
    400,
    'destacados',
  );
  const catalogo = await cualidades.listar({ transaction });
  exigir(
    destacados.every((c) => typeof c === 'string' && catalogo.some((q) => q.clave === c)),
    'Las cualidades no son válidas.',
    400,
    'destacados',
  );
  return {
    puntaje: body.puntaje,
    comentario,
    ids: catalogo.filter((q) => destacados.includes(q.clave)).map((q) => q.id),
  };
}
export async function crear(id, body, usuario) {
  const row = await transaccion(async (t) => {
    const acuerdo = await acuerdos.buscarPorId(entero(id), { transaction: t, lock: t.LOCK.UPDATE });
    exigir(acuerdo, 'Acuerdo no encontrado.', 404);
    exigir(esParte(acuerdo, usuario.id), 'No participas en este acuerdo.', 403);
    exigir(entregado(acuerdo), 'Ambas partes deben confirmar la entrega antes de calificar.', 409);
    exigir(
      !(await calificaciones.buscarUno({
        where: { agreementId: acuerdo.id, autorId: usuario.id },
        transaction: t,
      })),
      'Ya calificaste este acuerdo.',
      409,
    );
    const datos = await datosCalificacion(body, t);
    const nueva = await calificaciones.crear(
      {
        agreementId: acuerdo.id,
        autorId: usuario.id,
        receptorId: acuerdo.compradorId === usuario.id ? acuerdo.vendedorId : acuerdo.compradorId,
        puntaje: datos.puntaje,
        comentario: datos.comentario,
      },
      { transaction: t },
    );
    await guardarCualidades(nueva, datos.ids, t);
    return nueva;
  });
  return presentar(await buscarCalificacion(row.id), usuario.id);
}
export async function modificar(id, body, usuario, eliminar = false) {
  const referencia = await calificaciones.buscarPorId(entero(id));
  exigir(referencia, 'Calificación no encontrada.', 404);
  exigir(
    referencia.autorId === usuario.id,
    'Solo puedes modificar tus propias calificaciones.',
    403,
  );
  await transaccion(async (t) => {
    const acuerdo = await acuerdos.buscarPorId(referencia.agreementId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    const row = await calificaciones.buscarPorId(referencia.id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(row, 'Calificación no encontrada.', 404);
    exigir(editable(acuerdo), 'El plazo de siete días desde la entrega terminó.', 409);
    if (eliminar) {
      await calificaciones.eliminar(row, { transaction: t });
      return;
    }
    const datos = await datosCalificacion(body, t);
    await calificaciones.actualizar(
      row,
      { puntaje: datos.puntaje, comentario: datos.comentario },
      { transaction: t },
    );
    await guardarCualidades(row, datos.ids, t);
  });
  return eliminar ? null : presentar(await buscarCalificacion(referencia.id), usuario.id);
}
export async function reputacion(id) {
  const usuario = await usuarios.buscarPorId(entero(id));
  exigir(usuario, 'Usuario no encontrado.', 404);
  const [rows, acuerdosResumen] = await Promise.all([
    puntajesRecibidos(usuario.id),
    resumenAcuerdos(usuario.id),
  ]);
  const distribucion = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let suma = 0;
  for (const r of rows) {
    suma += r.puntaje;
    distribucion[r.puntaje]++;
  }
  const promedio = rows.length ? suma / rows.length : null;
  return {
    usuario: publico(usuario),
    promedio: promedio === null ? null : Number(promedio.toFixed(2)),
    cantidad: rows.length,
    distribucion,
    acuerdosCerrados: acuerdosResumen.entregados,
    porcentajeEntregasConfirmadas: acuerdosResumen.noCancelados
      ? Math.round((acuerdosResumen.entregados * 100) / acuerdosResumen.noCancelados)
      : 0,
    confiable: acuerdosResumen.entregados > 10 && promedio !== null && promedio >= 4.5,
  };
}
export async function listar(query, usuarioId, tipo = 'recibidas', autorConsulta) {
  const filtro = paginacion(query);
  const where = { [tipo === 'emitidas' ? 'autorId' : 'receptorId']: entero(usuarioId) };
  if (query.puntaje && query.puntaje !== 'todos') {
    exigir(
      ['1', '2', '3', '4', '5', '3-o-menos'].includes(String(query.puntaje)),
      'Filtro de puntaje no válido.',
    );
    where.puntaje = query.puntaje === '3-o-menos' ? { [Op.lte]: 3 } : Number(query.puntaje);
  }
  const { rows, count } = await listarCalificaciones(where, filtro);
  return pagina(
    rows.map((r) => presentar(r, autorConsulta)),
    count,
    filtro,
  );
}
export async function misAcuerdos(usuario) {
  const rows = await acuerdosCalificables(usuario.id);
  return Promise.all(
    rows.map(async ({ acuerdo, calificacion }) => ({
      ...presentarAcuerdo(acuerdo, usuario),
      calificacion: calificacion
        ? presentar(await buscarCalificacion(calificacion.id), usuario.id)
        : null,
    })),
  );
}
