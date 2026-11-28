import * as servicio from '../services/ModeracionService.js';
export const opciones = (req, res) =>
  res.json({ data: { motivos: servicio.motivos, estados: servicio.estados } });
export const crear = async (req, res) =>
  res.status(201).json({ data: await servicio.crearReporte(req.body, req.usuario) });
export const propios = async (req, res) =>
  res.json({ data: await servicio.misReportes(req.usuario) });
export const listar = async (req, res) => res.json({ data: await servicio.bandeja(req.query) });
export const detalle = async (req, res) =>
  res.json({ data: await servicio.detalleReporte(req.params.id) });
export const resolver = async (req, res) =>
  res.json({
    data: await servicio.resolver(req.params.id, req.body, req.usuario),
  });
export const usuarios = async (req, res) =>
  res.json({ data: await servicio.personas(req.query) });
export const usuario = async (req, res) =>
  res.json({ data: await servicio.detalleUsuario(req.params.id) });
export const moderarUsuario = async (req, res) =>
  res.json({
    data: await servicio.moderarUsuario(req.params.id, req.body, req.usuario),
  });
export const retirar = async (req, res) => {
  await servicio.retirarAviso(req.params.id, req.body, req.usuario);
  res.json({ msg: 'Aviso retirado del catálogo.' });
};
export const metricas = async (req, res) =>
  res.json({ data: await servicio.metricas(req.query) });
