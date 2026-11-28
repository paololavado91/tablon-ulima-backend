import { Op, fn, col, literal } from 'sequelize';
import RepositoryBase from './RepositoryBase.js';
import {
  Report,
  ModerationAction,
  User,
  Listing,
  Category,
  Offer,
  Agreement,
  Rating,
} from '../db/models/index.js';
import { atributosPublicos, fotosSinContenido } from './PublicacionesRepository.js';
import { Photo } from '../db/models/index.js';

export const reportes = new RepositoryBase(Report);
export const acciones = new RepositoryBase(ModerationAction);
export const atributosUsuario = [
  ...atributosPublicos,
  'correo',
  'rol',
  'bloqueado',
  'updatedAt',
];
const usuario = (as) => ({ model: User, as, attributes: atributosUsuario });
const aviso = {
  model: Listing,
  paranoid: false,
  include: [Category, { model: Photo, attributes: fotosSinContenido }, usuario('vendedor')],
};
const includes = [usuario('reportante'), usuario('denunciado'), aviso];
export function buscarReporte(id) {
  return Report.findByPk(id, {
    include: [...includes, { model: ModerationAction, include: [usuario('actor')] }],
    order: [[ModerationAction, 'id', 'ASC']],
  });
}
export function listarReportes(filtro) {
  const where = {};
  if (filtro.estado) where.estado = filtro.estado;
  if (filtro.tipo)
    where[filtro.tipo === 'aviso' ? 'listingId' : 'usuarioId'] = {
      [Op.ne]: null,
    };
  if (filtro.q)
    where[Op.or] = [
      { motivo: { [Op.iLike]: `%${filtro.q}%` } },
      { descripcion: { [Op.iLike]: `%${filtro.q}%` } },
      { '$reportante.correo$': { [Op.iLike]: `%${filtro.q}%` } },
      { '$denunciado.correo$': { [Op.iLike]: `%${filtro.q}%` } },
      { '$listing.titulo$': { [Op.iLike]: `%${filtro.q}%` } },
      ...(Number.isSafeInteger(Number(filtro.q)) ? [{ id: Number(filtro.q) }] : []),
    ];
  return Report.findAndCountAll({
    where,
    include: includes
      .filter((i) => i !== aviso)
      .concat({ ...aviso, include: [Category, usuario('vendedor')] }),
    limit: filtro.limite,
    offset: filtro.offset,
    subQuery: false,
    distinct: true,
    order: [
      ['createdAt', 'ASC'],
      ['id', 'ASC'],
    ],
  });
}
export function listarUsuarios(filtro) {
  const where = {};
  if (filtro.q)
    where[Op.or] = ['nombres', 'apellidos', 'correo'].map((k) => ({
      [k]: { [Op.iLike]: `%${filtro.q}%` },
    }));
  if (filtro.estado) where.bloqueado = filtro.estado === 'bloqueados';
  if (filtro.carrera) where.carrera = filtro.carrera;
  if (filtro.rol) where.rol = filtro.rol;
  return User.findAndCountAll({
    where,
    attributes: atributosUsuario,
    limit: filtro.limite,
    offset: filtro.offset,
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
  });
}
export async function actividadUsuario(id) {
  const [publicaciones, ofertas, acuerdos, calificaciones, historial, reportesRecibidos] =
    await Promise.all([
      Listing.findAll({
        where: { userId: id },
        paranoid: false,
        limit: 10,
        order: [['updatedAt', 'DESC']],
        attributes: ['id', 'titulo', 'estado', 'retiradoEn', 'updatedAt'],
      }),
      Offer.findAll({
        where: { [Op.or]: [{ compradorId: id }, { vendedorId: id }] },
        attributes: ['id', 'estado', 'monto', 'updatedAt'],
        limit: 10,
        order: [['updatedAt', 'DESC']],
      }),
      Agreement.findAll({
        where: { [Op.or]: [{ compradorId: id }, { vendedorId: id }] },
        attributes: ['id', 'codigo', 'estado', 'updatedAt'],
        limit: 10,
        order: [['updatedAt', 'DESC']],
      }),
      Rating.count({ where: { receptorId: id } }),
      ModerationAction.findAll({
        where: { usuarioId: id },
        include: [usuario('actor')],
        order: [['id', 'DESC']],
        limit: 20,
      }),
      Report.count({
        where: {
          [Op.or]: [
            { usuarioId: id },
            {
              listingId: {
                [Op.in]: literal(`(SELECT id FROM listings WHERE "userId" = ${id})`),
              },
            },
          ],
        },
      }),
    ]);
  return {
    publicaciones,
    ofertas,
    acuerdos,
    calificaciones,
    historial,
    reportesRecibidos,
  };
}
export function avisosAfectados(usuarioId, transaction) {
  return Listing.findAll({
    where: {
      [Op.or]: [
        { userId: usuarioId },
        {
          id: {
            [Op.in]: literal(
              `(SELECT "listingId" FROM offers WHERE "compradorId" = ${usuarioId} AND estado IN ('Enviada','Contraofertada'))`,
            ),
          },
        },
        {
          id: {
            [Op.in]: literal(
              `(SELECT "listingId" FROM agreements WHERE ("compradorId" = ${usuarioId} OR "vendedorId" = ${usuarioId}) AND estado NOT IN ('Entregado','Cancelado'))`,
            ),
          },
        },
      ],
    },
    order: [['id', 'ASC']],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
}
const rango = (filtro, campo) =>
  filtro.desde || filtro.hasta
    ? {
        [campo]: {
          ...(filtro.desde && { [Op.gte]: filtro.desde }),
          ...(filtro.hasta && { [Op.lt]: filtro.hasta }),
        },
      }
    : {};
export async function metricas(filtro) {
  const agrupar = (modelo, campo, where, extra = {}) =>
    modelo.findAll({
      attributes: [campo, [fn('COUNT', col('id')), 'cantidad']],
      where,
      group: [campo],
      raw: true,
      ...extra,
    });
  const [categorias, publicados, vendidos, ofertas, tiempos] = await Promise.all([
    Category.findAll({
      attributes: ['id', 'nombre'],
      order: [['id', 'ASC']],
    }),
    agrupar(
      Listing,
      'categoryId',
      { publicadoEn: { [Op.ne]: null }, ...rango(filtro, 'publicadoEn') },
      { paranoid: false },
    ),
    agrupar(
      Listing,
      'categoryId',
      { vendidoEn: { [Op.ne]: null }, ...rango(filtro, 'vendidoEn') },
      { paranoid: false },
    ),
    Offer.findAll({
      attributes: [
        [
          literal(
            `CASE WHEN estado IN ('Enviada','Contraofertada') AND "venceEn" <= CURRENT_TIMESTAMP THEN 'Vencida' ELSE estado END`,
          ),
          'estado',
        ],
        [fn('COUNT', col('id')), 'cantidad'],
      ],
      where: rango(filtro, 'createdAt'),
      group: [literal('1')],
      raw: true,
    }),
    Listing.findAll({
      attributes: [
        [literal('AVG(EXTRACT(EPOCH FROM ("vendidoEn" - "publicadoEn")) / 86400.0)'), 'dias'],
      ],
      where: {
        publicadoEn: { [Op.ne]: null },
        vendidoEn: { [Op.ne]: null },
        ...rango(filtro, 'vendidoEn'),
      },
      paranoid: false,
      raw: true,
    }),
  ]);
  return {
    categorias,
    publicados,
    vendidos,
    ofertas,
    promedioDias: tiempos[0].dias == null ? null : Number(tiempos[0].dias),
  };
}
