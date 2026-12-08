// Logique des missions, sans interface ni réseau : saisie, état affiché, classement, points.

export const POINTS = { facile: 50, moyenne: 100, difficile: 200 };
export const DIFFICULTES = [
  { id: 'facile', libelle: 'Facile' },
  { id: 'moyenne', libelle: 'Moyenne' },
  { id: 'difficile', libelle: 'Difficile' },
];
export const CATEGORIES = [
  { id: 'courses', libelle: 'Courses' },
  { id: 'sport', libelle: 'Sport' },
  { id: 'maison', libelle: 'Maison' },
  { id: 'demarches', libelle: 'Démarches' },
  { id: 'surprise', libelle: 'Surprise' },
  { id: 'autre', libelle: 'Autre' },
];
export const TITRE_MAX = 60;
export const RAYON = { min: 50, max: 300, defaut: 100 };

const texte = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const fini = (x) => typeof x === 'number' && Number.isFinite(x);

/** Vérifie et nettoie ce que le donneur a saisi. */
export function validerSaisie(saisie, maintenant = new Date()) {
  const erreurs = {};
  const titre = texte(saisie.titre);
  if (!titre) erreurs.titre = 'Donne un titre à la mission.';
  else if (titre.length > TITRE_MAX) erreurs.titre = `Le titre fait ${TITRE_MAX} caractères au plus.`;
  if (!(saisie.difficulte in POINTS)) erreurs.difficulte = 'Choisis une difficulté.';
  if (!CATEGORIES.some((c) => c.id === saisie.categorie)) erreurs.categorie = 'Choisis une catégorie.';

  let dateLimite = null;
  if (saisie.dateLimite) {
    const d = new Date(saisie.dateLimite);
    if (Number.isNaN(d.getTime())) erreurs.dateLimite = 'Date limite illisible.';
    else if (d <= maintenant) erreurs.dateLimite = 'La date limite est déjà passée.';
    else dateLimite = d.toISOString();
  }

  let lieu = null;
  if (saisie.lieu) {
    const { lat, lng } = saisie.lieu;
    if (!fini(lat) || !fini(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) erreurs.lieu = 'Lieu introuvable : choisis-le à nouveau sur la carte.';
    else {
      const r = fini(saisie.lieu.rayon) ? saisie.lieu.rayon : RAYON.defaut;
      lieu = { lat, lng, libelle: texte(saisie.lieu.libelle) || 'Lieu de la mission', adresse: texte(saisie.lieu.adresse)?.slice(0, 200) ?? null, rayon: Math.round(Math.min(RAYON.max, Math.max(RAYON.min, r))) };
    }
  }

  if (Object.keys(erreurs).length) return { ok: false, erreurs };
  return {
    ok: true,
    propre: {
      titre, details: texte(saisie.details), categorie: saisie.categorie, difficulte: saisie.difficulte,
      recompense: texte(saisie.recompense), dateLimite, lieu, photoDemandee: lieu ? Boolean(saisie.photoDemandee) : true,
    },
  };
}

/** L'état tel qu'on le montre : « expirée » n'est jamais stocké, il se déduit de la date limite. */
export function etatAffiche(m, maintenant = new Date()) {
  if (m.etat === 'active' && m.dateLimite && new Date(m.dateLimite) <= maintenant) return 'expiree';
  return m.etat;
}

/** « Expire dans 5 h » pour une mission à faire dont la date limite tombe dans moins de 24 h ; sinon null. */
export function expireDans(m, maintenant = new Date()) {
  if (m.etat !== 'active' || !m.dateLimite) return null;
  const reste = new Date(m.dateLimite) - maintenant;
  if (reste <= 0 || reste > 24 * 3600e3) return null;
  return reste < 3600e3 ? 'Expire dans moins d’une heure' : `Expire dans ${Math.ceil(reste / 3600e3)} h`;
}

const t = (iso) => (iso ? new Date(iso).getTime() : 0);
const parEcheance = (a, b) => (t(a.dateLimite) || Infinity) - (t(b.dateLimite) || Infinity) || t(b.creeLe) - t(a.creeLe);
const dateFin = (m) => t(m.valideLe) || t(m.dateLimite) || t(m.creeLe);

/** Les sections du journal. */
export function classerJournal(missions, moiId, maintenant = new Date()) {
  const j = { aFaire: [], sansLieu: [], enAttente: [], posees: [], terminees: [] };
  for (const m of missions) {
    const etat = etatAffiche(m, maintenant);
    if (etat === 'en_attente') j.enAttente.push(m);
    else if (etat === 'active' && m.joueurId === moiId) (m.lieu ? j.aFaire : j.sansLieu).push(m);
    else if (etat === 'active' && m.donneurId === moiId) j.posees.push(m);
    else if (etat !== 'active') j.terminees.push(m);
  }
  j.aFaire.sort(parEcheance); j.sansLieu.sort(parEcheance); j.posees.sort(parEcheance);
  j.enAttente.sort((a, b) => t(b.creeLe) - t(a.creeLe));
  j.terminees.sort((a, b) => dateFin(b) - dateFin(a));
  return j;
}

const accomplies = (missions, joueurId) => missions.filter((m) => m.etat === 'accomplie' && m.joueurId === joueurId);

export const pointsTotal = (missions, moiId) => accomplies(missions, moiId).reduce((s, m) => s + m.points, 0);

/** Début de la semaine : lundi 00:00, heure locale. */
export function debutSemaine(maintenant = new Date()) {
  const d = new Date(maintenant);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export function pointsSemaine(missions, joueurId, maintenant = new Date()) {
  const debut = debutSemaine(maintenant).getTime();
  return accomplies(missions, joueurId).filter((m) => t(m.valideLe) >= debut).reduce((s, m) => s + m.points, 0);
}

export const nouvelles = (missions, moiId, vues) =>
  missions.filter((m) => m.etat === 'active' && m.joueurId === moiId && !vues.has(m.id));

const promesses = (missions) => missions.filter((m) => m.etat === 'accomplie' && m.recompense && !m.recompenseTenueLe);
export const recompensesARecevoir = (missions, moiId) => promesses(missions).filter((m) => m.joueurId === moiId);
export const promessesATenir = (missions, moiId) => promesses(missions).filter((m) => m.donneurId === moiId);

/** Le code d'invitation dans ce qui a été collé : « Rejoins-moi sur Repère avec le code K7M2PQ » → « K7M2PQ ». */
export function extraireCode(texte) {
  const majuscules = String(texte || '').toUpperCase();
  const mots = majuscules.split(/\s+/).filter((m) => /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(m));
  return mots.length ? mots[mots.length - 1] : majuscules.replace(/\s+/g, '');
}
