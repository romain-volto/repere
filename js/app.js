// Démarrage de l'appli : dépôt, accueil, carte, onglets Carte / Journal / Profil.
import { $, annoncer, confirmer, lireLocal, ecrireLocal } from './base.js';
import { creerCarte, memoriserPosition } from './carte.js';
import { lirePosition, MESSAGES_POSITION } from './geo.js';
import { niveauPour } from './niveaux.js';
import { pointsTotal, etatAffiche, nouvelles } from './missions.js';
import { afficherJournal } from './vues/journal.js';
import { afficherProfil } from './vues/profil.js';
import { jouerReussite } from './vues/reussite.js';
import { creerDepot, modeDemo } from './depot.js';
import { memoriser, relire, oublier, texteHorsLigne, avecDelai, MESSAGE_RESEAU } from './hors-ligne.js';
import { afficherAccueil } from './vues/accueil.js';
import { ouvrirFiche, branchements } from './vues/fiche.js';
import { ouvrirCreation } from './vues/creation.js';
import { brancherPreuves } from './vues/preuve.js';

brancherPreuves(branchements);

const appli = { depot: null, moi: null, duo: null, missions: [], mode: 'aFaire', carte: null, onglet: 'carte' };
const onglets = $('#onglets');

function montrerOnglet(nom) {
  appli.onglet = nom;
  for (const b of onglets.querySelectorAll('button')) {
    if (b.dataset.onglet === nom) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  document.body.dataset.onglet = nom;
  $('#vue').hidden = nom === 'carte';
  majVue();
}

function majNiveau() {
  const points = pointsTotal(appli.missions, appli.moi.id);
  const n = niveauPour(points);
  $('#niveau-num').textContent = `Niv. ${n.niveau}`;
  $('#niveau-titre').textContent = n.titre;
  $('#niveau-points').textContent = `${points.toLocaleString('fr-FR')} pts`;
  $('#niveau-jauge').style.width = `${Math.round(n.progression * 100)}%`;
  $('#niveau').hidden = false;
}

/** Les missions montrées sur la carte selon la bascule « À faire | Posées par moi ». */
function missionsDeLaCarte() {
  const maintenant = new Date();
  return appli.missions.filter((m) => {
    const etat = etatAffiche(m, maintenant);
    if (appli.mode === 'aFaire') return m.joueurId === appli.moi.id && etat === 'active';
    return m.donneurId === appli.moi.id && (etat === 'active' || etat === 'en_attente');
  });
}

// --- nouveautés : les missions reçues que je n'ai pas encore ouvertes (gardé dans ce téléphone) ---
const vues = new Set(lireLocal('repere.vues', []));
const nouveautes = () => new Set(nouvelles(appli.missions, appli.moi.id, vues).map((m) => m.id));

/** Ouvre la fiche d'une mission et la marque comme vue. */
function ouvrir(m) {
  if (!vues.has(m.id)) { vues.add(m.id); ecrireLocal('repere.vues', [...vues]); majCarte(); majPastille(); majVue(); }
  ouvrirFiche(m, { appli, rafraichir });
}

function majPastille() {
  const n = nouveautes().size;
  $('#pastille-carte').hidden = n === 0;
  $('#pastille-carte').textContent = n;
}

function majCarte() {
  appli.carte.afficherMissions(missionsDeLaCarte(), {
    teinte: appli.mode === 'aFaire' ? 'ambre' : 'turquoise',
    nouvelles: nouveautes(),
    surToucher: ouvrir,
  });
}

function majVue() {
  if (!appli.moi || appli.onglet === 'carte') return;
  const conteneur = $('#vue');
  const haut = conteneur.scrollTop;
  if (appli.onglet === 'journal') afficherJournal(conteneur, { appli, ouvrir, nouvelles: nouveautes() });
  else afficherProfil(conteneur, { appli, rafraichir, ouvrir });
  conteneur.scrollTop = haut;
}

// --- félicitations : une preuve en photo validée par l'autre pendant mon absence ---
let felicitations = Promise.resolve();
function feliciter() {
  const deja = lireLocal('repere.felicitees', null);
  const validees = appli.missions.filter((m) => m.etat === 'accomplie' && m.joueurId === appli.moi.id && !m.lieu);
  if (deja === null) { ecrireLocal('repere.felicitees', validees.map((m) => m.id)); return; } // premier lancement : rien à rejouer
  const nouvellesReussites = validees.filter((m) => !deja.includes(m.id));
  if (!nouvellesReussites.length) return;
  ecrireLocal('repere.felicitees', [...deja, ...nouvellesReussites.map((m) => m.id)]);
  for (const m of nouvellesReussites) {
    felicitations = felicitations.then(() => jouerReussite({ titre: m.titre, points: m.points, recompense: m.recompense }));
  }
}

// --- hors ligne : la dernière copie reste affichée, avec un bandeau daté ---
let horsLigne = false;
function majHorsLigne(le) {
  horsLigne = Boolean(le);
  $('#hors-ligne').hidden = !le;
  if (le) $('#hors-ligne').textContent = texteHorsLigne(le);
}

async function rafraichir() {
  let missions, duo;
  try {
    [missions, duo] = await Promise.all([appli.depot.missions(), appli.depot.monDuo()]);
  } catch {
    const copie = relire();
    if (appli.duo && copie?.le) majHorsLigne(copie.le);
    else annoncer(MESSAGE_RESEAU);
    return;
  }
  Object.assign(appli, { missions, duo });
  majHorsLigne(null);
  if (!appli.duo) { oublier(); entrerAccueil(); return; }
  if (!modeDemo()) memoriser(appli);
  majNiveau();
  majCarte();
  majPastille();
  majVue();
  feliciter();
}

let arreterEcoute = null;
function entrerAccueil() {
  arreterEcoute?.(); arreterEcoute = null;
  for (const id of ['#onglets', '#boutons-carte', '#bascule', '#niveau']) $(id).hidden = true;
  afficherAccueil(appli.depot, { moi: appli.moi, surPret: entrerCarte });
}

async function entrerCarte() {
  ({ moi: appli.moi } = await appli.depot.demarrer());
  montrerCarte();
  arreterEcoute = appli.depot.ecouter(rafraichir);
  await rafraichir();
}

function montrerCarte() {
  for (const id of ['#onglets', '#boutons-carte', '#bascule']) $(id).hidden = false;
  montrerOnglet('carte');
}

/** Démarrage sans réseau : la dernière copie, en lecture, jusqu'au retour du réseau. */
function entrerHorsLigne(copie) {
  Object.assign(appli, { moi: copie.moi, duo: copie.duo, missions: copie.missions || [] });
  montrerCarte();
  majHorsLigne(copie.le);
  majNiveau();
  majCarte();
  majPastille();
  majVue();
}

// au retour du réseau, ou dans l'appli : on se remet à jour (ou on démarre pour de bon si l'appli s'est ouverte hors ligne)
function reessayer() {
  if (!horsLigne || navigator.onLine === false) return;
  if (arreterEcoute) rafraichir(); else entrerCarte().catch(() => {});
}
addEventListener('online', reessayer);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reessayer(); });

/** La session de ce téléphone a disparu : on le dit, et on ne repart de zéro que si la personne le choisit. */
async function sessionPerdue() {
  const oui = await confirmer('Ce téléphone a perdu sa connexion à Repère. Ton duo et tes points restent enregistrés, mais ne sont plus accessibles d’ici. Tu peux repartir avec un nouveau profil et refaire un duo.', { oui: 'Repartir de zéro', non: 'Plus tard' });
  if (!oui) { annoncer('Repère reste en pause. Rouvre l’appli quand tu veux repartir.'); return; }
  try { await appli.depot.repartir(); } catch (e) { annoncer(MESSAGE_RESEAU); return; }
  appli.moi = null; appli.duo = null; oublier();
  entrerAccueil();
}

onglets.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-onglet]');
  if (b) montrerOnglet(b.dataset.onglet);
});

$('#bascule').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-mode]');
  if (b) choisirMode(b.dataset.mode);
});

function choisirMode(mode) {
  appli.mode = mode;
  for (const x of $('#bascule').querySelectorAll('button')) x.setAttribute('aria-selected', String(x.dataset.mode === mode));
  majCarte();
}

/** Après avoir posé une mission : on la montre sur la carte, côté « Posées par moi ». */
function montrerPosee(m) {
  montrerOnglet('carte');
  choisirMode('posees');
  if (m.lieu) appli.carte.centrerSur(m.lieu);
}

const creer = (options = {}) => {
  if (!appli.duo || appli.duo.membres.length < 2) { annoncer('Ton duo doit d’abord te rejoindre.'); return; }
  ouvrirCreation({ appli, rafraichir, surPosee: montrerPosee, ...options });
};
branchements.modifier = (mission) => creer({ mission, surPosee: null });
$('#nouvelle').addEventListener('click', () => creer());

$('#me-localiser').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.classList.add('occupe');
  try {
    const pos = await lirePosition();
    memoriserPosition(pos);
    appli.carte.afficherMoi(pos);
    appli.carte.centrerSur(pos, 16);
  } catch (err) {
    annoncer(MESSAGES_POSITION[err.code] || MESSAGES_POSITION.indisponible);
  } finally {
    b.classList.remove('occupe');
  }
});

async function demarrer() {
  appli.carte = creerCarte($('#carte'));
  appli.carte.surAppuiLong((pos) => { if (appli.duo && !$('#onglets').hidden) creer({ lieu: pos }); });
  appli.depot = await creerDepot();
  const copie = modeDemo() ? null : relire();
  const copieUtile = Boolean(copie?.moi && copie?.duo);
  // sans réseau, on ouvre tout de suite la dernière copie, sans attendre que Supabase abandonne
  if (copieUtile && navigator.onLine === false) { entrerHorsLigne(copie); return; }
  try {
    ({ moi: appli.moi } = await avecDelai(appli.depot.demarrer(), 8000));
    appli.duo = appli.moi ? await avecDelai(appli.depot.monDuo(), 8000) : null;
  } catch (e) {
    if (e.code === 'session_perdue') { await sessionPerdue(); return; }
    if (copieUtile) { entrerHorsLigne(copie); return; }
    annoncer(MESSAGE_RESEAU);
  }
  if (appli.moi && appli.duo && appli.duo.membres.length >= 2) await entrerCarte();
  else entrerAccueil();
}

demarrer().finally(() => { window.repereDemarre = true; });
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('./sw.js').catch(() => {});
