// SQLite storage (bun:sqlite): admin users, sessions and the history of predictions made from the web.
import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = new URL('../data/', import.meta.url);
mkdirSync(dir, { recursive: true });
export const db = new Database(fileURLToPath(new URL('app.db', dir)), { create: true });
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
CREATE INDEX IF NOT EXISTS idx_pred_creado ON predicciones(creado);
`);

// Default account admin / admin (only when there are no users yet)
if (!(db.query('SELECT COUNT(*) AS n FROM usuarios').get() as { n: number }).n) {
  db.query('INSERT INTO usuarios (usuario, clave, creado) VALUES (?, ?, ?)').run('admin', await Bun.password.hash('admin'), Date.now());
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
}

export function guardarPrediccion(p: Prediccion) {
  db.query(`INSERT INTO predicciones (creado, q, q_lag1, q_lag2, q_lag3, q_lag12, pr, pr_acum3, pr_acum6, mes_sig, p20, q_pred, razon, semaforo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(Date.now(), p.q, p.q_lag1, p.q_lag2, p.q_lag3, p.q_lag12, p.pr, p.pr_acum3, p.pr_acum6, p.mes_sig, p.p20, p.q_pred, p.razon, p.semaforo);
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
