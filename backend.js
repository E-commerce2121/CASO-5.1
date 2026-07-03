// ============================================================
// backend.js — Capa de lógica y validación (backend simulado)
// Simula los endpoints REST que en producción correrían en
// un servidor Node.js / Python / etc.
// ============================================================

const RADIO_MAXIMO_KM = 3.0;

/** Retarda la ejecución para simular latencia de red. */
function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

/**
 * Calcula la distancia en kilómetros entre dos coordenadas
 * usando la fórmula de Haversine.
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number} distancia en km
 */
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Simula el endpoint POST /api/pedidos/:id/asignar-repartidor
 *
 * Validaciones:
 *   1. El pedido debe existir y estar en estado 'listo_para_enviar'.
 *   2. Debe haber al menos un repartidor disponible.
 *   3. Al menos un repartidor disponible debe estar dentro del radio máximo.
 *
 * Criterio de selección: el repartidor disponible más cercano al restaurante.
 *
 * @param {object} requestBody  - { id_pedido, id_restaurante, latitud_restaurante, longitud_restaurante }
 * @returns {{ httpStatus: number, body: object }}
 */
async function backendAsignarRepartidor(requestBody) {
  await sleep(500); // latencia de red simulada
  const db = loadDB();
  const logs = [];
  const id_pedido = requestBody.id_pedido;

  logs.push(`→ POST /pedidos/${id_pedido}/asignar-repartidor`);

  // --- Validación 1: el pedido existe y está listo ---
  const pedido = db.pedidos.find(p => p.id_pedido === id_pedido);
  logs.push(`SELECT * FROM pedidos WHERE id_pedido = ${id_pedido};`);

  if (!pedido || pedido.estado !== 'listo_para_enviar') {
    logs.push('✗ Validación 1 fallida → el pedido no está "Listo para enviar".');
    return {
      httpStatus: 400,
      body: { status: 'error', mensaje: 'El pedido no se encuentra listo para asignación', logs },
    };
  }
  logs.push('✓ Validación 1 OK → pedido existe y está "Listo para enviar".');

  // --- Validación 2: hay repartidores disponibles ---
  const disponibles = db.repartidores.filter(r => r.estado === 'disponible');
  logs.push("SELECT id_repartidor, latitud, longitud FROM repartidores WHERE estado = 'disponible';");

  if (disponibles.length === 0) {
    logs.push('✗ Validación 2 fallida → no hay repartidores disponibles.');
    return {
      httpStatus: 404,
      body: { status: 'error', mensaje: 'No hay repartidores disponibles en este momento', logs },
    };
  }
  logs.push(`✓ Validación 2 OK → ${disponibles.length} repartidor(es) disponible(s).`);

  // --- Cálculo de distancias con Haversine ---
  const candidatos = disponibles.map(r => {
    const distancia_km = haversineKm(
      pedido.latitud_restaurante, pedido.longitud_restaurante,
      r.latitud, r.longitud
    );
    logs.push(`Haversine(restaurante, #${r.id_repartidor} ${r.nombre}) = ${distancia_km.toFixed(2)} km`);
    return { ...r, distancia_km };
  });

  // --- Validación 3: al menos uno dentro del radio ---
  const dentroDeRadio = candidatos.filter(c => c.distancia_km <= RADIO_MAXIMO_KM);
  logs.push(`Filtro distancia ≤ ${RADIO_MAXIMO_KM} km → ${dentroDeRadio.length} de ${candidatos.length} califican.`);

  if (dentroDeRadio.length === 0) {
    logs.push('✗ Ningún repartidor disponible cae dentro del radio permitido.');
    return {
      httpStatus: 404,
      body: { status: 'error', mensaje: 'No hay repartidores disponibles dentro del radio de 3 km', logs },
    };
  }

  // --- Selección: el más cercano ---
  dentroDeRadio.sort((a, b) => a.distancia_km - b.distancia_km);
  const elegido = dentroDeRadio[0];
  logs.push(`✓ Seleccionado: #${elegido.id_repartidor} ${elegido.nombre} (${elegido.distancia_km.toFixed(2)} km, el más cercano).`);

  // --- Escritura en base de datos ---
  pedido.id_repartidor = elegido.id_repartidor;
  pedido.estado = 'asignado';
  logs.push(`UPDATE pedidos SET id_repartidor = ${elegido.id_repartidor}, estado = 'asignado' WHERE id_pedido = ${id_pedido};`);

  const repDB = db.repartidores.find(r => r.id_repartidor === elegido.id_repartidor);
  repDB.estado = 'ocupado';
  logs.push(`UPDATE repartidores SET estado = 'ocupado' WHERE id_repartidor = ${elegido.id_repartidor};`);

  saveDB(db);

  return {
    httpStatus: 200,
    body: {
      status: 'success',
      mensaje: 'Repartidor asignado con éxito',
      id_pedido,
      repartidor_asignado: {
        id_repartidor: elegido.id_repartidor,
        nombre: elegido.nombre,
        distancia_km: Math.round(elegido.distancia_km * 10) / 10,
      },
      logs,
    },
  };
}

/**
 * Simula el endpoint POST /api/reset
 * Restaura la base de datos al estado inicial.
 */
async function backendReset() {
  await sleep(150);
  resetDB();
  return { httpStatus: 200, body: { status: 'success', mensaje: 'Base de datos reiniciada al estado inicial.' } };
}
