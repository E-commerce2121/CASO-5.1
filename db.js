// ============================================================
// db.js — Capa de persistencia (base de datos simulada con localStorage)
// ============================================================

const DB_KEY = 'caso51_delivery_db_v1';

/**
 * Datos iniciales de la base de datos.
 * En un sistema real, estos registros vivirían en un motor
 * de base de datos (PostgreSQL, MySQL, etc.).
 */
function seedDB() {
  return {
    pedidos: [
      {
        id_pedido: 4501,
        id_restaurante: 882,
        nombre_restaurante: 'Pizzería Don Mateo',
        latitud_restaurante: -34.4215,
        longitud_restaurante: -58.7321,
        estado: 'listo_para_enviar',
        id_repartidor: null,
        cliente: 'Valentina Suárez',
        total: 8200,
      },
      {
        id_pedido: 4498,
        id_restaurante: 882,
        nombre_restaurante: 'Pizzería Don Mateo',
        latitud_restaurante: -34.4215,
        longitud_restaurante: -58.7321,
        estado: 'asignado',
        id_repartidor: 102,
        cliente: 'Bruno Iglesias',
        total: 6450,
      },
      {
        id_pedido: 4493,
        id_restaurante: 765,
        nombre_restaurante: 'Sushi Ten',
        latitud_restaurante: -34.4302,
        longitud_restaurante: -58.7180,
        estado: 'entregado',
        id_repartidor: 109,
        cliente: 'Marcos Peña',
        total: 11200,
      },
    ],
    repartidores: [
      { id_repartidor: 104, nombre: 'Carlos Gómez',     estado: 'disponible',   latitud: -34.413233, longitud: -58.723691, vehiculo: 'moto',      rating: 4.8 },
      { id_repartidor: 107, nombre: 'Lucía Fernández',  estado: 'disponible',   latitud: -34.441870, longitud: -58.727745, vehiculo: 'bicicleta',  rating: 4.6 },
      { id_repartidor: 109, nombre: 'Martín Álvarez',   estado: 'disponible',   latitud: -34.426025, longitud: -58.763238, vehiculo: 'moto',      rating: 4.9 },
      { id_repartidor: 111, nombre: 'Sofía Ramos',      estado: 'disponible',   latitud: -34.389805, longitud: -58.764324, vehiculo: 'auto',      rating: 4.7 },
      { id_repartidor: 102, nombre: 'Diego Torres',     estado: 'ocupado',      latitud: -34.422749, longitud: -58.723511, vehiculo: 'moto',      rating: 4.5 },
      { id_repartidor: 115, nombre: 'Yamila Ortiz',     estado: 'desconectado', latitud: -34.451922, longitud: -58.745528, vehiculo: 'bicicleta', rating: 4.4 },
    ],
  };
}

/** Lee la base de datos desde localStorage. Si no existe o está corrupta, la inicializa. */
function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      const fresh = seedDB();
      localStorage.setItem(DB_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return JSON.parse(raw);
  } catch (e) {
    const fresh = seedDB();
    localStorage.setItem(DB_KEY, JSON.stringify(fresh));
    return fresh;
  }
}

/** Persiste el estado actual de la base de datos en localStorage. */
function saveDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

/** Restaura la base de datos al estado inicial (seedDB). */
function resetDB() {
  const fresh = seedDB();
  saveDB(fresh);
  return fresh;
}
