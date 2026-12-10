/* GestionImmo PWA — réglages, synchronisation, PDF, démarrage. */
'use strict';

// ======================= RÉGLAGES =======================
const etatSync = { message: '', erreur: false, enCours: false };
ECRANS.reglages = () => {
  const b = bailleur(), id = OneDrive.identifiant;
  const idValide = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
  return `<div class="page">${enTete('Réglages')}
    ${section('Apparence')}${groupe(segments('theme', [['systeme', 'Système'], ['clair', 'Clair'], ['sombre', 'Sombre']], R.get('theme', 'systeme')) +
      '<p class="discret petit">« Système » suit le réglage clair ou sombre de l\'appareil.</p>')}
    ${section('Synchronisation OneDrive')}
    ${groupe((!OneDrive.connecte ? `
      <p>Partagez les données avec l'application Android et vos autres appareils grâce à un fichier stocké sur votre OneDrive.
      Saisissez l'identifiant de l'application déclarée dans Azure (le même que dans l'application Android), puis connectez-vous.</p>
      <div id="form-od">${champ('client', "Identifiant d'application (client ID)", id, { attrs: 'data-saisie="clientId" autocapitalize="off" spellcheck="false"', erreur: id && !idValide ? 'Format attendu : 1a2b3c4d-1234-5678-9abc-1234567890ab' : '' })}</div>
      <p class="discret petit">Dans Azure, ajoutez la plateforme « Application monopage (SPA) » avec l'adresse de redirection : <b>${esc(OneDrive.redirection)}</b></p>
      <button class="principal" data-action="connecterOneDrive" ${idValide ? '' : 'disabled'} id="bouton-connexion">Se connecter à OneDrive</button>`
    : `${ligne('Compte', OneDrive.compte || 'compte Microsoft')}${ligne('Fichier', 'OneDrive, dossier Applications, ' + OneDrive.FICHIER)}
      ${ligne('Dernière synchronisation', Synchro.derniere ? new Date(Synchro.derniere).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'jamais')}
      <button class="principal" data-action="synchroniser" ${etatSync.enCours ? 'disabled' : ''}>${ic('reglages')} ${etatSync.enCours ? 'Synchronisation…' : 'Synchroniser maintenant'}</button>
      <p class="discret petit">La synchronisation se fait aussi à l'ouverture et quand vous quittez l'application. Les photos et documents sont synchronisés avec les données.</p>
      <button class="lien" data-action="deconnecterOneDrive">Se déconnecter de OneDrive</button>`) +
      (etatSync.message ? `<p class="petit ${etatSync.erreur ? 'rouge' : 'discret'}">${esc(etatSync.message)}</p>` : ''))}
    ${section('Bailleur')}<div id="form-bailleur">${groupe('<p class="discret petit">Ces informations apparaissent sur les quittances et les états des lieux.</p>' +
      champ('nom', 'Nom du bailleur', b.nom) + champ('adresse', 'Adresse du bailleur', b.adresse) + '<button class="principal" data-action="sauverBailleur">Enregistrer l\'identité</button>')}</div>
    ${section('Sauvegarde')}${groupe(`<p>Fichier au même format que l'application Android : vous pouvez restaurer ici une sauvegarde faite sur le téléphone, et inversement. Les photos ne sont pas incluses.</p>
      <button class="principal" data-action="exporter">Exporter une sauvegarde</button><button class="secondaire" data-action="importer">Restaurer depuis un fichier</button>`)}
    ${section('Version')}${groupe(`<p>GestionImmo, version web <b id="version-appli">…</b></p>
      <button class="secondaire" data-action="forcerMiseAJour">Forcer la mise à jour</button>
      <p class="discret petit">Recharge l'application depuis internet. Vos données restent sur l'appareil.</p>`)}</div>`;
};
A.theme = el => { R.set('theme', el.dataset.valeur); appliquerTheme(); rendre(true); };
function appliquerTheme() {
  const t = R.get('theme', 'systeme');
  const sombre = t === 'sombre' || (t === 'systeme' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair';
  document.querySelector('meta[name="theme-color"]').content = sombre ? '#111A20' : '#F2F4F3';
}
S.clientId = el => {
  OneDrive.identifiant = el.value;
  const ok = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(el.value.trim());
  $('#bouton-connexion').disabled = !ok;
  marquer(el, el.value && !ok ? 'Format attendu : 1a2b3c4d-1234-5678-9abc-1234567890ab' : '');
};
A.connecterOneDrive = () => OneDrive.connecter();
A.deconnecterOneDrive = () => { OneDrive.deconnecter(); Synchro.reinitialiser(); Object.assign(etatSync, { message: 'Déconnecté de OneDrive : les données restent sur cet appareil', erreur: false }); rendre(true); };
A.synchroniser = () => synchroniser(null, false);
ECRANS.apres_reglages = () => {
  if (!window.caches) return;
  caches.keys().then(k => { const v = k.find(n => n.startsWith('gestionimmo-')); const z = $('#version-appli'); if (z) z.textContent = v ? v.replace('gestionimmo-', '') : 'installation en cours'; });
};
A.forcerMiseAJour = () => confirmer('Forcer la mise à jour ?', "L'application va se recharger depuis internet. Vos données, photos et documents restent sur l'appareil.", async () => {
  if (!navigator.onLine) return annonce('Pas de connexion internet');
  try {
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
    if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
  } catch (e) { /* on recharge quand même */ }
  location.reload();
}, 'Mettre à jour');
A.sauverBailleur = () => { const v = valeurs($('#form-bailleur')); R.set('bailleur_nom', v.nom.trim()); R.set('bailleur_adresse', v.adresse.trim()); annonce('Identité du bailleur enregistrée'); };
A.exporter = () => {
  const blob = new Blob([JSON.stringify(Donnees.exporter(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `gestion-immo-${new Date().toISOString().slice(0, 10)}.json`; a.click();
};
A.importer = async () => {
  const f = await choisirFichier('application/json,.json,text/plain'); if (!f) return;
  confirmer('Restaurer ces données ?', 'Toutes les données actuelles seront remplacées par celles du fichier.', async () => {
    try { Donnees.importer(JSON.parse(await f.text())); await Donnees.enregistrer(); annonce('Données restaurées'); rendre(); }
    catch (e) { annonce('Fichier invalide : ' + e.message); }
  }, 'Restaurer');
};

/** Synchronise et gère le résultat (conflit, messages). auto : sans message si tout est à jour. */
async function synchroniser(choix, auto) {
  if (!OneDrive.connecte) return;
  etatSync.enCours = true; if (location.hash.includes('reglages')) rendre(true);
  const r = await Synchro.synchroniser(choix);
  etatSync.enCours = false;
  if (r.type === 'EN_COURS') return;
  if (r.type === 'CONFLIT') {
    dialogue('Deux versions différentes', `<p>Les données ont été modifiées sur cet appareil et sur « ${esc(r.appareil)} »${r.date ? ` (envoi du ${L.dateFr(r.date)})` : ''} depuis la dernière synchronisation. Quelle version voulez-vous garder ? L'autre sera remplacée.</p>`,
      [{ texte: 'Plus tard', action: () => { Object.assign(etatSync, { message: 'Conflit non résolu : rien n\'a été synchronisé', erreur: false }); } },
       { texte: 'Celle de cet appareil', action: () => synchroniser('LOCAL', false) },
       { texte: 'Celle de OneDrive', principal: true, action: () => synchroniser('ONEDRIVE', false) }]);
    return;
  }
  Object.assign(etatSync, { message: r.message || '', erreur: r.type === 'ERREUR' });
  if (r.type === 'RECEVOIR' || (r.message || '').includes('reçu')) { annonce(r.message); rendre(true); }
  else if (r.type === 'ERREUR' && !auto) annonce(r.message);
  else if (location.hash.includes('reglages')) rendre(true);
}

// ======================= PDF (quittance, état des lieux) =======================
const txt = s => String(s ?? '').replace(/[\u202F\u00A0]/g, ' ').replace(/[’]/g, "'");
function nouveauPdf() {
  if (!window.jspdf) { annonce('Module PDF indisponible : vérifiez la connexion puis réessayez'); return null; }
  return new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
}
async function telechargerPdf(blob, nom) {
  if (window.showSaveFilePicker) {   // Chrome / Edge sur ordinateur : choix du dossier et du nom
    try {
      const h = await showSaveFilePicker({ suggestedName: nom, types: [{ description: 'Document PDF', accept: { 'application/pdf': ['.pdf'] } }] });
      const w = await h.createWritable(); await w.write(blob); await w.close();
      annonce('PDF enregistré'); return;
    } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');   // autres navigateurs : dossier Téléchargements
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  annonce('PDF téléchargé');
}
async function partagerPdf(doc, nom) {
  const blob = doc.output('blob'), fichier = new File([blob], nom, { type: 'application/pdf' });
  const partage = navigator.canShare && navigator.canShare({ files: [fichier] });
  const ouvrir = () => { const url = URL.createObjectURL(blob); window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  const boutons = [{ texte: 'Ouvrir', action: ouvrir }];
  if (partage) boutons.push({ texte: 'Partager', action: () => { navigator.share({ files: [fichier], title: nom }).catch(() => {}); } });
  boutons.push({ texte: 'Télécharger', principal: true, action: () => { telechargerPdf(blob, nom); } });
  dialogue('Document PDF', `<p>${esc(nom)}</p>`, boutons);
}
A.quittance = async el => {
  const p = Donnees.get('paiements', +el.dataset.id), b = Donnees.get('baux', p.bailId);
  const lot = Donnees.get('lots', b.lotId), bien = lot ? Donnees.get('biens', lot.bienId) : null, loc = Donnees.get('locataires', b.locataireId), bl = bailleur();
  const doc = nouveauPdf(); if (!doc) return;
  let y = 80; const l = (t, gras = false) => { doc.setFont('helvetica', gras ? 'bold' : 'normal'); doc.text(txt(t), 60, y); y += 22; };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text('QUITTANCE DE LOYER', 60, y); y += 30; doc.setFontSize(12);
  l(`Période : ${p.periode || 'non précisée'}`, true); y += 10;
  if (bl.nom) { l(`Bailleur : ${bl.nom}`); if (bl.adresse) l(bl.adresse); }
  l(`Locataire : ${nomComplet(loc)}`); l(`Bien : ${bien ? bien.nom : ''}${bien && bien.adresse ? ' – ' + bien.adresse : ''}`); l(`Lot : ${lot ? lot.nom : ''}`); y += 10;
  l('Détail', true);
  const m = (lib, v, g) => { doc.setFont('helvetica', g ? 'bold' : 'normal'); doc.text(txt(lib), 60, y); doc.text(txt(L.euros(v)), 535, y, { align: 'right' }); y += 22; };
  m('Loyer hors charges', b.loyerHC); m('Provision sur charges', b.provisionCharges); m('Total du terme', b.loyerHC + b.provisionCharges, true); y += 10;
  l(`Somme reçue : ${L.euros(p.montant)}, le ${L.dateFr(p.date)}`, true); y += 10;
  l('Le bailleur reconnaît avoir reçu du locataire la somme indiquée ci-dessus'); l('au titre du loyer et des charges de la période mentionnée.'); y += 10;
  l(`Fait le ${L.dateFr(Date.now())}`); l(`Signature du bailleur${bl.nom ? ` (${bl.nom}) :` : ' :'}`);
  await partagerPdf(doc, `quittance-${nomComplet(loc)}-${p.periode || 'periode'}.pdf`.replace(/[^A-Za-z0-9.-]/g, '_'));
};
async function imagePourPdf(chemin) {
  const blob = await Donnees.lireFichier(chemin); if (!blob) return null;
  const img = await createImageBitmap(blob);
  const e = Math.min(1, 500 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * e); c.height = Math.round(img.height * e);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { url: c.toDataURL('image/jpeg', 0.8), l: c.width, h: c.height };
}
A.pdfEdl = async () => {
  const e = edlCourant(), b = Donnees.get('baux', e.bailId), lot = Donnees.get('lots', b.lotId), bien = lot ? Donnees.get('biens', lot.bienId) : null;
  const loc = Donnees.get('locataires', b.locataireId), bl = bailleur(), entree = e.type === 'ENTREE';
  const doc = nouveauPdf(); if (!doc) return;
  annonce('Préparation du PDF…');
  const M = 50, BAS = 792, LARG = 595;
  let y = 70;
  const place = h => { if (y + h > BAS) { doc.addPage(); y = 60; } };
  const texte = (t, { gras = false, taille = 11, x = M, gris = false } = {}) => {
    doc.setFont('helvetica', gras ? 'bold' : 'normal'); doc.setFontSize(taille); doc.setTextColor(gris ? 90 : 0);
    doc.splitTextToSize(txt(t), LARG - x - M).forEach(li => { place(15); doc.text(li, x, y); y += 15; });
    doc.setTextColor(0);
  };
  texte(entree ? "ÉTAT DES LIEUX D'ENTRÉE" : 'ÉTAT DES LIEUX DE SORTIE', { gras: true, taille: 20 }); y += 8;
  texte(`Date : ${L.dateFr(e.date)}`, { gras: true }); y += 4;
  if (bl.nom) texte(`Bailleur : ${bl.nom}${bl.adresse ? ' – ' + bl.adresse : ''}`);
  texte(`Locataire : ${nomComplet(loc)}`);
  texte(`Logement : ${bien ? bien.nom : ''} – ${lot ? lot.nom : ''}${bien && bien.adresse ? ' – ' + bien.adresse : ''}`); y += 6;
  const cpt = [['Électricité', e.compteurElec], ['Eau froide', e.compteurEauFroide], ['Eau chaude', e.compteurEauChaude], ['Gaz', e.compteurGaz]].filter(x => x[1]);
  if (cpt.length || e.cles) { texte('Relevés et clés', { gras: true }); cpt.forEach(([n, v]) => texte(`Compteur ${n} : ${v}`, { x: M + 10 })); if (e.cles) texte(`Clés remises : ${e.cles}`, { x: M + 10 }); y += 6; }
  const els = Donnees.t('elementsEdl').filter(x => x.edlId === e.id).sort((a, c) => a.ordre - c.ordre || a.id - c.id);
  const ent = !entree ? Donnees.t('etatsDesLieux').find(x => x.bailId === e.bailId && x.type === 'ENTREE') : null;
  const ref = new Map(ent ? Donnees.t('elementsEdl').filter(x => x.edlId === ent.id).map(x => [x.piece + '|' + x.element, x]) : []);
  for (const p of [...new Set(els.map(x => x.piece))]) {
    place(50); doc.setFillColor(230, 236, 245); doc.rect(M, y - 12, LARG - 2 * M, 18, 'F'); texte(p, { gras: true, x: M + 6 }); y += 4;
    for (const x of els.filter(z => z.piece === p)) {
      place(32); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(txt(x.element), M + 6, y);
      doc.setFont('helvetica', 'normal'); doc.text(txt(`État : ${x.etat || 'non renseigné'}`), LARG - M, y, { align: 'right' }); y += 15;
      const r = ref.get(x.piece + '|' + x.element);
      if (r) texte(`À l'entrée : ${r.etat || 'non renseigné'}${r.commentaire ? ' – ' + r.commentaire : ''}`, { x: M + 6, taille: 10, gris: true });
      if (x.commentaire) texte(x.commentaire, { x: M + 6 });
      const phs = Donnees.t('photosEdl').filter(ph => ph.elementId === x.id);
      for (let i = 0; i < phs.length; i += 4) {
        place(90); let px = M + 6;
        for (const ph of phs.slice(i, i + 4)) {
          const im = await imagePourPdf(ph.chemin);
          if (im) { const h = Math.min(82, 110 * im.h / im.l), w = h * im.l / im.h; doc.addImage(im.url, 'JPEG', px, y, w, h); }
          px += 118;
        }
        y += 90;
      }
      place(8); doc.setDrawColor(180); doc.line(M + 6, y - 4, LARG - M, y - 4); y += 6;
    }
    y += 6;
  }
  if (e.observations) { place(40); texte('Observations', { gras: true }); texte(e.observations); }
  place(130); y += 20; texte(`Fait le ${L.dateFr(Date.now())}, en deux exemplaires.`); y += 10;
  doc.setFont('helvetica', 'bold'); doc.text(txt('Le bailleur' + (bl.nom ? ` (${bl.nom})` : '')), M, y); doc.text(txt(`Le locataire (${nomComplet(loc)})`), LARG / 2 + 10, y); y += 8;
  doc.setDrawColor(150); doc.rect(M, y, LARG / 2 - 10 - M, 70); doc.rect(LARG / 2 + 10, y, LARG / 2 - 10 - M, 70);
  const nomPdf = `edl-${entree ? 'entree' : 'sortie'}-${nomComplet(loc)}.pdf`.replace(/[^A-Za-z0-9.-]/g, '_');
  // Signatures faites sur l'écran (si l'état des lieux n'a pas changé depuis)
  const signe = await dessinerSignaturesEdl(doc, e, { bailleur: [M, y, LARG / 2 - 10 - M, 70], locataire: [LARG / 2 + 10, y, LARG / 2 - 10 - M, 70] });
  if (signe) { await rangerEdlSigne(e, doc.output('blob'), nomPdf); annonce('PDF signé rangé dans les documents du bail'); }
  await partagerPdf(doc, nomPdf);
};

// ======================= DÉMARRAGE =======================
(async function demarrer() {
  appliquerTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', appliquerTheme);
  await Donnees.charger();
  window.addEventListener('hashchange', () => rendre());
  // Retour de la connexion Microsoft
  try {
    const compte = await OneDrive.traiterRetour();
    if (compte) { Synchro.reinitialiser(); etatSync.message = `Connecté à OneDrive : ${compte}`; location.hash = '#/reglages'; }
  } catch (e) { Object.assign(etatSync, { message: 'Connexion impossible : ' + e.message, erreur: true }); location.hash = '#/reglages'; }
  rendre();
  if (OneDrive.connecte) synchroniser(null, true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && OneDrive.connecte) synchroniser(null, true); });
  if ('serviceWorker' in navigator) {
    // Mise à jour : recherche à chaque retour dans l'application, puis rechargement dès que la nouvelle version est installée
    const avaitVersion = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (avaitVersion && !window.__recharge) { window.__recharge = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').then(reg => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
  }
})();
