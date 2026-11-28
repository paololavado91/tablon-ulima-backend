'use strict';
module.exports = {
  async up(q, S) {
    await q.createTable('favorites', {
      id: { type: S.INTEGER, autoIncrement: true, primaryKey: true },
      userId: {
        type: S.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      listingId: {
        type: S.INTEGER,
        allowNull: false,
        references: { model: 'listings', key: 'id' },
        onDelete: 'CASCADE',
      },
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    });
    await q.addIndex('favorites', ['userId', 'listingId'], { unique: true });
  },
  async down(q) {
    await q.dropTable('favorites');
  },
};
