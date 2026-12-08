// Créer ou modifier une mission : lieu (appui long, recherche, ou sans lieu), puis titre, catégorie,
// difficulté, récompense, date limite, rayon et photo.
import { el, ouvrirVolet, annoncer } from '../base.js';
import { validerSaisie, CATEGORIES, DIFFICULTES, POINTS, TITRE_MAX, RAYON } from '../missions.js';
import { rechercher, nommerLieu } from '../recherche.js';
import { miniCarte, positionMemorisee, PICTOS } from '../carte.js';
import { messageAction, nomDe } from './fiche.js';

const pad = (n) => String(n).padStart(2, '0');
/** ISO → valeur d'un <input type="datetime-local"> (heure locale) */
const versLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function ouvrirCreation({ appli, rafraichir, lieu = null, mission = null, surPosee }) {
  const s = mission
    ? { titre: mission.titre, details: mission.details || '', categorie: mission.categorie, difficulte: mission.difficulte, recompense: mission.recompense || '', dateLimite: mission.dateLimite ? versLocal(mission.dateLimite) : '', lieu: mission.lieu ? { ...mission.lieu } : null, photoDemandee: mission.photoDemandee }
    : { titre: '', details: '', categorie: 'autre', difficulte: 'moyenne', recompense: '', dateLimite: '', lieu: lieu ? { ...lieu, libelle: '', adresse: '', rayon: RAYON.defaut } : null, photoDemandee: false };
  let sansLieu = Boolean(mission && !mission.lieu);
  let mini = null;

  const contenu = el('form', { class: 'creation', novalidate: true });
  const volet = ouvrirVolet(contenu, { plein: true, surFermeture: () => mini?.detruire() });
  const pour = nomDe(appli, appli.duo?.membres.find((m) => m.id !== appli.moi.id)?.id);
  const erreurs = {};
  const erreur = (champ) => (erreurs[champ] = el('div', { class: 'erreur', role: 'alert' }));

  // --- le lieu ---
  const blocLieu = el('section', { class: 'creation-lieu' });
  function dessinerLieu() {
    mini?.detruire(); mini = null;
    if (s.lieu && !sansLieu) {
      const carteEl = el('div', { class: 'mini-carte' });
      const libelle = el('input', { class: 'champ', type: 'text', value: s.lieu.libelle, placeholder: 'Nom du lieu (ex. Boulangerie du coin)', maxlength: 80, oninput: (e) => { s.lieu.libelle = e.target.value; } });
      const adresse = el('input', { class: 'champ', type: 'text', value: s.lieu.adresse || '', placeholder: 'Adresse (facultatif)', 'aria-label': 'Adresse', maxlength: 200, autocomplete: 'street-address', oninput: (e) => { s.lieu.adresse = e.target.value; } });
      const valeurRayon = el('b', {}, `${s.lieu.rayon} m`);
      const rayon = el('input', { type: 'range', min: RAYON.min, max: RAYON.max, step: 10, value: s.lieu.rayon, 'aria-label': 'Rayon de validation' });
      rayon.addEventListener('input', () => { s.lieu.rayon = Number(rayon.value); valeurRayon.textContent = `${s.lieu.rayon} m`; mini?.maj(s.lieu); });
      blocLieu.replaceChildren(
        carteEl, libelle, adresse,
        el('label', { class: 'creation-rayon' }, el('span', {}, 'Valide à moins de ', valeurRayon), rayon),
        el('button', { type: 'button', class: 'lien', onclick: () => { s.lieu = null; dessinerLieu(); } }, 'Changer de lieu'),
        erreur('lieu'),
      );
      requestAnimationFrame(() => { mini = miniCarte(carteEl, s.lieu); });
      // appui long sur la carte : on propose le nom et l'adresse du point, sans écraser ce qui est déjà saisi
      if (!s.lieu.libelle || !s.lieu.adresse) {
        const vise = s.lieu;
        nommerLieu(vise).then((trouve) => {
          if (!trouve || s.lieu !== vise) return;
          if (!vise.libelle && trouve.nom) { vise.libelle = trouve.nom; libelle.value = trouve.nom; }
          if (!vise.adresse && trouve.adresse) { vise.adresse = trouve.adresse; adresse.value = trouve.adresse; }
        });
      }
      return;
    }
    const recherche = el('input', { class: 'champ', type: 'search', placeholder: 'Adresse ou commerce', 'aria-label': 'Rechercher un lieu', enterkeyhint: 'search', disabled: sansLieu });
    const resultats = el('div', { class: 'resultats' });
    let minuteur, numero = 0;
    recherche.addEventListener('input', () => {
      clearTimeout(minuteur);
      minuteur = setTimeout(async () => {
        const n = ++numero;
        try {
          const liste = await rechercher(recherche.value, positionMemorisee());
          if (n !== numero) return;
          resultats.replaceChildren(...(liste.length
            ? liste.map((r) => el('button', { type: 'button', class: 'resultat', onclick: () => { s.lieu = { lat: r.lat, lng: r.lng, libelle: r.nom, adresse: r.adresse, rayon: RAYON.defaut }; dessinerLieu(); } }, r.libelle))
            : recherche.value.trim().length >= 3 ? [el('p', { class: 'aide' }, 'Aucun résultat. Tu peux aussi faire un appui long sur la carte.')] : []));
        } catch {
          if (n === numero) resultats.replaceChildren(el('p', { class: 'aide' }, 'Recherche indisponible. Tu peux aussi faire un appui long sur la carte.'));
        }
      }, 350);
    });
    const caseSansLieu = el('input', { type: 'checkbox', checked: sansLieu });
    caseSansLieu.addEventListener('change', () => { sansLieu = caseSansLieu.checked; recherche.disabled = sansLieu; resultats.hidden = sansLieu; majPhoto(); });
    blocLieu.replaceChildren(
      recherche, resultats,
      el('label', { class: 'case' }, caseSansLieu, el('span', {}, 'Mission sans lieu ', el('small', {}, '(validée par une photo)'))),
      erreur('lieu'),
    );
  }

  // --- les champs ---
  const titre = el('input', { class: 'champ', type: 'text', maxlength: TITRE_MAX, value: s.titre, placeholder: 'Ex. Passer prendre le pain', 'aria-label': 'Titre de la mission' });
  const compteur = el('span', { class: 'compteur' }, `${s.titre.length}/${TITRE_MAX}`);
  titre.addEventListener('input', () => { s.titre = titre.value; compteur.textContent = `${titre.value.length}/${TITRE_MAX}`; });

  const pastilles = el('div', { class: 'pastilles', role: 'radiogroup', 'aria-label': 'Catégorie' }, ...CATEGORIES.map((c) => el('button', {
    type: 'button', role: 'radio', 'aria-checked': String(c.id === s.categorie), 'data-id': c.id,
    onclick: (e) => { s.categorie = c.id; for (const b of pastilles.children) b.setAttribute('aria-checked', String(b === e.currentTarget)); },
  }, el('span', { html: `<svg viewBox="0 0 24 24">${PICTOS[c.id]}</svg>` }), c.libelle)));

  const difficultes = el('div', { class: 'segments', role: 'radiogroup', 'aria-label': 'Difficulté' }, ...DIFFICULTES.map((d) => el('button', {
    type: 'button', role: 'radio', 'aria-checked': String(d.id === s.difficulte),
    onclick: (e) => { s.difficulte = d.id; for (const b of difficultes.children) b.setAttribute('aria-checked', String(b === e.currentTarget)); },
  }, d.libelle, el('small', {}, `${POINTS[d.id]} pts`))));

  const recompense = el('input', { class: 'champ', type: 'text', maxlength: 80, value: s.recompense, placeholder: 'Ce que tu offres, facultatif', oninput: (e) => { s.recompense = e.target.value; } });
  const date = el('input', { class: 'champ', type: 'datetime-local', value: s.dateLimite, min: versLocal(new Date().toISOString()), oninput: (e) => { s.dateLimite = e.target.value; } });
  const effacerDate = el('button', { type: 'button', class: 'lien', onclick: () => { s.dateLimite = ''; date.value = ''; } }, 'Sans date limite');
  const details = el('textarea', { class: 'champ', rows: 2, maxlength: 400, placeholder: 'Précisions, facultatif', oninput: (e) => { s.details = e.target.value; } }, s.details);
  const casePhoto = el('input', { type: 'checkbox', checked: s.photoDemandee });
  casePhoto.addEventListener('change', () => { s.photoDemandee = casePhoto.checked; });
  const lignePhoto = el('label', { class: 'case' }, casePhoto, el('span', {}, 'Demander aussi une photo'));
  function majPhoto() {
    casePhoto.checked = sansLieu || s.photoDemandee;
    casePhoto.disabled = sansLieu;
  }

  const envoyer = el('button', { type: 'submit', class: 'bouton' }, mission ? 'Enregistrer' : 'Poser la mission');
  contenu.append(
    el('h2', { class: 'creation-titre' }, mission ? 'Modifier la mission' : `Nouvelle mission pour ${pour}`),
    blocLieu,
    el('label', { class: 'etiquette' }, el('span', {}, 'Mission'), compteur), titre, erreur('titre'),
    el('div', { class: 'etiquette' }, 'Catégorie'), pastilles, erreur('categorie'),
    el('div', { class: 'etiquette' }, 'Difficulté'), difficultes, erreur('difficulte'),
    el('div', { class: 'etiquette' }, 'Récompense'), recompense,
    el('div', { class: 'etiquette' }, 'Date limite'), date, effacerDate, erreur('dateLimite'),
    el('div', { class: 'etiquette' }, 'Détails'), details,
    lignePhoto,
    el('div', { class: 'creation-envoi' }, envoyer),
  );
  dessinerLieu();
  majPhoto();

  contenu.addEventListener('submit', async (e) => {
    e.preventDefault();
    const saisie = { ...s, lieu: sansLieu ? null : s.lieu, photoDemandee: sansLieu ? true : casePhoto.checked };
    for (const x of Object.values(erreurs)) x.textContent = '';
    if (!sansLieu && !s.lieu) { erreurs.lieu.textContent = 'Choisis un lieu, ou coche « Mission sans lieu ».'; return; }
    const v = validerSaisie(saisie);
    if (!v.ok) {
      for (const [k, t] of Object.entries(v.erreurs)) if (erreurs[k]) erreurs[k].textContent = t;
      contenu.querySelector('.erreur:not(:empty)')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    envoyer.disabled = true;
    try {
      const m = mission ? await appli.depot.modifierMission(mission.id, saisie) : await appli.depot.creerMission(saisie);
      volet.fermer();
      annoncer(mission ? 'Mission modifiée.' : `Mission posée pour ${pour}.`);
      await rafraichir();
      surPosee?.(m);
    } catch (err) {
      if (err.code === 'saisie_invalide' && err.erreurs) for (const [k, t] of Object.entries(err.erreurs)) if (erreurs[k]) erreurs[k].textContent = t;
      annoncer(messageAction(err));
    } finally {
      envoyer.disabled = false;
    }
  });
  if (!mission && s.lieu) setTimeout(() => titre.focus(), 300);
  return volet;
}
