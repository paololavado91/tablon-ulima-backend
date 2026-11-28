'use strict';
module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      const opts = { transaction };
      const id = { type: S.INTEGER, autoIncrement: true, primaryKey: true };
      const ref = (model, nullable = false) => ({
        type: S.INTEGER,
        allowNull: nullable,
        references: { model, key: 'id' },
        onDelete: 'RESTRICT',
      });
      const timestamps = {
        createdAt: { type: S.DATE, allowNull: false },
        updatedAt: { type: S.DATE, allowNull: false },
      };
      await q.addColumn('listings', 'retiradoEn', { type: S.DATE }, opts);
      await q.addColumn('listings', 'motivoRetiro', { type: S.STRING(500) }, opts);
      await q.addColumn('listings', 'vendidoEn', { type: S.DATE }, opts);
      await q.sequelize.query(
        `UPDATE listings l SET "vendidoEn" = COALESCE(
        (SELECT a."fechaEntrega" FROM agreements a WHERE a."listingId" = l.id AND a.estado = 'Entregado' LIMIT 1),
        l."updatedAt") WHERE l.estado = 'Vendido'`,
        opts,
      );
      await q.createTable(
        'reports',
        {
          id,
          reportanteId: ref('users'),
          listingId: ref('listings', true),
          usuarioId: ref('users', true),
          motivo: { type: S.STRING(100), allowNull: false },
          descripcion: { type: S.STRING(1500), allowNull: false },
          estado: {
            type: S.STRING(20),
            allowNull: false,
            defaultValue: 'Recibido',
          },
          ...timestamps,
        },
        opts,
      );
      await q.sequelize.query(
        `ALTER TABLE reports
        ADD CONSTRAINT reports_objetivo CHECK (("listingId" IS NOT NULL)::int + ("usuarioId" IS NOT NULL)::int = 1),
        ADD CONSTRAINT reports_estado CHECK (estado IN ('Recibido', 'En revisión', 'Atendido', 'Desestimado'))`,
        opts,
      );
      for (const field of ['listingId', 'usuarioId'])
        await q.addIndex('reports', ['reportanteId', field], {
          unique: true,
          name: `reports_abierto_${field}`,
          where: { estado: ['Recibido', 'En revisión'] },
          transaction,
        });
      await q.addIndex('reports', ['estado', 'createdAt'], opts);
      await q.createTable(
        'moderationActions',
        {
          id,
          actorId: ref('users'),
          reportId: ref('reports', true),
          listingId: ref('listings', true),
          usuarioId: ref('users', true),
          accion: { type: S.STRING(30), allowNull: false },
          motivo: { type: S.STRING(500), allowNull: false },
          ...timestamps,
        },
        opts,
      );
      await q.addIndex('moderationActions', ['reportId', 'createdAt'], opts);
      await q.addIndex('moderationActions', ['usuarioId', 'createdAt'], opts);
    });
  },
  async down(q) {
    await q.sequelize.transaction(async (transaction) => {
      await q.dropTable('moderationActions', { transaction });
      await q.dropTable('reports', { transaction });
      for (const col of ['retiradoEn', 'motivoRetiro', 'vendidoEn'])
        await q.removeColumn('listings', col, { transaction });
    });
  },
};
