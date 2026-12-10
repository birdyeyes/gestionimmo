/*
 * GestionImmo PWA — compléments propres à la version web : contrats, actes de cautionnement
 * et documents rattachés aux baux et aux lots.
 *
 * Ces données ne sont PAS dans le fichier partagé avec l'application Android (gestion-immo.json),
 * pour ne rien casser de son côté. Elles ont leur propre fichier OneDrive (gestion-immo-web.json)
 * et leurs fichiers dans le dossier OneDrive « pieces ». Chaque élément porte sa date de modification :
 * la synchronisation garde, élément par élément, la version la plus récente (pas de conflit global).
 */
'use strict';

const TYPES_PIECES_LOT = ['DPE', "Notice d'information", 'État des risques et pollutions', 'Règlement de copropriété',
  'Constat plomb (CREP)', 'Diagnostic amiante', 'Diagnostic électricité', 'Diagnostic gaz', 'Diagnostic bruit', 'Autre'];
const PIECES_LOT_ESSENTIELLES = TYPES_PIECES_LOT.slice(0, 4);
const TYPES_PIECES_BAIL = ["Attestation d'assurance", 'État des lieux signé', 'Pièce du garant', 'Avenant', 'Autre'];
const DOC_CONTRAT = 'Contrat de location', DOC_CAUTION = 'Acte de cautionnement';

const Complements = {
  FICHIER: 'gestion-immo-web.json',
  D: null,
  vide: () => ({ format: 1, contrats: {}, cautions: {}, pieces: {}, signaturesEdl: {} }),

  async charger() {
    const d = await Donnees._op('kv', 'readonly', s => s.get('complements'));
    this.D = Object.assign(this.vide(), d || {});
    // Reprise des contrats saisis avant cette version (enregistrés dans le navigateur)
    let repris = false;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i), m = /^contrat_bail_(\d+)$/.exec(k || '');
      if (!m) continue;
      try { if (!this.D.contrats[m[1]]) { this.D.contrats[m[1]] = Object.assign(JSON.parse(localStorage.getItem(k)), { maj: Date.now() }); repris = true; } } catch (e) { /* ignoré */ }
      localStorage.removeItem(k);
    }
    if (repris) await this.enregistrer();
  },
  async enregistrer() { await Donnees._op('kv', 'readwrite', s => s.put(this.D, 'complements')); },

  // ---------- Contrats et cautions (un par bail) ----------
  lire(section, bailId) { const o = this.D[section][bailId]; return o && !o.supprime ? Object.assign({}, o) : {}; },
  ecrire(section, bailId, o) { this.D[section][bailId] = Object.assign({}, o, { maj: Date.now() }); return this.enregistrer(); },

  // ---------- Pièces ----------
  pieces(cible, cibleId) {
    return Object.values(this.D.pieces).filter(p => !p.supprime && p.cible === cible && p.cibleId === cibleId)
      .sort((a, b) => (b.dateAjout || 0) - (a.dateAjout || 0));
  },
  piece(id) { const p = this.D.pieces[id]; return p && !p.supprime ? p : null; },
  document(bailId, type) { return this.pieces('bail', bailId).find(p => p.type === type) || null; },
  sauverPiece(p) {
    if (!p.id) p.id = Donnees.uuid();
    p.maj = Date.now();
    this.D.pieces[p.id] = p;
    return this.enregistrer().then(() => p);
  },
  async supprimerPiece(id) {
    const p = this.D.pieces[id]; if (!p) return;
    [p.chemin, p.cheminGenere].filter(Boolean).forEach(c => Donnees.supprimerFichier(c));
    this.D.pieces[id] = { id, supprime: true, maj: Date.now(), anciens: [p.chemin, p.cheminGenere].filter(Boolean) };
    await this.enregistrer();
  },
  /** Enregistre un fichier (Blob) et retourne son chemin « pieces/… ». */
  async stocker(blob, ext) {
    const nom = `piece-${Donnees.uuid()}.${ext}`;
    await Donnees.ecrireFichier(nom, blob);
    return 'pieces/' + nom;
  },
  /** Version générée (PDF) du contrat ou de l'acte de cautionnement. */
  async enregistrerGenere(bailId, type, blob, nom) {
    const p = this.document(bailId, type) || { cible: 'bail', cibleId: bailId, type, dateAjout: Date.now() };
    if (p.cheminGenere) Donnees.supprimerFichier(p.cheminGenere);
    p.cheminGenere = await this.stocker(blob, 'pdf');
    p.nomGenere = nom; p.dateGenere = Date.now();
    return this.sauverPiece(p);
  },
  chemins() {
    return [...Object.values(this.D.pieces).filter(p => !p.supprime).flatMap(p => [p.chemin, p.cheminGenere]),
      ...Object.values(this.D.signaturesEdl || {}).flatMap(s => [s.bailleur && s.bailleur.chemin, s.locataire && s.locataire.chemin])].filter(Boolean);
  },

  // ---------- Synchronisation OneDrive ----------
  fusionner(distant) {
    let change = false;
    ['contrats', 'cautions', 'pieces', 'signaturesEdl'].forEach(s => {
      this.D[s] = this.D[s] || {};
      Object.entries((distant && distant[s]) || {}).forEach(([k, v]) => {
        const l = this.D[s][k];
        if (!l || (v.maj || 0) > (l.maj || 0)) {
          if (s === 'pieces' && l && !l.supprime && v.supprime) [l.chemin, l.cheminGenere].filter(Boolean).forEach(c => Donnees.supprimerFichier(c));
          this.D[s][k] = v; change = true;
        }
      });
    });
    return change;
  },
  async synchroniser() {
    if (!OneDrive.connecte) return '';
    const blob = await OneDrive.telecharger(this.FICHIER);
    const texte = blob ? await blob.text() : '';
    const distant = texte.trim() ? JSON.parse(texte) : null;
    if (this.fusionner(distant)) await this.enregistrer();
    const contenu = JSON.stringify(this.D);
    if (!distant || JSON.stringify(Object.assign(this.vide(), distant)) !== contenu) {
      await OneDrive.envoyer(this.FICHIER, new Blob([contenu], { type: 'application/json' }));
    }
    // Fichiers
    const locaux = new Set(await Donnees.nomsFichiers());
    const distants = await this.listerDistants();
    let envoyes = 0, recus = 0;
    for (const c of new Set(this.chemins())) {
      const nom = Donnees.nomFichier(c);
      if (locaux.has(nom)) { if (!distants.has(nom)) { await OneDrive.envoyer('pieces/' + nom, await Donnees.lireFichier(c)); envoyes++; } }
      else if (distants.has(nom)) { const b = await OneDrive.telecharger('pieces/' + nom); if (b) { await Donnees.ecrireFichier(nom, b); recus++; } }
    }
    const utilises = new Set(this.chemins().map(c => Donnees.nomFichier(c)));
    for (const nom of distants) if (!utilises.has(nom)) await OneDrive.graph('DELETE', `/me/drive/special/approot:/pieces/${nom}`);
    return [envoyes ? `${envoyes} document${envoyes > 1 ? 's' : ''} envoyé${envoyes > 1 ? 's' : ''}` : '',
      recus ? `${recus} document${recus > 1 ? 's' : ''} reçu${recus > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');
  },
  async listerDistants() {
    const res = new Set();
    let url = `/me/drive/special/approot:/pieces:/children?$select=name&$top=999`;
    while (url) {
      const r = await OneDrive.graph('GET', url);
      if (r.status === 404) break;
      const j = await r.json();
      (j.value || []).forEach(e => res.add(e.name));
      url = j['@odata.nextLink'] || null;
    }
    return res;
  }
};

// Chargement au démarrage, avec les données principales
(() => {
  const charger = Donnees.charger.bind(Donnees);
  Donnees.charger = async () => { await charger(); await Complements.charger(); };
  const synchro = Synchro.synchroniser.bind(Synchro);
  Synchro.synchroniser = async choix => {
    const r = await synchro(choix);
    if (['RIEN', 'ENVOYER', 'RECEVOIR'].includes(r.type)) {
      try { const m = await Complements.synchroniser(); if (m) r.message = [r.message, m].filter(Boolean).join(' ; '); }
      catch (e) { r.message = [r.message, `documents des baux et des lots non synchronisés (${e.message})`].filter(Boolean).join(' ; '); }
    }
    return r;
  };
})();

// ======================= AJOUT DE FICHIERS =======================
/** Choix de fichiers (plusieurs possibles) ou photos. */
function choisirFichiers(accept, capture, multiple) {
  return new Promise(ok => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = !!multiple;
    if (capture) i.setAttribute('capture', 'environment');
    i.onchange = () => ok([...i.files]);
    i.click();
  });
}
/** Plusieurs photos (pages d'un document) réunies en un seul PDF A4. */
async function photosEnPdf(fichiers) {
  if (!window.jspdf) throw new Error('Module PDF indisponible : vérifiez la connexion');
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  for (let i = 0; i < fichiers.length; i++) {
    const img = await createImageBitmap(fichiers[i], { imageOrientation: 'from-image' });
    const e = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * e); c.height = Math.round(img.height * e);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    if (i) doc.addPage();
    const k = Math.min(555 / c.width, 802 / c.height), w = c.width * k, h = c.height * k;
    doc.addImage(c.toDataURL('image/jpeg', 0.82), 'JPEG', (595 - w) / 2, (842 - h) / 2, w, h);
  }
  return doc.output('blob');
}
/** Demande un ou plusieurs fichiers et retourne { chemin, nom } (images multiples → un PDF). */
async function importerPiece(mode, nomParDefaut) {
  const fs = await choisirFichiers(mode === 'photo' ? 'image/*' : 'application/pdf,image/*', mode === 'photo', true);
  if (!fs.length) return null;
  const images = fs.every(f => f.type.startsWith('image/'));
  if (fs.length > 1 && !images) { annonce('Choisissez un seul PDF, ou plusieurs photos'); return null; }
  if (images) {
    annonce('Préparation du document…');
    return { chemin: await Complements.stocker(await photosEnPdf(fs), 'pdf'), nom: fs.length > 1 || mode === 'photo' ? `${nomParDefaut}.pdf` : fs[0].name.replace(/\.[^.]+$/, '') + '.pdf' };
  }
  const f = fs[0], ext = (f.name.includes('.') ? f.name.split('.').pop() : 'pdf').toLowerCase();
  return { chemin: await Complements.stocker(f, ext), nom: f.name };
}
async function ouvrirPiece(chemin) {
  const u = await Donnees.urlFichier(chemin);
  if (!u) return annonce("Ce document n'est pas encore sur cet appareil : lancez une synchronisation OneDrive.");
  window.open(u, '_blank');
}
const dateOuVide = ms => ms ? L.dateFr(ms) : '';

// ======================= BLOC « DOCUMENTS » (bail ou lot) =======================
/** Liste des pièces jointes d'un bail ou d'un lot, rafraîchie sur place (sans perdre une saisie en cours). */
function blocPieces(cible, cibleId) {
  const types = cible === 'lot' ? TYPES_PIECES_LOT : TYPES_PIECES_BAIL;
  const ps = Complements.pieces(cible, cibleId).filter(p => p.type !== DOC_CONTRAT && p.type !== DOC_CAUTION);
  const presents = new Set(ps.map(p => p.type));
  return `<div id="pieces-${cible}-${cibleId}">
    ${cible === 'lot' ? groupe(`<b>Documents à annexer au bail : ${PIECES_LOT_ESSENTIELLES.filter(t => presents.has(t)).length} sur ${PIECES_LOT_ESSENTIELLES.length}</b>` +
      PIECES_LOT_ESSENTIELLES.map(t => `<div class="coche">${ic(presents.has(t) ? 'ok' : 'rond', presents.has(t) ? 'vert' : 'discret')} ${esc(t)}</div>`).join('') +
      alertesPiecesLot(cibleId).map(a => `<p class="petit rouge">${esc(a)}</p>`).join('')) : ''}
    ${liste(ps.map(p => ({
      titre: p.type === 'Autre' ? p.nom : p.type,
      sous: [p.type === 'Autre' ? '' : p.nom, p.dateDocument ? `document du ${L.dateFr(p.dateDocument)}` : `ajouté le ${L.dateFr(p.dateAjout)}`].filter(Boolean).join('\n'),
      debut: ic('document', 'primaire'), fin: boutonIcone('suppr', 'supprimerDocument', 'Supprimer', `data-id="${p.id}" data-cible="${cible}" data-cible-id="${cibleId}"`),
      action: 'ouvrirPiece', attrs: `data-id="${p.id}"`
    })))}
    ${cible === 'bail' ? '<p class="etiquette">Autres documents (attestation d\'assurance, état des lieux signé, avenant...)</p>' : ''}
    <div class="deux"><button class="secondaire" data-action="ajoutDocument" data-mode="fichier" data-cible="${cible}" data-cible-id="${cibleId}">${ic('fichier')} Fichier</button>
    <button class="secondaire" data-action="ajoutDocument" data-mode="photo" data-cible="${cible}" data-cible-id="${cibleId}">${ic('photo')} Photos</button></div>
    <p class="discret petit">Plusieurs photos (les pages d'un document) sont réunies en un seul PDF.</p></div>`;
}
function rafraichirPieces(cible, cibleId) {
  const z = document.getElementById(`pieces-${cible}-${cibleId}`);
  if (z) { z.outerHTML = blocPieces(cible, cibleId); } else rendre(true);
}
/** DPE et état des risques : validité au regard de la date de signature. */
function alertesPiecesLot(lotId, dateRef = Date.now()) {
  const ps = Complements.pieces('lot', lotId), a = [];
  const erp = ps.filter(p => p.type === 'État des risques et pollutions' && p.dateDocument).sort((x, y) => y.dateDocument - x.dateDocument)[0];
  if (erp) { const lim = new Date(erp.dateDocument); lim.setMonth(lim.getMonth() + 6); if (lim.getTime() < dateRef) a.push("L'état des risques et pollutions a plus de 6 mois : il faut le refaire avant la signature."); }
  const dpe = ps.filter(p => p.type === 'DPE' && p.dateDocument).sort((x, y) => y.dateDocument - x.dateDocument)[0];
  if (dpe) {
    const d = new Date(dpe.dateDocument), lim = new Date(d); lim.setFullYear(lim.getFullYear() + 10);
    if (d < new Date(2018, 0, 1)) lim.setTime(new Date(2022, 11, 31).getTime()); else if (d < new Date(2021, 6, 1)) lim.setTime(new Date(2024, 11, 31).getTime());
    if (lim.getTime() < dateRef) a.push(`Le DPE n'est plus valable depuis le ${L.dateFr(lim.getTime())} : il faut en faire réaliser un nouveau.`);
  }
  return a;
}
A.ajoutDocument = el => {
  const cible = el.dataset.cible, cibleId = +el.dataset.cibleId, mode = el.dataset.mode;
  const types = cible === 'lot' ? TYPES_PIECES_LOT : TYPES_PIECES_BAIL;
  const presents = new Set(Complements.pieces(cible, cibleId).map(p => p.type));
  const premier = types.find(t => !presents.has(t)) || 'Autre';
  dialogue('Type de document', choixListe('type', 'Document', types.map(t => [t, t]), premier) +
    champ('dateDocument', 'Date du document (jj/mm/aaaa)', L.dateFr(Date.now()), { aide: 'Utile pour le DPE (10 ans) et l\'état des risques (6 mois).' }),
    [{ texte: 'Annuler' }, { texte: mode === 'photo' ? 'Prendre les photos' : 'Choisir le fichier', principal: true, action: f => {
      const v = valeurs(f), d = L.parseDate(v.dateDocument);
      if (v.dateDocument.trim() && d === null) { annonce('Date invalide : utilisez le format 15/03/2025'); return false; }
      importerPiece(mode, v.type).then(async r => {
        if (!r) return;
        await Complements.sauverPiece({ cible, cibleId, type: v.type, nom: r.nom, chemin: r.chemin, dateAjout: Date.now(), dateDocument: d || 0 });
        rafraichirPieces(cible, cibleId); annonce('Document ajouté');
      }).catch(e => annonce(e.message));
    } }]);
};
A.ouvrirPiece = (el, e) => { if (e.target.closest('button')) return; const p = Complements.piece(el.dataset.id); if (p) ouvrirPiece(p.chemin); };
A.supprimerDocument = (el, e) => {
  e.stopPropagation();
  const p = Complements.piece(el.dataset.id); if (!p) return;
  confirmer('Supprimer ce document ?', `« ${p.type === 'Autre' ? p.nom : p.type} » sera effacé de l'application et de OneDrive.`, async () => {
    await Complements.supprimerPiece(p.id); rafraichirPieces(el.dataset.cible, +el.dataset.cibleId);
  });
};

// ======================= CONTRAT ET CAUTION : VERSION GÉNÉRÉE / SIGNÉE =======================
/** Ligne d'état d'un document du bail (contrat ou acte de cautionnement). */
function etatDocument(bailId, type) {
  const p = Complements.document(bailId, type);
  if (!p || (!p.cheminGenere && !p.chemin)) return 'Non généré';
  if (p.chemin) return `Signé le ${dateOuVide(p.dateSignature) || dateOuVide(p.dateAjout)}`;
  return `Généré le ${L.dateFr(p.dateGenere)}, en attente de signature`;
}
/** Section « Document » des écrans contrat et caution. */
function blocSignature(bailId, type) {
  const p = Complements.document(bailId, type);
  const signe = p && p.chemin;
  return section('Document et signature') + groupe(
    (p && p.cheminGenere ? `<div class="entre"><span>Version générée le ${L.dateFr(p.dateGenere)}</span><button class="tonal" data-action="ouvrirDocBail" data-type="${esc(type)}" data-version="genere">${ic('pdf')} Ouvrir</button></div>` : '<p class="discret">Pas encore généré : utilisez le bouton en bas de l\'écran.</p>') +
    (signe ? `<div class="bandeau positif">Signé le ${dateOuVide(p.dateSignature)}</div>
      <div class="deux"><button class="secondaire" data-action="ouvrirDocBail" data-type="${esc(type)}" data-version="signe">${ic('pdf')} Version signée</button>
      <button class="secondaire" data-action="retirerSignature" data-type="${esc(type)}">${ic('suppr')} Retirer</button></div>`
      : (p && p.cheminGenere ? `<p class="etiquette">Une fois signé, joignez le document signé :</p>
      ${champ('dateSignatureRecue', 'Date de signature (jj/mm/aaaa)', L.dateFr(Date.now()))}
      <div class="deux"><button class="secondaire" data-action="joindreSigne" data-type="${esc(type)}" data-mode="fichier">${ic('fichier')} PDF signé</button>
      <button class="secondaire" data-action="joindreSigne" data-type="${esc(type)}" data-mode="photo">${ic('photo')} Photos des pages</button></div>` : '')));
}
const bailEcran = () => +location.hash.split('/')[2];
A.ouvrirDocBail = el => { const p = Complements.document(bailEcran(), el.dataset.type); if (p) ouvrirPiece(el.dataset.version === 'signe' ? p.chemin : p.cheminGenere); };
A.joindreSigne = async el => {
  const champDate = document.querySelector('[name="dateSignatureRecue"]'), d = L.parseDate(champDate ? champDate.value : '');
  if (d === null) return annonce('Date de signature invalide : utilisez le format 15/03/2025');
  const type = el.dataset.type, bailId = bailEcran();
  try {
    const r = await importerPiece(el.dataset.mode, `${type} signé`); if (!r) return;
    const p = Complements.document(bailId, type);
    if (p.chemin) Donnees.supprimerFichier(p.chemin);
    Object.assign(p, { chemin: r.chemin, nom: r.nom, dateSignature: d });
    await Complements.sauverPiece(p);
    if (typeof sauverContrat === 'function') sauverContrat();
    rendre(true); annonce('Version signée enregistrée');
  } catch (e) { annonce(e.message); }
};
A.retirerSignature = el => confirmer('Retirer la version signée ?', 'Le document signé sera effacé ; la version générée est conservée.', async () => {
  const p = Complements.document(bailEcran(), el.dataset.type);
  Donnees.supprimerFichier(p.chemin); Object.assign(p, { chemin: '', nom: '', dateSignature: 0 });
  await Complements.sauverPiece(p); rendre(true);
}, 'Retirer');
