# Arquitectura y reglas del P20

## Responsabilidades

- **Google Colab:** calcula el catálogo histórico auténtico a partir del NetCDF.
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

## Generación e importación

Ejecute el cuaderno completo en Colab. La etapa 4 crea en `TF_Ayacucho/resultados/`:

- `umbrales_p20_1981_2015.csv`
- `umbrales_p20_1981_2015.json`
- `diagnostico_umbrales_p20_1981_2015.csv`
- `anomalias_umbrales_p20_1981_2015.csv`

Revise primero el diagnóstico. Luego, con el servidor iniciado:

```powershell
powershell -ExecutionPolicy Bypass -File tools/import_p20.ps1 -Archivo .\umbrales_p20_1981_2015.json
```

El script solicita la contraseña sin guardarla y usa una sesión autenticada. Una carga parcial se identifica como parcial; solo 1548 registros, 129 subcuencas y 35 observaciones por combinación se presentan como catálogo completo.
