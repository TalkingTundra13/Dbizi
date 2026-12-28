# Dbizi: bicis de Donostia en 3D

App no oficial con las 70 estaciones dBizi en vivo.

Web: https://talkingtundra13.github.io/Dbizi/

- `index.html`, `app.js`, `mundo.js` y los JSON: la web. En local: `python3 -m http.server`.
- `datos/`: 1 descarga el mapa (en `raw/`), 2 genera los JSON, 3 une todo en un HTML. El paso 2 necesita `raw/estaciones.json` (station_information del GBFS de PBSC).

Datos en vivo: CityBikes (`/v2/networks/dbizi`, cada 60 s) y GBFS oficial de PBSC (cada 20 s, separa mecánicas y eléctricas).
Desbloqueo: no hay API pública. Haría falta un acuerdo con dBizi/PBSC; hoy se envía a la app oficial.
Mapa © colaboradores de OpenStreetMap (ODbL), Overture Maps, Terrain Tiles.
