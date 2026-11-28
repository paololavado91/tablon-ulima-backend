import RepositoryBase from './RepositoryBase.js';
import { Category, Course, CatalogOption, Quality } from '../db/models/index.js';
export const categorias = new RepositoryBase(Category);
export const cursos = new RepositoryBase(Course);
export const opciones = new RepositoryBase(CatalogOption);
export const cualidades = new RepositoryBase(Quality);
export async function catalogos() {
  const [categories, courses, values, qualities] = await Promise.all([
    categorias.listar({ order: [['id', 'ASC']] }),
    cursos.listar({ order: [['id', 'ASC']] }),
    opciones.listar({ order: [['id', 'ASC']] }),
    cualidades.listar({ order: [['id', 'ASC']] }),
  ]);
  const data = {
    categorias: categories,
    cursos: courses,
    cualidades: qualities,
    carreras: [],
    ciclos: [],
    puntos: [],
    horarios: [],
    condiciones: [],
    estadosAviso: [],
    estadosOferta: [],
    estadosAcuerdo: [],
    motivosCancelacion: [],
  };
  for (const row of values) (data[row.tipo] ||= []).push(row.valor);
  return data;
}
