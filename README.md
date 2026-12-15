# Sistema de sequías hidrológicas · Ayacucho

Landing informativa + mapa de Ayacucho + portal con login (SQLite) donde se hacen las predicciones con el modelo XGBoost de `xgboost.pkl`.

## Ejecutar (Bun)

```bash
bun run start        # http://localhost:3000
```

No necesita Python en tiempo de ejecución: el `.pkl` se convirtió a `server/model.json`
y Bun recorre los 500 árboles directamente (mismo resultado que XGBoost, diferencia < 1e-5 en log).

## Portal (predicciones y panel)

`http://localhost:3000/admin` · usuario **admin** / contraseña **admin** (cámbiela en *Ajustes*).

- Las predicciones se hacen **solo en el portal** (sección *Predecir*); la API `/api/predecir` exige sesión.
- Cada predicción se guarda en SQLite (`data/app.db`, se crea sola).
- Resumen: totales, semáforo, actividad de 14 días y promedio por mes.
- Historial: filtro por semáforo, borrar, exportar CSV.
- Para reiniciar la base: detenga el servidor y borre la carpeta `data/`.

## Estructura

| Ruta | Qué es |
|---|---|
| `server/index.ts` | Servidor Bun: archivos estáticos + `POST /api/predecir`, `GET /api/modelo` |
| `server/model.ts` | Evaluador de los árboles XGBoost |
| `server/db.ts` | SQLite (bun:sqlite): usuarios, sesiones, historial |
| `server/model.json` | Modelo exportado desde `xgboost.pkl` |
| `public/` | Landing (`index.html`), panel (`admin.html`), mapa Leaflet, `ayacucho.geojson` |
| `tools/` | `export_model.py` + `ubj.py` (convierten el pkl a json) |

## Si se reentrena el modelo

```bash
cd tools && python export_model.py ../xgboost.pkl ../server/model.json ref_model.json
```

## API

`POST /api/predecir` (requiere sesión) con `q, q_lag1, q_lag2, q_lag3, q_lag12, pr, pr_acum3, pr_acum6, mes_sig` (y `p20` opcional)
→ `{ q_pred, cambio_pct, razon, semaforo }`. Semáforo: rojo < 0,8·P20, naranja < P20, amarillo < 1,2·P20, verde.

## Mapa con subcuencas

En la sección Mapa, cargue el `sistema_web.json` que genera el cuaderno (etapa 10) para ver cada subcuenca con su semáforo y su serie.

## Íconos y fuentes

- Fuentes: DM Sans + DM Mono (Google Fonts).
- Íconos de color: [Iconify](https://iconify.design) con el set Fluent Emoji Flat. Íconos de interfaz: [Phosphor](https://phosphoricons.com) duotone.
