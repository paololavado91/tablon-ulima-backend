import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import router from './routes/index.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
  throw new Error('Configura JWT_SECRET con al menos 32 caracteres.');
const app = express();
app.disable('x-powered-by');
const origins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) return callback(null, true);
      const error = new Error('Origen no permitido.');
      error.status = 403;
      callback(error);
    },
  }),
);
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});
app.use(express.json({ limit: '1600kb' }));
app.use((req, res, next) => {
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    req.body ??= {};
    if (typeof req.body !== 'object' || Array.isArray(req.body))
      return res.status(400).json({ msg: 'Envía un objeto JSON con los datos de la operación.' });
  }
  next();
});
app.use('/api/v1', router);
app.use((req, res) => res.status(404).json({ msg: 'Ruta no encontrada.' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed')
    return res.status(400).json({ msg: 'El JSON enviado no es válido.' });
  if (err.type === 'entity.too.large')
    return res.status(413).json({ msg: 'La imagen o la información supera el tamaño permitido.' });
  if (err.status >= 400 && err.status < 500)
    return res.status(err.status).json({ msg: err.message, errores: err.errores });
  if (err.name === 'SequelizeUniqueConstraintError')
    return res.status(409).json({ msg: 'Ese registro ya existe o la operación ya fue realizada.' });
  if (['SequelizeValidationError', 'SequelizeForeignKeyConstraintError'].includes(err.name))
    return res.status(400).json({ msg: 'Revisa los datos y los registros relacionados.' });
  if (err.parent?.code === '22P02')
    return res.status(400).json({ msg: 'El identificador no es válido.' });
  console.error('Error del API:', err.name, err.parent?.code || err.code || '');
  res.status(500).json({ msg: 'No se pudo completar la operación. Inténtalo nuevamente.' });
});
export default app;
