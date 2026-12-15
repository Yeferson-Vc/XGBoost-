import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'ay-p20-api-'));
const db = join(dir, 'api.db');
const port = 32173;
let proc: ReturnType<typeof Bun.spawn>;
let cookie = '';

async function iniciar() {
  proc = Bun.spawn([process.execPath, 'run', 'server/index.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, APP_DB_PATH: db, PORT: String(port) }, stdout: 'pipe', stderr: 'pipe',
  });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/api/modelo`)).ok) return; } catch {}
    await Bun.sleep(50);
  }
  throw new Error('El servidor de prueba no inició');
}
const api = (ruta: string, init: RequestInit = {}) => fetch(`http://127.0.0.1:${port}${ruta}`, {
  ...init, headers: { 'Content-Type': 'application/json', cookie, ...(init.headers || {}) },
});

beforeAll(async () => {
  await iniciar();
  const login = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ usuario: 'admin', clave: 'admin' }) });
  cookie = login.headers.get('set-cookie')?.split(';')[0] || '';
  expect(login.ok).toBeTrue();
});
afterAll(async () => {
  if (proc) { proc.kill(); await proc.exited; }
  for (let i = 0; i < 10; i++) {
    try { rmSync(dir, { recursive: true, force: true }); break; }
    catch (e) { if (i === 9) throw e; await Bun.sleep(50); }
  }
});

test('instalación limpia: autocarga, consulta, predicción y persistencia tras reinicio', async () => {
  const estado = await (await api('/api/admin/umbrales/estado')).json();
  expect(estado.registros).toBe(1548);
  expect(estado.subcuencas).toBe(129);
  expect(estado.completo).toBeTrue();
  const umbral = await (await api('/api/umbrales/3060/8')).json();
  expect(umbral.p20).toBe(3.8800000667572023);

  const entradas = { q: 4.2, q_lag1: 5.8, q_lag2: 8.1, q_lag3: 14.5, q_lag12: 4.6,
    pr: 6, pr_acum3: 28, pr_acum6: 310, mes_sig: 8, comid: 3060, tipo_prediccion: 'normal', p20: 999 };
  const normal = await api('/api/predecir', { method: 'POST', body: JSON.stringify(entradas) });
  expect(normal.ok).toBeTrue();
  const resultado = await normal.json();
  expect(resultado.p20).toBe(3.8800000667572023); // el P20 enviado por el cliente fue ignorado
  expect(resultado.modelo).toContain('XGBoost');

  const falta = await api('/api/predecir', { method: 'POST', body: JSON.stringify({ ...entradas, comid: 999999 }) });
  expect(falta.status).toBe(422);
  const cero = await api('/api/predecir', { method: 'POST', body: JSON.stringify({ ...entradas, comid: '', tipo_prediccion: 'simulacion', p20: 0 }) });
  const rcero = await cero.json();
  expect(rcero.semaforo).toBeNull();
  expect(rcero.estado_umbral).toBe('cero_sin_clasificacion');

  const hist = await (await api('/api/admin/predicciones?limite=50')).json();
  expect(hist).toHaveLength(2);
  expect(hist[0].usuario_responsable).toBe('admin');
  expect(hist[1].comid).toBe(3060);

  proc.kill(); await proc.exited; await iniciar();
  const despues = await (await api('/api/admin/umbrales/estado')).json();
  expect(despues.registros).toBe(1548);
  const hist2 = await (await api('/api/admin/predicciones?limite=50')).json();
  expect(hist2).toHaveLength(2);
});
