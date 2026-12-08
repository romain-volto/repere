// Premier lancement : un pseudo, puis créer un duo (et partager son code) ou en rejoindre un.
import { $, el, annoncer } from '../base.js';
import { MESSAGE_RESEAU } from '../hors-ligne.js';
import { extraireCode } from '../missions.js';

export const MESSAGES_DUO = {
  code_inconnu: 'Ce code ne correspond à aucun duo ouvert.',
  duo_complet: 'Ce duo est déjà complet.',
  deja_en_duo: 'Tu fais déjà partie d’un duo.',
  pseudo_invalide: 'Ton pseudo doit faire entre 1 et 24 caractères.',
  reseau: MESSAGE_RESEAU,
};
export const messageErreur = (e) => MESSAGES_DUO[e?.code] || 'Impossible de joindre le serveur. Vérifie ta connexion et réessaie.';

const marque = () => el('div', { class: 'accueil-marque' },
  el('span', { class: 'accueil-losange', 'aria-hidden': 'true' }), el('b', {}, 'Repère'));

export function afficherAccueil(depot, { moi, surPret }) {
  const ecran = $('#ecran');
  ecran.hidden = false;
  let arreterEcoute = null;
  const fin = () => { arreterEcoute?.(); ecran.hidden = true; ecran.replaceChildren(); surPret(); };
  const montrer = (...enfants) => ecran.replaceChildren(marque(), ...enfants);

  function occupe(bouton, travail) {
    return async () => {
      bouton.disabled = true;
      try { await travail(); } catch (e) { annoncer(messageErreur(e)); } finally { bouton.disabled = false; }
    };
  }

  function etapePseudo() {
    const champ = el('input', { class: 'champ', type: 'text', maxlength: 24, autocomplete: 'nickname', placeholder: 'Ton pseudo', 'aria-label': 'Ton pseudo', enterkeyhint: 'next' });
    const bouton = el('button', { type: 'submit', class: 'bouton' }, 'Continuer');
    const form = el('form', { class: 'accueil-form' }, champ, bouton);
    form.addEventListener('submit', (e) => { e.preventDefault(); occupe(bouton, async () => { await depot.enregistrerPseudo(champ.value); etapeDuo(); })(); });
    montrer(
      el('h1', { class: 'accueil-titre' }, 'Des missions sur la vraie carte.'),
      el('p', { class: 'accueil-texte' }, 'Pose des missions à quelqu’un qui compte, sur les lieux de ta ville. Valide les tiennes sur place, gagne des points, et parfois une vraie récompense.'),
      form,
    );
    champ.focus();
  }

  function etapeDuo() {
    const creer = el('button', { type: 'button', class: 'bouton' }, 'Créer un duo');
    const rejoindre = el('button', { type: 'button', class: 'bouton secondaire' }, 'J’ai un code');
    creer.addEventListener('click', occupe(creer, async () => attendre(await depot.creerDuo())));
    rejoindre.addEventListener('click', etapeCode);
    montrer(
      el('h1', { class: 'accueil-titre' }, 'Relie-toi à ton duo.'),
      el('p', { class: 'accueil-texte' }, 'L’un crée le duo et envoie son code, l’autre le saisit. Ensuite, chacun peut poser des missions à l’autre.'),
      el('div', { class: 'accueil-actions' }, creer, rejoindre),
    );
  }

  function etapeCode() {
    const champ = el('input', { class: 'champ code', type: 'text', maxlength: 80, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', placeholder: 'CODE', 'aria-label': 'Code du duo' });
    // on accepte aussi tout le message de partage collé : le code en est extrait
  champ.addEventListener('input', () => { champ.value = champ.value.length > 8 ? extraireCode(champ.value) : champ.value.toUpperCase(); });
    const bouton = el('button', { type: 'submit', class: 'bouton' }, 'Rejoindre');
    const form = el('form', { class: 'accueil-form' }, champ, bouton, el('button', { type: 'button', class: 'bouton discret', onclick: etapeDuo }, 'Retour'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      occupe(bouton, async () => { const d = await depot.rejoindreDuo(extraireCode(champ.value)); if (d.membres.length >= 2) fin(); else attendre(d); })();
    });
    montrer(el('h1', { class: 'accueil-titre' }, 'Saisis le code de ton duo.'), form);
    champ.focus();
  }

  function attendre(duo) {
    const partager = el('button', { type: 'button', class: 'bouton' }, 'Partager le code');
    partager.addEventListener('click', async () => {
      const texte = `Rejoins-moi sur Repère avec le code ${duo.code}`;
      try {
        if (navigator.share) await navigator.share({ text: texte });
        else { await navigator.clipboard.writeText(duo.code); annoncer('Code copié.'); }
      } catch { /* partage annulé */ }
    });
    montrer(
      el('h1', { class: 'accueil-titre' }, 'Ton code de duo'),
      el('div', { class: 'accueil-code', 'aria-label': `Code ${duo.code.split('').join(' ')}` }, ...duo.code.split('').map((c) => el('span', {}, c))),
      el('p', { class: 'accueil-texte' }, 'Envoie-le à ton duo. Dès qu’il l’aura saisi, la carte s’ouvre.'),
      el('div', { class: 'accueil-attente' }, el('i'), 'En attente de ton duo'),
      el('div', { class: 'accueil-actions' }, partager,
        // les deux ont créé un duo, ou erreur de bouton : on referme ce duo encore vide pour saisir le code de l'autre
        el('button', { type: 'button', class: 'bouton discret', onclick: (e) => occupe(e.currentTarget, async () => {
          await depot.quitterDuo();
          arreterEcoute?.(); arreterEcoute = null;
          etapeCode();
        })() }, 'J’ai plutôt un code')),
    );
    const verifier = async () => { const d = await depot.monDuo().catch(() => null); if (d && d.membres.length >= 2) fin(); };
    arreterEcoute = depot.ecouter(verifier);
    verifier();
  }

  if (!moi) etapePseudo();
  else depot.monDuo().then((d) => (d ? attendre(d) : etapeDuo()), () => etapeDuo());
}
