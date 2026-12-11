/* =====================================================================
   Novogarden — codes des bons cadeaux (kermesses, clubs, associations)
   ---------------------------------------------------------------------
   Remplace les coupons Wix. Les codes sont listés dans
   data/codes-cadeaux.json. Un code vaut 1 tonte jusqu'à 500 m² : sa
   valeur est le prix du Pack Solo 0–500 m² lu dans data/pricing.json
   (jamais écrite en dur), déduite du tarif du devis.

   Côté client : le code est vérifié (existe, période de validité) puis
   appliqué au récapitulatif ; il part dans le mail et dans la base avec
   le devis (champ code_cadeau).
   Côté admin (écran « Valider la commande ») : le code est rappelé, et
   l'appli signale s'il a déjà servi pour un autre devis (usage unique).

   API : window.NGCadeau
     verifier(code)  -> Promise<{ok, code, origine, valeur, message}>
     valeur()        -> valeur d'un bon en € (prix Solo 0–500 m²)
     dejaUtilise(code, idDemande) -> Promise<[références]> (admin)
   ===================================================================== */
(function (global) {
  'use strict';

  var liste = null, chargement = null;

  function charger() {
    if (liste) return Promise.resolve(liste);
    if (!chargement) {
      chargement = fetch('data/codes-cadeaux.json', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (d) { liste = (d && d.codes) || []; return liste; })
        .catch(function () { chargement = null; return null; });
    }
    return chargement;
  }

  function normaliser(c) { return String(c || '').toUpperCase().replace(/[\s\-]/g, ''); }

  function valeur() {
    var P = global.NGPricing;
    if (!P || !P.isReady()) return null;
    var t = P.getTranches('tonte');
    return (t && t[0] && t[0].solo != null) ? t[0].solo : null;
  }

  function aujourdhui() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dateFr(iso) {
    var p = String(iso || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso;
  }

  function verifier(saisie) {
    var code = normaliser(saisie);
    if (!code) return Promise.resolve({ ok: false, message: 'Saisissez le code inscrit sur votre bon.' });
    return charger().then(function (l) {
      if (!l) return { ok: false, code: code, message: 'Vérification impossible pour le moment. Indiquez le code dans la note : il sera appliqué à la validation.' };
      var e = null;
      l.forEach(function (x) { if (normaliser(x.code) === code) e = x; });
      if (!e) return { ok: false, code: code, message: 'Code inconnu. Vérifiez la saisie (ex. NOVO26RDC1).' };
      var j = aujourdhui();
      if (e.debut && j < e.debut) return { ok: false, code: code, message: 'Ce bon est valable à partir du ' + dateFr(e.debut) + '.' };
      if (e.fin && j > e.fin) return { ok: false, code: code, message: 'Ce bon a expiré le ' + dateFr(e.fin) + '.' };
      var v = valeur();
      if (v == null) return { ok: false, code: code, message: 'Tarifs non chargés, réessayez dans un instant.' };
      return { ok: true, code: code, origine: e.origine || '', valeur: v,
        message: '🎁 Bon cadeau accepté : 1 tonte jusqu\'à 500 m² offerte (−' + global.NGPricing.formatEUR(v) + ').' };
    });
  }

  /* Admin : autres devis ayant déjà utilisé ce code. */
  function dejaUtilise(code, idDemande) {
    var P = global.NGP, sb = P && P.client && P.client();
    if (!sb || !code) return Promise.resolve([]);
    return sb.from('demandes').select('id,donnees')
      .eq('donnees->>code_cadeau', normaliser(code))
      .then(function (r) {
        return (r.data || []).filter(function (d) { return d.id !== idDemande; })
          .map(function (d) { return (d.donnees && d.donnees.reference) || d.id; });
      }).catch(function () { return []; });
  }

  global.NGCadeau = { verifier: verifier, valeur: valeur, dejaUtilise: dejaUtilise, normaliser: normaliser, charger: charger };
})(window);
