import * as servicio from '../services/AcuerdosService.js';
export const listar = async (req, res) =>
  res.json({ data: await servicio.listar(req.usuario, req.query) });
export const detalle = async (req, res) =>
  res.json({ data: await servicio.detalle(req.params.id, req.usuario) });
export const actualizar = async (req, res) =>
  res.json({
    data: await servicio.actualizar(req.params.id, req.body, req.usuario),
    msg: 'Acuerdo actualizado.',
  });
