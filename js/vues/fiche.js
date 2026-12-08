// La fiche d'une mission (volet bas) : détails, check-in sur place, actions du donneur.
import { el, ouvrirVolet, confirmer, annoncer, formaterDate } from '../base.js';
import { lirePosition, verifierCheckin, formaterDistance, distanceMetres, liensGuidage, MESSAGES_POSITION } from '../geo.js';
import { etatAffiche, expireDans, pointsTotal, CATEGORIES, DIFFICULTES } from '../missions.js';
import { MESSAGE_RESEAU } from '../hors-ligne.js';
import { niveauPour } from '../niveaux.js';
import { positionMemorisee, PICTOS } from '../carte.js';
import { jouerReussite } from './reussite.js';

export const MESSAGES_ACTION = {
  deja_traitee: 'Cette mission a déjà changé d’état. La carte est à jour.',
  expiree: 'Cette mission a expiré.',
  interdit: 'Cette action n’est pas possible pour toi.',
  sans_lieu: 'Cette mission se valide par photo.',
  saisie_invalide: 'Vérifie les champs de la mission.',
  pas_de_duo: 'Tu n’as pas de duo pour l’instant.',
  duo_incomplet: 'Ton duo n’a pas encore rejoint.',
  reseau: MESSAGE_RESEAU,
};
export const messageAction = (e) => MESSAGES_ACTION[e?.code] || 'Impossible de joindre le serveur. Vérifie ta connexion et réessaie.';

export const nomDe = (appli, id) => appli.duo?.membres.find((m) => m.id === id)?.pseudo || 'ton duo';
const libelle = (liste, id) => liste.find((x) => x.id === id)?.libelle || '';

/** Le contenu des modules optionnels (création, photo) est branché par app.js, pour éviter les imports circulaires. */
export const branchements = { modifier: null, photoJoueur: null, preuveDonneur: null, souvenir: null };

/** Itinéraire : au choix, Plans d'Apple ou Google Maps, qui prennent le relais pour le guidage. */
function choisirGuidage(lieu) {
  const liens = liensGuidage(lieu);
  const lien = (href, classe, texte) => el('a', { class: classe, href, target: '_blank', rel: 'noopener', onclick: () => v.fermer() }, texte);
  const v = ouvrirVolet(el('div', { class: 'confirmation' },
    el('p', {}, `Itinéraire vers ${lieu.libelle}`, lieu.adresse && lieu.adresse !== lieu.libelle ? el('small', { class: 'fiche-adresse' }, lieu.adresse) : null),
    lien(liens.apple, 'bouton', 'Plans'),
    lien(liens.google, 'bouton secondaire', 'Google Maps'),
    el('button', { type: 'button', class: 'bouton discret', onclick: () => v.fermer() }, 'Annuler')));
}

export function ouvrirFiche(mission, { appli, rafraichir }) {
  const m = mission;
  const moiJoueur = m.joueurId === appli.moi.id;
  const etat = etatAffiche(m);
  const contenu = el('div', { class: 'fiche' });
  const volet = ouvrirVolet(contenu);

  // en-tête : catégorie, difficulté, points
  contenu.append(
    el('div', { class: 'fiche-tete' },
      el('span', { class: `fiche-picto ${moiJoueur ? 'ambre' : 'turquoise'}`, html: `<svg viewBox="0 0 24 24">${PICTOS[m.categorie] || PICTOS.autre}</svg>` }),
      el('span', { class: 'fiche-categorie' }, libelle(CATEGORIES, m.categorie)),
      el('span', { class: 'fiche-points' }, `${libelle(DIFFICULTES, m.difficulte)} · ${m.points} pts`)),
    el('h2', { class: 'fiche-titre' }, m.titre),
  );

  if (m.recompense) {
    contenu.append(el('div', { class: `fiche-recompense${m.recompenseTenueLe ? ' tenue' : ''}` },
      el('span', {}, m.recompenseTenueLe ? 'Récompense tenue' : 'Récompense'), el('b', {}, m.recompense)));
  }

  const infos = el('dl', { class: 'fiche-infos' });
  const info = (terme, valeur) => infos.append(el('dt', {}, terme), el('dd', {}, valeur));
  if (m.lieu) {
    const ici = positionMemorisee();
    info('Lieu', el('span', {}, m.lieu.libelle + (ici ? ` · à ${formaterDistance(distanceMetres(ici, m.lieu))}` : ''),
      m.lieu.adresse && m.lieu.adresse !== m.lieu.libelle ? el('small', { class: 'fiche-adresse' }, m.lieu.adresse) : null));
  } else info('Lieu', 'Sans lieu : preuve en photo');
  if (m.dateLimite) info('Avant', formaterDate(m.dateLimite));
  info(moiJoueur ? 'Posée par' : 'Pour', nomDe(appli, moiJoueur ? m.donneurId : m.joueurId));
  contenu.append(infos);
  if (m.details) contenu.append(el('p', { class: 'fiche-details' }, m.details));

  // bandeaux d'état
  const bandeau = (texte, ton = '') => contenu.append(el('div', { class: `fiche-bandeau ${ton}` }, texte));
  if (etat === 'expiree') bandeau('Cette mission a expiré.', 'discret');
  const bientot = expireDans(m);
  if (bientot) bandeau(`${bientot}.`, 'ambre');
  if (etat === 'annulee') bandeau('Mission annulée.', 'discret');
  if (etat === 'accomplie') bandeau(`Mission réussie, ${formaterDate(m.valideLe)}.`, 'vert');
  if (etat === 'en_attente') bandeau(moiJoueur ? 'Photo envoyée, en attente de validation.' : `${nomDe(appli, m.joueurId)} a envoyé sa preuve.`, 'turquoise');
  if (etat === 'active' && m.motRefus && moiJoueur) bandeau(`${nomDe(appli, m.donneurId)} a refusé ta photo : « ${m.motRefus} »`, 'corail');

  const actions = el('div', { class: 'fiche-actions' });
  contenu.append(actions);
  const fermerEtRafraichir = async () => { volet.fermer(); await rafraichir(); };
  const ctx = { appli, rafraichir, volet, actions, fermerEtRafraichir };

  if (moiJoueur && etat === 'active' && m.lieu) {
    const accomplir = el('button', { type: 'button', class: 'bouton' }, 'Mission accomplie');
    accomplir.addEventListener('click', () => checkin(m, accomplir, ctx));
    actions.append(
      accomplir,
      el('button', { type: 'button', class: 'bouton secondaire', onclick: () => choisirGuidage(m.lieu) }, 'Itinéraire'),
    );
  }
  if (moiJoueur && etat === 'active' && !m.lieu) branchements.photoJoueur?.(m, ctx);
  if (moiJoueur && etat === 'accomplie' && m.lieu && m.photoDemandee && !m.photoChemin) branchements.souvenir?.(m, ctx);
  if (!moiJoueur && etat === 'en_attente') branchements.preuveDonneur?.(m, ctx);
  if (m.photoChemin && (etat === 'accomplie' || (etat === 'en_attente' && moiJoueur))) {
    const img = el('img', { class: 'fiche-photo', alt: 'Photo de la mission' });
    appli.depot.urlPhoto(m.photoChemin).then((u) => { img.src = u; });
    contenu.insertBefore(img, actions);
  }

  if (!moiJoueur && etat === 'active') {
    if (branchements.modifier) actions.append(el('button', { type: 'button', class: 'bouton secondaire', onclick: () => { volet.fermer(); branchements.modifier(m); } }, 'Modifier'));
    actions.append(el('button', {
      type: 'button', class: 'bouton danger',
      onclick: async () => {
        if (!(await confirmer('Annuler cette mission ? Elle disparaîtra de la carte.', { oui: 'Annuler la mission', non: 'Garder', danger: true }))) return;
        try { await appli.depot.annulerMission(m.id); annoncer('Mission annulée.'); await fermerEtRafraichir(); } catch (e) { annoncer(messageAction(e)); }
      },
    }, 'Annuler la mission'));
  }
  return volet;
}

/** Valide la mission sur place, puis joue la réussite. */
export async function checkin(m, bouton, { appli, rafraichir, fermerEtRafraichir }) {
  bouton.disabled = true;
  const texte = bouton.textContent;
  bouton.textContent = 'Localisation…';
  try {
    let pos;
    try { pos = await lirePosition(); } catch (e) { annoncer(MESSAGES_POSITION[e.code] || MESSAGES_POSITION.indisponible); return; }
    const v = verifierCheckin(m.lieu, pos);
    if (!v.ok) {
      annoncer(v.raison === 'signal_faible' ? 'Signal GPS faible, réessaie dehors.' : `Tu es à ${formaterDistance(v.distance)} de l’objectif.`);
      return;
    }
    const avant = niveauPour(pointsTotal(appli.missions, appli.moi.id));
    let faite;
    try { faite = await appli.depot.validerCheckin(m.id); } catch (e) { annoncer(messageAction(e)); await fermerEtRafraichir(); return; }
    const apres = niveauPour(pointsTotal(appli.missions, appli.moi.id) + faite.points);
    await fermerEtRafraichir();
    await jouerReussite({ titre: faite.titre, points: faite.points, recompense: faite.recompense, niveauAvant: avant, niveauApres: apres });
    if (faite.photoDemandee && !faite.photoChemin) ouvrirFiche(appli.missions.find((x) => x.id === faite.id) || faite, { appli, rafraichir });
  } finally {
    bouton.disabled = false;
    bouton.textContent = texte;
  }
}
