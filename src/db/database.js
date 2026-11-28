import 'dotenv/config';
import { Sequelize } from 'sequelize';
import pg from 'pg';

const options = {
  dialect: 'postgres',
  dialectModule: pg,
  logging: false,
  pool: { max: 3, min: 0, idle: 10000, acquire: 30000 },
};
const database = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, {
      ...options,
      dialectOptions: { ssl: { rejectUnauthorized: true } },
    })
  : new Sequelize(process.env.DB_NAME, process.env.DB_USER, process.env.DB_PASS, {
      ...options,
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
    });
export default database;
