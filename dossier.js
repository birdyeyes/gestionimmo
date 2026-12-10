/*
 * GestionImmo PWA — envoi du dossier de location complet d'un bail :
 * contrat, acte de cautionnement, documents du lot (DPE, notice, état des risques, règlement...)
 * et, au choix, les autres documents du bail. En un seul PDF ou en fichiers séparés (ZIP).
 */
'use strict';

const PDF_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
const ORDRE_LOT = ["Notice d'information", 'DPE', 'État des risques et pollutions', 'Règlement de copropriété',
  'Constat plomb (CREP)', 'Diagnostic amiante', 'Diagnostic électricité', 'Diagnostic gaz', 'Diagnostic bruit', 'Autre'];

/** Pièces disponibles pour le dossier, dans l'ordre d'assemblage. */
function piecesDossier(b) {
  const r = [];
  [[DOC_CONTRAT, 'contrat'], [DOC_CAUTION, 'caution']].forEach(([type, cle]) => {
    const p = Complements.document(b.id, type);
    const chemin = p ? (p.chemin || p.cheminGenere) : '';
    r.push({ cle, titre: type, detail: !chemin ? 'non généré' : p.chemin ? `signé le ${L.dateFr(p.dateSignature || p.dateAjout)}` : 'version générée, non signée',
      chemin, nom: `${type}${p && p.chemin ? ' signé' : ''}`, coche: !!chemin, absentSiVide: type === DOC_CAUTION });
  });
  Complements.pieces('lot', b.lotId).sort((x, y) => ORDRE_LOT.indexOf(x.type) - ORDRE_LOT.indexOf(y.type) || (y.dateDocument || 0) - (x.dateDocument || 0))
    .forEach(p => r.push({ cle: p.id, titre: p.type === 'Autre' ? p.nom : p.type, detail: p.dateDocument ? `document du ${L.dateFr(p.dateDocument)}` : p.nom,
      chemin: p.chemin, nom: p.type === 'Autre' ? p.nom.replace(/\.[^.]+$/, '') : p.type, coche: true }));
  Complements.pieces('bail', b.id).filter(p => p.type !== DOC_CONTRAT && p.type !== DOC_CAUTION)
    .forEach(p => r.push({ cle: p.id, titre: p.type === 'Autre' ? p.nom : p.type, detail: 'document du bail', chemin: p.chemin,
      nom: p.type === 'Autre' ? p.nom.replace(/\.[^.]+$/, '') : p.type, coche: false }));
  return r.filter(x => x.chemin || !x.absentSiVide);
}
const nomFichierSur = t => t.replace(/[\\/:*?"<>|'’&#]/g, ' ').replace(/\s+/g, ' ').trim();

A.envoyerDossier = async () => {
  const b = bailCourant(); if (!b) return;
  const loc = Donnees.get('locataires', b.locataireId), cau = Complements.lire('cautions', b.id);
  const ps = piecesDossier(b);
  const locaux = new Set(await Donnees.nomsFichiers());
  ps.forEach(p => { p.present = !!p.chemin && locaux.has(Donnees.nomFichier(p.chemin)); });
  const lot = Complements.pieces('lot', b.lotId), manquants = PIECES_LOT_ESSENTIELLES.filter(t => !lot.some(p => p.type === t));
  const alertes = [...(ps[0].chemin ? [] : ['Le contrat de location n\'a pas encore été généré.']),
    ...(manquants.length ? [`Documents absents du lot : ${manquants.join(', ')}.`] : []), ...alertesPiecesLot(b.lotId)];
  etat.dossier = { bailId: b.id, ps };
  dialogue('Dossier de location', `
    ${alertes.length ? `<div class="bandeau alerte petit">${alertes.map(esc).join('<br>')}</div>` : ''}
    <p class="etiquette">Pièces à envoyer</p>
    ${ps.map((p, i) => `<label class="case"><input type="checkbox" name="p${i}" ${p.coche && p.present ? 'checked' : ''} ${p.present ? '' : 'disabled'}>
      <span>${esc(p.titre)}<br><small class="discret">${esc(p.present || !p.chemin ? p.detail : 'pas encore sur cet appareil : synchronisez OneDrive')}</small></span></label>`).join('')}
    <label class="interrupteur"><span><b>Un seul PDF</b><small>Toutes les pièces assemblées dans l'ordre ci-dessus. Sinon, un fichier par pièce.</small></span><input type="checkbox" name="unique" checked></label>
    <p class="discret petit">Destinataires de l'e-mail : ${esc([loc && loc.email, cau.email].filter(Boolean).join(', ') || 'aucune adresse enregistrée')}</p>`,
    [{ texte: 'Annuler' }, { texte: 'Préparer le dossier', principal: true, action: f => { preparerDossier(f); } }]);
};

/** Assemble les pièces cochées, puis propose de partager, télécharger ou préparer l'e-mail. */
async function preparerDossier(f) {
  const v = valeurs(f), { bailId, ps } = etat.dossier, b = Donnees.get('baux', bailId);
  const choisies = ps.filter((p, i) => v['p' + i]);
  if (!choisies.length) { annonce('Cochez au moins une pièce'); return; }
  const loc = Donnees.get('locataires', b.locataireId), lot = Donnees.get('lots', b.lotId), bien = lot ? Donnees.get('biens', lot.bienId) : null;
  const base = nomFichierSur(`Dossier de location ${nomComplet(loc)}`);
  let fichier;
  try {
    annonce('Préparation du dossier…');
    const pieces = [];
    for (const [i, p] of choisies.entries()) {
      const blob = await Donnees.lireFichier(p.chemin);
      if (blob) pieces.push({ blob, nom: `${String(i + 1).padStart(2, '0')} ${nomFichierSur(p.nom)}.${extension(p.chemin, blob)}` });
    }
    fichier = v.unique ? new File([await assemblerPdf(pieces)], `${base}.pdf`, { type: 'application/pdf' })
      : new File([await zipAsync(pieces.map(p => new File([p.blob], p.nom)))], `${base}.zip`, { type: 'application/zip' });
  } catch (e) { annonce('Dossier impossible à préparer : ' + e.message); return; }

  const sujet = `Dossier de location - ${bien ? bien.nom : ''}${lot ? ' - ' + lot.nom : ''}`;
  const corps = `Bonjour,\n\nVeuillez trouver ci-joint le dossier de location du logement${bien && bien.adresse ? ' situé ' + bien.adresse.replace(/\s*\n\s*/g, ', ') : ''} :\n${choisies.map(p => '- ' + p.titre).join('\n')}\n\nCordialement,\n${bailleur().nom}`;
  const dest = [loc && loc.email, Complements.lire('cautions', b.id).email].filter(Boolean).join(',');
  const telecharger = () => {
    const url = URL.createObjectURL(fichier), a = document.createElement('a');
    a.href = url; a.download = fichier.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const boutons = [{ texte: 'Préparer l\'e-mail', action: () => {
    telecharger();
    setTimeout(() => { location.href = `mailto:${dest}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`; }, 600);
    annonce('Joignez le fichier téléchargé à l\'e-mail qui s\'ouvre');
  } }, { texte: 'Télécharger', action: () => { telecharger(); annonce('Dossier téléchargé'); } }];
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) boutons.push({ texte: 'Partager', principal: true, action: () => { navigator.share({ files: [fichier], title: sujet, text: corps }).catch(() => {}); } });
  else boutons[1].principal = true;
  dialogue('Dossier prêt', `<p>« ${esc(fichier.name)} » (${(fichier.size / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo, ${pluriel(choisies.length, 'pièce')}).</p>
    <p class="discret petit">${boutons.length > 2 ? '« Partager » l\'envoie directement par la messagerie de votre choix. ' : ''}« Préparer l'e-mail » ouvre un message adressé à ${esc(dest.replace(/,/g, ', ') || 'votre destinataire')} : la messagerie ne permet pas d'y joindre le fichier automatiquement, ajoutez le fichier téléchargé.</p>`, boutons);
}
function extension(chemin, blob) {
  if (blob.type === 'application/pdf') return 'pdf';
  const e = (String(chemin).split('.').pop() || '').toLowerCase();
  return e && e.length <= 5 ? e : 'bin';
}

// ---------- Assemblage PDF (pdf-lib, chargé à la demande) ----------
function chargerScript(src) {
  return new Promise((ok, ko) => {
    if (document.querySelector(`script[src="${src}"]`) && window.PDFLib) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('module d\'assemblage PDF indisponible, vérifiez la connexion'));
    document.head.appendChild(s);
  });
}
async function assemblerPdf(pieces) {
  if (!window.PDFLib) await chargerScript(PDF_LIB);
  const { PDFDocument } = window.PDFLib, sortie = await PDFDocument.create();
  for (const p of pieces) {
    const octets = await p.blob.arrayBuffer();
    if (p.blob.type === 'application/pdf' || p.nom.endsWith('.pdf')) {
      const src = await PDFDocument.load(octets, { ignoreEncryption: true });
      (await sortie.copyPages(src, src.getPageIndices())).forEach(pg => sortie.addPage(pg));
    } else if (/^image\//.test(p.blob.type) || /\.(jpe?g|png)$/i.test(p.nom)) {
      const img = /png/i.test(p.blob.type + p.nom) ? await sortie.embedPng(octets) : await sortie.embedJpg(octets);
      const pg = sortie.addPage([595, 842]), k = Math.min(555 / img.width, 802 / img.height);
      pg.drawImage(img, { x: (595 - img.width * k) / 2, y: (842 - img.height * k) / 2, width: img.width * k, height: img.height * k });
    }
  }
  return new Blob([await sortie.save()], { type: 'application/pdf' });
}

// ---------- ZIP sans compression (fichiers déjà compressés : PDF, JPEG) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function zipAsync(fichiers) {
  const enc = new TextEncoder(), parties = [], centrale = [];
  let offset = 0;
  const d = new Date(), heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of fichiers) {
    const donnees = new Uint8Array(await f.arrayBuffer()), nom = enc.encode(f.name), crc = crc32(donnees);
    const loc = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, heure, 2], [12, date, 2], [14, crc, 4], [18, donnees.length, 4], [22, donnees.length, 4], [26, nom.length, 2], [28, 0, 2]]
      .forEach(([o, v, t]) => t === 4 ? loc.setUint32(o, v, true) : loc.setUint16(o, v, true));
    parties.push(loc, nom, donnees);
    const cen = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, heure, 2], [14, date, 2], [16, crc, 4], [20, donnees.length, 4], [24, donnees.length, 4],
     [28, nom.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, offset, 4]]
      .forEach(([o, v, t]) => t === 4 ? cen.setUint32(o, v, true) : cen.setUint16(o, v, true));
    centrale.push(cen, nom);
    offset += 30 + nom.length + donnees.length;
  }
  const tailleCentrale = centrale.reduce((t, x) => t + x.byteLength, 0);
  const fin = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, fichiers.length, 2], [10, fichiers.length, 2], [12, tailleCentrale, 4], [16, offset, 4], [20, 0, 2]]
    .forEach(([o, v, t]) => t === 4 ? fin.setUint32(o, v, true) : fin.setUint16(o, v, true));
  return new Blob([...parties, ...centrale, fin], { type: 'application/zip' });
}
