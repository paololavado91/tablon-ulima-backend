import { createHash } from 'node:crypto';
import {
  publicaciones,
  fotos,
  favoritos,
  buscarAviso,
  listarAvisos,
  ofertasDelAviso,
  buscarFavorito,
  estadisticasInicio,
} from '../repositories/PublicacionesRepository.js';
import { categorias, cursos, opciones } from '../repositories/CatalogosRepository.js';
import { usuarios, bloquearCuentas } from '../repositories/UsuariosRepository.js';
import {
  ofertas,
  activas,
  cerrarOfertas,
  vencerOfertas,
} from '../repositories/OfertasRepository.js';
import { transaccion } from '../repositories/RepositoryBase.js';
import {
  exigir,
  texto,
  entero,
  dinero,
  paginacion,
  pagina,
  publico,
} from '../utils/validacion.js';

export const presentarFoto = (f) => ({
  id: f.id,
  url: `/api/v1/fotos/${f.id}`,
  orden: f.orden,
  esPrincipal: f.esPrincipal,
});
export function presentarAviso(row) {
  const a = row.toJSON ? row.toJSON() : row;
  return {
    ...a,
    precio: Number(a.precio),
    montoMinimo: a.montoMinimo == null ? null : Number(a.montoMinimo),
    vendedor: publico(a.vendedor),
    photos: (a.photos || [])
      .sort((x, y) => Number(y.esPrincipal) - Number(x.esPrincipal) || x.orden - y.orden)
      .map(presentarFoto),
  };
}
export async function validarOpcion(tipo, valor, transaction, campo = tipo) {
  exigir(
    typeof valor === 'string' && valor.length <= 120,
    'Selecciona una opción válida.',
    400,
    campo,
  );
  exigir(
    await opciones.buscarUno({ where: { tipo, valor }, transaction }),
    'Selecciona una opción válida.',
    400,
    campo,
  );
  return valor;
}
export async function disponible(aviso, usuario, transaction) {
  exigir(!aviso.retiradoEn, 'Este aviso fue retirado por moderación.', 409);
  for (const id of new Set([aviso.userId, usuario.id])) {
    const persona = await usuarios.buscarPorId(id, { transaction });
    exigir(persona && !persona.bloqueado, 'Una de las cuentas ya no está disponible.', 403);
  }
}
export async function participantesDisponibles(ids, transaction) {
  const personas = await bloquearCuentas(ids, transaction);
  exigir(
    personas.length === new Set(ids).size && personas.every((p) => !p.bloqueado),
    'Una de las cuentas ya no está disponible.',
    403,
  );
}
async function validarDatos(body) {
  const datos = {
    titulo: texto(body.titulo, 'titulo', 15, 150),
    descripcion: texto(body.descripcion, 'descripcion', 20, 3000),
    categoryId: entero(body.categoryId, 'categoryId'),
    courseId: body.courseId ? entero(body.courseId, 'courseId') : null,
    estadoProducto: await validarOpcion('condiciones', body.estadoProducto),
    precio: dinero(body.precio),
    aceptaOfertas: body.aceptaOfertas,
    montoMinimo: null,
  };
  exigir(
    typeof datos.aceptaOfertas === 'boolean',
    'Indica si aceptas ofertas.',
    400,
    'aceptaOfertas',
  );
  exigir(
    await categorias.buscarPorId(datos.categoryId),
    'Selecciona una categoría válida.',
    400,
    'categoryId',
  );
  if (datos.courseId)
    exigir(
      await cursos.buscarPorId(datos.courseId),
      'Selecciona un curso válido.',
      400,
      'courseId',
    );
  if (datos.aceptaOfertas && body.montoMinimo !== '' && body.montoMinimo != null) {
    datos.montoMinimo = dinero(body.montoMinimo, 'montoMinimo');
    exigir(
      datos.montoMinimo <= datos.precio,
      'El mínimo no puede superar el precio pedido.',
      400,
      'montoMinimo',
    );
  }
  return datos;
}
export async function listar(query, usuario, modo = 'catalogo') {
  if (modo === 'propias') await transaccion((t) => vencerOfertas(t));
  const filtro = {
    ...paginacion(query),
    q: query.q ? texto(query.q, 'q', 1, 150) : undefined,
    orden: query.orden || 'fecha',
    propio: modo === 'propias',
    favoritosDe: modo === 'favoritos' ? usuario.id : undefined,
  };
  exigir(['fecha', 'precio-asc', 'precio-desc'].includes(filtro.orden), 'Orden no válido.');
  for (const k of ['categoryId', 'courseId']) if (query[k]) filtro[k] = entero(query[k], k);
  for (const k of ['min', 'max'])
    if (query[k] !== undefined && query[k] !== '') {
      exigir(
        /^\d+(\.\d{1,2})?$/.test(String(query[k])),
        'El rango de precio no es válido.',
        400,
        k,
      );
      filtro[k] = Number(query[k]);
    }
  exigir(
    filtro.min === undefined || filtro.max === undefined || filtro.min <= filtro.max,
    'El precio mínimo supera al máximo.',
  );
  if (query.condicion) filtro.condicion = await validarOpcion('condiciones', query.condicion);
  if (modo === 'propias') {
    filtro.userId = usuario.id;
    if (query.estado) filtro.estado = await validarOpcion('estadosAviso', query.estado);
  } else if (query.userId) filtro.userId = entero(query.userId, 'userId');
  const { rows, count } = await listarAvisos(filtro);
  const items = await Promise.all(
    rows.map(async (row) => {
      const item = presentarAviso(row);
      if (usuario) item.esFavorito = Boolean(await buscarFavorito(usuario.id, row.id));
      if (modo === 'propias') {
        const recibidas = await ofertasDelAviso(row.id);
        item.ofertasRecibidas = recibidas.length;
        item.ofertasActivas = recibidas.filter(
          (o) => activas.includes(o.estado) && o.venceEn > new Date(),
        ).length;
      }
      return item;
    }),
  );
  return pagina(items, count, filtro);
}
export async function detalle(id, usuario) {
  const row = await buscarAviso(entero(id));
  exigir(row, 'Aviso no encontrado.', 404);
  exigir(
    usuario?.rol === 'admin' ||
      row.userId === usuario?.id ||
      (!row.retiradoEn &&
        !(await usuarios.buscarPorId(row.userId))?.bloqueado &&
        ['Publicado', 'Reservado', 'Vendido'].includes(row.estado)),
    'Aviso no encontrado.',
    404,
  );
  const data = presentarAviso(row);
  data.esFavorito = usuario ? Boolean(await buscarFavorito(usuario.id, row.id)) : false;
  if (usuario && row.userId !== usuario.id) {
    const propias = await ofertas.listar({
      where: { listingId: row.id, compradorId: usuario.id, estado: activas },
    });
    data.ofertaActiva = propias[0] ? { id: propias[0].id, estado: propias[0].estado } : null;
  }
  return data;
}
export async function crear(body, usuario) {
  const datos = await validarDatos(body);
  exigir(
    body.publicar === undefined || typeof body.publicar === 'boolean',
    'La opción publicar no es válida.',
  );
  exigir(
    body.publicar !== true,
    'Guarda el borrador y agrega al menos una fotografía antes de publicarlo.',
    409,
  );
  const row = await publicaciones.crear({
    ...datos,
    userId: usuario.id,
    estado: 'Borrador',
  });
  return detalle(row.id, usuario);
}
export async function editar(id, body, usuario) {
  const datos = await validarDatos(body);
  await transaccion((t) => vencerOfertas(t));
  await transaccion(async (t) => {
    const row = await publicaciones.buscarPorId(entero(id), {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(row, 'Aviso no encontrado.', 404);
    exigir(row.userId === usuario.id, 'Solo puedes editar tus avisos.', 403);
    await disponible(row, usuario, t);
    exigir(
      !['Reservado', 'Vendido'].includes(row.estado),
      'Este aviso ya tiene un acuerdo o está vendido.',
      409,
    );
    exigir(
      !(await ofertasDelAviso(row.id, t)).some((o) => activas.includes(o.estado)),
      'Responde o rechaza las ofertas activas antes de modificar el aviso.',
      409,
    );
    await publicaciones.actualizar(row, datos, { transaction: t });
  });
  return detalle(id, usuario);
}
export async function cambiarEstado(id, body, usuario) {
  await transaccion((t) => vencerOfertas(t));
  await transaccion(async (t) => {
    const row = await publicaciones.buscarPorId(entero(id), {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(row, 'Aviso no encontrado.', 404);
    exigir(row.userId === usuario.id, 'Solo puedes cambiar tus avisos.', 403);
    await disponible(row, usuario, t);
    const transiciones = {
      Borrador: ['Publicado'],
      Publicado: ['Pausado', 'Vendido'],
      Pausado: ['Publicado', 'Vendido'],
      Vendido: [],
    };
    exigir(
      transiciones[row.estado]?.includes(body.estado),
      'Ese cambio de estado no está permitido.',
      409,
    );
    if (body.estado === 'Publicado')
      exigir(
        (await fotos.contar({ where: { listingId: row.id }, transaction: t })) > 0,
        'Agrega al menos una fotografía antes de publicar.',
        409,
      );
    if (body.estado !== 'Publicado') {
      const tiene = (await ofertasDelAviso(row.id, t)).some((o) => activas.includes(o.estado));
      exigir(
        !tiene || body.confirmarOfertas === true,
        'Este aviso tiene ofertas activas. Confirma que deseas rechazarlas.',
        409,
      );
      await cerrarOfertas(row.id, usuario.id, t);
    }
    await publicaciones.actualizar(
      row,
      {
        estado: body.estado,
        ...(body.estado === 'Vendido' && { vendidoEn: new Date() }),
        ...(body.estado === 'Publicado' && !row.publicadoEn && { publicadoEn: new Date() }),
      },
      { transaction: t },
    );
  });
  return detalle(id, usuario);
}
export async function eliminar(id, body, usuario) {
  await transaccion((t) => vencerOfertas(t));
  await transaccion(async (t) => {
    const row = await publicaciones.buscarPorId(entero(id), {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(row, 'Aviso no encontrado.', 404);
    exigir(row.userId === usuario.id, 'Solo puedes eliminar tus avisos.', 403);
    exigir(
      !['Reservado', 'Vendido'].includes(row.estado),
      'Conserva este aviso porque tiene un acuerdo o una venta registrada.',
      409,
    );
    exigir(
      body.confirmacion === 'ELIMINAR',
      'Escribe ELIMINAR para confirmar.',
      400,
      'confirmacion',
    );
    const tiene = (await ofertasDelAviso(row.id, t)).some((o) => activas.includes(o.estado));
    exigir(
      !tiene || body.confirmarOfertas === true,
      'Confirma también el rechazo de las ofertas activas.',
      409,
    );
    await cerrarOfertas(row.id, usuario.id, t);
    await publicaciones.eliminar(row, { transaction: t });
  });
}
export async function duplicar(id, usuario) {
  const row = await buscarAviso(entero(id));
  exigir(row, 'Aviso no encontrado.', 404);
  exigir(row.userId === usuario.id, 'Solo puedes duplicar tus avisos.', 403);
  await disponible(row, usuario);
  const copia = await transaccion(async (t) => {
    const nuevo = await publicaciones.crear(
      {
        userId: usuario.id,
        titulo: row.titulo,
        descripcion: row.descripcion,
        categoryId: row.categoryId,
        courseId: row.courseId,
        estadoProducto: row.estadoProducto,
        precio: row.precio,
        aceptaOfertas: row.aceptaOfertas,
        montoMinimo: row.montoMinimo,
        estado: 'Borrador',
      },
      { transaction: t },
    );
    for (const original of await fotos.listar({
      where: { listingId: row.id },
      transaction: t,
    })) {
      await fotos.crear(
        {
          listingId: nuevo.id,
          contenido: original.contenido,
          mime: original.mime,
          nombre: original.nombre,
          orden: original.orden,
          esPrincipal: original.esPrincipal,
        },
        { transaction: t },
      );
    }
    return nuevo;
  });
  return detalle(copia.id, usuario);
}
function decodificarFoto(body) {
  exigir(
    ['image/jpeg', 'image/png', 'image/webp'].includes(body.mime),
    'Solo se admiten JPG, PNG o WebP.',
    400,
    'foto',
  );
  exigir(
    typeof body.contenido === 'string' &&
      body.contenido.length <= 1450000 &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(body.contenido),
    'La foto no es válida.',
    400,
    'foto',
  );
  const bytes = Buffer.from(body.contenido, 'base64');
  exigir(
    bytes.length > 0 && bytes.length <= 1024 * 1024,
    'Cada foto puede pesar hasta 1 MB.',
    400,
    'foto',
  );
  const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp =
    bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
  exigir(
    (body.mime === 'image/jpeg' && jpg) ||
      (body.mime === 'image/png' && png) ||
      (body.mime === 'image/webp' && webp),
    'El contenido no corresponde al tipo de imagen.',
    400,
    'foto',
  );
  return bytes;
}
export async function subirFoto(id, body, usuario) {
  const bytes = decodificarFoto(body);
  return transaccion(async (t) => {
    const row = await publicaciones.buscarPorId(entero(id), {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(row, 'Aviso no encontrado.', 404);
    exigir(row.userId === usuario.id, 'Solo puedes subir fotos a tus avisos.', 403);
    await disponible(row, usuario, t);
    exigir(
      !['Reservado', 'Vendido'].includes(row.estado),
      'No se pueden cambiar las fotos de este aviso.',
      409,
    );
    const actuales = await fotos.listar({
      where: { listingId: row.id },
      transaction: t,
    });
    exigir(actuales.length < 6, 'Máximo seis fotos por aviso.', 409);
    const foto = await fotos.crear(
      {
        listingId: row.id,
        contenido: bytes,
        mime: body.mime,
        nombre: texto(body.nombre, 'nombre', 1, 150),
        orden: actuales.reduce((n, p) => Math.max(n, p.orden), 0) + 1,
        esPrincipal: actuales.length === 0,
      },
      { transaction: t },
    );
    return presentarFoto(foto);
  });
}
export async function modificarFoto(id, photoId, usuario, quitar = false) {
  await transaccion(async (t) => {
    const aviso = await publicaciones.buscarPorId(entero(id), {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(aviso, 'Aviso no encontrado.', 404);
    exigir(aviso.userId === usuario.id, 'Solo puedes cambiar las fotos de tus avisos.', 403);
    await disponible(aviso, usuario, t);
    exigir(
      !['Reservado', 'Vendido'].includes(aviso.estado),
      'No se pueden cambiar las fotos de este aviso.',
      409,
    );
    const lista = await fotos.listar({
      where: { listingId: aviso.id },
      order: [['orden', 'ASC']],
      transaction: t,
    });
    const foto = lista.find((p) => p.id === entero(photoId));
    exigir(foto, 'Foto no encontrada.', 404);
    if (quitar) {
      await fotos.eliminar(foto, { transaction: t });
      if (foto.esPrincipal) {
        const siguiente = lista.find((p) => p.id !== foto.id);
        if (siguiente)
          await fotos.actualizar(siguiente, { esPrincipal: true }, { transaction: t });
      }
    } else
      for (const p of lista)
        await fotos.actualizar(p, { esPrincipal: p.id === foto.id }, { transaction: t });
  });
}
export async function obtenerFoto(id, usuario) {
  const foto = await fotos.buscarPorId(entero(id));
  exigir(foto, 'Foto no encontrada.', 404);
  const aviso = await publicaciones.buscarPorId(foto.listingId);
  const vendedor = aviso && (await usuarios.buscarPorId(aviso.userId));
  exigir(
    aviso &&
      (usuario?.rol === 'admin' ||
        aviso.userId === usuario?.id ||
        (!aviso.retiradoEn &&
          !vendedor?.bloqueado &&
          ['Publicado', 'Reservado', 'Vendido'].includes(aviso.estado))),
    'Foto no encontrada.',
    404,
  );
  return {
    bytes: foto.contenido,
    mime: foto.mime,
    etag: createHash('sha256').update(foto.contenido).digest('hex'),
  };
}
export async function guardarFavorito(id, usuario, quitar = false) {
  await transaccion(async (t) => {
    const row = await publicaciones.buscarPorId(entero(id), {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    exigir(row, 'Aviso no encontrado.', 404);
    const actual = await buscarFavorito(usuario.id, row.id, t);
    if (quitar) {
      if (actual) await favoritos.eliminar(actual, { transaction: t });
    } else {
      await disponible(row, usuario, t);
      exigir(row.estado === 'Publicado', 'Solo puedes guardar avisos publicados.', 409);
      if (!actual)
        await favoritos.crear({ userId: usuario.id, listingId: row.id }, { transaction: t });
    }
  });
}
export async function inicio() {
  const resumen = await estadisticasInicio();
  const recientes = await listar({ limite: 4 });
  return { ...resumen, recientes: recientes.items };
}
