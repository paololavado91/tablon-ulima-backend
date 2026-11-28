import { Op } from 'sequelize';
import {
  reportes,
  acciones,
  buscarReporte,
  listarReportes,
  listarUsuarios,
  actividadUsuario,
  avisosAfectados,
  metricas as consultarMetricas,
} from '../repositories/ModeracionRepository.js';
import { usuarios } from '../repositories/UsuariosRepository.js';
import { publicaciones } from '../repositories/PublicacionesRepository.js';
import { ofertas, eventosOferta, activas } from '../repositories/OfertasRepository.js';
import { acuerdos, eventosAcuerdo } from '../repositories/AcuerdosRepository.js';
import { transaccion } from '../repositories/RepositoryBase.js';
import { exigir, entero, texto, paginacion, pagina, propio } from '../utils/validacion.js';

export const estados = ['Recibido', 'En revisión', 'Atendido', 'Desestimado'];
export const motivos = [
  'Posible estafa',
  'Contenido inapropiado',
  'Publicación duplicada',
  'Información engañosa',
  'Incumplimiento del acuerdo',
  'Otro motivo',
];
export async function crearReporte(body, usuario) {
  const listingId = body.listingId == null ? null : entero(body.listingId, 'listingId');
  const usuarioId = body.usuarioId == null ? null : entero(body.usuarioId, 'usuarioId');
  exigir(
    Boolean(listingId) !== Boolean(usuarioId),
    'Selecciona un aviso o un usuario para reportar.',
  );
  exigir(motivos.includes(body.motivo), 'Selecciona un motivo válido.', 400, 'motivo');
  const descripcion = texto(body.descripcion, 'descripcion', 30, 1500);
  if (listingId) {
    const aviso = await publicaciones.buscarPorId(listingId);
    const vendedor = aviso && (await usuarios.buscarPorId(aviso.userId));
    exigir(
      aviso &&
        !aviso.retiradoEn &&
        !vendedor?.bloqueado &&
        ['Publicado', 'Reservado', 'Vendido'].includes(aviso.estado),
      'Aviso no encontrado.',
      404,
    );
    exigir(aviso.userId !== usuario.id, 'No puedes reportar tu propio aviso.', 403);
  } else {
    const persona = await usuarios.buscarPorId(usuarioId);
    exigir(
      persona && persona.rol === 'usuario' && !persona.bloqueado,
      'Usuario no encontrado.',
      404,
    );
    exigir(usuarioId !== usuario.id, 'No puedes reportarte a ti mismo.', 403);
  }
  const where = {
    reportanteId: usuario.id,
    listingId,
    usuarioId,
    estado: ['Recibido', 'En revisión'],
  };
  exigir(
    !(await reportes.buscarUno({ where })),
    'Ya tienes un reporte pendiente sobre este elemento.',
    409,
  );
  const row = await reportes.crear({
    reportanteId: usuario.id,
    listingId,
    usuarioId,
    motivo: body.motivo,
    descripcion,
  });
  return { id: row.id, estado: row.estado, createdAt: row.createdAt };
}
export async function misReportes(usuario) {
  return reportes.listar({
    where: { reportanteId: usuario.id },
    attributes: [
      'id',
      'listingId',
      'usuarioId',
      'motivo',
      'descripcion',
      'estado',
      'createdAt',
      'updatedAt',
    ],
    limit: 100,
    order: [['id', 'DESC']],
  });
}
function filtroBase(query) {
  return {
    ...paginacion(query),
    ...(query.q && { q: texto(query.q, 'q', 1, 150) }),
  };
}
export async function bandeja(query) {
  exigir(!query.estado || estados.includes(query.estado), 'Estado de reporte no válido.');
  exigir(
    !query.tipo || ['aviso', 'usuario'].includes(query.tipo),
    'Tipo de reporte no válido.',
  );
  const filtro = {
    ...filtroBase(query),
    estado: query.estado,
    tipo: query.tipo,
  };
  const { rows, count } = await listarReportes(filtro);
  return pagina(rows, count, filtro);
}
export async function detalleReporte(id) {
  const row = await buscarReporte(entero(id));
  exigir(row, 'Reporte no encontrado.', 404);
  return row;
}
export async function personas(query) {
  exigir(
    !query.estado || ['activos', 'bloqueados'].includes(query.estado),
    'Estado de cuenta no válido.',
  );
  exigir(!query.rol || ['usuario', 'admin'].includes(query.rol), 'Rol no válido.');
  const filtro = {
    ...filtroBase(query),
    estado: query.estado,
    rol: query.rol,
    ...(query.carrera && { carrera: texto(query.carrera, 'carrera', 1, 100) }),
  };
  const { rows, count } = await listarUsuarios(filtro);
  return pagina(rows, count, filtro);
}
export async function detalleUsuario(id) {
  const row = await usuarios.buscarPorId(entero(id));
  exigir(row, 'Usuario no encontrado.', 404);
  return {
    ...propio(row),
    bloqueado: row.bloqueado,
    actividad: await actividadUsuario(row.id),
  };
}
async function bloquearReporte(reportId, transaction) {
  if (!reportId) return null;
  const row = await reportes.buscarPorId(reportId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  exigir(
    row && ['Recibido', 'En revisión'].includes(row.estado),
    'Este reporte ya fue resuelto. Actualiza la página.',
    409,
  );
  return row;
}
async function moderar(tipo, id, body, admin, reportId = null) {
  id = entero(id);
  const motivo = texto(body.motivo, 'motivo', 10, 500);
  await transaccion(async (t) => {
    let persona;
    if (tipo !== 'retirar') {
      persona = await usuarios.buscarPorId(id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      exigir(persona, 'Usuario no encontrado.', 404);
      exigir(
        persona.id !== admin.id && persona.rol !== 'admin',
        'No puedes moderar una cuenta administradora.',
        403,
      );
      exigir(
        persona.bloqueado !== (tipo === 'bloquear'),
        'La cuenta ya tiene ese estado.',
        409,
      );
      await usuarios.actualizar(
        persona,
        {
          bloqueado: tipo === 'bloquear',
          versionSesion: persona.versionSesion + 1,
        },
        { transaction: t },
      );
    }
    // La cuenta se bloquea antes de buscar sus operaciones: no puede aparecer otra oferta entre ambos pasos.
    const lista =
      tipo === 'retirar'
        ? [
            await publicaciones.buscarPorId(id, {
              transaction: t,
              lock: t.LOCK.UPDATE,
            }),
          ]
        : tipo === 'bloquear'
          ? await avisosAfectados(id, t)
          : [];
    if (tipo === 'retirar') {
      exigir(lista[0], 'Aviso no encontrado.', 404);
      exigir(!lista[0].retiradoEn, 'El aviso ya fue retirado.', 409);
    }
    const reporte = await bloquearReporte(reportId, t);
    if (tipo !== 'desbloquear')
      for (const aviso of lista) {
        const retirar = tipo === 'retirar' || aviso.userId === id;
        if (retirar) {
          await publicaciones.actualizar(
            aviso,
            {
              retiradoEn: aviso.retiradoEn || new Date(),
              motivoRetiro: motivo,
              ...(aviso.estado !== 'Vendido' && { estado: 'Pausado' }),
            },
            { transaction: t },
          );
          if (tipo === 'bloquear')
            await acciones.crear(
              {
                actorId: admin.id,
                listingId: aviso.id,
                usuarioId: id,
                accion: 'Retiro de aviso',
                motivo,
                reportId,
              },
              { transaction: t },
            );
        }
        const pendientes = await ofertas.listar({
          where: {
            listingId: aviso.id,
            estado: activas,
            ...(!retirar && { compradorId: id }),
          },
          transaction: t,
        });
        for (const oferta of pendientes) {
          await ofertas.actualizar(
            oferta,
            { estado: 'Rechazada', respondida: true },
            { transaction: t },
          );
          await eventosOferta.crear(
            {
              offerId: oferta.id,
              actorId: admin.id,
              tipo: 'Rechazada',
              mensaje: 'Negociación cerrada por moderación.',
            },
            { transaction: t },
          );
        }
        const abiertos = await acuerdos.listar({
          where: {
            listingId: aviso.id,
            estado: { [Op.notIn]: ['Entregado', 'Cancelado'] },
            ...(!retirar && {
              [Op.or]: [{ compradorId: id }, { vendedorId: id }],
            }),
          },
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        for (const acuerdo of abiertos) {
          await acuerdos.actualizar(
            acuerdo,
            {
              estado: 'Cancelado',
              motivoCancelacion: 'Intervención de moderación',
              comentarioCancelacion: motivo,
            },
            { transaction: t },
          );
          await eventosAcuerdo.crear(
            {
              agreementId: acuerdo.id,
              actorId: admin.id,
              tipo: 'Cancelado por moderación',
              descripcion: motivo,
            },
            { transaction: t },
          );
          if (!retirar && !aviso.retiradoEn && aviso.estado === 'Reservado') {
            const vendedor = await usuarios.buscarPorId(aviso.userId, {
              transaction: t,
            });
            if (!vendedor.bloqueado)
              await publicaciones.actualizar(
                aviso,
                { estado: 'Publicado' },
                { transaction: t },
              );
          }
        }
      }
    await acciones.crear(
      {
        actorId: admin.id,
        reportId,
        listingId: tipo === 'retirar' ? id : null,
        usuarioId: tipo === 'retirar' ? null : id,
        accion:
          tipo === 'retirar'
            ? 'Retiro de aviso'
            : tipo === 'bloquear'
              ? 'Bloqueo de cuenta'
              : 'Desbloqueo de cuenta',
        motivo,
      },
      { transaction: t },
    );
    if (reporte) await reportes.actualizar(reporte, { estado: 'Atendido' }, { transaction: t });
  });
}
export async function resolver(id, body, admin) {
  const referencia = await detalleReporte(id);
  exigir(
    ['revisar', 'atender', 'desestimar', 'retirar', 'bloquear'].includes(body.accion),
    'Acción no válida.',
  );
  if (['retirar', 'bloquear'].includes(body.accion)) {
    const objetivo =
      body.accion === 'retirar'
        ? referencia.listingId
        : referencia.usuarioId || referencia.listing?.userId;
    exigir(objetivo, 'El reporte no corresponde a ese tipo de elemento.', 409);
    await moderar(body.accion, objetivo, body, admin, referencia.id);
  } else
    await transaccion(async (t) => {
      const row = await bloquearReporte(referencia.id, t);
      const estado = {
        revisar: 'En revisión',
        atender: 'Atendido',
        desestimar: 'Desestimado',
      }[body.accion];
      exigir(row.estado !== estado, 'El reporte ya tiene ese estado.', 409);
      const motivo = texto(body.motivo, 'motivo', 10, 500);
      await reportes.actualizar(row, { estado }, { transaction: t });
      await acciones.crear(
        { actorId: admin.id, reportId: row.id, accion: estado, motivo },
        { transaction: t },
      );
    });
  return detalleReporte(id);
}
export async function moderarUsuario(id, body, admin) {
  exigir(['bloquear', 'desbloquear'].includes(body.accion), 'Acción no válida.');
  await moderar(body.accion, id, body, admin);
  return detalleUsuario(id);
}
export async function retirarAviso(id, body, admin) {
  await moderar('retirar', id, body, admin);
}
export async function metricas(query) {
  const filtro = {};
  for (const key of ['desde', 'hasta'])
    if (query[key]) {
      const valor = query[key];
      exigir(
        typeof valor === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
          Number.isFinite(Date.parse(valor)) &&
          new Date(valor).toISOString().slice(0, 10) === valor,
        'El rango de fechas no es válido.',
      );
      filtro[key] = new Date(`${valor}T00:00:00-05:00`);
    }
  exigir(
    !filtro.desde || !filtro.hasta || filtro.desde <= filtro.hasta,
    'La fecha inicial supera a la final.',
  );
  if (filtro.hasta) filtro.hasta = new Date(filtro.hasta.getTime() + 86400000);
  const data = await consultarMetricas(filtro);
  const categorias = data.categorias.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    publicados: Number(data.publicados.find((p) => p.categoryId === c.id)?.cantidad || 0),
    vendidos: Number(data.vendidos.find((p) => p.categoryId === c.id)?.cantidad || 0),
  }));
  return {
    categorias,
    publicados: categorias.reduce((n, c) => n + c.publicados, 0),
    vendidos: categorias.reduce((n, c) => n + c.vendidos, 0),
    ofertas: ['Enviada', 'Contraofertada', 'Aceptada', 'Rechazada', 'Retirada', 'Vencida'].map(
      (estado) => ({
        estado,
        cantidad: Number(data.ofertas.find((o) => o.estado === estado)?.cantidad || 0),
      }),
    ),
    promedioDias: data.promedioDias,
  };
}
