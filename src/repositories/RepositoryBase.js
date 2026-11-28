import database from '../db/database.js';
export const transaccion = (funcion) => database.transaction(funcion);
export default class RepositoryBase {
  constructor(modelo) {
    this.modelo = modelo;
  }
  buscarPorId(id, opciones = {}) {
    return this.modelo.findByPk(id, opciones);
  }
  buscarUno(opciones = {}) {
    return this.modelo.findOne(opciones);
  }
  listar(opciones = {}) {
    return this.modelo.findAll(opciones);
  }
  contar(opciones = {}) {
    return this.modelo.count(opciones);
  }
  crear(datos, opciones = {}) {
    return this.modelo.create(datos, opciones);
  }
  actualizar(registro, datos, opciones = {}) {
    return registro.update(datos, opciones);
  }
  eliminar(registro, opciones = {}) {
    return registro.destroy(opciones);
  }
}
