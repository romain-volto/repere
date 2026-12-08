// Les actions de la fiche autour des photos : envoyer une preuve, ajouter une photo souvenir,
// et, côté donneur, valider ou refuser la preuve reçue.
import { el, annoncer } from '../base.js';
import { choisirPhoto, compresser } from '../photo.js';
import { messageAction, nomDe } from './fiche.js';

async function prendreEtEnvoyer(m, bouton, { appli, fermerEtRafraichir }, message) {
  const fichier = await choisirPhoto();
  if (!fichier) return;
  bouton.disabled = true;
  const texte = bouton.textContent;
  bouton.textContent = 'Envoi…';
  try {
    const image = await compresser(fichier);
    await appli.depot.envoyerPhoto(m.id, image);
    annoncer(message);
    await fermerEtRafraichir();
  } catch (e) {
    annoncer(e.code ? messageAction(e) : 'Cette photo n’a pas pu être lue. Essaie avec une autre.');
  } finally {
    bouton.disabled = false;
    bouton.textContent = texte;
  }
}

export function brancherPreuves(branchements) {
  branchements.photoJoueur = (m, ctx) => {
    const b = el('button', { type: 'button', class: 'bouton' }, 'Envoyer la preuve en photo');
    b.addEventListener('click', () => prendreEtEnvoyer(m, b, ctx, `Photo envoyée. ${nomDe(ctx.appli, m.donneurId)} va la valider.`));
    ctx.actions.prepend(b);
  };

  branchements.souvenir = (m, ctx) => {
    const b = el('button', { type: 'button', class: 'bouton turquoise' }, 'Ajouter la photo souvenir');
    b.addEventListener('click', () => prendreEtEnvoyer(m, b, ctx, 'Photo ajoutée.'));
    ctx.actions.prepend(b);
  };

  branchements.preuveDonneur = (m, { appli, actions, fermerEtRafraichir }) => {
    const img = el('img', { class: 'fiche-photo', alt: 'Preuve envoyée' });
    appli.depot.urlPhoto(m.photoChemin).then((u) => { img.src = u; });
    const joueur = nomDe(appli, m.joueurId);
    const juger = async (bouton, accepte, mot) => {
      bouton.disabled = true;
      try {
        await appli.depot.jugerPreuve(m.id, accepte, mot);
        annoncer(accepte ? `Mission validée : +${m.points} pts pour ${joueur}.` : `Photo refusée. ${joueur} pourra en renvoyer une.`);
        await fermerEtRafraichir();
      } catch (e) { annoncer(messageAction(e)); } finally { bouton.disabled = false; }
    };
    const valider = el('button', { type: 'button', class: 'bouton turquoise' }, 'Valider');
    valider.addEventListener('click', () => juger(valider, true));
    const refuser = el('button', { type: 'button', class: 'bouton danger' }, 'Refuser');
    refuser.addEventListener('click', () => {
      const mot = el('textarea', { class: 'champ', rows: 2, maxlength: 200, placeholder: 'Un mot pour expliquer, facultatif' });
      const confirmerRefus = el('button', { type: 'button', class: 'bouton danger' }, 'Confirmer le refus');
      confirmerRefus.addEventListener('click', () => juger(confirmerRefus, false, mot.value));
      refuser.replaceWith(mot, confirmerRefus);
      mot.focus();
    });
    actions.before(img);
    actions.prepend(valider, refuser);
  };
}
