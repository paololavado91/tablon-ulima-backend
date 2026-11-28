export function exigir(condicion, mensaje, status = 400, campo) {
  if (!condicion) {
    const error = new Error(mensaje);
    error.status = status;
    if (campo) error.errores = { [campo]: mensaje };
    throw error;
  }
}
export function texto(valor, campo, min = 1, max = 100) {
  exigir(
    typeof valor === 'string' && valor.trim().length >= min && valor.trim().length <= max,
    `Ingresa ${campo} entre ${min} y ${max} caracteres.`,
    400,
    campo,
  );
  return valor.trim();
}
export function entero(valor, campo = 'id') {
  exigir(
    (typeof valor === 'string' || typeof valor === 'number') &&
      /^\d+$/.test(String(valor)) &&
      Number.isSafeInteger(Number(valor)) &&
      Number(valor) > 0,
    `${campo} no es válido.`,
    400,
    campo,
  );
  return Number(valor);
}
export function dinero(valor, campo = 'precio') {
  exigir(
    (typeof valor === 'string' || typeof valor === 'number') &&
      /^\d+(\.\d{1,2})?$/.test(String(valor)) &&
      Number(valor) > 0 &&
      Number(valor) <= 99999999.99,
    `Ingresa un ${campo} válido con hasta dos decimales.`,
    400,
    campo,
  );
  return Number(valor);
}
export function clave(valor, campo = 'contrasena') {
  exigir(
    typeof valor === 'string' &&
      valor.length >= 8 &&
      valor.length <= 128 &&
      /[A-Z]/.test(valor) &&
      /\d/.test(valor),
    'Usa de 8 a 128 caracteres, una mayúscula y un número.',
    400,
    campo,
  );
  return valor;
}
export function correo(valor) {
  const limpio = String(valor || '')
    .trim()
    .toLowerCase();
  exigir(
    /^[a-z0-9._%+-]+@aloe\.ulima\.edu\.pe$/.test(limpio) && limpio.length <= 160,
    'Usa tu correo institucional @aloe.ulima.edu.pe.',
    400,
    'correo',
  );
  return limpio;
}
export function paginacion(query = {}) {
  const pagina = query.pagina === undefined ? 1 : entero(query.pagina, 'pagina');
  const limite = query.limite === undefined ? 12 : entero(query.limite, 'limite');
  exigir(limite <= 100, 'El límite máximo es 100.');
  exigir(Number.isSafeInteger((pagina - 1) * limite), 'La página solicitada no es válida.');
  return { pagina, limite, offset: (pagina - 1) * limite };
}
export function pagina(items, total, filtro) {
  return {
    items,
    paginacion: {
      pagina: filtro.pagina,
      limite: filtro.limite,
      total,
      paginas: Math.ceil(total / filtro.limite),
    },
  };
}
export const nombre = (u) => [u?.nombres, u?.apellidos].filter(Boolean).join(' ');
export const publico = (u) =>
  u && {
    id: u.id,
    nombres: u.nombres,
    apellidos: u.apellidos,
    nombre: nombre(u),
    carrera: u.carrera,
    ciclo: u.ciclo,
    createdAt: u.createdAt,
  };
export const propio = (u) => ({
  ...publico(u),
  correo: u.correo,
  telefono: u.telefono || '',
  puntoEncuentro: u.puntoEncuentro || '',
  rol: u.rol,
});
export const dias = (n) => n * 24 * 60 * 60 * 1000;
export const fechaLima = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
