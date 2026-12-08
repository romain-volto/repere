// Hors ligne : la dernière copie des missions, gardée dans le téléphone pour s'ouvrir sans réseau.
import { formaterDate, lireLocal, ecrireLocal } from './base.js';

const CLE = 'repere.missions';
export const MESSAGE_RESEAU = 'Pas de réseau. Réessaie quand tu seras connecté.';

/** Ce qu'on garde : de quoi afficher la carte et le journal, daté. */
export const instantane = ({ moi, duo, missions }, maintenant = new Date()) => ({ moi, duo, missions, le: maintenant.toISOString() });

export function texteHorsLigne(le, maintenant = new Date()) {
  const d = new Date(le);
  const memeJour = d.toDateString() === maintenant.toDateString();
  const quand = memeJour ? `de ${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}` : `du ${formaterDate(le)}`;
  return `Hors ligne : les missions affichées datent ${quand}`;
}

export const memoriser = (appli) => ecrireLocal(CLE, instantane(appli));
export const relire = () => lireLocal(CLE);
export const oublier = () => ecrireLocal(CLE, null);

/** La promesse, ou un échec « reseau » si elle traîne : un démarrage sans réseau ne doit pas faire attendre. */
export function avecDelai(promesse, ms) {
  let minuteur;
  const delai = new Promise((_, rejeter) => { minuteur = setTimeout(() => rejeter(Object.assign(new Error('Délai dépassé'), { code: 'reseau' })), ms); });
  return Promise.race([promesse, delai]).finally(() => clearTimeout(minuteur));
}
