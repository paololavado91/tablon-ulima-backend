import { randomBytes } from 'node:crypto';
import {
  acuerdos,
  eventosAcuerdo,
  buscarAcuerdo,
  listarAcuerdos,
} from '../repositories/AcuerdosRepository.js';
import { publicaciones } from '../repositories/PublicacionesRepository.js';
import { transaccion } from '../repositories/RepositoryBase.js';
import { exigir, entero, texto, fechaLima } from '../utils/validacion.js';
import { esParte } from './OfertasService.js';
import {
  presentarAviso,
  validarOpcion,
  disponible,
  participantesDisponibles,
} from './PublicacionesService.js';

export function presentarAcuerdo(row, usuario) {
  const a = row.toJSON();
  const comprador = a.compradorId === usuario.id;
  return {
    ...a,
    monto: Number(a.monto),
    listing: presentarAviso(a.listing),
    soyComprador: comprador,
    yoConfirmo: comprador ? a.confirmoComprador : a.confirmoVendedor,
    contraparteConfirmo: comprador ? a.confirmoVendedor : a.confirmoComprador,
    puedoAceptar: a.estado === 'Propuesta' && a.propuestoPorId !== usuario.id,
    puedoCalificar: a.estado === 'Entregado' && a.confirmoComprador && a.confirmoVendedor,
    agreementEvents: (a.agreementEvents || []).sort((x, y) => x.id - y.id),
  };
}
export async function listar(usuario, query) {
  exigir(
    !query.estado ||
      ['Pendiente', 'Propuesta', 'Acordado', 'Entregado', 'Cancelado'].includes(query.estado),
    'Estado no válido.',
  );
  return (await listarAcuerdos(usuario.id, query.estado)).map((a) =>
    presentarAcuerdo(a, usuario),
  );
}
export async function detalle(id, usuario) {
  const a = await buscarAcuerdo(entero(id));
  exigir(a, 'Acuerdo no encontrado.', 404);
  exigir(esParte(a, usuario.id), 'No participas en este acuerdo.', 403);
  return presentarAcuerdo(a, usuario);
}
export async function actualizar(id, body, usuario) {
  exigir(
    ['proponer', 'aceptar', 'confirmar', 'cancelar'].includes(body.accion),
    'Acción no válida.',
  );
  const referencia = await acuerdos.buscarPorId(entero(id));
  exigir(referencia, 'Acuerdo no encontrado.', 404);
  exigir(esParte(referencia, usuario.id), 'No participas en este acuerdo.', 403);
  await transaccion(async (t) => {
    await participantesDisponibles([referencia.compradorId, referencia.vendedorId], t);
    const aviso = await publicaciones.buscarPorId(referencia.listingId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    const a = await acuerdos.buscarPorId(referencia.id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    const evento = (tipo, descripcion) =>
      eventosAcuerdo.crear(
        { agreementId: a.id, actorId: usuario.id, tipo, descripcion },
        { transaction: t },
      );
    if (body.accion === 'confirmar' && a.estado === 'Entregado') return;
    if (body.accion === 'cancelar' && a.estado === 'Cancelado') return;
    exigir(
      !['Entregado', 'Cancelado'].includes(a.estado),
      'Este acuerdo ya está cerrado.',
      409,
    );
    await disponible(aviso, usuario, t);
    if (body.accion === 'cancelar') {
      const motivo = await validarOpcion('motivosCancelacion', body.motivo, t);
      const comentario = body.comentario ? texto(body.comentario, 'comentario', 1, 500) : '';
      await acuerdos.actualizar(
        a,
        {
          estado: 'Cancelado',
          motivoCancelacion: motivo,
          comentarioCancelacion: comentario,
        },
        { transaction: t },
      );
      await publicaciones.actualizar(aviso, { estado: 'Publicado' }, { transaction: t });
      await evento('Cancelado', `${motivo}${comentario ? `: ${comentario}` : ''}`);
      return;
    }
    if (body.accion === 'confirmar') {
      exigir(a.estado === 'Acordado', 'Primero ambas partes deben acordar el encuentro.', 409);
      exigir(a.fecha <= fechaLima(), 'La fecha del encuentro todavía no ha llegado.', 409);
      const campo = a.compradorId === usuario.id ? 'confirmoComprador' : 'confirmoVendedor';
      if (a[campo]) return;
      const comprador = a.confirmoComprador || campo === 'confirmoComprador',
        vendedor = a.confirmoVendedor || campo === 'confirmoVendedor';
      const cerrada = comprador && vendedor;
      await acuerdos.actualizar(
        a,
        {
          [campo]: true,
          ...(cerrada && { estado: 'Entregado', fechaEntrega: new Date() }),
        },
        { transaction: t },
      );
      await evento(
        'Entrega confirmada',
        `El ${campo === 'confirmoComprador' ? 'comprador' : 'vendedor'} confirmó la entrega.`,
      );
      if (cerrada) {
        await publicaciones.actualizar(
          aviso,
          { estado: 'Vendido', vendidoEn: new Date() },
          { transaction: t },
        );
        await evento('Acuerdo cerrado', 'Ambas partes confirmaron la entrega.');
      }
      return;
    }
    exigir(
      !a.confirmoComprador && !a.confirmoVendedor,
      'No puedes cambiar el encuentro después de confirmar la entrega.',
      409,
    );
    if (body.accion === 'aceptar') {
      exigir(
        a.estado === 'Propuesta' && a.propuestoPorId !== usuario.id,
        'Solo puedes aceptar la propuesta de la contraparte.',
        409,
      );
      exigir(a.fecha >= fechaLima(), 'La propuesta tiene una fecha pasada. Propón otra.', 409);
      await acuerdos.actualizar(
        a,
        {
          estado: 'Acordado',
          codigoEntrega: randomBytes(3).toString('hex').toUpperCase(),
        },
        { transaction: t },
      );
      await evento('Encuentro acordado', `${a.lugar} · ${a.fecha} · ${a.hora}`);
      return;
    }
    const lugar = await validarOpcion('puntos', body.lugar, t),
      hora = await validarOpcion('horarios', body.hora, t);
    exigir(
      typeof body.fecha === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(body.fecha) &&
        !Number.isNaN(Date.parse(body.fecha)) &&
        new Date(body.fecha).toISOString().slice(0, 10) === body.fecha &&
        body.fecha >= fechaLima(),
      'Elige una fecha válida desde hoy.',
      400,
      'fecha',
    );
    const mensaje = body.mensaje ? texto(body.mensaje, 'mensaje', 1, 500) : '';
    await acuerdos.actualizar(
      a,
      {
        lugar,
        fecha: body.fecha,
        hora,
        mensajePropuesta: mensaje,
        propuestoPorId: usuario.id,
        estado: 'Propuesta',
        codigoEntrega: null,
      },
      { transaction: t },
    );
    await evento(
      'Propuesta de encuentro',
      `${lugar} · ${body.fecha} · ${hora}${mensaje ? ` · ${mensaje}` : ''}`,
    );
  });
  return detalle(id, usuario);
}
