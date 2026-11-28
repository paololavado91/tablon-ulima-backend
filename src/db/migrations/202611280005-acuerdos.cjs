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
    await q.createTable('agreements', {
      id,
      offerId: { ...ref('offers'), unique: true },
      listingId: ref('listings'),
      compradorId: ref('users'),
      vendedorId: ref('users'),
      monto: { type: S.DECIMAL(10, 2), allowNull: false },
      codigo: { type: S.STRING(24), allowNull: false, unique: true },
      estado: { type: S.STRING(30), allowNull: false, defaultValue: 'Pendiente' },
      lugar: S.STRING(100),
      fecha: S.DATEONLY,
      hora: S.STRING(30),
      mensajePropuesta: S.STRING(500),
      propuestoPorId: { ...ref('users'), allowNull: true },
      codigoEntrega: S.STRING(20),
      confirmoComprador: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      confirmoVendedor: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      fechaEntrega: S.DATE,
      motivoCancelacion: S.STRING(100),
      comentarioCancelacion: S.STRING(500),
      ...timestamps,
    });
    await q.createTable('agreementEvents', {
      id,
      agreementId: ref('agreements'),
      actorId: ref('users'),
      tipo: { type: S.STRING(50), allowNull: false },
      descripcion: { type: S.STRING(800), allowNull: false },
      ...timestamps,
    });
    await q.sequelize.query(
      "CREATE UNIQUE INDEX agreements_una_reserva ON agreements (\"listingId\") WHERE estado IN ('Pendiente','Propuesta','Acordado')",
    );
    await q.sequelize.query(
      "ALTER TABLE agreements ADD CONSTRAINT agreements_partes_distintas CHECK (\"compradorId\" <> \"vendedorId\"), ADD CONSTRAINT agreements_estado_valido CHECK (estado IN ('Pendiente','Propuesta','Acordado','Entregado','Cancelado')), ADD CONSTRAINT agreements_entrega_confirmada CHECK (estado <> 'Entregado' OR (\"confirmoComprador\" AND \"confirmoVendedor\" AND \"fechaEntrega\" IS NOT NULL))",
    );
  },
  async down(q) {
    await q.dropTable('agreementEvents');
    await q.dropTable('agreements');
  },
};
