/*
 * GestionImmo PWA — données. Même structure que le fichier de sauvegarde Android (format 5),
 * ce qui permet de partager le même fichier OneDrive entre l'application Android et la PWA.
 */
'use strict';

const TABLES = ['biens', 'lots', 'locataires', 'baux', 'paiements', 'regularisations', 'revisions',
  'etatsDesLieux', 'elementsEdl', 'photosEdl', 'prets', 'candidats', 'documentsCandidats'];
const FORMAT = 5;

/** Valeurs par défaut de chaque table (les champs exigés par l'application Android). */
const MODELES = {
  biens: { nom: '', adresse: '', prixAchat: 0, fraisAcquisition: 0, travaux: 0, taxeFonciere: 0, assurance: 0, chargesNonRecuperables: 0, fraisGestion: 0, notes: '', photo: '', dateAcquisition: 0 },
  lots: { bienId: 0, nom: '', type: 'Habitation', surface: 0, etage: '' },
  locataires: { nom: '', prenom: '', telephone: '', email: '' },
  baux: { lotId: 0, locataireId: 0, dateDebut: 0, loyerHC: 0, provisionCharges: 0, depotGarantie: 0, typeIndice: 'ICC', indiceBase: 0, actif: true },
  paiements: { bailId: 0, date: 0, montant: 0, periode: '' },
  regularisations: { bailId: 0, annee: 0, moisOccupes: 12, chargesReelles: 0, provisionsPayees: 0, solde: 0 },
  revisions: { bailId: 0, date: 0, ancienLoyer: 0, nouveauLoyer: 0, ancienIndice: 0, nouvelIndice: 0 },
  etatsDesLieux: { bailId: 0, type: 'ENTREE', date: 0, compteurElec: '', compteurEauFroide: '', compteurEauChaude: '', compteurGaz: '', cles: '', observations: '' },
  elementsEdl: { edlId: 0, piece: '', element: '', etat: '', commentaire: '', ordre: 0 },
  photosEdl: { elementId: 0, chemin: '' },
  prets: { bienId: 0, libelle: '', capital: 0, tauxAnnuel: 0, dureeMois: 240, dateDebut: 0, assuranceMensuelle: 0 },
  candidats: { nom: '', prenom: '', telephone: '', email: '', lotId: null, loyerVise: 0, dateContact: 0, situation: '', employeur: '', revenusMensuels: 0, garant: '', statut: 'Nouveau', notes: '' },
  documentsCandidats: { candidatId: 0, type: 'Autre', nom: '', chemin: '', dateAjout: 0 }
};

const Donnees = {
  D: null,              // toutes les données, en mémoire
  apresModif: null,     // rappel après chaque enregistrement (rafraîchissement de l'écran)

  vide() { const o = { format: FORMAT }; TABLES.forEach(t => o[t] = []); return o; },

  // ---------- IndexedDB ----------
  _db: null,
  ouvrirBase() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((ok, ko) => {
      const r = indexedDB.open('gestionimmo', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('fichiers'); };
      r.onsuccess = () => { this._db = r.result; ok(r.result); };
      r.onerror = () => ko(r.error);
    });
  },
  async _op(store, mode, f) {
    const db = await this.ouvrirBase();
    return new Promise((ok, ko) => {
      const tx = db.transaction(store, mode);
      const req = f(tx.objectStore(store));
      tx.oncomplete = () => ok(req ? req.result : undefined);
      tx.onerror = () => ko(tx.error);
    });
  },
  async charger() {
    const d = await this._op('kv', 'readonly', s => s.get('donnees'));
    this.D = this.normaliser(d || this.vide());
  },
  async enregistrer() {
    await this._op('kv', 'readwrite', s => s.put(this.D, 'donnees'));
    if (this.apresModif) this.apresModif();
  },

  /** Complète chaque enregistrement avec les champs par défaut (fichiers d'anciennes versions). */
  normaliser(o) {
    const r = this.vide();
    TABLES.forEach(t => { r[t] = (o[t] || []).map(e => Object.assign({}, MODELES[t], e)); });
    return r;
  },

  // ---------- Accès ----------
  t(table) { return this.D[table]; },
  get(table, id) { return this.D[table].find(e => e.id === id) || null; },
  nouvelId(table) { return this.D[table].reduce((m, e) => Math.max(m, e.id), 0) + 1; },
  /** Crée ou met à jour (selon l'id) ; retourne l'enregistrement. */
  sauver(table, e) {
    const objet = Object.assign({}, MODELES[table], e);
    if (!objet.id) { objet.id = this.nouvelId(table); this.D[table].push(objet); }
    else {
      const i = this.D[table].findIndex(x => x.id === objet.id);
      if (i >= 0) this.D[table][i] = objet; else this.D[table].push(objet);
    }
    return objet;
  },

  // ---------- Suppressions en cascade (comme les clés étrangères Android) ----------
  _retirer(table, filtre) {
    const partis = this.D[table].filter(filtre);
    this.D[table] = this.D[table].filter(e => !filtre(e));
    return partis;
  },
  supprimerElementEdl(ids) {
    this._retirer('photosEdl', p => ids.has(p.elementId)).forEach(p => this.supprimerFichier(p.chemin));
    this._retirer('elementsEdl', e => ids.has(e.id));
  },
  supprimerEdl(ids) {
    const els = new Set(this.D.elementsEdl.filter(e => ids.has(e.edlId)).map(e => e.id));
    this.supprimerElementEdl(els);
    this._retirer('etatsDesLieux', e => ids.has(e.id));
  },
  supprimerBaux(ids) {
    ['paiements', 'regularisations', 'revisions'].forEach(t => this._retirer(t, e => ids.has(e.bailId)));
    this.supprimerEdl(new Set(this.D.etatsDesLieux.filter(e => ids.has(e.bailId)).map(e => e.id)));
    this._retirer('baux', b => ids.has(b.id));
  },
  supprimerLots(ids) {
    this.supprimerBaux(new Set(this.D.baux.filter(b => ids.has(b.lotId)).map(b => b.id)));
    this.D.candidats.forEach(c => { if (ids.has(c.lotId)) c.lotId = null; });
    this._retirer('lots', l => ids.has(l.id));
  },
  supprimerBien(id) {
    const b = this.get('biens', id); if (b && b.photo) this.supprimerFichier(b.photo);
    this.supprimerLots(new Set(this.D.lots.filter(l => l.bienId === id).map(l => l.id)));
    this._retirer('prets', p => p.bienId === id);
    this._retirer('biens', b => b.id === id);
  },
  supprimerLocataire(id) {
    this.supprimerBaux(new Set(this.D.baux.filter(b => b.locataireId === id).map(b => b.id)));
    this._retirer('locataires', l => l.id === id);
  },
  supprimerCandidat(id) {
    this._retirer('documentsCandidats', d => d.candidatId === id).forEach(d => this.supprimerFichier(d.chemin));
    this._retirer('candidats', c => c.id === id);
  },

  // ---------- Export / import (format de l'application Android) ----------
  exporter() {
    const o = { format: FORMAT };
    TABLES.forEach(t => { o[t] = this.D[t].slice().sort((a, b) => a.id - b.id); });
    return o;
  },
  /** Remplace toutes les données ; les chemins de fichiers sont ramenés à « photos/… » ou « documents/… ». */
  importer(o) {
    if (![1, 2, 3, 4, 5].includes(o.format)) throw new Error('Fichier de sauvegarde non reconnu');
    const n = this.normaliser(o);
    const loc = c => !c ? '' : (c.includes('documents/') ? 'documents/' : 'photos/') + c.split('/').pop();
    n.biens.forEach(b => b.photo = loc(b.photo));
    n.photosEdl.forEach(p => p.chemin = loc(p.chemin));
    n.documentsCandidats.forEach(d => d.chemin = loc(d.chemin));
    this.D = n;
  },
  estVide() { return !this.D.biens.length && !this.D.locataires.length && !this.D.candidats.length; },

  // ---------- Fichiers (photos, documents) ----------
  _urls: new Map(),
  nomFichier(chemin) { return String(chemin || '').split('/').pop(); },
  async lireFichier(chemin) {
    if (!chemin) return null;
    return (await this._op('fichiers', 'readonly', s => s.get(this.nomFichier(chemin)))) || null;
  },
  async ecrireFichier(nom, blob) { await this._op('fichiers', 'readwrite', s => s.put(blob, nom)); },
  async nomsFichiers() { return (await this._op('fichiers', 'readonly', s => s.getAllKeys())) || []; },
  supprimerFichier(chemin) {
    const nom = this.nomFichier(chemin); if (!nom) return;
    this._op('fichiers', 'readwrite', s => s.delete(nom));
    if (this._urls.has(nom)) { URL.revokeObjectURL(this._urls.get(nom)); this._urls.delete(nom); }
  },
  async urlFichier(chemin) {
    const nom = this.nomFichier(chemin);
    if (!nom) return null;
    if (this._urls.has(nom)) return this._urls.get(nom);
    const b = await this.lireFichier(chemin); if (!b) return null;
    const u = URL.createObjectURL(b); this._urls.set(nom, u); return u;
  },
  /** Tous les chemins de fichiers référencés par les données. */
  cheminsUtilises() {
    return [...this.D.biens.map(b => b.photo), ...this.D.photosEdl.map(p => p.chemin), ...this.D.documentsCandidats.map(d => d.chemin)].filter(Boolean);
  },
  uuid() { return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); },

  /** Photo réduite à 1600 px, remise à l'endroit, en JPEG. Retourne son chemin. */
  async importerPhoto(fichier) {
    const img = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
    const e = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * e); c.height = Math.round(img.height * e);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
    const nom = `photo-${this.uuid()}.jpg`;
    await this.ecrireFichier(nom, blob);
    return 'photos/' + nom;
  },
  async importerDocument(fichier) {
    const ext = (fichier.name.includes('.') ? fichier.name.split('.').pop() : 'bin').toLowerCase();
    const nom = `doc-${this.uuid()}.${ext}`;
    await this.ecrireFichier(nom, fichier);
    return 'documents/' + nom;
  }
};
