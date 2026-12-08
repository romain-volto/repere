// Dépôt réel : Supabase (connexion anonyme, base Postgres, stockage des photos, temps réel).
// Les règles sont appliquées par la base (supabase/schema.sql) : ce fichier ne fait que traduire.
import { validerSaisie } from './missions.js';

const CODES = ['session_perdue', 'deja_traitee', 'expiree', 'interdit', 'sans_lieu', 'pas_de_duo', 'duo_incomplet', 'duo_complet', 'code_inconnu', 'deja_en_duo', 'pseudo_invalide', 'saisie_invalide'];
const echec = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });

/** Le code du contrat, lu dans une erreur Supabase / PostgREST / réseau. */
export function codeErreur(err) {
  const msg = String(err?.message || '');
  const connu = CODES.find((c) => msg.includes(c));
  if (connu) return connu;
  if (err?.code === '42501' || /row-level security|permission denied/i.test(msg)) return 'interdit';
  return 'reseau';
}
const relancer = (err) => { throw echec(codeErreur(err), { cause: err }); };
const verifier = ({ data, error }) => { if (error) relancer(error); return data; };

export const versMission = (r) => ({
  id: r.id, duoId: r.duo_id, donneurId: r.donneur_id, joueurId: r.joueur_id, titre: r.titre, details: r.details,
  categorie: r.categorie, difficulte: r.difficulte, points: r.points, recompense: r.recompense, dateLimite: r.date_limite,
  lieu: r.lieu_lat === null || r.lieu_lat === undefined ? null : { lat: r.lieu_lat, lng: r.lieu_lng, libelle: r.lieu_libelle, adresse: r.lieu_adresse ?? null, rayon: r.rayon },
  photoDemandee: r.photo_demandee, etat: r.etat, photoChemin: r.photo_chemin, motRefus: r.mot_refus, valideLe: r.valide_le,
  recompenseTenueLe: r.recompense_tenue_le, creeLe: r.cree_le,
});

/** Saisie nettoyée par validerSaisie → colonnes éditables de la table missions. */
export const versLigne = (p) => ({
  titre: p.titre, details: p.details, categorie: p.categorie, difficulte: p.difficulte, recompense: p.recompense, date_limite: p.dateLimite,
  lieu_lat: p.lieu?.lat ?? null, lieu_lng: p.lieu?.lng ?? null, lieu_libelle: p.lieu?.libelle ?? null, lieu_adresse: p.lieu?.adresse ?? null, rayon: p.lieu?.rayon ?? null,
  photo_demandee: p.photoDemandee,
});

export function creerDepotSupabase({ url, cle, client, stockage = globalThis.localStorage } = {}) {
  const session = new URLSearchParams(globalThis.location?.search || '').get('session'); // vérification à deux onglets seulement
  const sb = client || globalThis.supabase.createClient(url, cle, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: `repere.session${session ? `.${session}` : ''}` },
  });
  let uid = null;
  const urls = new Map();
  // le compte de ce téléphone, retenu à part : si la session disparaît, on le dit au lieu d'en créer un autre en silence
  const CLE_COMPTE = `repere.compte${session ? `.${session}` : ''}`;
  const lireCompte = () => { try { return stockage?.getItem(CLE_COMPTE) ?? null; } catch { return null; } };
  const retenirCompte = (id) => { try { stockage?.setItem(CLE_COMPTE, id); } catch { /* stockage indisponible */ } };

  async function nouveauCompte() {
    const r = await sb.auth.signInAnonymously().then((x) => x, relancer);
    if (r.error) relancer(r.error);
    retenirCompte(r.data.user.id);
    return (uid = r.data.user.id);
  }

  async function moiId() {
    if (uid) return uid;
    const { data, error } = await sb.auth.getSession().then((x) => x, relancer);
    if (error) relancer(error);
    if (data?.session) { if (!lireCompte()) retenirCompte(data.session.user.id); return (uid = data.session.user.id); }
    if (lireCompte()) throw echec('session_perdue');
    return nouveauCompte();
  }
  const rpc = async (nom, args) => verifier(await sb.rpc(nom, args).then((r) => r, relancer));
  const rpcMission = async (nom, args) => versMission(await rpc(nom, args));

  async function monDuo() {
    const id = await moiId();
    const a = verifier(await sb.from('membres_duo').select('duo_id').eq('profil_id', id).is('parti_le', null).maybeSingle().then((r) => r, relancer));
    if (!a) return null;
    const d = verifier(await sb.from('duos').select('id, code').eq('id', a.duo_id).single().then((r) => r, relancer));
    const ms = verifier(await sb.from('membres_duo').select('profil_id, rejoint_le, profils(id, pseudo)').eq('duo_id', a.duo_id).is('parti_le', null).order('rejoint_le').then((r) => r, relancer));
    return { id: d.id, code: d.code, membres: ms.map((m) => ({ id: m.profil_id, pseudo: m.profils?.pseudo || '' })) };
  }

  async function uneMission(mid) {
    const r = verifier(await sb.from('missions').select('*').eq('id', mid).maybeSingle().then((x) => x, relancer));
    if (!r) throw echec('interdit');
    return versMission(r);
  }

  return {
    /** Après une session perdue, et seulement sur demande : un compte neuf (il faudra refaire un duo). */
    async repartir() {
      uid = null;
      await sb.auth.signOut?.({ scope: 'local' }).catch(() => {});
      await nouveauCompte();
    },

    async demarrer() {
      const id = await moiId();
      const p = verifier(await sb.from('profils').select('id, pseudo').eq('id', id).maybeSingle().then((r) => r, relancer));
      return { moi: p || null };
    },

    async enregistrerPseudo(pseudo) {
      const p = typeof pseudo === 'string' ? pseudo.trim() : '';
      if (!p || p.length > 24) throw echec('pseudo_invalide');
      const id = await moiId();
      const maj = verifier(await sb.from('profils').update({ pseudo: p }).eq('id', id).select('id, pseudo').then((r) => r, relancer));
      if (maj.length) return maj[0];
      return verifier(await sb.from('profils').insert({ id, pseudo: p }).select('id, pseudo').single().then((r) => r, relancer));
    },

    monDuo,

    async creerDuo() { await rpc('creer_duo'); return monDuo(); },
    async rejoindreDuo(code) { await rpc('rejoindre_duo', { p_code: String(code || '') }); return monDuo(); },
    async quitterDuo() { await rpc('quitter_duo'); },

    async missions() {
      await moiId();
      return verifier(await sb.from('missions').select('*').order('cree_le').then((r) => r, relancer)).map(versMission);
    },

    async creerMission(saisie) {
      const id = await moiId();
      const duo = await monDuo();
      if (!duo) throw echec('pas_de_duo');
      const autre = duo.membres.find((m) => m.id !== id);
      if (!autre) throw echec('duo_incomplet');
      const v = validerSaisie(saisie);
      if (!v.ok) throw echec('saisie_invalide', { erreurs: v.erreurs });
      const r = verifier(await sb.from('missions').insert({ ...versLigne(v.propre), duo_id: duo.id, donneur_id: id, joueur_id: autre.id }).select('*').single().then((x) => x, relancer));
      return versMission(r);
    },

    async modifierMission(mid, champs) {
      const id = await moiId();
      const m = await uneMission(mid);
      if (m.donneurId !== id) throw echec('interdit');
      if (m.etat !== 'active') throw echec('deja_traitee');
      const v = validerSaisie({ ...m, ...champs });
      if (!v.ok) throw echec('saisie_invalide', { erreurs: v.erreurs });
      const r = verifier(await sb.from('missions').update(versLigne(v.propre)).eq('id', mid).select('*').then((x) => x, relancer));
      if (!r.length) throw echec('deja_traitee'); // l'état a changé entre-temps
      return versMission(r[0]);
    },

    annulerMission: (mid) => rpcMission('annuler_mission', { p_id: mid }),
    validerCheckin: (mid) => rpcMission('valider_checkin', { p_id: mid }),
    jugerPreuve: (mid, accepte, mot) => rpcMission('juger_preuve', { p_id: mid, p_accepte: Boolean(accepte), p_mot: mot ?? null }),
    marquerRecompenseTenue: (mid) => rpcMission('marquer_recompense_tenue', { p_id: mid }),

    async envoyerPhoto(mid, blob) {
      const m = await uneMission(mid);
      const chemin = `${m.duoId}/${m.id}-${Date.now()}.jpg`;
      const r = await sb.storage.from('preuves').upload(chemin, blob, { contentType: 'image/jpeg', upsert: false }).then((x) => x, relancer);
      if (r.error) relancer(r.error);
      return rpcMission('envoyer_preuve', { p_id: mid, p_chemin: chemin });
    },

    async urlPhoto(chemin) {
      const memo = urls.get(chemin);
      if (memo && memo.expire > Date.now()) return memo.url;
      const { data, error } = await sb.storage.from('preuves').createSignedUrl(chemin, 3600);
      if (error) return '';
      urls.set(chemin, { url: data.signedUrl, expire: Date.now() + 3000e3 });
      return data.signedUrl;
    },

    ecouter(rappel) {
      let minuteur;
      const signaler = () => { clearTimeout(minuteur); minuteur = setTimeout(rappel, 150); };
      const canal = sb.channel(`repere-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'missions' }, signaler)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'membres_duo' }, signaler)
        .subscribe();
      // au retour dans l'appli (téléphone déverrouillé), on se remet à jour
      const visible = () => { if (globalThis.document?.visibilityState === 'visible') signaler(); };
      globalThis.document?.addEventListener('visibilitychange', visible);
      return () => { clearTimeout(minuteur); sb.removeChannel(canal); globalThis.document?.removeEventListener('visibilitychange', visible); };
    },
  };
}
