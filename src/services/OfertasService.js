import { randomBytes } from 'node:crypto';
import {
  ofertas,
  eventosOferta,
  activas,
  vencerOfertas,
  buscarOferta,
  listarOfertas,
  ofertaActiva,
  rechazarOtras,
} from '../repositories/OfertasRepository.js';
import { publicaciones } from '../repositories/PublicacionesRepository.js';
import { acuerdos, eventosAcuerdo } from '../repositories/AcuerdosRepository.js';
import { transaccion } from '../repositories/RepositoryBase.js';
import { exigir, entero, dinero, texto, dias } from '../utils/validacion.js';
import {
  presentarAviso,
  disponible,
  participantesDisponibles,
} from './PublicacionesService.js';

export const esParte = (row, id) => row.compradorId === id || row.vendedorId === id;
export const rolParte = (row, id) => (row.compradorId === id ? 'comprador' : 'vendedor');
export function presentarOferta(row, usuario) {
  const data = row.toJSON();
  return {
    ...data,
    monto: Number(data.monto),
    listing: presentarAviso(data.listing),
    soyComprador: row.compradorId === usuario.id,
    puedoResponder:
      activas.includes(row.estado) &&
      row.turno === rolParte(row, usuario.id) &&
      new Date(row.venceEn) > new Date(),
    puedoRetirar: row.compradorId === usuario.id && row.estado === 'Enviada' && !row.respondida,
    offerEvents: (data.offerEvents || []).sort((a, b) => a.id - b.id),
  };
}
function validarMonto(aviso, valor) {
  const monto = dinero(valor, 'monto');
  const precio = Number(aviso.precio);
  exigir(monto <= precio, 'La oferta no puede superar el precio pedido.', 400, 'monto');
  exigir(
    aviso.aceptaOfertas || monto === precio,
    'El vendedor no acepta montos inferiores al precio pedido.',
    400,
    'monto',
  );
  exigir(
    aviso.montoMinimo == null || monto >= Number(aviso.montoMinimo),
    'El monto está por debajo del mínimo aceptado.',
    400,
    'monto',
  );
  return monto;
}
const mensaje = (valor) =>
  valor == null || valor === '' ? '' : texto(valor, 'mensaje', 1, 500);
export async function listar(usuario, query) {
  exigir(
    !query.tipo || ['recibidas', 'enviadas'].includes(query.tipo),
    'Tipo de bandeja no válido.',
  );
  exigir(
    !query.estado ||
      [...activas, 'Aceptada', 'Rechazada', 'Retirada', 'Vencida'].includes(query.estado),
    'Estado no válido.',
  );
  await transaccion((t) => vencerOfertas(t));
  const rows = await listarOfertas(usuario.id, query.tipo || 'recibidas', query.estado);
  const items = rows.map((o) => presentarOferta(o, usuario));
  if (query.orden === 'monto') items.sort((a, b) => b.monto - a.monto || b.id - a.id);
  return items;
}
export async function detalle(id, usuario) {
  await transaccion((t) => vencerOfertas(t));
  const row = await buscarOferta(entero(id));
  exigir(row, 'Oferta no encontrada.', 404);
  exigir(esParte(row, usuario.id), 'No participas en esta oferta.', 403);
  return presentarOferta(row, usuario);
}
export async function crear(listingId, body, usuario) {
  await transaccion((t) => vencerOfertas(t));
  const nueva = await transaccion(async (t) => {
    const referencia = await publicaciones.buscarPorId(entero(listingId), {
      transaction: t,
    });
    exigir(referencia, 'Aviso no encontrado.', 404);
    await participantesDisponibles([referencia.userId, usuario.id], t);
    const aviso = await publicaciones.buscarPorId(entero(listingId), {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(aviso, 'Aviso no encontrado.', 404);
    await disponible(aviso, usuario, t);
    exigir(aviso.estado === 'Publicado', 'El aviso ya no está disponible.', 409);
    exigir(aviso.userId !== usuario.id, 'No puedes ofertar sobre tu propio aviso.', 403);
    exigir(
      !(await ofertaActiva(aviso.id, usuario.id, t)),
      'Ya tienes una oferta activa para este aviso.',
      409,
    );
    const monto = validarMonto(aviso, body.monto);
    const row = await ofertas.crear(
      {
        listingId: aviso.id,
        compradorId: usuario.id,
        vendedorId: aviso.userId,
        monto,
        venceEn: new Date(Date.now() + dias(7)),
      },
      { transaction: t },
    );
    await eventosOferta.crear(
      {
        offerId: row.id,
        actorId: usuario.id,
        tipo: 'Enviada',
        monto,
        mensaje: mensaje(body.mensaje),
      },
      { transaction: t },
    );
    return row;
  });
  return detalle(nueva.id, usuario);
}
export async function responder(id, body, usuario) {
  exigir(
    ['aceptar', 'rechazar', 'contraofertar', 'retirar'].includes(body.accion),
    'Acción no válida.',
  );
  await transaccion((t) => vencerOfertas(t));
  const referencia = await ofertas.buscarPorId(entero(id));
  exigir(referencia, 'Oferta no encontrada.', 404);
  exigir(esParte(referencia, usuario.id), 'No participas en esta oferta.', 403);
  const resultado = await transaccion(async (t) => {
    await participantesDisponibles([referencia.compradorId, referencia.vendedorId], t);
    // El bloqueo del aviso impide que dos compradores lo reserven a la vez.
    const aviso = await publicaciones.buscarPorId(referencia.listingId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    const row = await ofertas.buscarPorId(referencia.id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(aviso && aviso.estado === 'Publicado', 'Este aviso ya no está disponible.', 409);
    await disponible(aviso, usuario, t);
    exigir(
      activas.includes(row.estado) && row.venceEn > new Date(),
      'La oferta ya fue respondida o venció.',
      409,
    );
    const rol = rolParte(row, usuario.id);
    if (body.accion === 'retirar') {
      exigir(
        rol === 'comprador' && !row.respondida && row.estado === 'Enviada',
        'Solo puedes retirar una oferta sin respuesta.',
        409,
      );
      await ofertas.actualizar(row, { estado: 'Retirada' }, { transaction: t });
      await eventosOferta.crear(
        {
          offerId: row.id,
          actorId: usuario.id,
          tipo: 'Retirada',
          monto: row.monto,
        },
        { transaction: t },
      );
      return {};
    }
    exigir(row.turno === rol, 'Debes esperar la respuesta de la contraparte.', 409);
    if (body.accion === 'contraofertar') {
      const monto = validarMonto(aviso, body.monto);
      exigir(monto !== Number(row.monto), 'Propón un monto distinto.', 400, 'monto');
      await ofertas.actualizar(
        row,
        {
          monto,
          estado: 'Contraofertada',
          respondida: true,
          turno: rol === 'comprador' ? 'vendedor' : 'comprador',
          venceEn: new Date(Date.now() + dias(7)),
        },
        { transaction: t },
      );
      await eventosOferta.crear(
        {
          offerId: row.id,
          actorId: usuario.id,
          tipo: 'Contraofertada',
          monto,
          mensaje: mensaje(body.mensaje),
        },
        { transaction: t },
      );
      return {};
    }
    const aceptada = body.accion === 'aceptar';
    await ofertas.actualizar(
      row,
      { estado: aceptada ? 'Aceptada' : 'Rechazada', respondida: true },
      { transaction: t },
    );
    await eventosOferta.crear(
      {
        offerId: row.id,
        actorId: usuario.id,
        tipo: aceptada ? 'Aceptada' : 'Rechazada',
        monto: row.monto,
        mensaje: mensaje(body.mensaje),
      },
      { transaction: t },
    );
    if (!aceptada) return {};
    await rechazarOtras(aviso.id, row.id, usuario.id, t);
    await publicaciones.actualizar(aviso, { estado: 'Reservado' }, { transaction: t });
    const acuerdo = await acuerdos.crear(
      {
        offerId: row.id,
        listingId: aviso.id,
        compradorId: row.compradorId,
        vendedorId: row.vendedorId,
        monto: row.monto,
        codigo: `A-${randomBytes(6).toString('hex').toUpperCase()}`,
      },
      { transaction: t },
    );
    await eventosAcuerdo.crear(
      {
        agreementId: acuerdo.id,
        actorId: usuario.id,
        tipo: 'Oferta aceptada',
        descripcion: `Se aceptó la oferta por S/ ${row.monto}.`,
      },
      { transaction: t },
    );
    return { acuerdoId: acuerdo.id };
  });
  return { ...(await detalle(id, usuario)), ...resultado };
}
