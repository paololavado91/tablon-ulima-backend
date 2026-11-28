'use strict';
module.exports = {
  async up(q, S) {
    const id = { type: S.INTEGER, autoIncrement: true, primaryKey: true };
    const timestamps = {
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    };
    await q.createTable('users', {
      id,
      nombres: { type: S.STRING(100), allowNull: false },
      apellidos: { type: S.STRING(100), allowNull: false },
      correo: { type: S.STRING(160), allowNull: false, unique: true },
      contrasena: { type: S.STRING(255), allowNull: false },
      carrera: { type: S.STRING(100), allowNull: false },
      ciclo: { type: S.STRING(30), allowNull: false },
      telefono: S.STRING(9),
      puntoEncuentro: S.STRING(100),
      rol: { type: S.STRING(20), allowNull: false, defaultValue: 'usuario' },
      bloqueado: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      intentosFallidos: { type: S.INTEGER, allowNull: false, defaultValue: 0 },
      bloqueadoHasta: S.DATE,
      versionSesion: { type: S.INTEGER, allowNull: false, defaultValue: 0 },
      ...timestamps,
    });
    await q.createTable('recoveries', {
      id,
      usuarioId: {
        type: S.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      tokenHash: { type: S.STRING(64), allowNull: false, unique: true },
      venceEn: { type: S.DATE, allowNull: false },
      usadoEn: S.DATE,
      ...timestamps,
    });
    await q.createTable('catalogOptions', {
      id,
      tipo: { type: S.STRING(40), allowNull: false },
      valor: { type: S.STRING(120), allowNull: false },
      ...timestamps,
    });
    await q.addIndex('catalogOptions', ['tipo', 'valor'], { unique: true });
    await q.addConstraint('users', {
      fields: ['rol'],
      type: 'check',
      where: { rol: ['usuario', 'admin'] },
      name: 'users_rol_valido',
    });
  },
  async down(q) {
    await q.dropTable('catalogOptions');
    await q.dropTable('recoveries');
    await q.dropTable('users');
  },
};
