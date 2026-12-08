// Géographie : distances, vérification du check-in, lecture de la position.
// La position n'est lue qu'à la demande (Me localiser, Mission accomplie) et n'est jamais envoyée au serveur.

const R_TERRE = 6371000;
const rad = (d) => (d * Math.PI) / 180;
const PRECISION_MAX = 100;

/** Distance à vol d'oiseau en mètres (formule de haversine). */
export function distanceMetres(a, b) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_TERRE * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Le joueur est-il sur place ? La précision du GPS joue en sa faveur, dans la limite de 100 m. */
export function verifierCheckin(lieu, pos) {
  if (!(pos.precision <= PRECISION_MAX)) return { ok: false, raison: 'signal_faible' };
  const distance = distanceMetres(lieu, pos);
  if (distance - pos.precision <= lieu.rayon) return { ok: true };
  return { ok: false, raison: 'trop_loin', distance };
}

/** « 450 m », « 1,2 km » */
export function formaterDistance(m) {
  if (m < 1000) return `${m < 10 ? 10 : Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

export const MESSAGES_POSITION = {
  refusee: 'Autorise la position pour Repère dans Réglages > Confidentialité > Service de localisation.',
  indisponible: 'Position introuvable pour l’instant. Réessaie dehors.',
  delai: 'Le GPS met trop de temps. Réessaie dans un instant.',
};

const CODES = { 1: 'refusee', 2: 'indisponible', 3: 'delai' };
const erreur = (code) => Object.assign(new Error(MESSAGES_POSITION[code]), { code });

/** Lit la position une fois, en haute précision. Rejette une Error dont .code ∈ refusee | indisponible | delai. */
export function lirePosition(geo = globalThis.navigator?.geolocation) {
  return new Promise((resoudre, rejeter) => {
    if (!geo) return rejeter(erreur('indisponible'));
    geo.getCurrentPosition(
      (p) => resoudre({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }),
      (e) => rejeter(erreur(CODES[e?.code] || 'indisponible')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}

/** Contour d'un cercle de `rayon` mètres autour de `centre`, en [lng, lat] (premier point répété à la fin). */
export function cercle(centre, rayon, n = 48) {
  const d = rayon / R_TERRE, lat1 = rad(centre.lat), lng1 = rad(centre.lng);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const cap = ((i % n) / n) * 2 * Math.PI;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(cap));
    const lng2 = lng1 + Math.atan2(Math.sin(cap) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
    pts.push([(lng2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  return pts;
}

/** Liens de guidage vers le lieu : l'appli Plans d'Apple, ou Google Maps (l'appli si elle est installée). */
export const liensGuidage = ({ lat, lng }) => ({
  apple: `https://maps.apple.com/?daddr=${lat},${lng}`,
  google: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
});
