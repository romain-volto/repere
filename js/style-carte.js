// Habillage de la carte, propre à Repère : une ville la nuit, vue du ciel.
// Données OpenStreetMap (schéma OpenMapTiles) servies gratuitement par OpenFreeMap, sans clé.

const C = {
  fond: '#0a101c',
  sol: '#0d1524',
  parc: '#0f2420',
  bois: '#0e211c',
  eau: '#0b2740',
  eauBord: '#123a5c',
  batiment: '#141e31',
  batimentBord: '#1b2840',
  rue: '#1f2b42',
  rueBord: '#0a101c',
  secondaire: '#2c3c5a',
  principale: '#3d4f74',
  grandAxe: '#5b6f99',
  rail: '#283550',
  texte: '#8d9bb5',
  texteFort: '#c9d3e6',
  halo: '#070b14',
};

const zoomLin = (paires) => ['interpolate', ['linear'], ['zoom'], ...paires.flat()];
const vect = (id, type, couche, extra) => ({ id, type, source: 'openmaptiles', 'source-layer': couche, ...extra });
const classe = (...cs) => ['match', ['get', 'class'], cs, true, false];

export function styleCarte() {
  return {
    version: 8,
    name: 'Repère nuit',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: [
      { id: 'fond', type: 'background', paint: { 'background-color': C.fond } },
      vect('sol', 'fill', 'landuse', { filter: classe('residential', 'suburb', 'neighbourhood', 'commercial', 'retail'), paint: { 'fill-color': C.sol } }),
      vect('bois', 'fill', 'landcover', { filter: classe('wood', 'forest', 'grass', 'farmland'), paint: { 'fill-color': C.bois, 'fill-opacity': 0.8 } }),
      vect('parcs', 'fill', 'park', { paint: { 'fill-color': C.parc } }),
      vect('eau', 'fill', 'water', { paint: { 'fill-color': C.eau, 'fill-outline-color': C.eauBord } }),
      vect('cours-eau', 'line', 'waterway', { paint: { 'line-color': C.eau, 'line-width': zoomLin([[10, 0.5], [16, 3]]) } }),
      vect('batiments', 'fill', 'building', { minzoom: 14, paint: { 'fill-color': C.batiment, 'fill-outline-color': C.batimentBord, 'fill-opacity': zoomLin([[14, 0], [15, 1]]) } }),
      vect('rail', 'line', 'transportation', { filter: classe('rail', 'transit'), paint: { 'line-color': C.rail, 'line-width': 1, 'line-dasharray': [3, 3] } }),
      vect('chemins', 'line', 'transportation', { minzoom: 15, filter: classe('path', 'track'), paint: { 'line-color': C.rue, 'line-width': 1, 'line-dasharray': [1, 2] } }),
      vect('rues', 'line', 'transportation', {
        filter: classe('minor', 'service'), minzoom: 12,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.rue, 'line-width': zoomLin([[12, 0.5], [14, 2], [17, 9], [20, 22]]) },
      }),
      vect('routes-secondaires', 'line', 'transportation', {
        filter: classe('secondary', 'tertiary'),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.secondaire, 'line-width': zoomLin([[9, 0.6], [13, 2.5], [17, 12], [20, 28]]) },
      }),
      vect('routes-principales', 'line', 'transportation', {
        filter: classe('primary', 'trunk'),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.principale, 'line-width': zoomLin([[7, 0.8], [12, 3], [17, 14], [20, 32]]) },
      }),
      vect('grands-axes', 'line', 'transportation', {
        filter: classe('motorway'),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.grandAxe, 'line-width': zoomLin([[5, 0.8], [12, 3.5], [17, 16], [20, 36]]) },
      }),
      vect('noms-rues', 'symbol', 'transportation_name', {
        minzoom: 14,
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': zoomLin([[14, 10], [18, 13]]), 'text-max-angle': 30 },
        paint: { 'text-color': C.texte, 'text-halo-color': C.halo, 'text-halo-width': 1.4 },
      }),
      vect('noms-lieux', 'symbol', 'place', {
        filter: classe('city', 'town', 'village', 'suburb', 'quarter', 'neighbourhood'),
        layout: {
          'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-transform': 'uppercase', 'text-letter-spacing': 0.12,
          'text-size': ['match', ['get', 'class'], ['city'], 15, ['town'], 13, 11], 'text-max-width': 8,
        },
        paint: { 'text-color': C.texteFort, 'text-opacity': 0.75, 'text-halo-color': C.halo, 'text-halo-width': 1.6 },
      }),
    ],
  };
}
