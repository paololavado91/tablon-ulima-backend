import { Op } from 'sequelize';
import RepositoryBase from './RepositoryBase.js';
import {
  Agreement,
  AgreementEvent,
  Listing,
  User,
  Photo,
  Category,
  Rating,
} from '../db/models/index.js';
import { atributosPublicos, fotosSinContenido } from './PublicacionesRepository.js';
export const acuerdos = new RepositoryBase(Agreement);
export const eventosAcuerdo = new RepositoryBase(AgreementEvent);
export const participante = (id) => ({ [Op.or]: [{ compradorId: id }, { vendedorId: id }] });
export const detalleAcuerdo = [
  {
    model: Listing,
    paranoid: false,
    include: [{ model: Photo, attributes: fotosSinContenido }, Category],
  },
  { model: User, as: 'comprador', attributes: [...atributosPublicos, 'telefono'] },
  { model: User, as: 'vendedor', attributes: [...atributosPublicos, 'telefono'] },
  { model: AgreementEvent, include: [{ model: User, as: 'actor', attributes: atributosPublicos }] },
];
export function buscarAcuerdo(id, opciones = {}) {
  return Agreement.findByPk(id, { include: detalleAcuerdo, ...opciones });
}
export function listarAcuerdos(usuarioId, estado) {
  return Agreement.findAll({
    where: { ...participante(usuarioId), ...(estado && { estado }) },
    include: detalleAcuerdo,
    order: [
      ['updatedAt', 'DESC'],
      [AgreementEvent, 'createdAt', 'ASC'],
      [AgreementEvent, 'id', 'ASC'],
    ],
  });
}
export async function resumenAcuerdos(usuarioId) {
  const rows = await Agreement.findAll({ where: participante(usuarioId), attributes: ['estado'] });
  return {
    entregados: rows.filter((a) => a.estado === 'Entregado').length,
    total: rows.length,
    noCancelados: rows.filter((a) => a.estado !== 'Cancelado').length,
  };
}
export async function acuerdosCalificables(usuarioId) {
  const rows = await listarAcuerdos(usuarioId, 'Entregado');
  const emitidas = await Rating.findAll({ where: { autorId: usuarioId } });
  return rows.map((a) => ({
    acuerdo: a,
    calificacion: emitidas.find((c) => c.agreementId === a.id) || null,
  }));
}
