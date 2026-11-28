import app from './app.js';
import database from './db/database.js';
const port = Number(process.env.PORT || 3000);
try {
  await database.authenticate();
  app.listen(port, () => console.log(`API Tablón ULima: http://localhost:${port}/api/v1`));
} catch (error) {
  console.error(
    'No se pudo iniciar el API. Revisa la conexión y ejecuta las migraciones.',
    error.name,
  );
  process.exitCode = 1;
  await database.close();
}
