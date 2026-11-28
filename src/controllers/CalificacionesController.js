import * as servicio from '../services/CalificacionesService.js';
import { exigir } from '../utils/validacion.js';
export const crear = async (req, res) =>
  res.status(201).json({
    data: await servicio.crear(req.params.id, req.body, req.usuario),
    msg: 'Calificación publicada.',
  });
export const editar = async (req, res) =>
  res.json({
    data: await servicio.modificar(req.params.id, req.body, req.usuario),
    msg: 'Calificación actualizada.',
  });
export const eliminar = async (req, res) => {
  await servicio.modificar(req.params.id, req.body, req.usuario, true);
  res.json({ msg: 'Calificación eliminada.' });
};
export const reputacion = async (req, res) =>
  res.json({ data: await servicio.reputacion(req.params.id) });
export const recibidas = async (req, res) =>
  res.json({ data: await servicio.listar(req.query, req.params.id) });
export const propias = async (req, res) => {
  exigir(
    !req.query.tipo || ['emitidas', 'recibidas'].includes(req.query.tipo),
    'Tipo de calificaciones no válido.',
  );
  res.json({
    data: await servicio.listar(
      req.query,
      req.usuario.id,
      req.query.tipo || 'emitidas',
      req.usuario.id,
    ),
  });
};
export const acuerdos = async (req, res) =>
  res.json({ data: await servicio.misAcuerdos(req.usuario) });
