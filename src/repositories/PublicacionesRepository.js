import { Op } from 'sequelize';
import RepositoryBase from './RepositoryBase.js';
import { Listing, Photo, Category, Course, User, Favorite, Offer } from '../db/models/index.js';
export const publicaciones = new RepositoryBase(Listing);
export const fotos = new RepositoryBase(Photo);
export const favoritos = new RepositoryBase(Favorite);
export const atributosPublicos = [
  'id',
  'nombres',
  'apellidos',
  'carrera',
  'ciclo',
  'createdAt',
];
export const fotosSinContenido = [
  'id',
  'listingId',
  'mime',
  'nombre',
  'orden',
  'esPrincipal',
  'updatedAt',
];
export const detalleAviso = [
  { model: Photo, attributes: fotosSinContenido },
  Category,
  Course,
  { model: User, as: 'vendedor', attributes: atributosPublicos },
];
export async function listarAvisos({
  pagina,
  limite,
  offset,
  q,
  categoryId,
  courseId,
  min,
  max,
  condicion,
  orden,
  userId,
  propio,
  estado,
  favoritosDe,
}) {
  const where = propio
    ? { userId, ...(estado && { estado }) }
    : { estado: 'Publicado', retiradoEn: null, ...(userId && { userId }) };
  if (q)
    where[Op.or] = [
      { titulo: { [Op.iLike]: `%${q}%` } },
      { descripcion: { [Op.iLike]: `%${q}%` } },
    ];
  if (categoryId) where.categoryId = categoryId;
  if (courseId) where.courseId = courseId;
  if (condicion) where.estadoProducto = condicion;
  if (min !== undefined || max !== undefined)
    where.precio = {
      ...(min !== undefined && { [Op.gte]: min }),
      ...(max !== undefined && { [Op.lte]: max }),
    };
  if (favoritosDe) {
    const guardados = await Favorite.findAll({
      where: { userId: favoritosDe },
      attributes: ['listingId'],
    });
    where.id = guardados.map((f) => f.listingId);
    delete where.estado;
  }
  const sort =
    orden === 'precio-asc'
      ? [
          ['precio', 'ASC'],
          ['id', 'DESC'],
        ]
      : orden === 'precio-desc'
        ? [
            ['precio', 'DESC'],
            ['id', 'DESC'],
          ]
        : [
            ['publicadoEn', 'DESC NULLS LAST'],
            ['id', 'DESC'],
          ];
  const { rows, count } = await Listing.findAndCountAll({
    where,
    include: detalleAviso.map((i) =>
      i.as === 'vendedor' && !propio
        ? { ...i, where: { bloqueado: false }, required: true }
        : i,
    ),
    distinct: true,
    limit: limite,
    offset,
    order: sort,
  });
  return { rows, count, pagina };
}
export function buscarAviso(id, opciones = {}) {
  return Listing.findByPk(id, { include: detalleAviso, ...opciones });
}
export function ofertasDelAviso(listingId, transaction) {
  return Offer.findAll({ where: { listingId }, transaction });
}
export function buscarFavorito(userId, listingId, transaction) {
  return Favorite.findOne({ where: { userId, listingId }, transaction });
}
export function conteoAvisos(where) {
  return Listing.count({ where });
}
export async function estadisticasInicio() {
  const [activos, valores] = await Promise.all([
    Listing.count({
      where: { estado: 'Publicado', retiradoEn: null },
      include: [
        {
          model: User,
          as: 'vendedor',
          where: { bloqueado: false },
          attributes: [],
        },
      ],
    }),
    Listing.findAll({
      where: { estado: 'Publicado', retiradoEn: null },
      include: [
        {
          model: User,
          as: 'vendedor',
          where: { bloqueado: false },
          attributes: [],
        },
      ],
      attributes: ['precio'],
      order: [['precio', 'ASC']],
    }),
  ]);
  const mitad = Math.floor(valores.length / 2);
  const mediana = !valores.length
    ? null
    : valores.length % 2
      ? Number(valores[mitad].precio)
      : (Number(valores[mitad - 1].precio) + Number(valores[mitad].precio)) / 2;
  return { avisosActivos: activos, precioMediano: mediana };
}
