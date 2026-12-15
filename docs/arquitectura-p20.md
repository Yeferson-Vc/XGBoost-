# Arquitectura y reglas del P20

## Responsabilidades

- **`datasets/Q.csv`:** fuente versionada de los caudales históricos auténticos.
- **`tools/generate_p20.py`:** calcula y audita el catálogo sin depender de Colab ni de librerías externas.
- **SQLite:** conserva el catálogo y la trazabilidad de cada importación y predicción.
- **API:** selecciona el P20 por `(comid, mes_sig)`. En modo normal no utiliza un P20 enviado por el navegador.
- **Portal:** permite escoger COMID y mes, consulta el umbral y muestra periodo, observaciones y procedencia.
- **XGBoost:** estima el caudal del mes siguiente. P20 y COMID no son variables del modelo.

## Regla metodológica

El catálogo usa exclusivamente observaciones entre `1981-01-01` y `2015-12-31`. Para cada COMID y mes calendario calcula:

```python
s.quantile(0.20, interpolation='linear')
```

Se conservan los caudales cero. Los negativos se exportan como anomalías y se excluyen del cálculo. Cada registro contiene `comid`, `mes`, `p20`, `numero_observaciones`, `periodo_inicio` y `periodo_fin`. Un catálogo completo contiene 1548 registros, 129 COMID y 35 observaciones por combinación.

Los cortes del semáforo son `pred/P20 < 0.8` rojo, `< 1` naranja, `< 1.2` amarillo y, en otro caso, verde. Si `P20 = 0`, la razón no está definida: se conserva el umbral, pero no se muestra semáforo. Si no existe umbral, una predicción normal se rechaza con HTTP 422.

## Persistencia

`umbrales_p20` tiene clave primaria `(comid, mes)`. Una importación repetida ejecuta `UPSERT`, por lo que no crea duplicados. `importaciones_umbrales` registra archivo, SHA-256, usuario, fecha, periodos y cantidades insertadas/actualizadas.

La migración de `predicciones` es aditiva. Las predicciones anteriores permanecen con `comid`, modelo, procedencia, tipo y usuario en `NULL`, lo que significa “no registrado históricamente”. Las nuevas guardan COMID, mes de referencia, mes predicho, año opcional, entradas, salida, P20, semáforo, modelo, procedencia, tipo, usuario y fecha.

## Modelos

El portal ejecuta **XGBoost de 500 árboles** y conserva sus 11 variables originales. El `sistema_web.json` regional del cuaderno se construye con predicciones de **Random Forest** (`pred_rf`). Los resultados deben identificarse con su modelo y no son intercambiables sin una evaluación nueva.

## API autenticada

- `GET /api/umbrales/subcuencas`
- `GET /api/umbrales/:comid/:mes`
- `GET /api/admin/umbrales/estado`
- `POST /api/admin/umbrales/importar`
- `POST /api/predecir`

El importador acepta JSON como lista de registros o CSV con los seis encabezados obligatorios. El límite es 20 MB y se validan tipos, periodos, duplicados, P20 no negativo y número de observaciones positivo antes de iniciar la transacción.

## Generación e inicialización

`python tools/generate_p20.py` lee `datasets/Q.csv`, aplica el percentil lineal y genera en `datasets/` los archivos CSV, JSON y la auditoría. El script valida todas las cifras históricas conocidas y termina con error ante cualquier diferencia.

En el primer `bun run start`, `server/db.ts` crea SQLite y carga automáticamente el JSON versionado. Antes de escribir exige 1548 registros, 129 COMID, 35 observaciones por combinación, 1536 umbrales positivos, 12 umbrales cero y el valor de control del COMID 3060/agosto. Los arranques posteriores no sobrescriben el catálogo existente.

El endpoint y `tools/import_p20.ps1` se conservan para una reimportación administrativa explícita, pero no son necesarios para instalar o presentar el sistema.
