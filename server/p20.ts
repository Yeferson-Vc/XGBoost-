export const PERIODO_P20_INICIO = '1981-01-01';
export const PERIODO_P20_FIN = '2015-12-31';
export const FUENTE_P20 = 'datasets:Q.csv:p20_historico_1981_2015';

export type Semaforo = 'rojo' | 'naranja' | 'amarillo' | 'verde';

export interface UmbralP20Entrada {
  comid: number;
  mes: number;
  p20: number;
  numero_observaciones: number;
  periodo_inicio: string;
  periodo_fin: string;
}

export interface ClasificacionP20 {
  razon: number | null;
  semaforo: Semaforo | null;
  estado: 'disponible' | 'cero_sin_clasificacion';
}

export function clasificarP20(qPred: number, p20: number): ClasificacionP20 {
  if (!Number.isFinite(qPred) || qPred < 0) throw new Error('El caudal estimado no es válido');
  if (!Number.isFinite(p20) || p20 < 0) throw new Error('El umbral P20 no es válido');
  if (p20 === 0) return { razon: null, semaforo: null, estado: 'cero_sin_clasificacion' };
  const razon = qPred / p20;
  const semaforo: Semaforo = razon < 0.8 ? 'rojo' : razon < 1 ? 'naranja' : razon < 1.2 ? 'amarillo' : 'verde';
  return { razon, semaforo, estado: 'disponible' };
}

const fechaValida = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

export function validarUmbrales(datos: unknown): UmbralP20Entrada[] {
  if (!Array.isArray(datos) || datos.length === 0) throw new Error('El catálogo debe contener al menos un registro');
  const vistos = new Set<string>();
  return datos.map((fila, i) => {
    if (!fila || typeof fila !== 'object') throw new Error(`Registro ${i + 1}: formato inválido`);
    const r = fila as Record<string, unknown>;
    const comid = Number(r.comid), mes = Number(r.mes), p20 = Number(r.p20);
    const numero = Number(r.numero_observaciones);
    const inicio = String(r.periodo_inicio ?? ''), fin = String(r.periodo_fin ?? '');
    if (!Number.isSafeInteger(comid) || comid <= 0) throw new Error(`Registro ${i + 1}: COMID inválido`);
    if (!Number.isInteger(mes) || mes < 1 || mes > 12) throw new Error(`Registro ${i + 1}: mes inválido`);
    if (!Number.isFinite(p20) || p20 < 0) throw new Error(`Registro ${i + 1}: P20 inválido`);
    if (!Number.isInteger(numero) || numero <= 0) throw new Error(`Registro ${i + 1}: número de observaciones inválido`);
    if (!fechaValida(inicio) || !fechaValida(fin) || inicio > fin) throw new Error(`Registro ${i + 1}: periodo inválido`);
    if (inicio < PERIODO_P20_INICIO || fin > PERIODO_P20_FIN) {
      throw new Error(`Registro ${i + 1}: el periodo debe estar dentro de 1981–2015`);
    }
    const clave = `${comid}:${mes}`;
    if (vistos.has(clave)) throw new Error(`Registro ${i + 1}: combinación COMID/mes duplicada (${clave})`);
    vistos.add(clave);
    return { comid, mes, p20, numero_observaciones: numero, periodo_inicio: inicio, periodo_fin: fin };
  });
}

function partirCsv(linea: string): string[] {
  const campos: string[] = [];
  let actual = '', comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"' && comillas && linea[i + 1] === '"') { actual += '"'; i++; }
    else if (c === '"') comillas = !comillas;
    else if (c === ',' && !comillas) { campos.push(actual); actual = ''; }
    else actual += c;
  }
  campos.push(actual);
  return campos.map((v) => v.trim());
}

export function leerCatalogo(contenido: string, formato: 'csv' | 'json'): UmbralP20Entrada[] {
  if (!contenido.trim()) throw new Error('El archivo está vacío');
  let datos: unknown;
  if (formato === 'json') {
    try { datos = JSON.parse(contenido); } catch { throw new Error('El archivo JSON no es válido'); }
    if (!Array.isArray(datos) && datos && typeof datos === 'object') datos = (datos as Record<string, unknown>).umbrales;
  } else {
    const lineas = contenido.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    if (lineas.length < 2) throw new Error('El CSV no contiene registros');
    const cab = partirCsv(lineas[0]);
    const requeridas = ['comid', 'mes', 'p20', 'numero_observaciones', 'periodo_inicio', 'periodo_fin'];
    for (const k of requeridas) if (!cab.includes(k)) throw new Error(`Falta la columna requerida: ${k}`);
    datos = lineas.slice(1).map((l) => Object.fromEntries(cab.map((k, i) => [k, partirCsv(l)[i] ?? ''])));
  }
  return validarUmbrales(datos);
}
