import { Router } from 'express';
import cuentas from './CuentasRoutes.js';
import publicaciones from './PublicacionesRoutes.js';
import catalogo from './CatalogoRoutes.js';
import ofertas from './OfertasRoutes.js';
import acuerdos from './AcuerdosRoutes.js';
import calificaciones from './CalificacionesRoutes.js';
import moderacion from './ModeracionRoutes.js';
const router = Router();
router.get('/', (req, res) =>
  res.json({ data: { nombre: 'API Tablón ULima', version: '1.0.0' } }),
);
router.use(cuentas, catalogo, publicaciones, calificaciones, acuerdos, ofertas, moderacion);
export default router;
