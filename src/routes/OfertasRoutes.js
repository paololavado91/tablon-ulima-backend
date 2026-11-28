import { Router } from 'express';
import * as c from '../controllers/OfertasController.js';
import { sesion, usuario } from '../middlewares/auth.js';
const router = Router();
router.get('/ofertas', sesion, usuario, c.listar);
router.get('/ofertas/:id', sesion, usuario, c.detalle);
router.post('/listings/:id/ofertas', sesion, usuario, c.crear);
router.patch('/ofertas/:id', sesion, usuario, c.responder);
export default router;
