// Le moment fort : « Mission réussie », les points qui montent, la récompense révélée.

let audio = null;
/** Petit son de réussite synthétisé (aucun fichier). Joué juste après un geste de l'utilisateur : autorisé sur iOS. */
function jouerSon() {
  try {
    audio ??= new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    const t = audio.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.16, t + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.5);
      o.connect(g).connect(audio.destination);
      o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.55);
    });
  } catch { /* pas de son : tant pis */ }
}

/** → Promise résolue quand le voile se ferme (toucher, ou au bout de quelques secondes). */
export function jouerReussite({ titre, points, recompense, niveauAvant, niveauApres }) {
  return new Promise((resoudre) => {
    const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const v = document.createElement('div');
    v.className = 'reussite';
    v.setAttribute('role', 'alert');
    const monte = niveauApres && niveauAvant && niveauApres.niveau > niveauAvant.niveau;
    v.innerHTML = `
      <div class="reussite-rayons" aria-hidden="true"></div>
      <div class="reussite-contenu">
        <div class="reussite-etiquette">Mission réussie</div>
        <div class="reussite-titre"></div>
        <div class="reussite-points">+<b>0</b> pts</div>
        ${recompense ? '<div class="reussite-recompense"><span>Récompense</span><b></b></div>' : ''}
        ${monte ? `<div class="reussite-niveau">Niveau ${niveauApres.niveau} atteint · ${niveauApres.titre}</div>` : ''}
        <div class="reussite-toucher">Touche pour continuer</div>
      </div>`;
    v.querySelector('.reussite-titre').textContent = titre || '';
    if (recompense) v.querySelector('.reussite-recompense b').textContent = recompense;
    document.body.append(v);
    requestAnimationFrame(() => v.classList.add('visible'));
    jouerSon();
    navigator.vibrate?.([30, 40, 60]);

    const compteur = v.querySelector('.reussite-points b');
    const duree = calme ? 0 : 900, debut = performance.now();
    const pas = (t) => {
      const k = duree ? Math.min(1, (t - debut) / duree) : 1;
      compteur.textContent = Math.round(points * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);

    let fini = false;
    const fermer = () => {
      if (fini) return;
      fini = true;
      v.classList.remove('visible');
      setTimeout(() => { v.remove(); resoudre(); }, 300);
    };
    setTimeout(() => v.addEventListener('click', fermer), 250);
    setTimeout(fermer, recompense || monte ? 5000 : 3200);
  });
}
