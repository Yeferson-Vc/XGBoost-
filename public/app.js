// Front-end logic: theme, hero silhouette, Leaflet map of Ayacucho (+ optional sistema_web.json) and the prediction form.
const $ = (s, r = document) => r.querySelector(s);
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const fmt = (n, d = 2) => n == null || Number.isNaN(n) ? '–' : Number(n).toLocaleString('es-PE', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SEM = {
  rojo: ['t-crit', 'Rojo', 'El caudal estimado queda por debajo del 80 % del umbral P20: déficit severo probable.'],
  naranja: ['t-warn', 'Naranja', 'El caudal estimado queda por debajo del umbral P20: déficit probable.'],
  amarillo: ['t-watch', 'Amarillo', 'El caudal estimado está cerca del umbral (hasta 1,2 · P20): vigilar.'],
  verde: ['t-ok', 'Verde', 'El caudal estimado supera con margen el umbral P20.'],
};
const toneVar = (cls) => getComputedStyle(document.body).getPropertyValue({ 't-crit': '--crit', 't-warn': '--warn', 't-watch': '--watch', 't-ok': '--ok' }[cls] || '--muted').trim();

/* ---------- Theme ---------- */
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const iconoTema = () => { $('#themeBtn i').className = 'ph-duotone ' + (document.documentElement.dataset.theme === 'dark' ? 'ph-sun' : 'ph-moon-stars'); };
iconoTema();
$('#themeBtn').addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = t; store.set('ay-theme', t); iconoTema(); setTiles(); restyleSubs();
});
const nav = $('#nav');
const onScroll = () => nav.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

/* ---------- Stages ---------- */
const ETAPAS = [
  ['Entorno', 'Librerías, carpetas y parámetros'], ['Conocer los datos', 'NetCDF PISCO y shapefile de subcuencas'],
  ['Preparación', 'Recorte de Ayacucho, formato largo, control de calidad'], ['Exploración', 'Régimen, distribución y retraso lluvia–caudal'],
  ['Déficit P20', 'Meses y episodios de sequía hidrológica'], ['Variables', 'Matriz de entrada X y objetivo y'],
  ['División temporal', 'Entrena 1982–2015, prueba 2016–2020'], ['Entrenamiento', 'Validación cruzada, Random Forest y XGBoost'],
  ['Evaluación', 'MAE, RMSE, NSE y F1 de detección'], ['Prescriptivo', 'Semáforo y plan óptimo de intervenciones'],
  ['Exportación', 'Tablas, figuras y sistema_web.json'],
];
$('#etapas').innerHTML = ETAPAS.map(([t, d]) => `<li><b>${t}</b>${d}</li>`).join('');

/* ---------- Map ---------- */
let map, tiles, provLayer, subLayer, geo;
const TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
function setTiles() {
  if (!map) return;
  if (tiles) map.removeLayer(tiles);
  tiles = L.tileLayer(TILE, { maxZoom: 13, attribution: '&copy; OpenStreetMap' }).addTo(map);
}
const css = (v) => getComputedStyle(document.body).getPropertyValue(v).trim();
let seleccion = null;
const provStyle = (f) => {
  const sel = f && f.properties.provincia === seleccion;
  return { color: sel ? css('--nasa-red') : css('--ice'), weight: sel ? 3 : 1.4, fillColor: sel ? css('--nasa-red') : css('--ice'), fillOpacity: subLayer ? 0 : sel ? 0.25 : 0.1 };
};
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function info(title, html) {
  $('#infoTitle').textContent = title; const b = $('#infoBody'); b.innerHTML = html;
  b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
}
const kv = (rows) => `<table class="kv compact"><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td class="num">${v}</td></tr>`).join('')}</tbody></table>`;

const capas = (nombre) => provLayer.getLayers().filter((l) => l.feature.properties.provincia === nombre);
function seleccionar(nombre, volar = true) {
  seleccion = nombre;
  provLayer.setStyle(provStyle);
  document.querySelectorAll('#provChips button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === nombre)));
  const ls = capas(nombre);
  const ha = ls.reduce((t, l) => t + (l.feature.properties.ha || 0), 0);
  const subs = subLayer ? subLayer.getLayers().filter((l) => l.feature.properties._prov === nombre) : [];
  info(nombre, kv([['Departamento', 'Ayacucho'], ['Superficie', `${fmt(ha / 100, 0)} km²`], ...(subs.length ? [['Subcuencas', subs.length]] : [])])
    + (subLayer ? '' : '<p class="note">Cargue <code>sistema_web.json</code> para ver las subcuencas.</p>'));
  if (volar) map.flyToBounds(L.featureGroup(ls).getBounds(), { padding: [40, 40], duration: reduceMotion ? 0 : 1.2, maxZoom: 10 });
}
function verTodo() {
  seleccion = null; provLayer.setStyle(provStyle);
  document.querySelectorAll('#provChips button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  map.flyToBounds(provLayer.getBounds(), { padding: [16, 16], duration: reduceMotion ? 0 : 1.2 });
}

let tourTimer = null;
function tour() {
  const btn = $('#tour');
  if (tourTimer) { clearInterval(tourTimer); tourTimer = null; btn.textContent = 'Recorrido'; return verTodo(); }
  const nombres = [...new Set(geo.features.map((f) => f.properties.provincia))];
  let i = 0; btn.textContent = 'Detener';
  const paso = () => { if (i >= nombres.length) { tour(); return; } seleccionar(nombres[i++]); };
  paso(); tourTimer = setInterval(paso, 2600);
}

async function initMap() {
  geo = await fetch('/ayacucho.geojson').then((r) => r.json());
  drawHero(geo);
  map = L.map('map', { scrollWheelZoom: false, zoomSnap: 0.25 }).setView([-9.5, -75], 5); // start on Peru, fly in when visible
  setTiles();
  provLayer = L.geoJSON(geo, {
    style: provStyle,
    onEachFeature: (f, layer) => {
      layer.bindTooltip(f.properties.provincia, { sticky: true });
      layer.on({
        mouseover: () => layer.setStyle({ weight: 3, fillOpacity: subLayer ? 0 : 0.3 }),
        mouseout: () => provLayer.resetStyle(layer),
        click: () => seleccionar(f.properties.provincia),
      });
    },
  }).addTo(map);
  const nombres = [...new Set(geo.features.map((f) => f.properties.provincia))].sort((a, b) => a.localeCompare(b, 'es'));
  $('#provChips').innerHTML = nombres.map((n) => `<button type="button" aria-pressed="false">${esc(n)}</button>`).join('');
  $('#provChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) seleccionar(b.textContent); });
  $('#verTodo').addEventListener('click', verTodo);
  $('#tour').addEventListener('click', tour);
  let entro = false;
  new IntersectionObserver(([e], o) => {
    if (e.isIntersecting && !entro) { entro = true; o.disconnect(); map.invalidateSize(); map.flyToBounds(provLayer.getBounds(), { padding: [16, 16], duration: reduceMotion ? 0 : 2 }); }
  }, { threshold: 0.35 }).observe($('#map'));
}

/* Hero silhouette: drawn stroke by stroke, then one province highlighted at a time */
function drawHero(g) {
  const pts = [];
  const rings = (geom) => geom.type === 'Polygon' ? geom.coordinates : geom.coordinates.flat();
  g.features.forEach((f) => rings(f.geometry).forEach((r) => r.forEach((p) => pts.push(p))));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180);
  const s = Math.min(380 / ((x1 - x0) * k), 420 / (y1 - y0));
  const ox = (400 - (x1 - x0) * k * s) / 2, oy = (440 - (y1 - y0) * s) / 2;
  const P = ([x, y]) => `${(ox + (x - x0) * k * s).toFixed(1)},${(oy + (y1 - y) * s).toFixed(1)}`;
  const svg = $('#heroMap');
  svg.innerHTML = g.features.map((f, i) =>
    `<path pathLength="1" style="--d:${(0.3 + i * 0.09).toFixed(2)}s" data-p="${esc(f.properties.provincia)}" d="${rings(f.geometry).map((r) => 'M' + r.map(P).join('L') + 'Z').join('')}"><title>${esc(f.properties.provincia)}</title></path>`).join('')
    + '<text id="heroLabel" text-anchor="middle"></text>';
  if (reduceMotion) return;
  const nombres = [...new Set(g.features.map((f) => f.properties.provincia))];
  const label = $('#heroLabel');
  let i = 0;
  setTimeout(() => setInterval(() => {
    const n = nombres[i++ % nombres.length];
    const ps = [...svg.querySelectorAll('path')];
    ps.forEach((p) => p.classList.toggle('hot', p.dataset.p === n));
    const bb = ps.filter((p) => p.dataset.p === n).map((p) => p.getBBox()).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    label.textContent = n; label.setAttribute('x', bb.x + bb.width / 2); label.setAttribute('y', bb.y + bb.height / 2 + 4);
    label.classList.remove('show'); void label.getBBox(); requestAnimationFrame(() => label.classList.add('show'));
  }, 2200), 2600);
}

/* sistema_web.json overlay */
function subStyle(f) {
  const c = toneVar((SEM[f.properties.semaforo] || [])[0]);
  return { color: c, weight: 0.6, fillColor: c, fillOpacity: 0.55 };
}
function restyleSubs() { if (subLayer) subLayer.setStyle(subStyle); if (provLayer) provLayer.setStyle(provStyle); }

function sparkline(serie) {
  if (!serie || !serie.fechas || !serie.fechas.length) return '';
  const all = [...serie.obs, ...serie.pred, ...serie.p20].filter((v) => v != null);
  const max = Math.max(...all, 0.001), n = serie.fechas.length, W = 300, H = 110;
  const line = (arr) => arr.map((v, i) => v == null ? '' : `${i && arr[i - 1] != null ? 'L' : 'M'}${(i * W / Math.max(n - 1, 1)).toFixed(1)},${(H - 6 - (v / max) * (H - 12)).toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Caudal observado y estimado">
    <path class="thr" d="${line(serie.p20)}"/><path class="obs" d="${line(serie.obs)}"/><path class="pred" d="${line(serie.pred)}"/></svg>
    <div class="spark-leg"><span><i></i>Referencia</span><span><i class="p"></i>Estimado</span><span><i class="u"></i>P20</span></div>
    <p class="meta">${esc(serie.fechas[0])} a ${esc(serie.fechas[n - 1])} · m³/s</p>`;
}

function subInfo(p) {
  const [cls, label] = SEM[p.semaforo] || ['t-none', p.semaforo];
  info(`Subcuenca ${p.comid}`, `<p><span class="badge ${cls}">${esc(label).toUpperCase()}</span> <span class="badge t-real">ARCHIVO</span></p>` + kv([
    ['Cuenca', esc(p.cuenca ?? '–')], ['Área', `${fmt(p.area_km2, 1)} km²`], ['En Ayacucho', `${fmt(p.pct_ayacucho, 1)} %`],
    ['Meses en déficit', `${fmt(p.pct_deficit, 1)} %`], ['Episodio más largo', `${p.dur_max ?? '–'} meses`],
    ['Caudal mediano', `${fmt(p.q_mediano)} m³/s`], ['Pred / P20', fmt(p.razon, 2)],
    ['Peligro H', fmt(p.H, 3)], ['Exposición E', fmt(p.E, 3)], ['Alerta A', fmt(p.A, 2)], ['Riesgo R', fmt(p.R, 4)],
  ]) + sparkline(p.serie));
}

function provinceOf(feature) {
  try {
    const c = L.geoJSON(feature).getBounds().getCenter();
    const hit = provLayer.getLayers().find((l) => pointInLayer([c.lng, c.lat], l.feature.geometry));
    return hit ? hit.feature.properties.provincia : null;
  } catch { return null; }
}
function pointInLayer([x, y], geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  return polys.some((poly) => {
    let inside = false;
    const r = poly[0];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
    }
    return inside;
  });
}

$('#fileJson').addEventListener('change', async (e) => {
  const file = e.target.files[0]; const err = $('#fileErr'); err.hidden = true;
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.subcuencas) || !data.subcuencas.length || !data.subcuencas[0].geom) throw new Error('El archivo no tiene la lista "subcuencas" con geometrías.');
    const fc = { type: 'FeatureCollection', features: data.subcuencas.map(({ geom, ...p }) => ({ type: 'Feature', properties: p, geometry: geom })) };
    if (subLayer) map.removeLayer(subLayer);
    subLayer = L.geoJSON(fc, {
      style: subStyle,
      onEachFeature: (f, layer) => {
        f.properties._prov = provinceOf(f);
        layer.bindTooltip(`COMID ${f.properties.comid} · ${(SEM[f.properties.semaforo] || [, f.properties.semaforo])[1]}`, { sticky: true });
        layer.on('click', () => subInfo(f.properties));
      },
    }).addTo(map);
    provLayer.bringToFront(); provLayer.setStyle(provStyle);
    provLayer.eachLayer((l) => l.options.interactive = false);
    provLayer.getLayers().forEach((l) => l.getElement && l.getElement()?.style.setProperty('pointer-events', 'none'));
    $('#mapLegend').hidden = false;
    const cnt = {}; data.subcuencas.forEach((s) => cnt[s.semaforo] = (cnt[s.semaforo] || 0) + 1);
    const r = data.resumen || {};
    info(`Semáforo ${data.mes_alerta ?? ''}`, kv([
      ['Periodo', esc(data.periodo ?? '–')], ['Subcuencas', data.subcuencas.length],
      ...Object.keys(SEM).map((k) => [SEM[k][1], cnt[k] || 0]),
      ...(r.pct_meses_deficit != null ? [['Meses en déficit', `${fmt(r.pct_meses_deficit, 1)} %`]] : []),
      ...(r.episodios != null ? [['Episodios', r.episodios]] : []),
      ...(r.nse_rf != null ? [['NSE Random Forest', fmt(r.nse_rf, 3)]] : []),
      ...(r.f1_rf != null ? [['F1 detección', fmt(r.f1_rf, 3)]] : []),
    ]) + '<p class="note">Toque una subcuenca para ver su detalle.</p>');
  } catch (ex) {
    err.textContent = ex instanceof SyntaxError ? 'El archivo no es un JSON válido.' : ex.message; err.hidden = false;
  }
});

/* ---------- Motion: count-up and scroll reveal ---------- */
function contar(el, fin, dec = 0, ms = 1100) {
  if (reduceMotion) { el.textContent = dec ? fmt(fin, dec) : String(fin); return; }
  const t0 = performance.now();
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3);
    el.textContent = dec ? fmt(fin * e, dec) : String(Math.round(fin * e));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  io.unobserve(e.target);
  if (e.target.dataset.count) contar(e.target, Number(e.target.dataset.count), 0, 1400);
  else e.target.classList.add('in');
}), { threshold: 0.15 });
document.querySelectorAll('[data-count]').forEach((el) => { el.textContent = '0'; io.observe(el); });
document.querySelectorAll('.sec-head, .pcard, .map-grid, .steps li, .two > .panel, .limits li, .mb-grid > div').forEach((el) => {
  const hermanos = [...el.parentElement.children].indexOf(el);
  el.classList.add('reveal'); el.style.setProperty('--d', `${Math.min(hermanos, 8) * 0.07}s`); io.observe(el);
});

fetch('/api/modelo').then((r) => r.json()).then((m) => { if (m.arboles) $('#nTrees').dataset.count = m.arboles; }).catch(() => {});
initMap().catch(() => info('Mapa no disponible', '<p class="note">No se pudo cargar el límite de Ayacucho.</p>'));
