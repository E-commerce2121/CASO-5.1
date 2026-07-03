// ============================================================
// app.js — Capa de interfaz de usuario (frontend)
// Controla el render de la UI, el radar SVG y los eventos.
// Depende de: db.js y backend.js
// ============================================================

/* ---- Constantes de UI ---- */
const ESTADO_PEDIDO_UI = {
  listo_para_enviar: { label: 'Listo en cocina',       badge: 'badge-amber' },
  asignado:          { label: 'En camino / asignado',   badge: 'badge-blue'  },
  entregado:         { label: 'Entregado',              badge: 'badge-green' },
};

const ESTADO_REPARTIDOR_UI = {
  disponible:   { label: 'Disponible',   badge: 'badge-green' },
  ocupado:      { label: 'Ocupado',      badge: 'badge-gray'  },
  desconectado: { label: 'Desconectado', badge: 'badge-red'   },
};

const fmtARS = new Intl.NumberFormat('es-AR', {
  style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
});

/* ---- Estado global de la app ---- */
let estado = { pedidoActivoId: 4501, repartidores: [] };

/* ---- Utilidades ---- */
function initials(nombre) {
  return nombre.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();
}

/* ============================================================
   CARGA INICIAL — orquesta todos los renders
   ============================================================ */
function loadAll() {
  const db = loadDB();
  estado.repartidores = db.repartidores;
  const activo = db.pedidos.find(p => p.id_pedido === estado.pedidoActivoId) || db.pedidos[0];
  estado.pedidoActivoId = activo.id_pedido;

  renderQueue(db.pedidos, activo.id_pedido);
  renderPedidoCard(activo);
  renderRadar(activo, db.repartidores);
  renderTable(activo, db.repartidores);
  resetInspector();
  hideError();
}

/* ============================================================
   COLA DE PEDIDOS
   ============================================================ */
function renderQueue(pedidos, activeId) {
  const el = document.getElementById('queueList');
  el.innerHTML = '';
  pedidos.forEach(p => {
    const ui = ESTADO_PEDIDO_UI[p.estado] || { label: p.estado, badge: 'badge-gray' };
    const div = document.createElement('div');
    div.className = 'queue-item' + (p.id_pedido === activeId ? ' is-active' : '');
    div.innerHTML = `
      <div class="qi-top">
        <span>#${p.id_pedido}</span>
        <span class="badge ${ui.badge}">${ui.label}</span>
      </div>
      <div class="qi-restaurant">${p.nombre_restaurante}</div>`;
    div.addEventListener('click', () => {
      estado.pedidoActivoId = p.id_pedido;
      loadAll();
    });
    el.appendChild(div);
  });
}

/* ============================================================
   FICHA DEL PEDIDO
   ============================================================ */
function renderPedidoCard(pedido) {
  const ui = ESTADO_PEDIDO_UI[pedido.estado] || { label: pedido.estado, badge: 'badge-gray' };
  const card = document.getElementById('pedidoCard');

  let html = `
    <div class="badge ${ui.badge}">${ui.label}</div>
    <div class="pc-id">#${pedido.id_pedido} <span>pedido</span></div>
    <p class="pc-restaurant">${pedido.nombre_restaurante} · ${pedido.cliente}</p>
    <div class="pc-row"><span class="pc-label">Total</span><span class="pc-value">${fmtARS.format(pedido.total)}</span></div>
    <div class="pc-row"><span class="pc-label">Restaurante</span><span class="pc-value">#${pedido.id_restaurante}</span></div>
    <div class="pc-row"><span class="pc-label">Coordenadas</span><span class="pc-value">${pedido.latitud_restaurante.toFixed(4)}, ${pedido.longitud_restaurante.toFixed(4)}</span></div>`;

  if (pedido.estado === 'listo_para_enviar') {
    html += `<button id="assignBtn" class="btn-assign">Asignar repartidor automáticamente</button>`;
  } else if (pedido.id_repartidor) {
    const rep = estado.repartidores.find(r => r.id_repartidor === pedido.id_repartidor);
    if (rep) {
      const dist = haversineKm(
        pedido.latitud_restaurante, pedido.longitud_restaurante,
        rep.latitud, rep.longitud
      );
      html += `
        <div class="assigned-card">
          <div class="avatar">${initials(rep.nombre)}</div>
          <div>
            <div class="ac-name">${rep.nombre}</div>
            <div class="ac-meta">#${rep.id_repartidor} · ${dist.toFixed(1)} km del restaurante</div>
          </div>
        </div>`;
    }
  }

  card.innerHTML = html;
  const btn = document.getElementById('assignBtn');
  if (btn) btn.addEventListener('click', handleAsignar);
}

/* ---- Manejo del banner de error ---- */
function showError(msg) {
  const el = document.getElementById('errorBanner');
  el.textContent = '⚠ ' + msg;
  el.classList.remove('hidden');
}
function hideError() {
  document.getElementById('errorBanner').classList.add('hidden');
}

/* ============================================================
   TABLA DE REPARTIDORES
   ============================================================ */
function renderTable(pedido, repartidores, chosenId = null) {
  const body = document.getElementById('repTableBody');
  body.innerHTML = '';

  repartidores
    .slice()
    .sort((a, b) =>
      haversineKm(pedido.latitud_restaurante, pedido.longitud_restaurante, a.latitud, a.longitud) -
      haversineKm(pedido.latitud_restaurante, pedido.longitud_restaurante, b.latitud, b.longitud)
    )
    .forEach(r => {
      const dist = haversineKm(
        pedido.latitud_restaurante, pedido.longitud_restaurante,
        r.latitud, r.longitud
      );
      const ui = ESTADO_REPARTIDOR_UI[r.estado] || { label: r.estado, badge: 'badge-gray' };
      const dentro = dist <= RADIO_MAXIMO_KM;
      const tr = document.createElement('tr');
      if (r.id_repartidor === chosenId) tr.classList.add('row-chosen');
      tr.innerHTML = `
        <td>#${r.id_repartidor}</td>
        <td>${r.nombre}</td>
        <td><span class="badge ${ui.badge}">${ui.label}</span></td>
        <td>${r.vehiculo}</td>
        <td>${dist.toFixed(1)} km ${dentro ? '' : '<span class="muted">· fuera de radio</span>'}</td>`;
      body.appendChild(tr);
    });
}

/* ============================================================
   RADAR SVG (sin librerías externas)
   ============================================================ */
const RADAR_SIZE      = 560;
const RADAR_CENTER    = 280;
const RADAR_DISPLAY_KM = 5;
const RADAR_PX_PER_KM  = 44;
const KM_PER_DEG_LAT   = 110.574;

/** Crea un elemento SVG con los atributos dados. */
function svgEl(tag, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

/**
 * Proyecta coordenadas geográficas a píxeles del radar SVG.
 * El punto (lat0, lon0) es el centro (restaurante).
 */
function projectToRadar(lat0, lon0, lat, lon) {
  const kmPerDegLon = 111.320 * Math.cos(lat0 * Math.PI / 180);
  const dxKm = (lon - lon0) * kmPerDegLon;
  const dyKm = (lat - lat0) * KM_PER_DEG_LAT;
  let x = dxKm * RADAR_PX_PER_KM;
  let y = -dyKm * RADAR_PX_PER_KM;
  const maxR = RADAR_DISPLAY_KM * RADAR_PX_PER_KM * 0.97;
  const r = Math.sqrt(x * x + y * y);
  if (r > maxR) { const f = maxR / r; x *= f; y *= f; }
  return { x: RADAR_CENTER + x, y: RADAR_CENTER + y };
}

/** Renderiza el radar completo para un pedido y sus repartidores. */
function renderRadar(pedido, repartidores) {
  const svg = document.getElementById('radarSvg');
  svg.innerHTML = '';
  const lat0 = pedido.latitud_restaurante, lon0 = pedido.longitud_restaurante;

  // Anillos de distancia (1..5 km); el de 3 km marca el umbral de asignación
  for (let km = 1; km <= RADAR_DISPLAY_KM; km++) {
    svg.appendChild(svgEl('circle', {
      cx: RADAR_CENTER, cy: RADAR_CENTER, r: km * RADAR_PX_PER_KM,
      class: 'radar-ring' + (km === RADIO_MAXIMO_KM ? ' threshold' : ''),
    }));
  }

  // Ejes
  svg.appendChild(svgEl('line', { x1: RADAR_CENTER - 240, y1: RADAR_CENTER, x2: RADAR_CENTER + 240, y2: RADAR_CENTER, class: 'radar-axis' }));
  svg.appendChild(svgEl('line', { x1: RADAR_CENTER, y1: RADAR_CENTER - 240, x2: RADAR_CENTER, y2: RADAR_CENTER + 240, class: 'radar-axis' }));

  // Barrido ambiental decorativo
  const sweepGroup = svgEl('g', { class: 'radar-sweep' });
  const sweepWedge = svgEl('path', {
    d: `M ${RADAR_CENTER} ${RADAR_CENTER} L ${RADAR_CENTER + 240} ${RADAR_CENTER} A 240 240 0 0 1 ${RADAR_CENTER + 170} ${RADAR_CENTER + 170} Z`,
    fill: 'url(#sweepGradient)',
  });
  sweepGroup.appendChild(sweepWedge);
  svg.appendChild(sweepGroup);

  const defs = svgEl('defs', {});
  defs.innerHTML = `<radialGradient id="sweepGradient"><stop offset="0%" stop-color="#34F5A6" stop-opacity="0.5"/><stop offset="100%" stop-color="#34F5A6" stop-opacity="0"/></radialGradient>`;
  svg.insertBefore(defs, svg.firstChild);

  // Pulso de escaneo (se activa al asignar)
  const pulse = svgEl('circle', { cx: RADAR_CENTER, cy: RADAR_CENTER, r: 6, class: 'radar-scanpulse', id: 'scanPulse' });
  svg.appendChild(pulse);

  // Restaurante (centro del radar)
  svg.appendChild(svgEl('rect', { x: RADAR_CENTER - 7, y: RADAR_CENTER - 7, width: 14, height: 14, rx: 3, class: 'restaurant-icon' }));
  const restLabel = svgEl('text', { x: RADAR_CENTER, y: RADAR_CENTER + 22, 'text-anchor': 'middle', class: 'blip-label' });
  restLabel.textContent = pedido.nombre_restaurante;
  svg.appendChild(restLabel);

  // Repartidores
  repartidores.forEach(r => {
    const { x, y } = projectToRadar(lat0, lon0, r.latitud, r.longitud);
    const blip = svgEl('circle', { cx: x, cy: y, r: 7, class: 'blip ' + r.estado, id: 'blip-' + r.id_repartidor });
    svg.appendChild(blip);
    const label = svgEl('text', { x, y: y - 12, 'text-anchor': 'middle', class: 'blip-label' });
    label.textContent = r.nombre.split(' ')[0];
    svg.appendChild(label);
  });
}

/** Anima los repartidores disponibles dentro del radio al asignar. */
function pulseDisponiblesEnRadio(pedido) {
  document.getElementById('scanPulse').classList.add('go');
  estado.repartidores
    .filter(r => r.estado === 'disponible')
    .forEach(r => {
      const dist = haversineKm(
        pedido.latitud_restaurante, pedido.longitud_restaurante,
        r.latitud, r.longitud
      );
      if (dist <= RADIO_MAXIMO_KM) {
        const el = document.getElementById('blip-' + r.id_repartidor);
        if (el) el.classList.add('in-range');
      }
    });
}

/** Dibuja la línea y etiqueta de distancia hacia el repartidor elegido. */
function marcarElegido(pedido, elegidoId, distanciaKm) {
  const rep = estado.repartidores.find(r => r.id_repartidor === elegidoId);
  if (!rep) return;
  const svg = document.getElementById('radarSvg');
  const blip = document.getElementById('blip-' + elegidoId);
  if (blip) { blip.classList.remove('disponible', 'in-range'); blip.classList.add('chosen'); }

  const origin = { x: RADAR_CENTER, y: RADAR_CENTER };
  const dest = projectToRadar(
    pedido.latitud_restaurante, pedido.longitud_restaurante,
    rep.latitud, rep.longitud
  );

  const line = svgEl('line', { x1: origin.x, y1: origin.y, x2: dest.x, y2: dest.y, class: 'choice-line' });
  svg.appendChild(line);

  const midX = (origin.x + dest.x) / 2, midY = (origin.y + dest.y) / 2;
  const labelText = `${distanciaKm.toFixed(1)} km`;
  const bg = svgEl('rect', { x: midX - 24, y: midY - 10, width: 48, height: 18, class: 'choice-label-bg choice-line' });
  const label = svgEl('text', { x: midX, y: midY + 3, 'text-anchor': 'middle', class: 'choice-label choice-line' });
  label.textContent = labelText;
  svg.appendChild(bg);
  svg.appendChild(label);

  requestAnimationFrame(() => {
    line.classList.add('show');
    bg.classList.add('show');
    label.classList.add('show');
  });
}

/* ============================================================
   INSPECTOR TÉCNICO (consola / request / response)
   ============================================================ */
function resetInspector() {
  document.getElementById('consolePane').innerHTML =
    '// Los logs de validación, cálculo de Haversine\n' +
    '// y escritura en la base de datos aparecerán aquí\n' +
    '// al presionar "Asignar repartidor automáticamente".';
  document.getElementById('requestPane').textContent = '// JSON enviado por la UI a la capa de backend';
  document.getElementById('responsePane').textContent = '// JSON devuelto por la capa de backend';
}

async function appendLogsTyped(logs) {
  const pane = document.getElementById('consolePane');
  pane.innerHTML = '';
  for (const line of logs) {
    const span = document.createElement('span');
    span.className = 'log-line';
    if (line.startsWith('✓')) span.classList.add('log-ok');
    if (line.startsWith('✗')) span.classList.add('log-err');
    span.textContent = line;
    pane.appendChild(span);
    pane.scrollTop = pane.scrollHeight;
    await sleep(110);
  }
}

/* Tabs del inspector */
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.pane').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(tab.dataset.tab + 'Pane').classList.add('active');
  });
});

/* ============================================================
   ACCIÓN PRINCIPAL: Asignar repartidor
   ============================================================ */
async function handleAsignar() {
  const db = loadDB();
  const pedido = db.pedidos.find(p => p.id_pedido === estado.pedidoActivoId);
  const btn = document.getElementById('assignBtn');
  btn.disabled = true;
  btn.textContent = 'Buscando repartidor cercano…';
  hideError();

  const requestBody = {
    id_pedido: pedido.id_pedido,
    id_restaurante: pedido.id_restaurante,
    latitud_restaurante: pedido.latitud_restaurante,
    longitud_restaurante: pedido.longitud_restaurante,
  };
  document.getElementById('requestPane').textContent = JSON.stringify(requestBody, null, 2);

  pulseDisponiblesEnRadio(pedido);

  const { httpStatus, body } = await backendAsignarRepartidor(requestBody);

  document.getElementById('responsePane').textContent = JSON.stringify(body, null, 2);
  await appendLogsTyped(body.logs || ['(sin logs)']);

  if (httpStatus !== 200) {
    showError(body.mensaje);
    btn.disabled = false;
    btn.textContent = 'Asignar repartidor automáticamente';
    return;
  }

  const dbFresca = loadDB();
  estado.repartidores = dbFresca.repartidores;
  const pedidoActualizado = dbFresca.pedidos.find(p => p.id_pedido === pedido.id_pedido);

  marcarElegido(pedido, body.repartidor_asignado.id_repartidor, body.repartidor_asignado.distancia_km);
  renderPedidoCard(pedidoActualizado);
  renderTable(pedidoActualizado, dbFresca.repartidores, body.repartidor_asignado.id_repartidor);
  renderQueue(dbFresca.pedidos, pedido.id_pedido);
}

/* ---- Botón Reiniciar demo ---- */
document.getElementById('resetBtn').addEventListener('click', async () => {
  await backendReset();
  loadAll();
});

/* ---- Arranque ---- */
loadAll();
