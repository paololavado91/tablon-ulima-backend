import { Op } from 'sequelize';
import RepositoryBase from './RepositoryBase.js';
import { Offer, OfferEvent, Listing, User, Photo, Category } from '../db/models/index.js';
import { atributosPublicos, fotosSinContenido } from './PublicacionesRepository.js';
export const ofertas = new RepositoryBase(Offer);
export const eventosOferta = new RepositoryBase(OfferEvent);
export const activas = ['Enviada', 'Contraofertada'];
export const detalleOferta = [
  {
    model: Listing,
    paranoid: false,
    include: [{ model: Photo, attributes: fotosSinContenido }, Category],
  },
  { model: User, as: 'comprador', attributes: atributosPublicos },
  { model: User, as: 'vendedor', attributes: atributosPublicos },
  { model: OfferEvent, include: [{ model: User, as: 'actor', attributes: atributosPublicos }] },
];
export async function vencerOfertas(transaction) {
  const [cantidad, rows] = await Offer.update(
    { estado: 'Vencida' },
    { where: { estado: activas, venceEn: { [Op.lte]: new Date() } }, returning: true, transaction },
  );
  if (cantidad)
    await OfferEvent.bulkCreate(
      rows.map((o) => ({
        offerId: o.id,
        tipo: 'Vencida',
        mensaje: 'La propuesta venció sin respuesta.',
      })),
      { transaction },
    );
}
export function buscarOferta(id, opciones = {}) {
  return Offer.findByPk(id, { include: detalleOferta, ...opciones });
}
export function listarOfertas(usuarioId, tipo, estado) {
  return Offer.findAll({
    where: {
      [tipo === 'recibidas' ? 'vendedorId' : 'compradorId']: usuarioId,
      ...(estado && { estado }),
    },
    include: detalleOferta,
    order: [
      ['updatedAt', 'DESC'],
      [OfferEvent, 'createdAt', 'ASC'],
      [OfferEvent, 'id', 'ASC'],
    ],
  });
}
export function ofertaActiva(listingId, compradorId, transaction) {
  return Offer.findOne({ where: { listingId, compradorId, estado: activas }, transaction });
}
export async function rechazarOtras(listingId, elegida, actorId, transaction) {
  const [n, rows] = await Offer.update(
    { estado: 'Rechazada', respondida: true },
    {
      where: { listingId, id: { [Op.ne]: elegida }, estado: activas },
      returning: true,
      transaction,
    },
  );
  if (n)
    await OfferEvent.bulkCreate(
      rows.map((o) => ({
        offerId: o.id,
        actorId,
        tipo: 'Rechazada',
        mensaje: 'Se aceptó otra oferta de este aviso.',
      })),
      { transaction },
    );
}
export async function cerrarOfertas(listingId, actorId, transaction) {
  const [n, rows] = await Offer.update(
    { estado: 'Rechazada', respondida: true },
    { where: { listingId, estado: activas }, returning: true, transaction },
  );
  if (n)
    await OfferEvent.bulkCreate(
      rows.map((o) => ({
        offerId: o.id,
        actorId,
        tipo: 'Rechazada',
        mensaje: 'El vendedor retiró el aviso del catálogo.',
      })),
      { transaction },
    );
}
