// Choisit le dépôt : Supabase quand il est configuré, sinon la démo (données d'exemple).
// En démo, l'état est gardé dans localStorage (« repere.demo ») : deux onglets le partagent,
// l'un en « toi » (?demo), l'autre en partenaire (?demo&role=partenaire).
import { SUPABASE_URL, SUPABASE_CLE } from './config.js';
import { creerDepotDemo, depotDemoPartenaire, etatVide } from './depot-demo.js';

const CLE_DEMO = 'repere.demo';

export const modeDemo = () => !SUPABASE_URL || new URLSearchParams(location.search).has('demo');

export async function creerDepot() {
  if (!modeDemo()) {
    const { creerDepotSupabase } = await import('./depot-supabase.js');
    return creerDepotSupabase({ url: SUPABASE_URL, cle: SUPABASE_CLE });
  }
  const params = new URLSearchParams(location.search);
  let etat = null;
  try { etat = JSON.parse(localStorage.getItem(CLE_DEMO)); } catch { etat = null; }
  const sauver = (e) => { try { localStorage.setItem(CLE_DEMO, JSON.stringify(e)); } catch { /* stockage plein : la démo continue en mémoire */ } };
  const premier = creerDepotDemo({ avecExemples: !etat && !params.has('vierge'), etat: etat || (params.has('vierge') ? etatVide() : undefined), surChangement: sauver });
  if (!etat) sauver(premier.etat);
  const depot = params.get('role') === 'partenaire' ? depotDemoPartenaire(premier, { surChangement: sauver }) : premier;
  // un autre onglet a changé la démo : recharger l'état et prévenir l'appli
  addEventListener('storage', (ev) => {
    if (ev.key !== CLE_DEMO || !ev.newValue) return;
    const neuf = JSON.parse(ev.newValue);
    for (const k of Object.keys(neuf)) depot.etat[k] = neuf[k];
    for (const r of [...(depot.etat.ecouteurs || [])]) r();
  });
  return depot;
}

/** Remet la démo à zéro (données d'exemple). */
export function reinitialiserDemo() {
  try { localStorage.removeItem(CLE_DEMO); } catch { /* rien */ }
}
