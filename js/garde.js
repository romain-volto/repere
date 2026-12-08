// Filet de sécurité : script classique, chargé avant tout le reste (il fonctionne même si un module est cassé).
// Si l'appli n'a pas démarré au bout de 12 secondes, un écran propose de la réparer : il vide le cache
// de l'appli (ses fichiers), jamais le compte ni les missions. Sans réseau, il ne vide rien (l'appli ne
// pourrait plus se recharger) et propose seulement de réessayer. L'écran disparaît si l'appli finit par démarrer.
(function () {
  setTimeout(function () {
    if (window.repereDemarre) return;
    var horsLigne = navigator.onLine === false;
    var d = document.createElement('div');
    d.className = 'secours';
    d.innerHTML = horsLigne
      ? '<b>Pas de réseau</b><p>Repère s’ouvrira dès que tu seras connecté.</p><button type="button">Réessayer</button>'
      : '<b>Repère n’a pas pu démarrer</b><p>Une ancienne version est peut-être restée en mémoire. Réparer la recharge proprement, sans toucher à ton compte ni à tes missions.</p>'
        + '<button type="button">Réparer et relancer</button>';
    document.body.appendChild(d);
    var suivi = setInterval(function () { if (window.repereDemarre) { clearInterval(suivi); d.remove(); } }, 500);
    d.querySelector('button').onclick = function () {
      var fin = function () { location.reload(); };
      if (horsLigne || navigator.onLine === false) { fin(); return; }
      try {
        var etapes = [];
        if (navigator.serviceWorker) etapes.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }));
        if (window.caches) etapes.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }));
        Promise.all(etapes).then(fin, fin);
      } catch (e) { fin(); }
    };
  }, 12000);
})();
