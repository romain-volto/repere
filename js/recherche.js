// Recherche d'adresse ou de commerce avec Photon (komoot), gratuit, sans clé.
// Seul le texte tapé part, avec une zone approximative (une dizaine de km) pour classer les résultats proches en premier.

const API = 'https://photon.komoot.io/api/';

const rueDe = (p) => [p.housenumber, p.street].filter(Boolean).join(' ');

function libelleDe(p) {
  const morceaux = [p.name, rueDe(p), p.city].filter(Boolean);
  return morceaux.filter((x, i) => morceaux.indexOf(x) === i).join(', ');
}

/** « 3 Rue des Pins, 34350 Valras-Plage » : ce que montrent Plans ou Google Maps. */
const adresseDe = (p) => [rueDe(p), [p.postcode, p.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
const nomDe = (p) => p.name || rueDe(p) || p.city || '';

/** → Promise<{ libelle, nom, adresse, lat, lng }[]> ; rejette Error { code: 'reseau' } si Photon est injoignable. */
export async function rechercher(texte, pres, faireFetch = globalThis.fetch) {
  const q = String(texte || '').trim();
  if (q.length < 3) return [];
  let url = `${API}?q=${encodeURIComponent(q)}&limit=6&lang=fr`;
  // jamais la position exacte : arrondie au dixième de degré (une dizaine de km), assez pour classer les résultats
  const arrondi = (x) => Math.round(x * 10) / 10;
  if (pres) url += `&lat=${arrondi(pres.lat)}&lon=${arrondi(pres.lng)}`;
  let r;
  try {
    r = await faireFetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  } catch (e) {
    throw Object.assign(new Error('Recherche indisponible'), { code: 'reseau', cause: e });
  }
  const donnees = await r.json();
  return (donnees.features || [])
    .filter((f) => f.geometry?.type === 'Point')
    .map((f) => {
      const p = f.properties || {};
      return { libelle: libelleDe(p) || 'Lieu', nom: nomDe(p) || 'Lieu', adresse: adresseDe(p), lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
    })
    .filter((r, i, tous) => tous.findIndex((x) => x.libelle === r.libelle) === i);
}

/** Nom et adresse du point posé sur la carte (l'adresse la plus proche), ou null. */
export async function nommerLieu(pos, faireFetch = globalThis.fetch) {
  try {
    const r = await faireFetch(`https://photon.komoot.io/reverse?lat=${pos.lat}&lon=${pos.lng}&lang=fr&limit=1`);
    if (!r.ok) return null;
    const f = (await r.json()).features?.[0];
    if (!f) return null;
    const p = f.properties || {};
    return nomDe(p) || adresseDe(p) ? { nom: nomDe(p), adresse: adresseDe(p) } : null;
  } catch {
    return null;
  }
}
