require('dotenv').config({ quiet: true });

const connection = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
const common = {
  dialect: 'postgres',
  logging: false,
  seederStorage: 'sequelize',
  pool: { max: 3, min: 0, idle: 10000, acquire: 30000 },
};
const config = connection
  ? {
      ...common,
      dialectOptions: { ssl: { rejectUnauthorized: true } },
      use_env_variable: process.env.DATABASE_URL_DIRECT ? 'DATABASE_URL_DIRECT' : 'DATABASE_URL',
    }
  : {
      ...common,
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      database: process.env.DB_NAME,
      username: process.env.DB_USER,
      password: process.env.DB_PASS,
    };
module.exports = { development: config, test: config, production: config };
