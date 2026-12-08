// Niveaux : 200 points pour le niveau 2, puis chaque écart grandit d'environ 25 % (arrondi à la dizaine).

const NIVEAU_MAX = 50;
const TITRES = ['Recrue', 'Coursier', 'Éclaireur', 'Agent de terrain', 'Spécialiste', "Chef d'équipe", 'As du quartier', 'Vétéran', 'Légende du quartier'];

/** SEUILS[i] = points cumulés pour atteindre le niveau i + 1. */
export const SEUILS = [0];
for (let k = 1; k < NIVEAU_MAX; k++) SEUILS.push(SEUILS[k - 1] + Math.round((200 * 1.25 ** (k - 1)) / 10) * 10);

export function niveauPour(points) {
  let i = 0;
  while (i + 1 < SEUILS.length && points >= SEUILS[i + 1]) i++;
  const niveau = i + 1;
  const titre = TITRES[Math.min(i, TITRES.length - 1)];
  if (niveau === NIVEAU_MAX) return { niveau, titre, depuis: SEUILS[i], jusqua: SEUILS[i], progression: 1 };
  const depuis = SEUILS[i], jusqua = SEUILS[i + 1];
  return { niveau, titre, depuis, jusqua, progression: (points - depuis) / (jusqua - depuis) };
}
