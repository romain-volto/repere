// Le journal : toutes les missions, rangées par ce qu'il reste à faire.
import { el, formaterDate } from '../base.js';
import { classerJournal, etatAffiche, expireDans } from '../missions.js';
import { PICTOS } from '../carte.js';
import { nomDe } from './fiche.js';

const SECTIONS = [
  ['aFaire', 'À faire'],
  ['sansLieu', 'Sans lieu'],
  ['enAttente', 'En attente de validation'],
  ['posees', 'Posées par moi'],
  ['terminees', 'Terminées'],
];

function sousTitre(m, appli, maintenant) {
  const etat = etatAffiche(m, maintenant);
  const pour = m.joueurId === appli.moi.id ? '' : `Pour ${nomDe(appli, m.joueurId)} · `;
  if (etat === 'accomplie') return `${pour}Réussie ${formaterDate(m.valideLe)}`;
  if (etat === 'expiree') return `${pour}Expirée`;
  if (etat === 'annulee') return `${pour}Annulée`;
  if (etat === 'en_attente') return m.joueurId === appli.moi.id ? 'Photo envoyée' : `${nomDe(appli, m.joueurId)} attend ta validation`;
  const lieu = m.lieu ? m.lieu.libelle : 'Preuve en photo';
  const bientot = expireDans(m, maintenant); // en tête, pour ne pas être coupé par une longue adresse
  if (bientot) return `${pour}${bientot} · ${lieu}`;
  return pour + lieu + (m.dateLimite ? ` · avant ${formaterDate(m.dateLimite)}` : '');
}

/** ouvrir(mission) ouvre la fiche ; nouvelles : Set des ids encore jamais vus */
export function afficherJournal(conteneur, { appli, ouvrir, nouvelles = new Set() }) {
  const maintenant = new Date();
  const j = classerJournal(appli.missions, appli.moi.id, maintenant);
  const blocs = [el('h1', {}, 'Journal')];
  for (const [cle, titre] of SECTIONS) {
    const liste = cle === 'terminees' ? j[cle].slice(0, 40) : j[cle];
    if (!liste.length) continue;
    blocs.push(el('h2', {}, titre), el('div', { class: 'liste' }, ...liste.map((m) => {
      const etat = etatAffiche(m, maintenant);
      const teinte = m.joueurId === appli.moi.id ? 'ambre' : 'turquoise';
      return el('button', { type: 'button', class: `ligne ${etat}`, onclick: () => ouvrir(m) },
        el('span', { class: `ligne-picto ${teinte}`, html: `<svg viewBox="0 0 24 24">${PICTOS[m.categorie] || PICTOS.autre}</svg>` }),
        el('span', { class: 'ligne-texte' }, el('b', {}, m.titre), el('small', {}, sousTitre(m, appli, maintenant))),
        nouvelles.has(m.id) ? el('span', { class: 'ligne-nouveau', role: 'img', 'aria-label': 'Nouvelle' }) : null,
        el('span', { class: 'ligne-points' }, `${m.points}`, m.recompense ? el('i', { class: 'ligne-cadeau', title: 'Avec récompense', html: `<svg viewBox="0 0 24 24">${PICTOS.surprise}</svg>` }) : null));
    })));
  }
  if (blocs.length === 1) blocs.push(el('p', { class: 'vide' }, 'Aucune mission pour l’instant.'));
  conteneur.replaceChildren(...blocs);
}
