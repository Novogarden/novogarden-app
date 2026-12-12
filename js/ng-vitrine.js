/* =====================================================================
   Novogarden — vitrine de l'accueil (12/12/2026)
   ---------------------------------------------------------------------
   - Tonte en deux cases : Particuliers / Professionnels & collectivites
   - Case « Ils nous font confiance » (logos par departement, seulement
     les partenaires dont l'accord ecrit est recu : data/partenaires.json)
   - Case « Avis clients » (extraits Google sans date : data/avis.json)
   - Case « Rejoindre le reseau »
   - Ordre des cases, pied de page (mentions, CGV, confidentialite)
   - Ecran d'accueil « Ou etes-vous situe ? » au premier lancement
   - Selecteur de taille du texte (A / A+)
   La grille de base est dessinee par index.html et filtree par
   js/ng-zone.js ; ce module repasse derriere a chaque redessin.
   ===================================================================== */
(function (global) {
  'use strict';

  var CLE_TAILLE = 'ng_taille';
  var CLE_TARD = 'ng_accueil_tard';
  var CLE_ZONE = 'ng_zone';
  var PORTAIL = 'https://novogarden.github.io/communes.html';
  var SUR_PLACE = ['tonte', 'tonte-pro', 'topographie', 'drone'];

  var PART = null, AVIS = null, DEPTS = null;
  /* Videos de presentation par case : revoir a volonte (bouton ▶ en haut). */
  var VIDEOS = {
    'tonte-pro': { video: 'assets/tuto_communes.mp4', videoPoster: 'assets/tuto_communes_poster.jpg' },
    'reseau': { video: 'assets/apporteur.mp4', videoPoster: 'assets/apporteur_poster.jpg' }
  };

  function boutonsVideo(g) {
    [].slice.call(g.querySelectorAll('.ngv-tile[data-ngv]')).forEach(function (t) {
      var id = t.getAttribute('data-ngv');
      var vd = VIDEOS[id];
      if (!vd || t.querySelector('.ng-play')) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ng-play';
      b.setAttribute('aria-label', 'Voir la vidéo');
      b.innerHTML = '<svg viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0L10 6L0 12Z"/></svg>';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        if (global.ngVideoService) global.ngVideoService({ id: id, video: vd.video, videoPoster: vd.videoPoster }, true);
      }, true);
      t.classList.add('ng-a-video');
      t.appendChild(b);
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  function zoneMemo() {
    try {
      var b = JSON.parse(lsGet(CLE_ZONE) || 'null');
      return (b && b.dept && (Date.now() - b.t) < 30 * 86400000) ? b : null;
    } catch (e) { return null; }
  }
  function deptCourant() {
    var d = global.NGZone && global.NGZone.departement && global.NGZone.departement();
    if (d) return d;
    var m = zoneMemo();
    return m ? m.dept : null;
  }

  /* ---------------- taille du texte ---------------- */
  function appliquerTaille() {
    var g = lsGet(CLE_TAILLE) === 'grand';
    document.documentElement.classList.toggle('ng-grand', g);
    var bs = document.querySelectorAll('.ng-aa button');
    for (var i = 0; i < bs.length; i++) {
      bs[i].classList.toggle('on', (bs[i].getAttribute('data-t') === 'grand') === g);
      bs[i].setAttribute('aria-pressed', (bs[i].getAttribute('data-t') === 'grand') === g ? 'true' : 'false');
    }
  }
  function selecteurTaille(cls) {
    var d = document.createElement('div');
    d.className = 'ng-aa ' + (cls || '');
    d.setAttribute('role', 'group');
    d.setAttribute('aria-label', 'Taille du texte');
    d.innerHTML = (cls === 'ng-aa-acc' ? '<span>Taille du texte</span>' : '')
      + '<button type="button" data-t="normal" aria-label="Texte normal">A</button>'
      + '<button type="button" data-t="grand" class="big" aria-label="Texte agrandi">A+</button>';
    d.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-t]') : null;
      if (!b) return;
      lsSet(CLE_TAILLE, b.getAttribute('data-t'));
      appliquerTaille();
    });
    return d;
  }
  /* Le logo du bandeau ramene a l'accueil, comme sur tout site. */
  function logoAccueil() {
    var l = document.querySelector('.topbar .logo-row');
    if (!l || l.getAttribute('data-ng-accueil')) return;
    l.setAttribute('data-ng-accueil', '1');
    l.setAttribute('role', 'link');
    l.setAttribute('tabindex', '0');
    l.setAttribute('aria-label', 'Retour à l’accueil');
    l.style.cursor = 'pointer';
    var go = function () {
      var h = document.getElementById('nav-home');
      if (h) h.click();
      var v = document.getElementById('volets');
      if (v) v.scrollTop = 0;
      global.scrollTo(0, 0);
    };
    l.addEventListener('click', go);
    l.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
  }

  function poserSelecteurBandeau() {
    var r = document.querySelector('.topbar-right');
    if (!r || r.querySelector('.ng-aa')) return;
    r.insertBefore(selecteurTaille('ng-aa-barre'), r.firstChild);
    appliquerTaille();
  }

  /* ---------------- cases ---------------- */
  var ETOILE = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';


  /* Images-cles calculees pour n elements : chacun occupe exactement 1/n du
     cycle, sans trou entre deux (sinon la case parait vide par moments). */
  var KF = {};
  function cles(n) {
    if (KF[n] || n < 2) return;
    KF[n] = true;
    var p = 100 / n, f = Math.min(2, p / 6);
    var css = '@keyframes ngfl' + n + '{0%{opacity:0;transform:rotateY(-90deg)}' + f + '%{opacity:1;transform:rotateY(0)}' + (p - f) + '%{opacity:1;transform:rotateY(0)}' + p + '%{opacity:0;transform:rotateY(90deg)}100%{opacity:0;transform:rotateY(90deg)}}'
      + '@keyframes ngca' + n + '{0%{opacity:0}' + f + '%{opacity:1}' + (p - f) + '%{opacity:1}' + p + '%{opacity:0}100%{opacity:0}}'
      + '@keyframes ngdo' + n + '{0%{background:#7DB532;width:14px}' + (p - 0.01) + '%{background:#7DB532;width:14px}' + p + '%{background:#d6d3ca;width:5px}100%{background:#d6d3ca;width:5px}}';
    var s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  }
  function anim(nom, n, i, pas) {
    return ' style="animation:' + nom + n + ' ' + (n * pas) + 's infinite;animation-delay:' + (i * pas) + 's"';
  }

  function casePro() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'ngv-tile ng-wide ng-pro';
    b.setAttribute('data-ngv', 'tonte-pro');
    b.innerHTML = '<div class="tag">Dès 29,90 €</div>'
      + '<svg class="ico" viewBox="0 0 24 24"><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6"/></svg>'
      + '<div><div class="lab">Tonte robotisée</div>'
      + '<div class="sub2"><b>Professionnels &amp; collectivités</b> · stades, zones d’activité, espaces verts</div>'
      + '<span class="ng-pill ng-pc">Portail collectivités →</span>'
      + '<span class="ng-pill ng-tel">▶ Voir le tuto</span></div>';
    /* Le portail collectivites calcule les tarifs sur la carte des parcelles :
       il faut un grand ecran. Sur telephone, la case montre le tuto video et
       invite a ouvrir le portail sur ordinateur ou tablette. */
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      if (global.matchMedia && global.matchMedia('(max-width: 767px)').matches) { tutoPortail(); return; }
      global.open(PORTAIL, '_blank', 'noopener');
    }, true);
    return b;
  }

  /* Sur telephone : le tuto se joue dans le meme lecteur plein ecran, avec le
     son, que les autres videos de l'appli ; l'invitation a passer sur
     ordinateur s'affiche a la fin. */
  function tutoPortail() {
    var vd = VIDEOS['tonte-pro'];
    if (global.ngVideoService && vd) {
      global.ngVideoService({ id: 'tonte-pro', video: vd.video, videoPoster: vd.videoPoster }, true);
      var n = 0;
      var t = setInterval(function () {
        n++;
        if (!document.getElementById('ngIntro') || n > 1500) { clearInterval(t); invitationPortail(); }
      }, 200);
      return;
    }
    invitationPortail();
  }

  function invitationPortail() {
    if (document.querySelector('.ng-tuto')) return;
    var ov = document.createElement('div');
    ov.className = 'ng-tuto';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', 'Portail collectivités');
    ov.innerHTML = '<div class="box">'
      + '<button type="button" class="x" aria-label="Fermer">×</button>'
      + '<div class="t">Portail collectivités</div>'
      + '<button type="button" class="revoir">▶ Revoir le tuto</button>'
      + '<p><b>Ouvrez le portail sur ordinateur ou tablette.</b> Vous y dessinez vos espaces verts sur la carte et obtenez le prix de chaque parcelle : sur téléphone, l’écran est trop petit pour un chiffrage fiable.</p>'
      + '<div class="adr">novogardenhub.com</div>'
      + '<button type="button" class="go">M’envoyer le lien</button>'
      + '<button type="button" class="ferme">Fermer</button></div>';
    document.body.appendChild(ov);
    var fermer = function () { ov.remove(); };
    ov.querySelector('.x').addEventListener('click', fermer);
    ov.querySelector('.revoir').addEventListener('click', function () { ov.remove(); tutoPortail(); });
    ov.querySelector('.ferme').addEventListener('click', fermer);
    ov.addEventListener('click', function (e) { if (e.target === ov) fermer(); });
    ov.querySelector('.go').addEventListener('click', function () {
      var titre = 'Novogarden — Portail collectivités';
      if (navigator.share) { navigator.share({ title: titre, text: 'À ouvrir sur ordinateur ou tablette :', url: PORTAIL }).catch(function () {}); }
      else { global.location.href = 'mailto:?subject=' + encodeURIComponent(titre) + '&body=' + encodeURIComponent('À ouvrir sur ordinateur ou tablette : ' + PORTAIL); }
    });
  }

  function partenairesIci() {
    var d = deptCourant();
    if (!d || !PART) return [];
    return PART.filter(function (p) { return p.accord && p.depts && p.depts.indexOf(d) >= 0; });
  }

  function caseConfiance() {
    var l = partenairesIci();
    if (!l.length) return null;
    var b = document.createElement('div');
    b.className = 'ngv-tile ng-light ng-conf';
    b.setAttribute('data-ngv', 'confiance');
    var n = l.length;
    cles(n);
    var faces = '', caps = '', dots = '';
    l.forEach(function (p, i) {
      var logo;
      if (p.logo && p.fond) logo = '<div class="blk" style="background:' + esc(p.fond) + '"><img src="' + esc(p.logo) + '" alt="' + esc(p.nom) + '"></div>';
      else if (p.logo && p.texte) logo = '<div class="wm"><b>' + esc(p.texte) + '</b><img src="' + esc(p.logo) + '" alt="' + esc(p.nom) + '"></div>';
      else if (p.logo) logo = '<img src="' + esc(p.logo) + '" alt="' + esc(p.nom) + '">';
      else logo = '<div class="wm"><b>' + esc(p.nom) + '</b></div>';
      faces += '<div class="ng-face"' + (n > 1 ? anim('ngfl', n, i, 3) : ' style="animation:none;opacity:1;transform:none"') + '>' + logo + '</div>';
      caps += '<span' + (n > 1 ? anim('ngca', n, i, 3) : ' style="animation:none;opacity:1"') + '>' + esc(p.role) + ' · ' + esc(p.nom) + '</span>';
      dots += '<i' + (n > 1 ? anim('ngdo', n, i, 3) : '') + '></i>';
    });
    b.innerHTML = '<div class="hd"><span class="t">Ils nous font confiance</span></div>'
      + '<div class="ng-stage">' + faces + '</div>'
      + '<div class="ng-cap"><div class="ng-caps">' + caps + '</div>' + (n > 1 ? '<div class="ng-dots">' + dots + '</div>' : '') + '</div>';
    return b;
  }

  function caseAvis() {
    if (!AVIS || !AVIS.avis || !AVIS.avis.length) return null;
    var a = AVIS.avis, n = a.length;
    cles(n);
    var b = document.createElement('div');
    b.className = 'ngv-tile ng-light ng-avis';
    b.setAttribute('data-ngv', 'avis');
    b.innerHTML = '<div class="hd2">Avis clients</div><div class="g" aria-hidden="true">G</div>'
      + '<div class="note"><b>' + esc(AVIS.note) + '</b><span class="stars" aria-label="' + esc(AVIS.note) + ' sur 5">' + ETOILE + ETOILE + ETOILE + ETOILE + ETOILE + '</span><span class="nb">' + esc(AVIS.nombre) + ' avis Google</span></div>'
      + '<div class="qs">' + a.map(function (q, i) {
          return '<div class="q"' + (n > 1 ? anim('ngca', n, i, 4) : ' style="animation:none;opacity:1"') + '>« ' + esc(q.texte) + ' »<i>' + esc(q.auteur) + '</i></div>';
        }).join('') + '</div>'
      + '<a class="cta2" href="' + esc(AVIS.ecrire) + '" target="_blank" rel="noopener">Laisser un avis</a>';
    return b;
  }

  function caseReseau() {
    var b = document.createElement('a');
    b.className = 'ngv-tile ng-wide ng-res';
    b.setAttribute('data-ngv', 'reseau');
    b.href = 'partenaire.html';
    b.innerHTML = '<svg class="net" viewBox="0 0 200 200" fill="none" stroke="#7DB532" stroke-width="1.4" aria-hidden="true"><circle cx="150" cy="40" r="7" fill="#7DB532"/><circle cx="90" cy="80" r="5" fill="#7DB532"/><circle cx="170" cy="120" r="6" fill="#7DB532"/><circle cx="110" cy="160" r="5" fill="#7DB532"/><circle cx="60" cy="140" r="4" fill="#7DB532"/><circle cx="185" cy="185" r="4" fill="#7DB532"/><path d="M150 40L90 80L170 120L110 160L60 140L90 80M150 40L170 120L185 185L110 160"/></svg>'
      + '<div class="tag">Nouveau</div><svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M12 7.5v4M12 11.5l-5.5 4.5M12 11.5l5.5 4.5"/></svg>'
      + '<div><div class="lab">Devenez apporteur d’affaires</div><div class="sub2">15 % sur chaque client que vous nous recommandez</div><span class="ng-cta">Découvrir le programme</span></div>';
    return b;
  }

  function piedDePage(volets) {
    if (volets.querySelector('.ng-foot')) return;
    var f = document.createElement('div');
    f.className = 'ng-foot';
    f.innerHTML = '<a href="mentions-legales.html">Mentions légales</a><a href="cgv.html">CGV</a><a href="confidentialite.html">Confidentialité</a><a href="mailto:contact@novogardenhub.com">Contact</a><div class="c">© ' + new Date().getFullYear() + ' Novogarden</div>';
    volets.appendChild(f);
  }

  /* Etire la case contact pour qu'il ne reste pas de trou en fin de grille. */
  function combler(g, contact) {
    if (!contact) return;
    var cols = (getComputedStyle(g).gridTemplateColumns || '').split(' ').filter(Boolean).length || 2;
    /* Tablette en portrait (3 colonnes) : les deux tontes prennent toute la
       largeur et le reseau une seule case, sinon il reste des trous. */
    var impair = cols % 2 === 1;
    ['tonte', 'tonte-pro'].forEach(function (id) {
      var e = g.querySelector('[data-ngv="' + id + '"]');
      if (!e) return;
      if (impair) e.style.setProperty('grid-column', 'span ' + cols, 'important');
      else e.style.removeProperty('grid-column');
    });
    var r = g.querySelector('[data-ngv="reseau"]');
    if (r) { if (impair) r.style.setProperty('grid-column', 'span 1', 'important'); else r.style.removeProperty('grid-column'); }
    var cases = 0;
    [].slice.call(g.children).forEach(function (e) {
      if (e === contact || getComputedStyle(e).display === 'none') return;
      var gc = getComputedStyle(e).gridColumnEnd || '';
      var m = /span\s+(\d+)/.exec(gc) || /span\s+(\d+)/.exec(getComputedStyle(e).gridColumnStart || '');
      cases += m ? Math.min(cols, parseInt(m[1], 10)) : 1;
    });
    var reste = cols - (cases % cols);
    contact.style.setProperty('grid-column', 'span ' + reste, 'important');
  }

  var enCours = false;
  function arranger() {
    var v = document.getElementById('volets');
    var g = v && v.querySelector('.ngv-grid');
    if (!g || enCours) return;
    var tonte = g.querySelector('.ngv-tile[data-ngv="tonte"]');
    if (!tonte) return;
    enCours = true;
    try {
      /* Particuliers */
      if (!tonte.classList.contains('ng-part')) {
        tonte.classList.add('ng-part', 'ng-wide');
        var s2 = tonte.querySelector('.sub2');
        if (s2) s2.innerHTML = '<b>Particuliers</b> · de 100 à 7000 m², sans abonnement';
      }
      var T = function (id) { return g.querySelector('[data-ngv="' + id + '"]'); };
      var pro = T('tonte-pro') || casePro();
      /* Le pro suit la couverture de la tonte */
      pro.classList.toggle('ngv-hors-zone', tonte.classList.contains('ngv-hors-zone'));

      /* La case confiance ne se reconstruit que si le departement change :
         la recreer a chaque redessin relancerait l'animation en boucle. */
      var conf = T('confiance');
      var cle = (deptCourant() || '') + '|' + (PART ? PART.length : 0);
      if (conf && conf.getAttribute('data-cle') !== cle) { conf.remove(); conf = null; }
      if (!conf) { conf = caseConfiance(); if (conf) conf.setAttribute('data-cle', cle); }
      var avis = T('avis') || caseAvis();
      var res = T('reseau') || caseReseau();

      /* Ordre : la case contact ferme la grille et s'etire pour remplir
         la derniere rangee (4 colonnes sur PC, 2 sur telephone). */
      var contact = T('contact');
      var ordre = [tonte, pro, T('video'), conf, avis, T('topographie'), T('modelisation'), T('impression'), T('drone'), T('flux'), T('cours'), res, contact];
      var reste = [].slice.call(g.children).filter(function (e) { return ordre.indexOf(e) < 0; });
      var voulu = ordre.concat(reste).filter(Boolean);
      var actuel = [].slice.call(g.children);
      /* Deplacer un element relance ses animations et redeclenche
         l'observateur : on ne touche a rien si l'ordre est deja bon. */
      var pareil = voulu.length === actuel.length && voulu.every(function (e, i) { return actuel[i] === e; });
      if (!pareil) voulu.forEach(function (e) { g.appendChild(e); });
      combler(g, contact);
      boutonsVideo(g);
      piedDePage(v);
    } finally {
      setTimeout(function () { enCours = false; }, 0);
    }
  }

  function observer() {
    var v = document.getElementById('volets');
    if (!v || !global.MutationObserver) return;
    var t = null;
    new MutationObserver(function (rs) {
      if (enCours) return;
      /* On ne reagit qu'aux changements utiles : ajout/retrait de cases dans la
         grille ou changement de visibilite (classe ngv-hors-zone). */
      var utile = rs.some(function (r) {
        if (r.type === 'childList') return r.target.classList && (r.target.classList.contains('ngv-grid') || r.target.id === 'volets');
        return r.attributeName === 'class' && r.target.hasAttribute && r.target.hasAttribute('data-ngv')
          && ((r.oldValue || '').indexOf('ngv-hors-zone') >= 0) !== r.target.classList.contains('ngv-hors-zone');
      });
      if (!utile) return;
      clearTimeout(t);
      t = setTimeout(arranger, 30);
    }).observe(v, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    global.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(arranger, 120); });
  }

  /* ---------------- revelation de la grille ---------------- */
  function reveler() {
    document.documentElement.classList.remove('ng-pre');
  }
  function sansZone(on) {
    document.documentElement.classList.toggle('ng-sans-zone', !!on);
    setTimeout(arranger, 0);
  }

  /* ---------------- ecran d'accueil ---------------- */
  function listeDepts() {
    if (!DEPTS) return '';
    var k = Object.keys(DEPTS).sort(function (a, b) {
      var na = a.replace('2A', '20.1').replace('2B', '20.2'), nb = b.replace('2A', '20.1').replace('2B', '20.2');
      return parseFloat(na) - parseFloat(nb);
    });
    return k.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + ' · ' + esc(DEPTS[c].n || DEPTS[c]) + '</option>'; }).join('');
  }

  function deptDesCoordonnees(c) {
    var u = 'https://api-adresse.data.gouv.fr/reverse/?lat=' + c.latitude + '&lon=' + c.longitude + '&limit=1';
    return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var p = j && j.features && j.features[0] && j.features[0].properties;
      var cp = p && p.postcode ? String(p.postcode) : '';
      if (/^97[1-6]/.test(cp)) return cp.slice(0, 3);
      if (/^20/.test(cp)) return (parseInt(cp, 10) < 20200) ? '2A' : '2B';
      return /^\d{5}$/.test(cp) ? cp.slice(0, 2) : null;
    }).catch(function () { return null; });
  }

  function choisir(d, ov) {
    lsDel(CLE_TARD);
    sansZone(false);
    var z = global.NGZone;
    var fin = function () {
      reveler();
      if (ov) { ov.classList.add('sort'); setTimeout(function () { ov.remove(); }, 450); }
    };
    if (z && z.definir) {
      var p = z.definir(d);
      var garde = setTimeout(fin, 4000);
      if (p && p.then) p.then(function () { clearTimeout(garde); arranger(); fin(); }, function () { clearTimeout(garde); fin(); });
      else { clearTimeout(garde); arranger(); fin(); }
    } else {
      fin();
    }
  }

  function ecranAccueil() {
    var ov = document.createElement('div');
    ov.className = 'ng-acc';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', 'Où êtes-vous situé ?');
    ov.innerHTML = '<div class="box"><img src="assets/logo-novogarden.png" alt="Novogarden">'
      + '<h1>Où êtes-vous situé ?</h1>'
      + '<p>Notre service utilise la géolocalisation pour vous montrer les prestations disponibles près de chez vous.</p>'
      + '<button type="button" class="loc"><svg viewBox="0 0 24 24"><circle cx="12" cy="10" r="3"/><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/></svg><span>Me localiser</span></button>'
      + '<div class="err" hidden></div>'
      + '<div class="ou">ou</div>'
      + '<div class="disc">Vous préférez rester plus discret ? Indiquez simplement votre département.</div>'
      + '<div class="cp"><select aria-label="Votre département"><option value="">Mon département</option>' + listeDepts() + '</select><button type="button" class="ok">OK</button></div>'
      + '<button type="button" class="tard">Plus tard</button>'
      + '<div class="mini">Vous verrez alors uniquement nos services en ligne.</div></div>';
    ov.insertBefore(selecteurTaille('ng-aa-acc'), ov.firstChild);
    document.body.appendChild(ov);
    appliquerTaille();

    var err = ov.querySelector('.err');
    var dire = function (t) { err.textContent = t; err.hidden = !t; };
    var loc = ov.querySelector('.loc');
    loc.addEventListener('click', function () {
      dire('');
      if (!('geolocation' in navigator)) { dire('La localisation n’est pas disponible : choisissez votre département ci-dessous.'); return; }
      loc.disabled = true; loc.querySelector('span').textContent = 'Localisation…';
      navigator.geolocation.getCurrentPosition(function (p) {
        deptDesCoordonnees(p.coords).then(function (d) {
          if (d) { choisir(d, ov); }
          else { loc.disabled = false; loc.querySelector('span').textContent = 'Me localiser'; dire('Position introuvable : choisissez votre département ci-dessous.'); }
        });
      }, function () {
        loc.disabled = false; loc.querySelector('span').textContent = 'Me localiser';
        dire('Localisation refusée : choisissez votre département ci-dessous.');
      }, { timeout: 10000, maximumAge: 600000, enableHighAccuracy: false });
    });
    var sel = ov.querySelector('select');
    ov.querySelector('.ok').addEventListener('click', function () {
      if (!sel.value) { dire('Choisissez votre département dans la liste.'); sel.focus(); return; }
      choisir(sel.value, ov);
    });
    ov.querySelector('.tard').addEventListener('click', function () {
      lsSet(CLE_TARD, String(Date.now()));
      sansZone(true);
      reveler();
      ov.classList.add('sort');
      setTimeout(function () { ov.remove(); }, 450);
    });
  }

  /* Quand le departement est choisi plus tard via le bandeau, on retire le
     masque « services en ligne » et on recompose les cases locales. */
  function surveillerZone() {
    var dernier = deptCourant();
    setInterval(function () {
      var d = deptCourant();
      if (d !== dernier) {
        dernier = d;
        if (d) { sansZone(false); lsDel(CLE_TARD); }
        arranger();
      }
    }, 800);
  }

  function charger(u) {
    return fetch(u, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  function demarrer() {
    poserSelecteurBandeau();
    logoAccueil();
    appliquerTaille();
    var memo = zoneMemo();
    var tard = lsGet(CLE_TARD);
    if (!memo && tard) sansZone(true);

    Promise.all([charger('data/partenaires.json'), charger('data/avis.json'), charger('data/departements.json'), charger('data/services.json')]).then(function (r) {
      (r[3] && r[3].services || []).forEach(function (s) { if (s.video) VIDEOS[s.id] = { video: s.video, videoPoster: s.videoPoster || '' }; });
      PART = r[0] && r[0].partenaires ? r[0].partenaires : [];
      AVIS = r[1];
      DEPTS = r[2] && r[2].departements ? r[2].departements : null;
      arranger();
      observer();
      surveillerZone();
      if (!memo && !tard) {
        ecranAccueil();
      } else {
        /* Departement connu : on attend que la liste couverte soit appliquee. */
        var n = 0;
        var t = setInterval(function () {
          n++;
          var z = global.NGZone;
          var pret = !memo || (z && z.couverts && z.couverts());
          if (pret || n > 40) { clearInterval(t); arranger(); reveler(); }
        }, 100);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();

  global.NGVitrine = { arranger: arranger };
})(window);
