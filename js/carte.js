// La carte : MapLibre (chargé par index.html), habillage maison, marqueurs de mission, appui long, position.
import { styleCarte } from './style-carte.js';
import { lireLocal, ecrireLocal } from './base.js';
import { cercle } from './geo.js';

const maplibregl = globalThis.maplibregl;
const PARIS = [2.3522, 48.8566];

export const positionMemorisee = () => {
  const p = lireLocal('repere.position');
  return p && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? { lat: p.lat, lng: p.lng } : null;
};
/** La dernière position reste dans ce téléphone : elle n'est jamais envoyée telle quelle (la recherche n'en reçoit qu'un arrondi à ~10 km). */
export const memoriserPosition = ({ lat, lng }) => ecrireLocal('repere.position', { lat, lng });

// petits pictogrammes par catégorie (traits, 24×24)
export const PICTOS = {
  courses: '<path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  sport: '<path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/>',
  maison: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/>',
  demarches: '<path d="M7 3h7l4 4v14H7z"/><path d="M10 12h5M10 16h5"/>',
  surprise: '<path d="M4 10h16v4H4zM6 14h12v7H6zM12 10v11"/><path d="M12 10c-2-4-6-3-5 0M12 10c2-4 6-3 5 0"/>',
  autre: '<circle cx="12" cy="12" r="3"/>',
};

function elementBalise(mission, { nouvelle, teinte }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `balise ${teinte}${mission.etat === 'en_attente' ? ' attente' : ''}`;
  b.setAttribute('aria-label', mission.titre);
  b.innerHTML = `<span class="onde"></span><span class="losange"><svg viewBox="0 0 24 24">${PICTOS[mission.categorie] || PICTOS.autre}</svg></span>`
    + (nouvelle ? '<span class="nouveau">Nouveau</span>' : '');
  return b;
}

/** Petite carte fixe montrant un lieu et son cercle de validation (formulaire de création). */
export function miniCarte(conteneur, lieu) {
  maplibregl.setWorkerUrl(new URL('../vendor/maplibre-gl-worker.js', import.meta.url).href);
  const carte = new maplibregl.Map({ container: conteneur, style: styleCarte(), center: [lieu.lng, lieu.lat], zoom: 15.5, interactive: false, attributionControl: false, fadeDuration: 0 });
  const element = document.createElement('div');
  element.className = 'balise ambre';
  element.innerHTML = `<span class="losange"><svg viewBox="0 0 24 24">${PICTOS.autre}</svg></span>`;
  const marqueur = new maplibregl.Marker({ element }).setLngLat([lieu.lng, lieu.lat]).addTo(carte);
  const zone = (l) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [cercle(l, l.rayon)] }, properties: {} });
  let actuel = lieu;
  carte.on('load', () => {
    carte.addSource('zone', { type: 'geojson', data: zone(actuel) });
    carte.addLayer({ id: 'zone-fond', type: 'fill', source: 'zone', paint: { 'fill-color': '#ffb547', 'fill-opacity': 0.14 } });
    carte.addLayer({ id: 'zone-bord', type: 'line', source: 'zone', paint: { 'line-color': '#ffb547', 'line-width': 2, 'line-dasharray': [2, 1.5] } });
  });
  return {
    maj(l) {
      actuel = l;
      marqueur.setLngLat([l.lng, l.lat]);
      carte.getSource('zone')?.setData(zone(l));
      carte.jumpTo({ center: [l.lng, l.lat], zoom: Math.max(13.5, 16.6 - Math.log2(l.rayon / 50)) });
    },
    detruire: () => carte.remove(),
  };
}

export function creerCarte(conteneur, { centre } = {}) {
  maplibregl.setWorkerUrl(new URL('../vendor/maplibre-gl-worker.js', import.meta.url).href);
  const depart = centre || (positionMemorisee() ? [positionMemorisee().lng, positionMemorisee().lat] : PARIS);
  const carte = new maplibregl.Map({
    container: conteneur, style: styleCarte(), center: depart, zoom: 14, attributionControl: false,
    pitchWithRotate: false, dragRotate: false, maxPitch: 0, fadeDuration: 0,
  });
  carte.touchZoomRotate.disableRotation();
  // la mention « © OpenStreetMap » vient des tuiles elles-mêmes (OpenFreeMap) : elle reste toujours affichée
  carte.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right');

  let marqueurs = [];
  let moi = null;

  function afficherMissions(missions, { surToucher, nouvelles = new Set(), teinte = 'ambre' } = {}) {
    for (const mq of marqueurs) mq.remove();
    marqueurs = missions.filter((m) => m.lieu).map((m) => {
      const element = elementBalise(m, { nouvelle: nouvelles.has(m.id), teinte });
      element.addEventListener('click', (e) => { e.stopPropagation(); surToucher?.(m); });
      return new maplibregl.Marker({ element, anchor: 'center' }).setLngLat([m.lieu.lng, m.lieu.lat]).addTo(carte);
    });
  }

  function afficherMoi(pos) {
    if (!pos) { moi?.remove(); moi = null; return; }
    if (!moi) {
      const element = document.createElement('div');
      element.className = 'moi';
      element.innerHTML = '<span></span>';
      moi = new maplibregl.Marker({ element }).setLngLat([pos.lng, pos.lat]).addTo(carte);
    } else moi.setLngLat([pos.lng, pos.lat]);
  }

  const centrerSur = ({ lat, lng }, zoom) => carte.easeTo({ center: [lng, lat], zoom: zoom ?? Math.max(carte.getZoom(), 15), duration: 700 });

  // appui long : 500 ms sans bouger de plus de 10 px, un seul doigt ; clic droit sur ordinateur
  const rappelsAppui = [];
  const signaler = (lngLat) => { for (const r of rappelsAppui) r({ lat: lngLat.lat, lng: lngLat.lng }); };
  let minuteur = null, origine = null;
  const annuler = () => { clearTimeout(minuteur); minuteur = null; };
  carte.on('touchstart', (e) => {
    annuler();
    if (e.originalEvent.touches.length !== 1) return;
    origine = e.point;
    const lngLat = e.lngLat;
    minuteur = setTimeout(() => { minuteur = null; navigator.vibrate?.(15); signaler(lngLat); }, 500);
  });
  carte.on('touchmove', (e) => { if (minuteur && (e.originalEvent.touches.length !== 1 || e.point.dist(origine) > 10)) annuler(); });
  carte.on('touchend', annuler);
  carte.on('touchcancel', annuler);
  carte.on('movestart', annuler); // la carte se déplace : ce n'est plus un appui long
  carte.on('contextmenu', (e) => signaler(e.lngLat));

  return { carte, afficherMissions, afficherMoi, centrerSur, surAppuiLong: (r) => rappelsAppui.push(r) };
}
