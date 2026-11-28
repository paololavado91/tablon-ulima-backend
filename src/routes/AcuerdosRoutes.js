import { Router } from 'express';
import * as c from '../controllers/AcuerdosController.js';
import { sesion, usuario } from '../middlewares/auth.js';
const router = Router();
router.use('/acuerdos', sesion, usuario);
router.get('/acuerdos', c.listar);
router.get('/acuerdos/:id', c.detalle);
router.patch('/acuerdos/:id', c.actualizar);
export default router;
