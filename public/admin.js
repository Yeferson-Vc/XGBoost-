// Admin dashboard: login, hash views (resumen / historial / ajustes) and calls to the SQLite-backed admin API.
const $ = (s, r = document) => r.querySelector(s);
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const SEM = { rojo: ['t-crit', 'Rojo'], naranja: ['t-warn', 'Naranja'], amarillo: ['t-watch', 'Amarillo'], verde: ['t-ok', 'Verde'], sin_umbral: ['t-none', 'Sin umbral'] };
const VIEWS = ['predecir', 'resumen', 'historial', 'ajustes'];
const TITLES = { predecir: 'Predecir', resumen: 'Resumen', historial: 'Historial', ajustes: 'Ajustes' };
const fmt = (n, d = 2) => n == null ? '–' : Number(n).toLocaleString('es-PE', { maximumFractionDigits: d });
const fecha = (ms) => new Date(ms).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
let filtro = '';
let filas = [];

async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.includes('/auth/')) { mostrarLogin(); throw new Error('Sesión expirada'); }
  if (!res.ok) throw new Error(data.error || 'Error del servidor');
  return data;
}

/* ---------- Theme ---------- */
const iconoTema = () => document.querySelectorAll('[data-theme-toggle] i').forEach((i) => {
  i.className = 'ph-duotone ' + (document.documentElement.dataset.theme === 'dark' ? 'ph-sun' : 'ph-moon-stars');
});
iconoTema();
document.querySelectorAll('[data-theme-toggle]').forEach((b) => b.addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('ay-theme', t); } catch {}
  iconoTema();
}));

/* ---------- Auth ---------- */
function mostrarLogin() { $('#appView').hidden = true; $('#loginView').hidden = false; $('#loginForm [name=usuario]').focus(); }
function mostrarApp(usuario) {
  $('#loginView').hidden = true; $('#appView').hidden = false;
  $('#userName').textContent = usuario; $('#avatar').textContent = usuario.slice(0, 2).toUpperCase();
  render();
}
$('#eye').addEventListener('click', () => {
  const i = $('#loginForm [name=clave]'); const show = i.type === 'password';
  i.type = show ? 'text' : 'password'; $('#eye').setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
  $('#eye i').className = 'ph-duotone ' + (show ? 'ph-eye-slash' : 'ph-eye');
});
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const err = $('#loginErr'); err.hidden = true;
  const body = Object.fromEntries(new FormData(e.target));
  try { await api('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }); e.target.reset(); mostrarApp(body.usuario); }
  catch (ex) { err.textContent = ex.message; err.hidden = false; }
});
$('#logout').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); mostrarLogin(); });

/* ---------- Navigation ---------- */
const vista = () => VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'predecir';
function render() {
  const v = vista();
  document.querySelectorAll('[data-view]').forEach((s) => s.hidden = s.dataset.view !== v);
  document.querySelectorAll('.side-link[href^="#"]').forEach((a) => {
    const on = a.getAttribute('href') === '#' + v; a.classList.toggle('on', on);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  $('#crumb').textContent = TITLES[v];
  cerrarMenu();
  ({ predecir: prepararPrediccion, resumen: cargarResumen, historial: cargarHistorial, ajustes: cargarAjustes })[v]().catch(() => {});
}
addEventListener('hashchange', render);
const cerrarMenu = () => { $('#side').classList.remove('open'); $('#scrim').classList.remove('open'); };
$('#burger').addEventListener('click', () => { $('#side').classList.add('open'); $('#scrim').classList.add('open'); });
$('#scrim').addEventListener('click', cerrarMenu);
addEventListener('keydown', (e) => e.key === 'Escape' && cerrarMenu());
$('#refresh').addEventListener('click', render);

/* ---------- Predecir ---------- */
const SEM_TXT = {
  rojo: 'El caudal estimado queda por debajo del 80 % del umbral P20: déficit severo probable.',
  naranja: 'El caudal estimado queda por debajo del umbral P20: déficit probable.',
  amarillo: 'El caudal estimado está cerca del umbral (hasta 1,2 · P20): vigilar.',
  verde: 'El caudal estimado supera con margen el umbral P20.',
};
const EJEMPLOS = {
  estiaje: { q: 4.2, q_lag1: 5.8, q_lag2: 8.1, q_lag3: 14.5, q_lag12: 4.6, pr: 6, pr_acum3: 28, pr_acum6: 310, mes_sig: 8, p20: 3.4 },
  lluvias: { q: 38, q_lag1: 22, q_lag2: 9, q_lag3: 5, q_lag12: 41, pr: 165, pr_acum3: 360, pr_acum6: 420, mes_sig: 2, p20: 25 },
  seco: { q: 1.6, q_lag1: 2.4, q_lag2: 3.9, q_lag3: 6, q_lag12: 3.1, pr: 2, pr_acum3: 15, pr_acum6: 180, mes_sig: 7, p20: 2.2 },
};
const form = $('#predForm');
let usandoEjemplo = false;
let subcuencas = [];
const marcarEjemplo = (b) => document.querySelectorAll('[data-ej]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
document.querySelectorAll('[data-ej]').forEach((b) => b.addEventListener('click', () => {
  form.elements.tipo_prediccion.value = 'simulacion'; configurarModo();
  form.elements.comid.value = '';
  Object.entries(EJEMPLOS[b.dataset.ej]).forEach(([k, v]) => form.elements[k].value = v);
  marcarEjemplo(b); usandoEjemplo = true; form.requestSubmit();
}));
form.addEventListener('input', () => { usandoEjemplo = false; marcarEjemplo(null); });
form.addEventListener('reset', () => { $('#resBody').hidden = true; $('#resEmpty').hidden = false; $('#predErr').hidden = true; usandoEjemplo = false; marcarEjemplo(null); setTimeout(() => { configurarModo(); actualizarP20(); }); });

async function prepararPrediccion() {
  if (subcuencas.length) return;
  const r = await api('/api/umbrales/subcuencas');
  subcuencas = r.subcuencas || [];
  $('#listaComid').innerHTML = subcuencas.map((s) => `<option value="${s.comid}">COMID ${s.comid}</option>`).join('');
  $('#comidAyuda').textContent = r.estado.cargado
    ? `${r.estado.subcuencas} subcuencas · ${r.estado.registros} umbrales disponibles`
    : 'Catálogo histórico no cargado';
  if (!r.estado.cargado) {
    $('#p20Meta').className = 'inline-msg t-warn';
    $('#p20Meta').textContent = 'No hay datos históricos auténticos importados. Use simulación solo con fines experimentales.';
  }
}

function configurarModo() {
  const sim = form.elements.tipo_prediccion.value === 'simulacion';
  form.classList.toggle('modo-simulacion', sim);
  form.elements.comid.required = !sim;
  form.elements.p20.readOnly = !sim;
  $('#p20Tipo').textContent = sim ? 'editable · experimental' : 'histórico · solo lectura';
  $('#modoNota').className = 'mode-note' + (sim ? ' sim' : '');
  $('#modoNota').innerHTML = sim
    ? '<span class="badge t-sim">SIMULACIÓN</span> El P20 es manual y no representa una referencia histórica validada.'
    : '<span class="badge t-derived">NORMAL</span> El servidor selecciona el P20; el valor del navegador no se utiliza.';
  if (sim) {
    $('#p20Meta').className = 'inline-msg t-sim';
    $('#p20Meta').textContent = 'Modo experimental: ingrese un P20 manual o déjelo vacío para obtener solo el caudal.';
  } else actualizarP20();
}

async function actualizarP20() {
  if (form.elements.tipo_prediccion.value === 'simulacion') return;
  const comid = form.elements.comid.value, mes = form.elements.mes_sig.value;
  form.elements.p20.value = '';
  if (!comid) {
    $('#p20Meta').className = 'inline-msg'; $('#p20Meta').textContent = 'Seleccione un COMID para recuperar el umbral.'; return;
  }
  try {
    const u = await api(`/api/umbrales/${encodeURIComponent(comid)}/${encodeURIComponent(mes)}`);
    form.elements.p20.value = u.p20;
    $('#p20Meta').className = 'inline-msg t-ok';
    $('#p20Meta').textContent = `Periodo ${u.periodo_inicio} a ${u.periodo_fin} · ${u.numero_observaciones} observaciones · ${u.fuente}`;
  } catch (ex) {
    $('#p20Meta').className = 'inline-msg t-warn'; $('#p20Meta').textContent = ex.message;
  }
}
$('#tipoPred').addEventListener('change', configurarModo);
$('#comid').addEventListener('change', actualizarP20);
form.elements.mes_sig.addEventListener('change', actualizarP20);
configurarModo();
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#predErr'); err.hidden = true;
  const body = Object.fromEntries(new FormData(form));
  try { mostrar(body, await api('/api/predecir', { method: 'POST', body: JSON.stringify(body) })); }
  catch (ex) { err.textContent = ex.message; err.hidden = false; }
});
function contar(el, fin, dec) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(fin, dec); return; }
  const t0 = performance.now();
  const tick = (t) => { const p = Math.min(1, (t - t0) / 900); el.textContent = fmt(fin * (1 - Math.pow(1 - p, 3)), dec); if (p < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
function mostrar(inp, out) {
  $('#resEmpty').hidden = true;
  const rb = $('#resBody'); rb.hidden = false; rb.classList.remove('pop'); void rb.offsetWidth; rb.classList.add('pop');
  $('#resMes').textContent = MESES[Number(inp.mes_sig) - 1];
  contar($('#resQ'), out.q_pred, out.q_pred < 10 ? 2 : 1);
  $('#resCambio').textContent = out.cambio_pct == null ? '' :
    `${out.cambio_pct >= 0 ? 'Sube' : 'Baja'} ${fmt(Math.abs(out.cambio_pct), 1)} % respecto al caudal actual (${fmt(Number(inp.q))} m³/s).`;
  const sem = $('#resSem');
  if (out.semaforo) {
    const [cls, label] = SEM[out.semaforo];
    sem.className = `brief ${cls}`; sem.hidden = false;
    $('#resSemTxt').textContent = `Semáforo ${label} · ${fmt(out.razon, 2)} × P20`;
    $('#resSemDesc').textContent = SEM_TXT[out.semaforo];
  } else sem.hidden = true;
  const p20 = out.p20;
  const rows = [['Caudal actual', Number(inp.q), 't-none'], ['Estimado', out.q_pred, out.semaforo ? SEM[out.semaforo][0] : 't-derived']];
  if (p20 !== null) rows.push(['Umbral P20', p20, 't-crit']);
  const max = Math.max(...rows.map((r) => r[1]), 0.001);
  $('#resBars').innerHTML = rows.map(([l, v, c]) =>
    `<div class="bar-row ${c}"><span>${l}</span><span class="track"><i style="width:0%" data-w="${(100 * v / max).toFixed(1)}"></i></span><span class="v">${fmt(v)}</span></div>`).join('');
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelectorAll('#resBars i').forEach((i) => i.style.width = i.dataset.w + '%')));
  const badges = [`<span class="badge t-derived">${out.modelo}</span>`];
  if (inp.tipo_prediccion === 'simulacion') badges.push('<span class="badge t-sim">SIMULACIÓN</span>');
  if (usandoEjemplo) badges.push('<span class="badge t-sim">DATOS DE EJEMPLO</span>');
  if (out.procedencia_umbral) badges.push(`<span class="badge t-none">${out.procedencia_umbral}</span>`);
  if (out.estado_umbral === 'cero_sin_clasificacion') badges.push('<span class="badge t-warn">P20 = 0 · SIN SEMÁFORO</span>');
  $('#resFuente').innerHTML = badges.join(' ');
}

/* ---------- Resumen ---------- */
async function cargarResumen() {
  const r = await api('/api/admin/resumen');
  const cnt = Object.fromEntries(r.semaforos.map((s) => [s.semaforo, s.n]));
  $('#kTotal').textContent = fmt(r.total, 0);
  $('#kHoy').textContent = fmt(r.hoy ?? 0, 0);
  $('#kProm').textContent = r.q_prom == null ? '–' : fmt(r.q_prom);
  $('#kRojo').textContent = fmt(cnt.rojo ?? 0, 0);
  $('#kRojo').closest('.tile').classList.toggle('t-crit', Boolean(cnt.rojo));

  const max = Math.max(1, ...Object.values(cnt));
  $('#semBars').innerHTML = Object.entries(SEM).map(([k, [cls, label]]) =>
    `<div class="bar-row ${cls}"><span>${label}</span><span class="track"><i style="width:${(100 * (cnt[k] ?? 0) / max).toFixed(1)}%"></i></span><span class="v">${cnt[k] ?? 0}</span></div>`).join('');

  // last 14 days, filling the empty ones
  const dias = Object.fromEntries(r.dias.map((d) => [d.dia, d.n]));
  const serie = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86400000);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return [k, dias[k] ?? 0];
  });
  const W = 560, H = 170, top = Math.max(1, ...serie.map((s) => s[1])), bw = W / 14;
  $('#chartDias').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Predicciones por día">
    <line x1="0" x2="${W}" y1="${H - 20}" y2="${H - 20}"/>
    ${serie.map(([k, n], i) => {
      const h = (n / top) * (H - 40);
      return `<rect x="${i * bw + 6}" y="${H - 20 - h}" width="${bw - 12}" height="${h}" rx="3"><title>${k}: ${n}</title></rect>
        ${n ? `<text x="${i * bw + bw / 2}" y="${H - 24 - h}" text-anchor="middle">${n}</text>` : ''}
        ${i % 2 === 0 ? `<text x="${i * bw + bw / 2}" y="${H - 5}" text-anchor="middle">${k.slice(8)}/${k.slice(5, 7)}</text>` : ''}`;
    }).join('')}</svg>`;

  $('#tMeses').innerHTML = r.meses.length
    ? r.meses.map((m) => `<tr><td>${MESES[m.mes_sig - 1]}</td><td class="num">${m.n}</td><td class="num">${fmt(m.q_prom)}</td></tr>`).join('')
    : '<tr><td colspan="3" class="note">Sin datos todavía.</td></tr>';
}

/* ---------- Historial ---------- */
async function cargarHistorial() {
  filas = await api('/api/admin/predicciones?limite=500' + (filtro ? `&semaforo=${filtro}` : ''));
  $('#count').textContent = `${filas.length} registro${filas.length === 1 ? '' : 's'}`;
  $('#histEmpty').hidden = filas.length > 0;
  $('#tHist').innerHTML = filas.map((p) => {
    const [cls, label] = SEM[p.semaforo ?? 'sin_umbral'];
    return `<tr><td class="mono">${fecha(p.creado)}</td><td class="mono">${p.comid ?? 'No registrado'}</td><td>${p.tipo_prediccion ?? 'sin trazabilidad'}</td><td>${MESES[p.mes_sig - 1]}</td>
      <td class="num">${fmt(p.q)}</td><td class="num hide-s">${fmt(p.p20)}</td>
      <td class="num"><b>${fmt(p.q_pred)}</b></td><td><span class="badge ${cls}">${label}</span></td>
      <td><button class="del" data-id="${p.id}" aria-label="Borrar registro ${p.id}"><i class="ph-duotone ph-trash" aria-hidden="true"></i></button></td></tr>`;
  }).join('');
}
$('#filtro').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  filtro = b.dataset.f;
  $('#filtro').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  cargarHistorial();
});

function confirmar(titulo, texto) {
  const d = $('#dlg'); $('#dlgTitle').textContent = titulo; $('#dlgText').textContent = texto;
  d.showModal();
  return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue === 'si'), { once: true }));
}
$('#dlg').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close('no'); });

$('#tHist').addEventListener('click', async (e) => {
  const b = e.target.closest('.del'); if (!b) return;
  if (await confirmar('Borrar registro', 'Se eliminará esta predicción del historial.')) {
    await api(`/api/admin/predicciones/${b.dataset.id}`, { method: 'DELETE' }); cargarHistorial();
  }
});
$('#clearAll').addEventListener('click', async () => {
  if (await confirmar('Borrar todo el historial', 'Se eliminarán todas las predicciones guardadas. No se puede deshacer.')) {
    await api('/api/admin/predicciones', { method: 'DELETE' }); cargarHistorial();
  }
});
$('#csv').addEventListener('click', () => {
  const cols = ['id', 'creado', 'comid', 'mes_referencia', 'mes_sig', 'anio_referencia', 'q', 'q_lag1', 'q_lag2', 'q_lag3', 'q_lag12', 'pr', 'pr_acum3', 'pr_acum6', 'p20', 'q_pred', 'razon', 'semaforo', 'modelo', 'procedencia_umbral', 'tipo_prediccion', 'usuario_responsable'];
  const rows = filas.map((p) => cols.map((c) => c === 'creado' ? new Date(p[c]).toISOString() : p[c] ?? '').join(','));
  const blob = new Blob(['﻿' + [cols.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'predicciones_ayacucho.csv' });
  a.click(); URL.revokeObjectURL(a.href);
});

/* ---------- Ajustes ---------- */
async function cargarAjustes() {
  const [m, u] = await Promise.all([fetch('/api/modelo').then((r) => r.json()), api('/api/admin/umbrales/estado')]);
  $('#tModelo').innerHTML = [['Nombre', m.nombre], ['Tipo', m.tipo], ['Árboles', m.arboles], ['Variables', m.variables.length], ['Predice', m.objetivo]]
    .map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  $('#tUmbrales').innerHTML = [
    ['Estado', u.completo ? 'Completo' : u.cargado ? 'Parcial · revisar diagnóstico' : 'No cargado'], ['Registros', `${u.registros ?? 0} / ${u.esperado.registros}`],
    ['Subcuencas', `${u.subcuencas ?? 0} / ${u.esperado.subcuencas}`], ['Periodo', u.cargado ? `${u.periodo_inicio} a ${u.periodo_fin}` : '–'],
    ['Última importación', u.ultima_importacion ? fecha(u.ultima_importacion.creado) : '–'],
  ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
}
$('#pwForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const msg = $('#pwMsg');
  try {
    await api('/api/admin/clave', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    msg.className = 'inline-msg t-ok'; msg.setAttribute('role', 'status'); msg.textContent = 'Contraseña actualizada.'; e.target.reset();
  } catch (ex) { msg.className = 'inline-msg t-crit'; msg.setAttribute('role', 'alert'); msg.textContent = ex.message; }
  msg.hidden = false;
});

/* ---------- Start ---------- */
api('/api/auth/yo').then((u) => mostrarApp(u.usuario)).catch(mostrarLogin);
