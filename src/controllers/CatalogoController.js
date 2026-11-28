import { catalogos } from '../repositories/CatalogosRepository.js';
import * as publicaciones from '../services/PublicacionesService.js';
export const opciones = async (req, res) => res.json({ data: await catalogos() });
export const inicio = async (req, res) => res.json({ data: await publicaciones.inicio() });
export const favoritos = async (req, res) =>
  res.json({ data: await publicaciones.listar(req.query, req.usuario, 'favoritos') });
export const guardarFavorito = async (req, res) => {
  await publicaciones.guardarFavorito(req.params.id, req.usuario);
  res.status(201).json({ msg: 'Aviso guardado en favoritos.' });
};
export const quitarFavorito = async (req, res) => {
  await publicaciones.guardarFavorito(req.params.id, req.usuario, true);
  res.json({ msg: 'Aviso quitado de favoritos.' });
};
