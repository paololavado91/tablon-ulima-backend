'use strict';
module.exports = {
  async up(q, S) {
    const id = { type: S.INTEGER, autoIncrement: true, primaryKey: true };
    const timestamps = {
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    };
    const ref = (model) => ({
      type: S.INTEGER,
      allowNull: false,
      references: { model, key: 'id' },
      onDelete: 'RESTRICT',
    });
    await q.createTable('qualities', {
      id,
      clave: { type: S.STRING(40), allowNull: false, unique: true },
      nombre: { type: S.STRING(100), allowNull: false },
      ...timestamps,
    });
    await q.createTable('ratings', {
      id,
      agreementId: ref('agreements'),
      autorId: ref('users'),
      receptorId: ref('users'),
      puntaje: { type: S.INTEGER, allowNull: false },
      comentario: S.STRING(300),
      ...timestamps,
    });
    await q.addIndex('ratings', ['agreementId', 'autorId'], { unique: true });
    await q.addIndex('ratings', ['receptorId', 'createdAt']);
    await q.sequelize.query(
      'ALTER TABLE ratings ADD CONSTRAINT ratings_puntaje_valido CHECK (puntaje BETWEEN 1 AND 5), ADD CONSTRAINT ratings_partes_distintas CHECK ("autorId" <> "receptorId")',
    );
    await q.createTable('ratingQualities', {
      id,
      ratingId: { ...ref('ratings'), onDelete: 'CASCADE' },
      qualityId: ref('qualities'),
      ...timestamps,
    });
    await q.addIndex('ratingQualities', ['ratingId', 'qualityId'], { unique: true });
  },
  async down(q) {
    for (const t of ['ratingQualities', 'ratings', 'qualities']) await q.dropTable(t);
  },
};
