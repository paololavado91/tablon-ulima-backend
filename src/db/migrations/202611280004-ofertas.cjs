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
    await q.createTable('offers', {
      id,
      listingId: ref('listings'),
      compradorId: ref('users'),
      vendedorId: ref('users'),
      monto: { type: S.DECIMAL(10, 2), allowNull: false },
      estado: { type: S.STRING(30), allowNull: false, defaultValue: 'Enviada' },
      turno: { type: S.STRING(20), allowNull: false, defaultValue: 'vendedor' },
      respondida: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      venceEn: { type: S.DATE, allowNull: false },
      ...timestamps,
    });
    await q.createTable('offerEvents', {
      id,
      offerId: ref('offers'),
      actorId: { ...ref('users'), allowNull: true },
      tipo: { type: S.STRING(40), allowNull: false },
      monto: S.DECIMAL(10, 2),
      mensaje: S.STRING(500),
      ...timestamps,
    });
    await q.sequelize.query(
      'CREATE UNIQUE INDEX offers_una_activa ON offers ("listingId", "compradorId") WHERE estado IN (\'Enviada\',\'Contraofertada\')',
    );
    await q.sequelize.query(
      "ALTER TABLE offers ADD CONSTRAINT offers_partes_distintas CHECK (\"compradorId\" <> \"vendedorId\"), ADD CONSTRAINT offers_monto_positivo CHECK (monto > 0), ADD CONSTRAINT offers_turno_valido CHECK (turno IN ('comprador','vendedor')), ADD CONSTRAINT offers_estado_valido CHECK (estado IN ('Enviada','Contraofertada','Aceptada','Rechazada','Retirada','Vencida'))",
    );
    await q.addIndex('offers', ['compradorId', 'estado']);
    await q.addIndex('offers', ['vendedorId', 'estado']);
  },
  async down(q) {
    await q.dropTable('offerEvents');
    await q.dropTable('offers');
  },
};
