// Le profil : niveau, récompenses à recevoir, promesses à tenir, la semaine du duo, réglages.
import { el, annoncer, confirmer } from '../base.js';
import { pointsTotal, pointsSemaine, recompensesARecevoir, promessesATenir } from '../missions.js';
import { niveauPour } from '../niveaux.js';
import { modeDemo, reinitialiserDemo } from '../depot.js';
import { messageAction, nomDe } from './fiche.js';
import { messageErreur } from './accueil.js';

export function afficherProfil(conteneur, { appli, rafraichir, ouvrir }) {
  const moi = appli.moi;
  const autre = appli.duo?.membres.find((m) => m.id !== moi.id);
  const points = pointsTotal(appli.missions, moi.id);
  const n = niveauPour(points);

  const carteNiveau = el('div', { class: 'carte-bloc profil-niveau' },
    el('div', { class: 'profil-pseudo' }, moi.pseudo),
    el('div', { class: 'profil-rang' }, el('b', {}, `Niveau ${n.niveau}`), el('span', {}, n.titre)),
    el('div', { class: 'jauge grande' }, el('i', { style: { width: `${Math.round(n.progression * 100)}%` } })),
    el('div', { class: 'profil-suite' },
      el('span', {}, `${points.toLocaleString('fr-FR')} pts`),
      el('span', {}, n.progression < 1 ? `encore ${(n.jusqua - points).toLocaleString('fr-FR')} pts pour le niveau ${n.niveau + 1}` : 'niveau maximum')));

  const ligne = (m, droite) => el('div', { class: 'ligne promesse' },
    el('button', { type: 'button', class: 'ligne-texte', onclick: () => ouvrir(m) }, el('b', {}, m.recompense), el('small', {}, m.titre)), droite);

  const recevoir = recompensesARecevoir(appli.missions, moi.id);
  const tenir = promessesATenir(appli.missions, moi.id);
  const tenue = (m) => {
    const b = el('button', { type: 'button', class: 'pilule' }, 'Tenue');
    b.addEventListener('click', async () => {
      b.disabled = true;
      try { await appli.depot.marquerRecompenseTenue(m.id); annoncer('Promesse tenue.'); await rafraichir(); } catch (e) { annoncer(messageAction(e)); b.disabled = false; }
    });
    return b;
  };

  const semaine = el('div', { class: 'carte-bloc semaine' },
    ...[[moi.id, 'Toi'], ...(autre ? [[autre.id, autre.pseudo]] : [])].map(([id, nom]) => {
      const p = pointsSemaine(appli.missions, id);
      return el('div', { class: 'semaine-col' }, el('b', {}, p.toLocaleString('fr-FR')), el('span', {}, nom));
    }));

  // réglages
  const pseudo = el('input', { class: 'champ', type: 'text', maxlength: 24, value: moi.pseudo, 'aria-label': 'Ton pseudo' });
  pseudo.addEventListener('change', async () => {
    try { appli.moi = await appli.depot.enregistrerPseudo(pseudo.value); annoncer('Pseudo enregistré.'); await rafraichir(); } catch (e) { annoncer(messageErreur(e)); pseudo.value = appli.moi.pseudo; }
  });
  const quitter = el('button', { type: 'button', class: 'bouton danger' }, 'Quitter le duo');
  quitter.addEventListener('click', async () => {
    const ok = await confirmer(`Quitter le duo avec ${autre?.pseudo || 'ton duo'} ? Les missions en cours seront annulées. Tes points et ton niveau te suivent.`, { oui: 'Quitter le duo', non: 'Rester', danger: true });
    if (!ok) return;
    try { await appli.depot.quitterDuo(); annoncer('Tu as quitté le duo.'); await rafraichir(); } catch (e) { annoncer(messageErreur(e)); }
  });

  conteneur.replaceChildren(
    el('h1', {}, 'Profil'),
    carteNiveau,
    el('h2', {}, 'Cette semaine'), semaine,
    ...(recevoir.length ? [el('h2', {}, 'Récompenses à recevoir'), el('div', { class: 'liste' }, ...recevoir.map((m) => ligne(m, el('span', { class: 'de' }, `de ${nomDe(appli, m.donneurId)}`))))] : []),
    ...(tenir.length ? [el('h2', {}, 'Promesses à tenir'), el('div', { class: 'liste' }, ...tenir.map((m) => ligne(m, tenue(m))))] : []),
    el('h2', {}, 'Réglages'),
    el('div', { class: 'carte-bloc reglages' },
      el('label', { class: 'etiquette' }, 'Pseudo'), pseudo,
      el('div', { class: 'etiquette' }, 'Code du duo'), el('div', { class: 'profil-code' }, appli.duo?.code || '—'),
      quitter,
      modeDemo() ? el('button', { type: 'button', class: 'bouton discret', onclick: () => { reinitialiserDemo(); location.reload(); } }, 'Réinitialiser la démo') : null),
    el('p', { class: 'mention' }, 'Ta position exacte n’est jamais envoyée : elle sert seulement, dans ton téléphone, à vérifier que tu es sur place. La recherche d’adresse ne reçoit qu’une zone approximative, à une dizaine de kilomètres près. Carte © OpenStreetMap.'),
  );
}
