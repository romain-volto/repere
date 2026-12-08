// Outils de l'interface : sélecteurs, création d'éléments, volet bas, messages éphémères, dates.

export const $ = (sel, racine = document) => racine.querySelector(sel);

/** el('button', { class: 'x', onclick: f }, 'Texte', autreElement) → HTMLElement */
export function el(balise, attrs = {}, ...enfants) {
  const n = document.createElement(balise);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else if (v === true) n.setAttribute(k, '');
    else n.setAttribute(k, v);
  }
  for (const e of enfants.flat()) if (e !== null && e !== undefined && e !== false) n.append(e instanceof Node ? e : String(e));
  return n;
}

/** Ouvre un volet qui monte du bas de l'écran. { plein: true } pour un volet presque plein écran. */
export function ouvrirVolet(contenu, { surFermeture, plein = false } = {}) {
  const voile = el('div', { class: 'voile' });
  const volet = el('section', { class: `volet${plein ? ' plein' : ''}`, role: 'dialog', 'aria-modal': 'true' },
    el('div', { class: 'poignee', 'aria-hidden': 'true' }), contenu);
  let ferme = false;
  const fermer = () => {
    if (ferme) return;
    ferme = true;
    voile.classList.remove('ouvert'); volet.classList.remove('ouvert');
    setTimeout(() => { voile.remove(); volet.remove(); }, 260);
    surFermeture?.();
  };
  voile.addEventListener('click', fermer);
  // glisser vers le bas sur la poignée pour fermer
  let depart = null;
  volet.querySelector('.poignee').addEventListener('touchstart', (e) => { depart = e.touches[0].clientY; }, { passive: true });
  volet.querySelector('.poignee').addEventListener('touchend', (e) => { if (depart !== null && e.changedTouches[0].clientY - depart > 60) fermer(); depart = null; });
  document.body.append(voile, volet);
  requestAnimationFrame(() => { voile.classList.add('ouvert'); volet.classList.add('ouvert'); });
  return { fermer, element: volet };
}

/** Demande une confirmation dans un volet. → Promise<boolean> */
export function confirmer(texte, { oui = 'Confirmer', non = 'Retour', danger = false } = {}) {
  return new Promise((resoudre) => {
    let reponse = false;
    const v = ouvrirVolet(el('div', { class: 'confirmation' },
      el('p', {}, texte),
      el('button', { type: 'button', class: danger ? 'bouton danger' : 'bouton', onclick: () => { reponse = true; v.fermer(); } }, oui),
      el('button', { type: 'button', class: 'bouton discret', onclick: () => v.fermer() }, non)),
    { surFermeture: () => resoudre(reponse) });
  });
}

let minuteurAnnonce;
/** Message éphémère en haut de l'écran. */
export function annoncer(texte) {
  let a = $('#annonce');
  if (!a) { a = el('div', { id: 'annonce', class: 'annonce', role: 'status', 'aria-live': 'polite' }); document.body.append(a); }
  a.textContent = texte;
  a.classList.add('visible');
  clearTimeout(minuteurAnnonce);
  minuteurAnnonce = setTimeout(() => a.classList.remove('visible'), 3800);
}

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « mar. 9 déc., 18h12 » */
export function formaterDate(iso) {
  const d = new Date(iso);
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}, ${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
}

/** lecture / écriture tolérantes du stockage local (navigation privée, stockage plein…) */
export function lireLocal(cle, defaut = null) {
  try { const v = localStorage.getItem(cle); return v === null ? defaut : JSON.parse(v); } catch { return defaut; }
}
export function ecrireLocal(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch { /* stockage indisponible : tant pis */ }
}
