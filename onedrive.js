/*
 * GestionImmo PWA — connexion OneDrive (Microsoft Graph) et synchronisation.
 * Même application Azure, même dossier OneDrive et même fichier que l'application Android.
 */
'use strict';

const OneDrive = {
  AUTORITE: 'https://login.microsoftonline.com/consumers/oauth2/v2.0',
  PORTEE: 'Files.ReadWrite.AppFolder User.Read offline_access',
  GRAPH: 'https://graph.microsoft.com/v1.0',
  FICHIER: 'gestion-immo.json',

  get redirection() { return location.origin + location.pathname; },
  get identifiant() { return localStorage.getItem('od_client') || ''; },
  set identifiant(v) { localStorage.setItem('od_client', v.trim()); },
  get connecte() { return !!localStorage.getItem('od_refresh'); },
  get compte() { return localStorage.getItem('od_compte') || ''; },

  b64url(octets) { return btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  aleatoire(n) { return this.b64url(crypto.getRandomValues(new Uint8Array(n))); },

  /** Ouvre la page de connexion Microsoft (PKCE). */
  async connecter() {
    const verif = this.aleatoire(48), etat = this.aleatoire(16);
    localStorage.setItem('od_verif', verif); localStorage.setItem('od_etat', etat);
    const defi = this.b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verif)));
    const p = new URLSearchParams({
      client_id: this.identifiant, response_type: 'code', redirect_uri: this.redirection, response_mode: 'query',
      scope: this.PORTEE, code_challenge: defi, code_challenge_method: 'S256', state: etat, prompt: 'select_account'
    });
    location.href = `${this.AUTORITE}/authorize?${p}`;
  },

  /** Au chargement : termine la connexion si l'adresse contient le code renvoyé par Microsoft. */
  async traiterRetour() {
    const q = new URLSearchParams(location.search);
    if (!q.has('code') && !q.has('error')) return null;
    history.replaceState(null, '', location.pathname + location.hash);
    if (q.has('error')) throw new Error(q.get('error_description') || q.get('error'));
    if (q.get('state') !== localStorage.getItem('od_etat')) throw new Error('Réponse de connexion inattendue, recommencez');
    await this.jetons({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: this.redirection, code_verifier: localStorage.getItem('od_verif') || '' });
    const moi = await (await this.graph('GET', '/me')).json();
    const compte = [moi.displayName, moi.userPrincipalName].filter(Boolean).join(', ');
    localStorage.setItem('od_compte', compte);
    localStorage.removeItem('od_verif'); localStorage.removeItem('od_etat');
    return compte;
  },

  deconnecter() { ['od_refresh', 'od_acces', 'od_expire', 'od_compte'].forEach(k => localStorage.removeItem(k)); },

  async jetons(champs) {
    const r = await fetch(`${this.AUTORITE}/token`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.identifiant, scope: this.PORTEE, ...champs })
    });
    const j = await r.json();
    if (!r.ok) throw new Error((j.error_description || `erreur ${r.status}`).split('\n')[0]);
    localStorage.setItem('od_acces', j.access_token);
    if (j.refresh_token) localStorage.setItem('od_refresh', j.refresh_token);
    localStorage.setItem('od_expire', String(Date.now() + (j.expires_in || 3600) * 1000));
  },
  async jeton() {
    const a = localStorage.getItem('od_acces');
    if (a && Date.now() < +localStorage.getItem('od_expire') - 60000) return a;
    const rt = localStorage.getItem('od_refresh');
    if (!rt) throw new Error('Connectez-vous à OneDrive dans les réglages');
    try { await this.jetons({ grant_type: 'refresh_token', refresh_token: rt }); }
    catch (e) { this.deconnecter(); throw new Error('Connexion OneDrive expirée : reconnectez-vous dans les réglages'); }
    return localStorage.getItem('od_acces');
  },
  async graph(methode, chemin, corps, type) {
    const h = { Authorization: 'Bearer ' + await this.jeton() };
    if (type) h['Content-Type'] = type;
    const r = await fetch(chemin.startsWith('http') ? chemin : this.GRAPH + chemin, { method: methode, headers: h, body: corps });
    if (r.status === 401) { this.deconnecter(); throw new Error('Accès OneDrive refusé : reconnectez-vous dans les réglages'); }
    if (!r.ok && r.status !== 404) throw new Error(`OneDrive a répondu ${r.status}`);
    return r;
  },
  /** Contenu d'un élément du dossier de l'application (via son adresse de téléchargement). */
  async telecharger(chemin) {
    const r = await this.graph('GET', `/me/drive/special/approot:/${chemin}?select=id,@microsoft.graph.downloadUrl`);
    if (r.status === 404) return null;
    const url = (await r.json())['@microsoft.graph.downloadUrl'];
    const f = await fetch(url);
    if (!f.ok) throw new Error(`Téléchargement impossible (${f.status})`);
    return f.blob();
  },
  async envoyer(chemin, blob) {
    if (blob.size <= 4000000) {
      await this.graph('PUT', `/me/drive/special/approot:/${chemin}:/content`, blob, blob.type || 'application/octet-stream');
      return;
    }
    const s = await (await this.graph('POST', `/me/drive/special/approot:/${chemin}:/createUploadSession`,
      JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'replace' } }), 'application/json')).json();
    const taille = 327680 * 10;
    for (let debut = 0; debut < blob.size; debut += taille) {
      const morceau = blob.slice(debut, Math.min(debut + taille, blob.size));
      const r = await fetch(s.uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes ${debut}-${debut + morceau.size - 1}/${blob.size}` }, body: morceau });
      if (!r.ok) throw new Error(`Envoi interrompu (${r.status})`);
    }
  },
  async listerFichiers() {
    const res = new Map();
    let url = `/me/drive/special/approot:/fichiers:/children?$select=name,size,lastModifiedDateTime&$top=999`;
    while (url) {
      const r = await this.graph('GET', url);
      if (r.status === 404) break;
      const j = await r.json();
      (j.value || []).forEach(e => res.set(e.name, { nom: e.name, modifie: Date.parse(e.lastModifiedDateTime) || 0 }));
      url = j['@odata.nextLink'] || null;
    }
    return res;
  }
};

/** Synchronisation : même logique de décision que l'application Android (voir logique.js). */
const Synchro = {
  get derniere() { return +(localStorage.getItem('sync_derniere') || 0); },
  reinitialiser() { ['sync_empreinte', 'sync_revision', 'sync_derniere'].forEach(k => localStorage.removeItem(k)); },
  async empreinte(o) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(o)));
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  },
  _enCours: false,

  /** choix : null, 'LOCAL' (garder cet appareil) ou 'ONEDRIVE'. Retourne { type, message, appareil?, date? }. */
  async synchroniser(choix = null) {
    if (!OneDrive.connecte) return { type: 'NON_CONFIGURE' };
    if (this._enCours) return { type: 'EN_COURS' };
    this._enCours = true;
    try {
      const blob = await OneDrive.telecharger(OneDrive.FICHIER);
      const texte = blob ? await blob.text() : '';
      const distant = texte.trim() ? JSON.parse(texte) : null;
      const revDistante = distant && distant.revision ? distant.revision : null;
      const local = Donnees.exporter();
      let action;
      if (choix === 'LOCAL') action = 'ENVOYER';
      else if (choix === 'ONEDRIVE') action = distant ? 'RECEVOIR' : 'ENVOYER';
      else action = L.deciderSynchro(revDistante, localStorage.getItem('sync_revision'), await this.empreinte(local),
        localStorage.getItem('sync_empreinte'), Donnees.estVide());

      let message;
      if (action === 'CONFLIT') return { type: 'CONFLIT', appareil: distant.appareil || 'un autre appareil', date: distant.envoyeLe || 0 };
      if (action === 'RIEN') message = 'Données à jour';
      if (action === 'ENVOYER') {
        const revision = Donnees.uuid();
        const contenu = Object.assign({}, local, { revision, appareil: ('Version web ' + (navigator.userAgentData?.platform || navigator.platform || '')).trim(), envoyeLe: Date.now() });
        await OneDrive.envoyer(OneDrive.FICHIER, new Blob([JSON.stringify(contenu)], { type: 'application/json' }));
        localStorage.setItem('sync_empreinte', await this.empreinte(local));
        localStorage.setItem('sync_revision', revision);
        message = 'Données envoyées sur OneDrive';
      }
      if (action === 'RECEVOIR') {
        Donnees.importer(distant);
        await Donnees.enregistrer();
        localStorage.setItem('sync_empreinte', await this.empreinte(Donnees.exporter()));
        localStorage.setItem('sync_revision', revDistante);
        message = `Données mises à jour depuis OneDrive (${distant.appareil || 'autre appareil'})`;
      }
      localStorage.setItem('sync_derniere', String(Date.now()));
      let fichiers = '';
      try { fichiers = await this.synchroniserFichiers(); }
      catch (e) { fichiers = `photos et documents non synchronisés (${e.message})`; }
      return { type: action, message: [message, fichiers].filter(Boolean).join(' ; ') };
    } catch (e) {
      return { type: 'ERREUR', message: 'Synchronisation impossible : ' + e.message };
    } finally {
      this._enCours = false;
    }
  },

  async synchroniserFichiers() {
    const chemins = [...new Set(Donnees.cheminsUtilises())];
    const locaux = new Set(await Donnees.nomsFichiers());
    const distants = await OneDrive.listerFichiers();
    let envoyes = 0, recus = 0;
    for (const c of chemins) {
      const nom = Donnees.nomFichier(c);
      if (locaux.has(nom)) {
        if (!distants.has(nom)) { await OneDrive.envoyer('fichiers/' + nom, await Donnees.lireFichier(c)); envoyes++; }
      } else if (distants.has(nom)) {
        const b = await OneDrive.telecharger('fichiers/' + nom);
        if (b) { await Donnees.ecrireFichier(nom, b); recus++; }
      }
    }
    const utilises = new Set(chemins.map(c => Donnees.nomFichier(c)));
    const limite = Date.now() - 7 * 24 * 3600 * 1000;
    for (const f of distants.values()) {
      if (!utilises.has(f.nom) && f.modifie > 0 && f.modifie < limite) await OneDrive.graph('DELETE', `/me/drive/special/approot:/fichiers/${f.nom}`);
    }
    return [envoyes ? `${envoyes} fichier${envoyes > 1 ? 's' : ''} envoyé${envoyes > 1 ? 's' : ''}` : '',
      recus ? `${recus} fichier${recus > 1 ? 's' : ''} reçu${recus > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');
  }
};
