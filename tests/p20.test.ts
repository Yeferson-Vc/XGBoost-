import { describe, expect, test } from 'bun:test';
import { clasificarP20, leerCatalogo, validarUmbrales } from '../server/p20';
import { readFileSync } from 'node:fs';

describe('reglas P20', () => {
  test('clasifica los cuatro colores en sus cortes exactos', () => {
    expect(clasificarP20(7.99, 10).semaforo).toBe('rojo');
    expect(clasificarP20(8, 10).semaforo).toBe('naranja');
    expect(clasificarP20(10, 10).semaforo).toBe('amarillo');
    expect(clasificarP20(12, 10).semaforo).toBe('verde');
  });

  test('P20 cero conserva la referencia sin inventar razón ni semáforo', () => {
    expect(clasificarP20(0, 0)).toEqual({ razon: null, semaforo: null, estado: 'cero_sin_clasificacion' });
  });

  test('valida JSON y CSV con trazabilidad', () => {
    const fila = { comid: 101, mes: 8, p20: 2.5, numero_observaciones: 35, periodo_inicio: '1981-08-01', periodo_fin: '2015-08-01' };
    expect(validarUmbrales([fila])).toEqual([fila]);
    const csv = 'comid,mes,p20,numero_observaciones,periodo_inicio,periodo_fin\n101,8,2.5,35,1981-08-01,2015-08-01';
    expect(leerCatalogo(csv, 'csv')).toEqual([fila]);
  });

  test('rechaza duplicados, negativos y periodos fuera de la base histórica', () => {
    const fila = { comid: 101, mes: 8, p20: 2.5, numero_observaciones: 35, periodo_inicio: '1981-08-01', periodo_fin: '2015-08-01' };
    expect(() => validarUmbrales([fila, fila])).toThrow(/duplicada/);
    expect(() => validarUmbrales([{ ...fila, p20: -1 }])).toThrow(/P20 inválido/);
    expect(() => validarUmbrales([{ ...fila, periodo_fin: '2016-08-01' }])).toThrow(/1981–2015/);
  });

  test('XGBoost mantiene sus 11 variables y es independiente del P20 y COMID', () => {
    const modelo = JSON.parse(readFileSync(new URL('../server/model.json', import.meta.url), 'utf8'));
    expect(modelo.features).toHaveLength(11);
    expect(modelo.features).not.toContain('p20');
    expect(modelo.features).not.toContain('comid');
  });

  test('el catálogo versionado coincide con la auditoría auténtica', () => {
    const datos = JSON.parse(readFileSync(new URL('../datasets/umbrales_p20_1981_2015.json', import.meta.url), 'utf8'));
    const filas = validarUmbrales(datos);
    expect(filas).toHaveLength(1548);
    expect(new Set(filas.map((f) => f.comid)).size).toBe(129);
    expect(filas.filter((f) => f.p20 > 0)).toHaveLength(1536);
    expect(filas.filter((f) => f.p20 === 0)).toHaveLength(12);
    expect(filas.find((f) => f.comid === 3060 && f.mes === 8)?.p20).toBe(3.8800000667572023);
  });
});
