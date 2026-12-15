# Sistema de sequías hidrológicas · Ayacucho

Landing informativa + mapa de Ayacucho + portal con login (SQLite) donde se hacen las predicciones con el modelo XGBoost de `xgboost.pkl`.

## Ejecutar (Bun)

```bash
git clone https://github.com/Yeferson-Vc/XGBoost-.git
cd XGBoost-
bun install
bun run start        # http://localhost:3000
```

No necesita Python en tiempo de ejecución: el `.pkl` se convirtió a `server/model.json`
y Bun recorre los 500 árboles directamente (mismo resultado que XGBoost, diferencia < 1e-5 en log).
En el primer arranque se crea `data/app.db` y se cargan automáticamente los 1548 umbrales auténticos
incluidos en `datasets/umbrales_p20_1981_2015.json`.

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
| `datasets/` | Q, precipitación, metadatos COMID, catálogo P20 y auditoría auténticos |
| `tools/generate_p20.py` | Regenera y audita el catálogo P20 desde `datasets/Q.csv` |
| `tools/export_model.py` | Convierte `xgboost.pkl` a `server/model.json` |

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

El repositorio incluye los archivos históricos auténticos y el catálogo derivado:

- `datasets/Q.csv`: caudal mensual de 129 subcuencas, enero de 1981 a marzo de 2020.
- `datasets/PR.csv`: precipitación mensual del mismo periodo y COMID.
- `datasets/comid_cuenca.csv`: metadatos de las subcuencas.
- `datasets/umbrales_p20_1981_2015.csv` y `.json`: 1548 umbrales calculados exclusivamente con 1981–2015.
- `datasets/auditoria_p20_1981_2015.json`: cifras y SHA-256 de la fuente.

La carga inicial es automática e idempotente. Si la base ya contiene umbrales, el arranque no los sobrescribe.
Para regenerar y verificar los archivos derivados, sin Google Colab ni dependencias adicionales:

```bash
python tools/generate_p20.py
```

El script falla si no obtiene exactamente 129 subcuencas, 1548 umbrales, 35 observaciones por umbral,
1536 P20 positivos, 12 iguales a cero y el valor de control del COMID 3060 para agosto.

Consulte [docs/arquitectura-p20.md](docs/arquitectura-p20.md) para generación, importación, reglas y trazabilidad, y [docs/pruebas.md](docs/pruebas.md) para la suite técnica.

```bash
bun test
```

## Íconos y fuentes

- Fuentes: DM Sans + DM Mono (Google Fonts).
- Íconos de color: [Iconify](https://iconify.design) con el set Fluent Emoji Flat. Íconos de interfaz: [Phosphor](https://phosphoricons.com) duotone.
