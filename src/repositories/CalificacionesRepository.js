import RepositoryBase from './RepositoryBase.js';
import {
  Rating,
  Quality,
  RatingQuality,
  User,
  Agreement,
  Listing,
  Photo,
} from '../db/models/index.js';
import { atributosPublicos, fotosSinContenido } from './PublicacionesRepository.js';
export const calificaciones = new RepositoryBase(Rating);
export const calificacionCualidades = new RepositoryBase(RatingQuality);
export const detalleCalificacion = [
  { model: User, as: 'autor', attributes: atributosPublicos },
  { model: User, as: 'receptor', attributes: atributosPublicos },
  { model: Quality, through: { attributes: [] } },
  {
    model: Agreement,
    where: { estado: 'Entregado', confirmoComprador: true, confirmoVendedor: true },
    include: [
      {
        model: Listing,
        paranoid: false,
        include: [{ model: Photo, attributes: fotosSinContenido }],
      },
    ],
  },
];
export function buscarCalificacion(id, transaction) {
  return Rating.findByPk(id, { include: detalleCalificacion, transaction });
}
export async function guardarCualidades(registro, ids, transaction) {
  await registro.setQualities(ids, { transaction });
}
export function listarCalificaciones(where, filtro) {
  return Rating.findAndCountAll({
    where,
    include: detalleCalificacion,
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    distinct: true,
    limit: filtro.limite,
    offset: filtro.offset,
  });
}
export function puntajesRecibidos(receptorId) {
  return Rating.findAll({
    where: { receptorId },
    attributes: ['puntaje'],
    include: [
      {
        model: Agreement,
        attributes: [],
        where: { estado: 'Entregado', confirmoComprador: true, confirmoVendedor: true },
      },
    ],
  });
}
