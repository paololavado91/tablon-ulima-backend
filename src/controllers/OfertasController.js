import * as servicio from '../services/OfertasService.js';
export const listar = async (req, res) =>
  res.json({ data: await servicio.listar(req.usuario, req.query) });
export const detalle = async (req, res) =>
  res.json({ data: await servicio.detalle(req.params.id, req.usuario) });
export const crear = async (req, res) =>
  res.status(201).json({
    data: await servicio.crear(req.params.id, req.body, req.usuario),
    msg: 'Oferta enviada.',
  });
export const responder = async (req, res) =>
  res.json({
    data: await servicio.responder(req.params.id, req.body, req.usuario),
    msg: 'Respuesta guardada.',
  });
