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
- Cada predicción se guarda en SQLite (`data/app.db`, se crea sola) con COMID, modelo, procedencia, tipo y usuario.
- Resumen: totales, semáforo, actividad de 14 días y promedio por mes.
- Historial: filtro por semáforo, borrar, exportar CSV.
- Para reiniciar la base: detenga el servidor y borre la carpeta `data/`.

## Estructura

| Ruta | Qué es |
|---|---|
| `server/index.ts` | Servidor Bun: archivos estáticos + `POST /api/predecir`, `GET /api/modelo` |
| `server/model.ts` | Evaluador de los árboles XGBoost |
| `server/db.ts` | SQLite: usuarios, sesiones, historial, catálogo P20 e importaciones |
| `server/p20.ts` | Validación de catálogos y reglas de clasificación P20 |
| `server/model.json` | Modelo exportado desde `xgboost.pkl` |
| `public/` | Landing (`index.html`), panel (`admin.html`), mapa Leaflet, `ayacucho.geojson` |
| `tools/` | `export_model.py` + `ubj.py` (convierten el pkl a json) |

## Si se reentrena el modelo

```bash
cd tools && python export_model.py ../xgboost.pkl ../server/model.json ref_model.json
```

## API

`POST /api/predecir` requiere sesión. En modo normal recibe `comid`, las variables originales y `mes_sig`; el servidor obtiene el P20 por `(comid, mes_sig)` e ignora cualquier P20 del cliente. En `tipo_prediccion: "simulacion"` se admite un P20 manual.

Consultas autenticadas: `GET /api/umbrales/subcuencas`, `GET /api/umbrales/:comid/:mes` y `GET /api/admin/umbrales/estado`. La importación autorizada se realiza con `POST /api/admin/umbrales/importar` o con `tools/import_p20.ps1`.

La migración es automática y aditiva: las predicciones anteriores se conservan como registros sin COMID histórico.

## Mapa con subcuencas

En la sección Mapa, cargue el `sistema_web.json` que genera el cuaderno (etapa 10) para ver cada subcuenca con su semáforo y su serie.

## Catálogo P20 histórico

El cuaderno exporta `umbrales_p20_1981_2015.csv` y `.json` en `TF_Ayacucho/resultados/`. También produce diagnóstico y anomalías. No se incluyen valores ficticios en el proyecto: hasta importar esos datos auténticos, el portal muestra el catálogo como no cargado.

Consulte [docs/arquitectura-p20.md](docs/arquitectura-p20.md) para generación, importación, reglas y trazabilidad, y [docs/pruebas.md](docs/pruebas.md) para la suite técnica.

```bash
bun test
```

## Íconos y fuentes

- Fuentes: DM Sans + DM Mono (Google Fonts).
- Íconos de color: [Iconify](https://iconify.design) con el set Fluent Emoji Flat. Íconos de interfaz: [Phosphor](https://phosphoricons.com) duotone.
