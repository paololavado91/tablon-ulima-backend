import * as servicio from '../services/PublicacionesService.js';
export const listar = async (req, res) =>
  res.json({ data: await servicio.listar(req.query, req.usuario) });
export const propias = async (req, res) =>
  res.json({ data: await servicio.listar(req.query, req.usuario, 'propias') });
export const detalle = async (req, res) =>
  res.json({ data: await servicio.detalle(req.params.id, req.usuario) });
export const crear = async (req, res) =>
  res
    .status(201)
    .json({ data: await servicio.crear(req.body, req.usuario), msg: 'Aviso guardado.' });
export const editar = async (req, res) =>
  res.json({
    data: await servicio.editar(req.params.id, req.body, req.usuario),
    msg: 'Aviso actualizado.',
  });
export const estado = async (req, res) =>
  res.json({
    data: await servicio.cambiarEstado(req.params.id, req.body, req.usuario),
    msg: 'Estado actualizado.',
  });
export const eliminar = async (req, res) => {
  await servicio.eliminar(req.params.id, req.body, req.usuario);
  res.json({ msg: 'Aviso eliminado.' });
};
export const duplicar = async (req, res) =>
  res.status(201).json({
    data: await servicio.duplicar(req.params.id, req.usuario),
    msg: 'Se creó una copia en borrador.',
  });
export const subirFoto = async (req, res) =>
  res.status(201).json({
    data: await servicio.subirFoto(req.params.id, req.body, req.usuario),
    msg: 'Foto guardada.',
  });
export const principal = async (req, res) => {
  await servicio.modificarFoto(req.params.id, req.params.fotoId, req.usuario);
  res.json({ msg: 'Foto principal actualizada.' });
};
export const eliminarFoto = async (req, res) => {
  await servicio.modificarFoto(req.params.id, req.params.fotoId, req.usuario, true);
  res.json({ msg: 'Foto eliminada.' });
};
export const foto = async (req, res) => {
  const data = await servicio.obtenerFoto(req.params.id, req.usuario);
  res.set({
    'Content-Type': data.mime,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-cache',
    ETag: `"${data.etag}"`,
  });
  res.vary('Authorization');
  if (req.get('If-None-Match') === `"${data.etag}"`) return res.status(304).end();
  res.send(data.bytes);
};
