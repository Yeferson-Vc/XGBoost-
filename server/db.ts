// SQLite storage (bun:sqlite): admin users, sessions and the history of predictions made from the web.
import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FUENTE_P20, validarUmbrales, type UmbralP20Entrada } from './p20';

const dir = new URL('../data/', import.meta.url);
const dbPath = process.env.APP_DB_PATH ? resolve(process.env.APP_DB_PATH) : fileURLToPath(new URL('app.db', dir));
mkdirSync(dirname(dbPath), { recursive: true });
export const db = new Database(dbPath, { create: true });
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY, usuario TEXT UNIQUE NOT NULL, clave TEXT NOT NULL, creado INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sesiones (
  token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, expira INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS predicciones (
  id INTEGER PRIMARY KEY, creado INTEGER NOT NULL,
  q REAL, q_lag1 REAL, q_lag2 REAL, q_lag3 REAL, q_lag12 REAL,
  pr REAL, pr_acum3 REAL, pr_acum6 REAL, mes_sig INTEGER, p20 REAL,
  q_pred REAL NOT NULL, razon REAL, semaforo TEXT
);
CREATE TABLE IF NOT EXISTS umbrales_p20 (
  comid INTEGER NOT NULL, mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
  p20 REAL NOT NULL CHECK (p20 >= 0), numero_observaciones INTEGER NOT NULL CHECK (numero_observaciones > 0),
  periodo_inicio TEXT NOT NULL, periodo_fin TEXT NOT NULL,
  fuente TEXT NOT NULL, archivo_origen TEXT NOT NULL, hash_sha256 TEXT NOT NULL,
  importado INTEGER NOT NULL, importado_por INTEGER REFERENCES usuarios(id),
  PRIMARY KEY (comid, mes)
);
CREATE TABLE IF NOT EXISTS importaciones_umbrales (
  id INTEGER PRIMARY KEY, creado INTEGER NOT NULL, usuario_id INTEGER REFERENCES usuarios(id),
  archivo TEXT NOT NULL, hash_sha256 TEXT NOT NULL, registros INTEGER NOT NULL, subcuencas INTEGER NOT NULL,
  periodo_inicio TEXT NOT NULL, periodo_fin TEXT NOT NULL, insertados INTEGER NOT NULL, actualizados INTEGER NOT NULL,
  estado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pred_creado ON predicciones(creado);
CREATE INDEX IF NOT EXISTS idx_umbral_comid ON umbrales_p20(comid);
`);

// Additive migration: previous predictions are retained with NULL traceability fields.
const columnasPred = new Set((db.query('PRAGMA table_info(predicciones)').all() as { name: string }[]).map((c) => c.name));
const migraciones: Record<string, string> = {
  comid: 'INTEGER', mes_referencia: 'INTEGER', anio_referencia: 'INTEGER',
  modelo: 'TEXT', procedencia_umbral: 'TEXT', tipo_prediccion: 'TEXT',
  usuario_id: 'INTEGER', usuario_responsable: 'TEXT',
};
for (const [nombre, tipo] of Object.entries(migraciones)) {
  if (!columnasPred.has(nombre)) db.exec(`ALTER TABLE predicciones ADD COLUMN ${nombre} ${tipo}`);
}

// Default account admin / admin (only when there are no users yet)
if (!(db.query('SELECT COUNT(*) AS n FROM usuarios').get() as { n: number }).n) {
  db.query('INSERT INTO usuarios (usuario, clave, creado) VALUES (?, ?, ?)').run('admin', await Bun.password.hash('admin'), Date.now());
}

// A fresh installation seeds the authentic, versioned catalog. Existing catalogs are never overwritten at startup.
if (process.env.AUTO_IMPORT_P20 !== '0' && !(db.query('SELECT COUNT(*) AS n FROM umbrales_p20').get() as { n: number }).n) {
  const nombre = 'umbrales_p20_1981_2015.json';
  const archivo = Bun.file(new URL(`../datasets/${nombre}`, import.meta.url));
  if (!(await archivo.exists())) throw new Error(`Falta el catálogo P20 incluido: datasets/${nombre}`);
  const contenido = await archivo.text();
  const filas = validarUmbrales(JSON.parse(contenido));
  const comids = new Set(filas.map((f) => f.comid));
  const positivos = filas.filter((f) => f.p20 > 0).length;
  const ceros = filas.filter((f) => f.p20 === 0).length;
  const referencia = filas.find((f) => f.comid === 3060 && f.mes === 8)?.p20;
  if (filas.length !== 1548 || comids.size !== 129 || filas.some((f) => f.numero_observaciones !== 35)
      || positivos !== 1536 || ceros !== 12 || referencia !== 3.8800000667572023) {
    throw new Error('El catálogo P20 incluido no coincide con la auditoría histórica esperada');
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(contenido));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const admin = db.query('SELECT id FROM usuarios ORDER BY id LIMIT 1').get() as { id: number };
  importarUmbrales(filas, { archivo: nombre, hash, fuente: FUENTE_P20, usuarioId: admin.id });
}

const SESION_MS = 8 * 60 * 60 * 1000;

export async function login(usuario: string, clave: string): Promise<string | null> {
  const u = db.query('SELECT id, clave FROM usuarios WHERE usuario = ?').get(usuario) as { id: number; clave: string } | null;
  if (!u || !(await Bun.password.verify(clave, u.clave))) return null;
  const token = crypto.randomUUID() + crypto.randomUUID();
  db.query('DELETE FROM sesiones WHERE expira < ?').run(Date.now());
  db.query('INSERT INTO sesiones (token, usuario_id, expira) VALUES (?, ?, ?)').run(token, u.id, Date.now() + SESION_MS);
  return token;
}

export function sesion(token: string | undefined): { id: number; usuario: string } | null {
  if (!token) return null;
  return db.query(`SELECT u.id, u.usuario FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
                   WHERE s.token = ? AND s.expira > ?`).get(token, Date.now()) as { id: number; usuario: string } | null;
}

export const logout = (token: string) => db.query('DELETE FROM sesiones WHERE token = ?').run(token);

export async function cambiarClave(id: number, actual: string, nueva: string): Promise<boolean> {
  const u = db.query('SELECT clave FROM usuarios WHERE id = ?').get(id) as { clave: string } | null;
  if (!u || !(await Bun.password.verify(actual, u.clave))) return false;
  db.query('UPDATE usuarios SET clave = ? WHERE id = ?').run(await Bun.password.hash(nueva), id);
  return true;
}

export interface Prediccion {
  q: number; q_lag1: number; q_lag2: number; q_lag3: number; q_lag12: number;
  pr: number; pr_acum3: number; pr_acum6: number; mes_sig: number; p20: number | null;
  q_pred: number; razon: number | null; semaforo: string | null;
  comid: number | null; mes_referencia: number; anio_referencia: number | null;
  modelo: string; procedencia_umbral: string | null; tipo_prediccion: string;
  usuario_id: number; usuario_responsable: string;
}

export function guardarPrediccion(p: Prediccion) {
  db.query(`INSERT INTO predicciones
    (creado, q, q_lag1, q_lag2, q_lag3, q_lag12, pr, pr_acum3, pr_acum6, mes_sig, p20, q_pred, razon, semaforo,
     comid, mes_referencia, anio_referencia, modelo, procedencia_umbral, tipo_prediccion, usuario_id, usuario_responsable)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(Date.now(), p.q, p.q_lag1, p.q_lag2, p.q_lag3, p.q_lag12, p.pr, p.pr_acum3, p.pr_acum6, p.mes_sig,
      p.p20, p.q_pred, p.razon, p.semaforo, p.comid, p.mes_referencia, p.anio_referencia, p.modelo,
      p.procedencia_umbral, p.tipo_prediccion, p.usuario_id, p.usuario_responsable);
}

export interface MetaImportacion { archivo: string; hash: string; fuente: string; usuarioId: number }

export function importarUmbrales(filas: UmbralP20Entrada[], meta: MetaImportacion) {
  const existe = db.query('SELECT 1 AS ok FROM umbrales_p20 WHERE comid = ? AND mes = ?');
  const upsert = db.query(`INSERT INTO umbrales_p20
    (comid, mes, p20, numero_observaciones, periodo_inicio, periodo_fin, fuente, archivo_origen, hash_sha256, importado, importado_por)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(comid, mes) DO UPDATE SET p20=excluded.p20, numero_observaciones=excluded.numero_observaciones,
      periodo_inicio=excluded.periodo_inicio, periodo_fin=excluded.periodo_fin, fuente=excluded.fuente,
      archivo_origen=excluded.archivo_origen, hash_sha256=excluded.hash_sha256,
      importado=excluded.importado, importado_por=excluded.importado_por`);
  let insertados = 0, actualizados = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const ahora = Date.now();
    for (const f of filas) {
      (existe.get(f.comid, f.mes) ? actualizados++ : insertados++);
      upsert.run(f.comid, f.mes, f.p20, f.numero_observaciones, f.periodo_inicio, f.periodo_fin,
        meta.fuente, meta.archivo, meta.hash, ahora, meta.usuarioId);
    }
    const comids = new Set(filas.map((f) => f.comid)).size;
    const inicio = filas.reduce((a, f) => f.periodo_inicio < a ? f.periodo_inicio : a, filas[0].periodo_inicio);
    const fin = filas.reduce((a, f) => f.periodo_fin > a ? f.periodo_fin : a, filas[0].periodo_fin);
    db.query(`INSERT INTO importaciones_umbrales
      (creado, usuario_id, archivo, hash_sha256, registros, subcuencas, periodo_inicio, periodo_fin, insertados, actualizados, estado)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completada')`)
      .run(ahora, meta.usuarioId, meta.archivo, meta.hash, filas.length, comids, inicio, fin, insertados, actualizados);
    db.exec('COMMIT');
    return { registros: filas.length, subcuencas: comids, insertados, actualizados, hash_sha256: meta.hash };
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export function listarSubcuencas() {
  return db.query(`SELECT comid, COUNT(*) AS meses, MIN(periodo_inicio) AS periodo_inicio, MAX(periodo_fin) AS periodo_fin
                   FROM umbrales_p20 GROUP BY comid ORDER BY comid`).all();
}

export function obtenerUmbral(comid: number, mes: number) {
  return db.query(`SELECT comid, mes, p20, numero_observaciones, periodo_inicio, periodo_fin, fuente,
                          archivo_origen, hash_sha256, importado
                   FROM umbrales_p20 WHERE comid = ? AND mes = ?`).get(comid, mes);
}

export function estadoUmbrales() {
  const resumen = db.query(`SELECT COUNT(*) AS registros, COUNT(DISTINCT comid) AS subcuencas,
    MIN(periodo_inicio) AS periodo_inicio, MAX(periodo_fin) AS periodo_fin,
    MIN(numero_observaciones) AS observaciones_min, MAX(numero_observaciones) AS observaciones_max
    FROM umbrales_p20`).get() as Record<string, unknown>;
  const ultima = db.query('SELECT * FROM importaciones_umbrales ORDER BY id DESC LIMIT 1').get();
  const cargado = Number(resumen.registros) > 0;
  const completo = Number(resumen.registros) === 1548 && Number(resumen.subcuencas) === 129
    && Number(resumen.observaciones_min) === 35 && Number(resumen.observaciones_max) === 35;
  return { cargado, completo, esperado: { registros: 1548, subcuencas: 129, observaciones_por_mes: 35 }, ...resumen, ultima_importacion: ultima ?? null };
}

export function resumen() {
  const tot = db.query(`SELECT COUNT(*) AS total, AVG(q_pred) AS q_prom, MAX(creado) AS ultima,
                        SUM(creado > ?) AS hoy FROM predicciones`).get(Date.now() - 86400000);
  const sem = db.query(`SELECT COALESCE(semaforo, 'sin_umbral') AS semaforo, COUNT(*) AS n FROM predicciones GROUP BY 1`).all();
  const meses = db.query('SELECT mes_sig, COUNT(*) AS n, AVG(q_pred) AS q_prom FROM predicciones GROUP BY mes_sig ORDER BY mes_sig').all();
  const dias = db.query(`SELECT strftime('%Y-%m-%d', creado / 1000, 'unixepoch', 'localtime') AS dia, COUNT(*) AS n
                         FROM predicciones WHERE creado > ? GROUP BY dia ORDER BY dia`).all(Date.now() - 14 * 86400000);
  return { ...(tot as object), semaforos: sem, meses, dias };
}

export function listar(limite: number, semaforo?: string) {
  const lim = Math.min(Math.max(limite || 100, 1), 1000);
  return semaforo
    ? db.query('SELECT * FROM predicciones WHERE COALESCE(semaforo, \'sin_umbral\') = ? ORDER BY creado DESC LIMIT ?').all(semaforo, lim)
    : db.query('SELECT * FROM predicciones ORDER BY creado DESC LIMIT ?').all(lim);
}

export const borrar = (id: number) => db.query('DELETE FROM predicciones WHERE id = ?').run(id).changes > 0;
export const borrarTodo = () => db.query('DELETE FROM predicciones').run().changes;
