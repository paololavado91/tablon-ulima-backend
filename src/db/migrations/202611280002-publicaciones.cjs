'use strict';
module.exports = {
  async up(q, S) {
    const id = { type: S.INTEGER, autoIncrement: true, primaryKey: true };
    const timestamps = {
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    };
    const ref = (model, nullable = false) => ({
      type: S.INTEGER,
      allowNull: nullable,
      references: { model, key: 'id' },
      onDelete: 'RESTRICT',
    });
    for (const table of ['categories', 'courses'])
      await q.createTable(table, {
        id,
        nombre: { type: S.STRING(100), allowNull: false, unique: true },
        ...timestamps,
      });
    await q.createTable('listings', {
      id,
      userId: ref('users'),
      titulo: { type: S.STRING(150), allowNull: false },
      descripcion: { type: S.TEXT, allowNull: false },
      categoryId: ref('categories'),
      courseId: ref('courses', true),
      estadoProducto: { type: S.STRING(40), allowNull: false },
      estado: { type: S.STRING(20), allowNull: false, defaultValue: 'Borrador' },
      precio: { type: S.DECIMAL(10, 2), allowNull: false },
      aceptaOfertas: { type: S.BOOLEAN, allowNull: false, defaultValue: true },
      montoMinimo: S.DECIMAL(10, 2),
      publicadoEn: S.DATE,
      deletedAt: S.DATE,
      ...timestamps,
    });
    await q.createTable('photos', {
      id,
      listingId: { ...ref('listings'), onDelete: 'CASCADE' },
      contenido: { type: S.BLOB, allowNull: false },
      mime: { type: S.STRING(30), allowNull: false },
      nombre: { type: S.STRING(150), allowNull: false },
      orden: { type: S.INTEGER, allowNull: false },
      esPrincipal: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      ...timestamps,
    });
    await q.addIndex('listings', ['estado', 'publicadoEn']);
    await q.addIndex('listings', ['userId']);
    await q.sequelize.query(
      "ALTER TABLE listings ADD CONSTRAINT listings_precio_positivo CHECK (precio > 0), ADD CONSTRAINT listings_minimo_valido CHECK (\"montoMinimo\" IS NULL OR (\"montoMinimo\" > 0 AND \"montoMinimo\" <= precio)), ADD CONSTRAINT listings_estado_valido CHECK (estado IN ('Borrador','Publicado','Pausado','Reservado','Vendido'))",
    );
  },
  async down(q) {
    for (const t of ['photos', 'listings', 'courses', 'categories']) await q.dropTable(t);
  },
};
