// Dépôt démo : toutes les données en mémoire, mêmes méthodes et mêmes erreurs que le dépôt Supabase.
// Sert à l'aperçu (données d'exemple) et aux tests. Plusieurs dépôts peuvent partager le même `etat`
// pour simuler les deux membres d'un duo.
import { POINTS, validerSaisie } from './missions.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const echec = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
const copie = (x) => (x === null || x === undefined ? x : structuredClone(x));
const CHAMPS_EDITABLES = ['titre', 'details', 'categorie', 'difficulte', 'recompense', 'dateLimite', 'lieu', 'photoDemandee'];

export function etatVide() {
  return { profils: {}, duos: [], membres: [], missions: [], photos: {}, suivant: 1 };
}

export function creerDepotDemo({ moiId = 'moi', maintenant = () => new Date(), avecExemples = false, etat, surChangement } = {}) {
  const e = etat || etatVide();
  if (avecExemples && !etat) remplirExemples(e, moiId, maintenant());
  const ecouteurs = (e.ecouteurs ??= new Set());
  Object.defineProperty(e, 'ecouteurs', { enumerable: false }); // pas dans les copies ni la sauvegarde

  const id = (prefixe) => `${prefixe}${e.suivant++}`;
  const iso = () => maintenant().toISOString();
  const changer = () => {
    surChangement?.(e);
    for (const r of [...ecouteurs]) setTimeout(r, 0);
  };
  const adhesionActive = (pid = moiId) => e.membres.find((m) => m.profilId === pid && !m.partiLe);
  const membresActifs = (duoId) => e.membres.filter((m) => m.duoId === duoId && !m.partiLe);
  const duoVu = (duoId) => {
    const d = e.duos.find((x) => x.id === duoId);
    return { id: d.id, code: d.code, membres: membresActifs(duoId).map((m) => copie(e.profils[m.profilId]) || { id: m.profilId, pseudo: '' }) };
  };
  const mission = (mid) => {
    const m = e.missions.find((x) => x.id === mid);
    if (!m || (m.donneurId !== moiId && m.joueurId !== moiId)) throw echec('interdit');
    return m;
  };
  const expiree = (m) => m.dateLimite && new Date(m.dateLimite) <= maintenant();
  const role = (m, qui) => { if ((qui === 'donneur' ? m.donneurId : m.joueurId) !== moiId) throw echec('interdit'); };
  const fin = (m) => { changer(); return copie(m); };

  return {
    etat: e,

    async demarrer() { return { moi: copie(e.profils[moiId]) || null }; },

    async enregistrerPseudo(pseudo) {
      const p = typeof pseudo === 'string' ? pseudo.trim() : '';
      if (!p || p.length > 24) throw echec('pseudo_invalide');
      e.profils[moiId] = { id: moiId, pseudo: p };
      changer();
      return copie(e.profils[moiId]);
    },

    async monDuo() {
      const a = adhesionActive();
      return a ? duoVu(a.duoId) : null;
    },

    async creerDuo() {
      if (adhesionActive()) throw echec('deja_en_duo');
      let code;
      do code = Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
      while (e.duos.some((d) => d.code === code));
      const duo = { id: id('d'), code, fermeLe: null };
      e.duos.push(duo);
      e.membres.push({ duoId: duo.id, profilId: moiId, rejointLe: iso(), partiLe: null });
      changer();
      return duoVu(duo.id);
    },

    async rejoindreDuo(code) {
      const c = String(code || '').replace(/\s+/g, '').toUpperCase();
      const duo = e.duos.find((d) => d.code === c && !d.fermeLe);
      if (!duo) throw echec('code_inconnu');
      if (adhesionActive()) throw echec('deja_en_duo');
      if (membresActifs(duo.id).length >= 2) throw echec('duo_complet');
      e.membres.push({ duoId: duo.id, profilId: moiId, rejointLe: iso(), partiLe: null });
      changer();
      return duoVu(duo.id);
    },

    async quitterDuo() {
      const a = adhesionActive();
      if (!a) throw echec('pas_de_duo');
      const quand = iso();
      for (const m of membresActifs(a.duoId)) m.partiLe = quand;
      e.duos.find((d) => d.id === a.duoId).fermeLe = quand;
      for (const m of e.missions) if (m.duoId === a.duoId && (m.etat === 'active' || m.etat === 'en_attente')) m.etat = 'annulee';
      changer();
    },

    async missions() {
      return copie(e.missions.filter((m) => m.donneurId === moiId || m.joueurId === moiId));
    },

    async creerMission(saisie) {
      const a = adhesionActive();
      if (!a) throw echec('pas_de_duo');
      const autre = membresActifs(a.duoId).find((m) => m.profilId !== moiId);
      if (!autre) throw echec('duo_incomplet');
      const v = validerSaisie(saisie, maintenant());
      if (!v.ok) throw echec('saisie_invalide', { erreurs: v.erreurs });
      const m = {
        id: id('m'), duoId: a.duoId, donneurId: moiId, joueurId: autre.profilId, ...v.propre, points: POINTS[v.propre.difficulte],
        etat: 'active', photoChemin: null, motRefus: null, valideLe: null, recompenseTenueLe: null, creeLe: iso(),
      };
      e.missions.push(m);
      return fin(m);
    },

    async modifierMission(mid, champs) {
      const m = mission(mid);
      role(m, 'donneur');
      if (m.etat !== 'active') throw echec('deja_traitee');
      const actuel = Object.fromEntries(CHAMPS_EDITABLES.map((k) => [k, m[k]]));
      const v = validerSaisie({ ...actuel, ...champs }, maintenant());
      if (!v.ok) throw echec('saisie_invalide', { erreurs: v.erreurs });
      Object.assign(m, v.propre, { points: POINTS[v.propre.difficulte] });
      return fin(m);
    },

    async annulerMission(mid) {
      const m = mission(mid);
      role(m, 'donneur');
      if (m.etat !== 'active' && m.etat !== 'en_attente') throw echec('deja_traitee');
      m.etat = 'annulee';
      return fin(m);
    },

    async validerCheckin(mid) {
      const m = mission(mid);
      role(m, 'joueur');
      if (m.etat !== 'active') throw echec('deja_traitee');
      if (!m.lieu) throw echec('sans_lieu');
      if (expiree(m)) throw echec('expiree');
      Object.assign(m, { etat: 'accomplie', valideLe: iso(), motRefus: null });
      return fin(m);
    },

    async envoyerPhoto(mid, blob) {
      const m = mission(mid);
      role(m, 'joueur');
      const avecLieu = Boolean(m.lieu);
      if (!avecLieu && m.etat === 'active' && expiree(m)) throw echec('expiree');
      const permis = avecLieu ? m.etat === 'accomplie' && m.photoDemandee : m.etat === 'active';
      if (!permis) throw echec('deja_traitee');
      const chemin = `${m.duoId}/${m.id}-${maintenant().getTime()}.jpg`;
      e.photos[chemin] = await enDataUrl(blob);
      m.photoChemin = chemin;
      if (!avecLieu) m.etat = 'en_attente';
      return fin(m);
    },

    async jugerPreuve(mid, accepte, mot) {
      const m = mission(mid);
      role(m, 'donneur');
      if (m.etat !== 'en_attente') throw echec('deja_traitee');
      if (accepte) Object.assign(m, { etat: 'accomplie', valideLe: iso(), motRefus: null });
      else Object.assign(m, { etat: 'active', motRefus: (typeof mot === 'string' && mot.trim()) || 'Photo refusée : réessaie.' });
      return fin(m);
    },

    async marquerRecompenseTenue(mid) {
      const m = mission(mid);
      role(m, 'donneur');
      if (m.etat !== 'accomplie' || !m.recompense || m.recompenseTenueLe) throw echec('deja_traitee');
      m.recompenseTenueLe = iso();
      return fin(m);
    },

    async urlPhoto(chemin) { return e.photos[chemin] || ''; },

    ecouter(rappel) {
      ecouteurs.add(rappel);
      return () => ecouteurs.delete(rappel);
    },
  };
}

/** Le même état, vu par l'autre membre du duo (pour tester les deux rôles). */
export function depotDemoPartenaire(depot, options = {}) {
  const e = depot.etat;
  const moi = Object.keys(e.profils)[0];
  const a = e.membres.find((m) => m.profilId === moi && !m.partiLe);
  const autre = a && e.membres.find((m) => m.duoId === a.duoId && m.profilId !== moi && !m.partiLe);
  return creerDepotDemo({ ...options, etat: e, moiId: autre ? autre.profilId : 'partenaire' });
}

async function enDataUrl(blob) {
  const octets = new Uint8Array(await blob.arrayBuffer());
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return `data:${blob.type || 'image/jpeg'};base64,${btoa(binaire)}`;
}

// Une image d'exemple dessinée en SVG (pas d'emoji, pas de fichier)
const PHOTO_EXEMPLE = `data:image/svg+xml;base64,${typeof btoa === 'function' ? btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#1c2a3f"/><rect x="40" y="200" width="320" height="60" rx="8" fill="#2a3b55"/><path d="M200 200c-30-40-10-90 0-110 10 20 30 70 0 110z" fill="#3fae7a"/><path d="M200 200c-50-20-70-60-70-80 25 5 60 30 70 80z" fill="#2f8f63"/><path d="M200 200c50-20 70-60 70-80-25 5-60 30-70 80z" fill="#4cc08a"/><rect x="170" y="200" width="60" height="50" rx="6" fill="#c4703a"/></svg>') : ''}`;

function remplirExemples(e, moiId, maintenant) {
  const dans = (heures) => new Date(maintenant.getTime() + heures * 3600e3).toISOString();
  e.profils[moiId] = { id: moiId, pseudo: 'Toi' };
  e.profils.partenaire = { id: 'partenaire', pseudo: 'Camille' };
  e.duos.push({ id: 'd0', code: 'DEM4K2', fermeLe: null });
  e.membres.push({ duoId: 'd0', profilId: moiId, rejointLe: dans(-240), partiLe: null }, { duoId: 'd0', profilId: 'partenaire', rejointLe: dans(-239), partiLe: null });
  const lieu = (lat, lng, libelle, adresse, rayon = 100) => ({ lat, lng, libelle, adresse, rayon });
  const base = { duoId: 'd0', details: null, recompense: null, dateLimite: null, lieu: null, photoDemandee: false, etat: 'active', photoChemin: null, motRefus: null, valideLe: null, recompenseTenueLe: null };
  const pourMoi = { donneurId: 'partenaire', joueurId: moiId };
  const pourElle = { donneurId: moiId, joueurId: 'partenaire' };
  const ex = [
    { ...pourMoi, titre: 'Passer prendre le pain', categorie: 'courses', difficulte: 'facile', lieu: lieu(48.8556, 2.3601, 'Boulangerie', '48 Rue de Rivoli, 75004 Paris'), dateLimite: dans(5), creeLe: dans(-2) },
    { ...pourMoi, titre: 'Séance à la salle', details: 'Une vraie séance, pas juste un passage.', categorie: 'sport', difficulte: 'difficile', recompense: 'Un massage ce soir', lieu: lieu(48.8608, 2.3436, 'Salle de sport', 'Forum des Halles, 75001 Paris', 150), creeLe: dans(-20) },
    { ...pourMoi, titre: 'Récupérer le colis au relais', categorie: 'demarches', difficulte: 'moyenne', lieu: lieu(48.853, 2.347, 'Point relais', 'Quai Saint-Michel, 75005 Paris'), dateLimite: dans(48), photoDemandee: true, creeLe: dans(-6) },
    { ...pourMoi, titre: 'Vider le lave-vaisselle', categorie: 'maison', difficulte: 'facile', photoDemandee: true, recompense: 'Je choisis pas le film ce soir', creeLe: dans(-1) },
    { ...pourElle, titre: 'Arroser les plantes', categorie: 'maison', difficulte: 'facile', photoDemandee: true, etat: 'en_attente', photoChemin: 'd0/exemple-plantes.svg', creeLe: dans(-30) },
    { ...pourElle, titre: 'Acheter des fleurs', categorie: 'surprise', difficulte: 'moyenne', recompense: 'Je cuisine ce soir', lieu: lieu(48.8576, 2.3522, 'Fleuriste', 'Place de l’Hôtel de Ville, 75004 Paris'), creeLe: dans(-3) },
    { ...pourMoi, titre: 'Courir au bord de la Seine', categorie: 'sport', difficulte: 'difficile', recompense: 'Resto samedi', lieu: lieu(48.8584, 2.3376, 'Quai du Louvre', 'Quai du Louvre, 75001 Paris', 200), etat: 'accomplie', valideLe: dans(-26), creeLe: dans(-50) },
    { ...pourElle, titre: 'Poster la lettre', categorie: 'demarches', difficulte: 'moyenne', recompense: 'Petit-déj au lit', lieu: lieu(48.8566, 2.3497, 'Bureau de poste', 'Rue de Rivoli, 75004 Paris'), etat: 'accomplie', valideLe: dans(-50), creeLe: dans(-72) },
  ];
  for (const m of ex) e.missions.push({ ...base, ...m, id: `x${e.suivant++}`, points: POINTS[m.difficulte] });
  e.photos['d0/exemple-plantes.svg'] = PHOTO_EXEMPLE;
}
