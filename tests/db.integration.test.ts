import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

test('migra, conserva 11 predicciones e importa de forma idempotente y persistente', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ay-p20-db-'));
  const ruta = join(dir, 'legacy.db');
  const legacy = new Database(ruta, { create: true });
  legacy.exec(`
    CREATE TABLE usuarios (id INTEGER PRIMARY KEY, usuario TEXT UNIQUE NOT NULL, clave TEXT NOT NULL, creado INTEGER NOT NULL);
    CREATE TABLE sesiones (token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), expira INTEGER NOT NULL);
    CREATE TABLE predicciones (id INTEGER PRIMARY KEY, creado INTEGER NOT NULL,
      q REAL, q_lag1 REAL, q_lag2 REAL, q_lag3 REAL, q_lag12 REAL, pr REAL, pr_acum3 REAL, pr_acum6 REAL,
      mes_sig INTEGER, p20 REAL, q_pred REAL NOT NULL, razon REAL, semaforo TEXT);
  `);
  const ins = legacy.query('INSERT INTO predicciones (creado, mes_sig, q_pred) VALUES (?, ?, ?)');
  for (let i = 0; i < 11; i++) ins.run(Date.now(), 8, 1.5);
  legacy.close();

  process.env.APP_DB_PATH = ruta;
  process.env.AUTO_IMPORT_P20 = '0';
  const modulo = await import(`../server/db.ts?isolated=${Date.now()}`);
  expect((modulo.db.query('SELECT COUNT(*) AS n FROM predicciones').get() as { n: number }).n).toBe(11);
  const anterior = modulo.db.query('SELECT comid, tipo_prediccion FROM predicciones LIMIT 1').get() as Record<string, unknown>;
  expect(anterior.comid).toBeNull();
  expect(anterior.tipo_prediccion).toBeNull();

  const filas = [
    { comid: 101, mes: 7, p20: 0, numero_observaciones: 35, periodo_inicio: '1981-07-01', periodo_fin: '2015-07-01' },
    { comid: 101, mes: 8, p20: 2.5, numero_observaciones: 35, periodo_inicio: '1981-08-01', periodo_fin: '2015-08-01' },
  ];
  const meta = { archivo: 'prueba.json', hash: 'abc', fuente: 'test:aislado', usuarioId: 1 };
  expect(modulo.importarUmbrales(filas, meta)).toMatchObject({ insertados: 2, actualizados: 0 });
  expect(modulo.importarUmbrales(filas, meta)).toMatchObject({ insertados: 0, actualizados: 2 });
  expect((modulo.db.query('SELECT COUNT(*) AS n FROM umbrales_p20').get() as { n: number }).n).toBe(2);
  expect((modulo.obtenerUmbral(101, 7) as { p20: number }).p20).toBe(0);
  modulo.db.close();

  const reabierta = new Database(ruta, { readonly: true });
  expect((reabierta.query('SELECT COUNT(*) AS n FROM predicciones').get() as { n: number }).n).toBe(11);
  expect((reabierta.query('SELECT COUNT(*) AS n FROM umbrales_p20').get() as { n: number }).n).toBe(2);
  reabierta.close();
  delete process.env.APP_DB_PATH;
  delete process.env.AUTO_IMPORT_P20;
  rmSync(dir, { recursive: true, force: true });
});
