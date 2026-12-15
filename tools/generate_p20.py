"""Genera el catálogo P20 auténtico desde datasets/Q.csv sin dependencias externas."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
from collections import defaultdict
from datetime import date
from pathlib import Path

INICIO = date(1981, 1, 1)
FIN = date(2015, 12, 31)


def percentil_lineal(valores: list[float], q: float = 0.20) -> float:
    """Equivalente a pandas.Series.quantile(q, interpolation='linear')."""
    ordenados = sorted(valores)
    posicion = (len(ordenados) - 1) * q
    inferior = math.floor(posicion)
    superior = math.ceil(posicion)
    if inferior == superior:
        return ordenados[inferior]
    fraccion = posicion - inferior
    return ordenados[inferior] + (ordenados[superior] - ordenados[inferior]) * fraccion


def generar(q_csv: Path) -> tuple[list[dict], dict]:
    grupos: dict[tuple[int, int], list[tuple[date, float]]] = defaultdict(list)
    fechas: list[date] = []
    negativos = faltantes = ceros = 0

    with q_csv.open(newline='', encoding='utf-8-sig') as archivo:
        lector = csv.DictReader(archivo)
        if not lector.fieldnames or lector.fieldnames[0] != 'fecha':
            raise ValueError('Q.csv debe comenzar con la columna fecha')
        comids = [int(c) for c in lector.fieldnames[1:]]
        if len(comids) != len(set(comids)):
            raise ValueError('Q.csv contiene columnas COMID duplicadas')
        for numero_fila, fila in enumerate(lector, start=2):
            try:
                fecha = date.fromisoformat(fila['fecha'])
            except Exception as exc:
                raise ValueError(f'Fecha inválida en la fila {numero_fila}') from exc
            fechas.append(fecha)
            for comid in comids:
                texto = fila[str(comid)].strip()
                if texto == '':
                    faltantes += 1
                    continue
                valor = float(texto)
                if not math.isfinite(valor):
                    faltantes += 1
                    continue
                if valor < 0:
                    negativos += 1
                    continue
                if valor == 0:
                    ceros += 1
                if INICIO <= fecha <= FIN:
                    grupos[(comid, fecha.month)].append((fecha, valor))

    if len(fechas) != len(set(fechas)):
        raise ValueError('Q.csv contiene fechas duplicadas')

    catalogo: list[dict] = []
    for (comid, mes), observaciones in sorted(grupos.items()):
        valores = [v for _, v in observaciones]
        catalogo.append({
            'comid': comid,
            'mes': mes,
            'p20': percentil_lineal(valores),
            'numero_observaciones': len(valores),
            'periodo_inicio': min(f for f, _ in observaciones).isoformat(),
            'periodo_fin': max(f for f, _ in observaciones).isoformat(),
        })

    auditoria = {
        'archivo_fuente': str(q_csv.as_posix()),
        'sha256_q_csv': hashlib.sha256(q_csv.read_bytes()).hexdigest(),
        'subcuencas': len(comids),
        'meses_historicos': len(fechas),
        'registros_subcuenca_mes': len(comids) * len(fechas),
        'periodo_historico_inicio': min(fechas).isoformat(),
        'periodo_historico_fin': max(fechas).isoformat(),
        'faltantes': faltantes,
        'caudales_negativos': negativos,
        'caudales_cero_periodo_completo': ceros,
        'periodo_p20_inicio': INICIO.isoformat(),
        'periodo_p20_fin': FIN.isoformat(),
        'umbrales': len(catalogo),
        'observaciones_min': min(r['numero_observaciones'] for r in catalogo),
        'observaciones_max': max(r['numero_observaciones'] for r in catalogo),
        'umbrales_positivos': sum(r['p20'] > 0 for r in catalogo),
        'umbrales_cero': sum(r['p20'] == 0 for r in catalogo),
        'p20_comid_3060_agosto': next(r['p20'] for r in catalogo if r['comid'] == 3060 and r['mes'] == 8),
    }
    return catalogo, auditoria


def verificar(auditoria: dict) -> None:
    esperados = {
        'subcuencas': 129,
        'meses_historicos': 471,
        'registros_subcuenca_mes': 60759,
        'periodo_historico_inicio': '1981-01-01',
        'periodo_historico_fin': '2020-03-01',
        'faltantes': 0,
        'caudales_negativos': 0,
        'umbrales': 1548,
        'observaciones_min': 35,
        'observaciones_max': 35,
        'umbrales_positivos': 1536,
        'umbrales_cero': 12,
        'p20_comid_3060_agosto': 3.8800000667572023,
    }
    errores = {k: {'esperado': v, 'obtenido': auditoria.get(k)} for k, v in esperados.items() if auditoria.get(k) != v}
    if errores:
        raise ValueError('La auditoría no coincide con los valores esperados:\n' + json.dumps(errores, indent=2, ensure_ascii=False))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--q', type=Path, default=Path('datasets/Q.csv'))
    parser.add_argument('--csv', type=Path, default=Path('datasets/umbrales_p20_1981_2015.csv'))
    parser.add_argument('--json', type=Path, default=Path('datasets/umbrales_p20_1981_2015.json'))
    parser.add_argument('--auditoria', type=Path, default=Path('datasets/auditoria_p20_1981_2015.json'))
    args = parser.parse_args()

    catalogo, auditoria = generar(args.q)
    verificar(auditoria)
    for salida in (args.csv, args.json, args.auditoria):
        salida.parent.mkdir(parents=True, exist_ok=True)
    campos = ['comid', 'mes', 'p20', 'numero_observaciones', 'periodo_inicio', 'periodo_fin']
    with args.csv.open('w', newline='', encoding='utf-8') as archivo:
        escritor = csv.DictWriter(archivo, fieldnames=campos)
        escritor.writeheader()
        escritor.writerows(catalogo)
    args.json.write_text(json.dumps(catalogo, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    args.auditoria.write_text(json.dumps(auditoria, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(auditoria, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
