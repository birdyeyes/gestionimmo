/*
 * GestionImmo PWA — signature des états des lieux sur l'écran (tablette, téléphone, souris).
 * Les signatures sont enregistrées en images (PNG) avec la date, dans les compléments synchronisés.
 * Une empreinte du contenu est gardée à la signature : si l'état des lieux est modifié ensuite,
 * les signatures ne sont plus valables (signalées à l'écran, et non imprimées sur le PDF).
 */
'use strict';

const PARTIES_EDL = { bailleur: 'Le bailleur', locataire: 'Le locataire' };

/** Empreinte du contenu d'un état des lieux (en-tête, éléments, photos). */
function empreinteEdl(e) {
  const els = Donnees.t('elementsEdl').filter(x => x.edlId === e.id).sort((a, b) => a.id - b.id);
  const ids = new Set(els.map(x => x.id));
  const contenu = JSON.stringify([e.type, L.dateFr(e.date), e.compteurElec, e.compteurEauFroide, e.compteurEauChaude, e.compteurGaz, e.cles, e.observations,
    els.map(x => [x.piece, x.element, x.etat, x.commentaire]),
    Donnees.t('photosEdl').filter(p => ids.has(p.elementId)).map(p => p.chemin).sort()]);
  let h = 5381;
  for (let i = 0; i < contenu.length; i++) h = ((h << 5) + h + contenu.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + contenu.length.toString(36);
}
const signaturesEdl = edlId => (Complements.D.signaturesEdl || {})[edlId] || {};
/** Signatures valables (contenu inchangé depuis la signature). */
function signaturesValides(e) {
  const s = signaturesEdl(e.id), emp = empreinteEdl(e), r = {};
  Object.keys(PARTIES_EDL).forEach(p => { if (s[p] && s[p].chemin && s[p].empreinte === emp) r[p] = s[p]; });
  return r;
}

/** Section « Signatures » de l'écran d'un état des lieux. */
function blocSignaturesEdl(e) {
  const s = signaturesEdl(e.id), ok = signaturesValides(e);
  const loc = Donnees.get('locataires', (Donnees.get('baux', e.bailId) || {}).locataireId);
  const perimees = Object.keys(PARTIES_EDL).filter(p => s[p] && s[p].chemin && !ok[p]);
  return section('Signatures') + `<div id="signatures-edl">` + groupe(
    (perimees.length ? '<div class="bandeau alerte">L\'état des lieux a été modifié après la signature : faites signer à nouveau.</div>' : '') +
    Object.entries(PARTIES_EDL).map(([p, titre]) => {
      const nom = p === 'bailleur' ? bailleur().nom : nomComplet(loc);
      return `<div class="signature-edl"><div class="entre"><b>${esc(titre)}${nom ? ' : ' + esc(nom) : ''}</b>
        ${ok[p] ? pastille('Signé', 'positif') : ''}</div>
        ${ok[p] ? `<div class="image-signature">${image(s[p].chemin)}</div><p class="discret petit">Signé le ${new Date(s[p].date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>
          <button class="secondaire" data-action="signerEdl" data-partie="${p}">Signer à nouveau</button>`
        : `<button class="principal" data-action="signerEdl" data-partie="${p}">${ic('edit')} Faire signer ${p === 'bailleur' ? 'le bailleur' : 'le locataire'}</button>`}</div>`;
    }).join('') +
    '<p class="discret petit">Faites relire l\'état des lieux avant de signer. Toute modification ultérieure annule les signatures. Une fois les deux signatures recueillies, le PDF signé est rangé dans les documents du bail.</p>') + '</div>';
}

/** Zone de signature au doigt, au stylet ou à la souris. */
A.signerEdl = el => {
  const e = edlCourant(), partie = el.dataset.partie;
  const loc = Donnees.get('locataires', (Donnees.get('baux', e.bailId) || {}).locataireId);
  const nom = partie === 'bailleur' ? bailleur().nom : nomComplet(loc);
  const f = dialogue(`Signature : ${PARTIES_EDL[partie].toLowerCase()}${nom ? ' (' + nom + ')' : ''}`,
    `<p class="discret petit">${esc(titreEdl(e.type))} du ${L.dateFr(e.date)}. Signez dans le cadre.</p>
     <canvas class="zone-signature" width="10" height="10"></canvas>`,
    [{ texte: 'Effacer', action: () => { effacer(); return false; } }, { texte: 'Annuler' },
     { texte: 'Valider la signature', principal: true, action: () => { if (!trace) { annonce('Signez dans le cadre'); return false; } valider(); } }]);
  f.classList.add('large-dialogue');
  const c = f.querySelector('canvas'), ctx = c.getContext('2d');
  const r = c.getBoundingClientRect(), k = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * k); c.height = Math.round(r.height * k);
  ctx.scale(k, k); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 2.4; ctx.strokeStyle = '#14213d';
  let trace = false, dernier = null, milieu = null;
  const pos = ev => { const b = c.getBoundingClientRect(); return { x: ev.clientX - b.left, y: ev.clientY - b.top }; };
  const effacer = () => { ctx.clearRect(0, 0, c.width, c.height); trace = false; };
  c.addEventListener('pointerdown', ev => { ev.preventDefault(); c.setPointerCapture(ev.pointerId); dernier = milieu = pos(ev); ctx.beginPath(); ctx.arc(dernier.x, dernier.y, 1.1, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill(); trace = true; });
  c.addEventListener('pointermove', ev => {
    if (!dernier) return; ev.preventDefault();
    const p = pos(ev), m = { x: (dernier.x + p.x) / 2, y: (dernier.y + p.y) / 2 };
    ctx.beginPath(); ctx.moveTo(milieu.x, milieu.y); ctx.quadraticCurveTo(dernier.x, dernier.y, m.x, m.y); ctx.stroke();
    dernier = p; milieu = m;
  });
  const fin = () => { dernier = milieu = null; };
  c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin);
  const valider = async () => {
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    const sigs = Complements.D.signaturesEdl || (Complements.D.signaturesEdl = {});
    const s = Object.assign({}, sigs[e.id] || {});
    if (s[partie] && s[partie].chemin) Donnees.supprimerFichier(s[partie].chemin);
    s[partie] = { chemin: await Complements.stocker(blob, 'png'), date: Date.now(), nom, empreinte: empreinteEdl(e) };
    sigs[e.id] = Object.assign(s, { maj: Date.now() });
    await Complements.enregistrer();
    rendre(true);
    const ok = signaturesValides(e);
    annonce(ok.bailleur && ok.locataire ? 'Les deux parties ont signé : touchez PDF pour le document signé' : 'Signature enregistrée');
  };
};

/** Image PNG d'une signature pour le PDF (dataURL et proportions). */
async function signaturePourPdf(chemin) {
  const blob = await Donnees.lireFichier(chemin); if (!blob) return null;
  const img = await createImageBitmap(blob);
  const url = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
  return { url, l: img.width, h: img.height };
}
/** Appelé par le PDF de l'état des lieux : dessine les signatures valables dans les deux cadres. */
async function dessinerSignaturesEdl(doc, e, cadres) {
  const ok = signaturesValides(e);
  for (const [p, [x, y, w, h]] of Object.entries(cadres)) {
    if (!ok[p]) continue;
    const im = await signaturePourPdf(ok[p].chemin); if (!im) continue;
    const k = Math.min((w - 10) / im.l, (h - 18) / im.h);
    doc.addImage(im.url, 'PNG', x + (w - im.l * k) / 2, y + 3, im.l * k, im.h * k);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(110);
    doc.text(txt(`Signé sur écran le ${new Date(ok[p].date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`), x + 4, y + h - 4);
    doc.setTextColor(0);
  }
  return !!(ok.bailleur && ok.locataire);
}
/** Range le PDF signé dans les documents du bail (remplace la version précédente du même état des lieux). */
async function rangerEdlSigne(e, blob, nom) {
  const ancien = Complements.pieces('bail', e.bailId).find(p => p.edlId === e.id);
  if (ancien && ancien.chemin) Donnees.supprimerFichier(ancien.chemin);
  const p = ancien || { cible: 'bail', cibleId: e.bailId, type: 'État des lieux signé', edlId: e.id, dateAjout: Date.now() };
  Object.assign(p, { nom: `${titreEdl(e.type)} signé.pdf`, chemin: await Complements.stocker(blob, 'pdf'), dateDocument: e.date });
  await Complements.sauverPiece(p);
}
