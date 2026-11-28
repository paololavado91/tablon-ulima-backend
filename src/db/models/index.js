import { DataTypes } from 'sequelize';
import database from '../database.js';

const id = { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true };
const required = (type) => ({ type, allowNull: false });
const ref = (model) => ({
  type: DataTypes.INTEGER,
  allowNull: false,
  references: { model, key: 'id' },
});
const model = (name, attributes, options = {}) =>
  database.define(name, { id, ...attributes }, options);

export const User = model('user', {
  nombres: required(DataTypes.STRING(100)),
  apellidos: required(DataTypes.STRING(100)),
  correo: { ...required(DataTypes.STRING(160)), unique: true },
  contrasena: required(DataTypes.STRING(255)),
  carrera: required(DataTypes.STRING(100)),
  ciclo: required(DataTypes.STRING(30)),
  telefono: DataTypes.STRING(9),
  puntoEncuentro: DataTypes.STRING(100),
  rol: { ...required(DataTypes.STRING(20)), defaultValue: 'usuario' },
  bloqueado: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
  intentosFallidos: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    allowNull: false,
  },
  bloqueadoHasta: DataTypes.DATE,
  versionSesion: { type: DataTypes.INTEGER, defaultValue: 0, allowNull: false },
});
export const Recovery = model('recovery', {
  usuarioId: ref('users'),
  tokenHash: required(DataTypes.STRING(64)),
  venceEn: required(DataTypes.DATE),
  usadoEn: DataTypes.DATE,
});
export const Category = model('category', {
  nombre: { ...required(DataTypes.STRING(100)), unique: true },
});
export const Course = model('course', {
  nombre: { ...required(DataTypes.STRING(100)), unique: true },
});
export const CatalogOption = model(
  'catalogOption',
  {
    tipo: required(DataTypes.STRING(40)),
    valor: required(DataTypes.STRING(120)),
  },
  { indexes: [{ unique: true, fields: ['tipo', 'valor'] }] },
);
export const Listing = model(
  'listing',
  {
    userId: ref('users'),
    titulo: required(DataTypes.STRING(150)),
    descripcion: required(DataTypes.TEXT),
    categoryId: ref('categories'),
    courseId: {
      type: DataTypes.INTEGER,
      references: { model: 'courses', key: 'id' },
    },
    estadoProducto: required(DataTypes.STRING(40)),
    estado: { ...required(DataTypes.STRING(20)), defaultValue: 'Borrador' },
    precio: required(DataTypes.DECIMAL(10, 2)),
    aceptaOfertas: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    montoMinimo: DataTypes.DECIMAL(10, 2),
    publicadoEn: DataTypes.DATE,
    vendidoEn: DataTypes.DATE,
    retiradoEn: DataTypes.DATE,
    motivoRetiro: DataTypes.STRING(500),
  },
  { paranoid: true },
);
export const Photo = model('photo', {
  listingId: ref('listings'),
  contenido: required(DataTypes.BLOB),
  mime: required(DataTypes.STRING(30)),
  nombre: required(DataTypes.STRING(150)),
  orden: required(DataTypes.INTEGER),
  esPrincipal: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false,
  },
});
export const Favorite = model(
  'favorite',
  { userId: ref('users'), listingId: ref('listings') },
  { indexes: [{ unique: true, fields: ['userId', 'listingId'] }] },
);
export const Offer = model('offer', {
  listingId: ref('listings'),
  compradorId: ref('users'),
  vendedorId: ref('users'),
  monto: required(DataTypes.DECIMAL(10, 2)),
  estado: { ...required(DataTypes.STRING(30)), defaultValue: 'Enviada' },
  turno: { ...required(DataTypes.STRING(20)), defaultValue: 'vendedor' },
  respondida: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false,
  },
  venceEn: required(DataTypes.DATE),
});
export const OfferEvent = model('offerEvent', {
  offerId: ref('offers'),
  actorId: {
    type: DataTypes.INTEGER,
    references: { model: 'users', key: 'id' },
  },
  tipo: required(DataTypes.STRING(40)),
  monto: DataTypes.DECIMAL(10, 2),
  mensaje: DataTypes.STRING(500),
});
export const Agreement = model('agreement', {
  offerId: { ...ref('offers'), unique: true },
  listingId: ref('listings'),
  compradorId: ref('users'),
  vendedorId: ref('users'),
  monto: required(DataTypes.DECIMAL(10, 2)),
  codigo: { ...required(DataTypes.STRING(24)), unique: true },
  estado: { ...required(DataTypes.STRING(30)), defaultValue: 'Pendiente' },
  lugar: DataTypes.STRING(100),
  fecha: DataTypes.DATEONLY,
  hora: DataTypes.STRING(30),
  mensajePropuesta: DataTypes.STRING(500),
  propuestoPorId: {
    type: DataTypes.INTEGER,
    references: { model: 'users', key: 'id' },
  },
  codigoEntrega: DataTypes.STRING(20),
  confirmoComprador: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false,
  },
  confirmoVendedor: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false,
  },
  fechaEntrega: DataTypes.DATE,
  motivoCancelacion: DataTypes.STRING(100),
  comentarioCancelacion: DataTypes.STRING(500),
});
export const AgreementEvent = model('agreementEvent', {
  agreementId: ref('agreements'),
  actorId: ref('users'),
  tipo: required(DataTypes.STRING(50)),
  descripcion: required(DataTypes.STRING(800)),
});
export const Quality = model('quality', {
  clave: { ...required(DataTypes.STRING(40)), unique: true },
  nombre: required(DataTypes.STRING(100)),
});
export const Rating = model(
  'rating',
  {
    agreementId: ref('agreements'),
    autorId: ref('users'),
    receptorId: ref('users'),
    puntaje: { ...required(DataTypes.INTEGER), validate: { min: 1, max: 5 } },
    comentario: DataTypes.STRING(300),
  },
  { indexes: [{ unique: true, fields: ['agreementId', 'autorId'] }] },
);
export const RatingQuality = model(
  'ratingQuality',
  { ratingId: ref('ratings'), qualityId: ref('qualities') },
  { indexes: [{ unique: true, fields: ['ratingId', 'qualityId'] }] },
);
const optionalRef = (table) => ({ ...ref(table), allowNull: true });
export const Report = model('report', {
  reportanteId: ref('users'),
  listingId: optionalRef('listings'),
  usuarioId: optionalRef('users'),
  motivo: required(DataTypes.STRING(100)),
  descripcion: required(DataTypes.STRING(1500)),
  estado: { ...required(DataTypes.STRING(20)), defaultValue: 'Recibido' },
});
export const ModerationAction = model('moderationAction', {
  actorId: ref('users'),
  reportId: optionalRef('reports'),
  listingId: optionalRef('listings'),
  usuarioId: optionalRef('users'),
  accion: required(DataTypes.STRING(30)),
  motivo: required(DataTypes.STRING(500)),
});

User.hasMany(Listing, { foreignKey: 'userId' });
Listing.belongsTo(User, { as: 'vendedor', foreignKey: 'userId' });
Listing.belongsTo(Category);
Listing.belongsTo(Course);
Listing.hasMany(Photo);
Photo.belongsTo(Listing);
Favorite.belongsTo(Listing);
Favorite.belongsTo(User);
Offer.belongsTo(Listing);
Offer.belongsTo(User, { as: 'comprador', foreignKey: 'compradorId' });
Offer.belongsTo(User, { as: 'vendedor', foreignKey: 'vendedorId' });
Offer.hasMany(OfferEvent);
OfferEvent.belongsTo(User, { as: 'actor', foreignKey: 'actorId' });
Agreement.belongsTo(Offer);
Agreement.belongsTo(Listing);
Agreement.belongsTo(User, { as: 'comprador', foreignKey: 'compradorId' });
Agreement.belongsTo(User, { as: 'vendedor', foreignKey: 'vendedorId' });
Agreement.hasMany(AgreementEvent);
AgreementEvent.belongsTo(User, { as: 'actor', foreignKey: 'actorId' });
Rating.belongsTo(Agreement);
Rating.belongsTo(User, { as: 'autor', foreignKey: 'autorId' });
Rating.belongsTo(User, { as: 'receptor', foreignKey: 'receptorId' });
Rating.belongsToMany(Quality, { through: RatingQuality });
Quality.belongsToMany(Rating, { through: RatingQuality });
User.hasMany(Recovery, { foreignKey: 'usuarioId' });
Report.belongsTo(User, { as: 'reportante', foreignKey: 'reportanteId' });
Report.belongsTo(User, { as: 'denunciado', foreignKey: 'usuarioId' });
Report.belongsTo(Listing);
Report.hasMany(ModerationAction);
ModerationAction.belongsTo(User, { as: 'actor', foreignKey: 'actorId' });
export { database };
