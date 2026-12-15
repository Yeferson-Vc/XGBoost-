# Pruebas de la integración P20

## Ejecución

```bash
bun test
```

Todas las pruebas usan directorios temporales. No leen ni modifican `data/app.db` ni cargan datos de prueba en el catálogo real.

## Cobertura

- Los cuatro cortes del semáforo y sus fronteras.
- P20 igual a cero sin división ni alerta engañosa.
- Lectura y validación de CSV/JSON; rechazo de duplicados, negativos y periodos fuera de 1981–2015.
- Confirmación de las 11 variables originales de XGBoost y ausencia de `p20`/`comid` entre sus entradas.
- Migración desde el esquema anterior conservando 11 predicciones.
- Importación repetida mediante UPSERT sin duplicar umbrales.
- Persistencia del catálogo después de cerrar y reabrir SQLite.
- Autenticación, importación autorizada, consulta por COMID/mes y predicción normal.
- Ignorar el P20 enviado por el cliente en modo normal.
- Umbral inexistente con HTTP 422.
- Simulación con P20 cero.
- Trazabilidad de usuario y COMID.
- Persistencia del catálogo y del historial después de reiniciar el servidor.
- Autocarga de los 1548 umbrales auténticos en una base temporal vacía.
- Validación del catálogo versionado: 129 COMID, 1536 P20 positivos, 12 P20 cero y control COMID 3060/agosto.

Los resultados de una ejecución concreta se documentan en el resumen de entrega; este archivo describe la suite reproducible.
