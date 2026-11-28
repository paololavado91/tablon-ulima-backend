'use strict';
module.exports = {
  async up(q) {
    const ahora = new Date();
    const insertar = async (tabla, datos) => {
      for (const dato of datos) {
        const columnas = Object.keys(dato);
        const where = columnas.map((c) => `"${c}" = :${c}`).join(' AND ');
        const [existentes] = await q.sequelize.query(`SELECT id FROM "${tabla}" WHERE ${where}`, {
          replacements: dato,
        });
        if (!existentes.length)
          await q.bulkInsert(tabla, [{ ...dato, createdAt: ahora, updatedAt: ahora }]);
      }
    };
    await insertar(
      'categories',
      [
        'Libros de texto',
        'Calculadoras',
        'Instrumentos de dibujo',
        'Apuntes y guías',
        'Laptops y accesorios',
        'Uniformes y mandiles',
        'Material de laboratorio',
      ].map((nombre) => ({ nombre })),
    );
    await insertar(
      'courses',
      [
        'Cálculo I',
        'Física II',
        'Dibujo Técnico',
        'Contabilidad General',
        'Química General',
        'Estadística Aplicada',
      ].map((nombre) => ({ nombre })),
    );
    const opciones = {
      carreras: [
        'Administración',
        'Arquitectura',
        'Contabilidad y Finanzas',
        'Derecho',
        'Economía',
        'Ingeniería Civil',
        'Ingeniería Industrial',
        'Ingeniería de Sistemas',
        'Marketing',
        'Negocios Internacionales',
        'Psicología',
        'Comunicación',
      ],
      ciclos: [
        'Primer ciclo',
        'Segundo ciclo',
        'Tercer ciclo',
        'Cuarto ciclo',
        'Quinto ciclo',
        'Sexto ciclo',
        'Séptimo ciclo',
        'Octavo ciclo',
        'Noveno ciclo',
        'Décimo ciclo',
      ],
      puntos: [
        'Biblioteca',
        'Puerta 1',
        'Cafetería del pabellón E',
        'Explanada central',
        'Patio del pabellón H',
      ],
      horarios: [
        '08:00 – 10:00',
        '10:00 – 12:00',
        '12:00 – 14:00',
        '14:00 – 16:00',
        '16:00 – 18:00',
      ],
      condiciones: ['Como nuevo', 'Muy buen estado', 'Buen estado', 'Con marcas de uso'],
      estadosAviso: ['Borrador', 'Publicado', 'Pausado', 'Reservado', 'Vendido'],
      estadosOferta: ['Enviada', 'Contraofertada', 'Aceptada', 'Rechazada', 'Retirada', 'Vencida'],
      estadosAcuerdo: ['Pendiente', 'Propuesta', 'Acordado', 'Entregado', 'Cancelado'],
      motivosCancelacion: [
        'Ya no puedo asistir al encuentro',
        'La contraparte no responde',
        'El producto ya no está disponible',
        'No llegamos a un acuerdo de horario',
        'Otro motivo',
      ],
    };
    await insertar(
      'catalogOptions',
      Object.entries(opciones).flatMap(([tipo, valores]) =>
        valores.map((valor) => ({ tipo, valor })),
      ),
    );
    await insertar('qualities', [
      { clave: 'puntualidad', nombre: 'Puntualidad' },
      { clave: 'comunicacion', nombre: 'Buena comunicación' },
      { clave: 'producto-descrito', nombre: 'Producto como se describía' },
      { clave: 'flexibilidad', nombre: 'Flexibilidad con el horario' },
    ]);
  },
  async down() {
    throw new Error('Los catálogos compartidos se conservan para no afectar registros existentes.');
  },
};
