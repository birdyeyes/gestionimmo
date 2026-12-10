/* GestionImmo PWA — noyau de l'interface : composants, navigation, dialogues. */
'use strict';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = { // réglages de l'appareil
  get: (k, d) => { const v = localStorage.getItem(k); return v === null ? d : v; },
  set: (k, v) => localStorage.setItem(k, String(v))
};
const etat = {};   // état passager de l'interface (filtres, choix...)

// ---------- Icônes (Material Icons) ----------
const P = {
  retour: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  ajout: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  suppr: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  photo: 'M12 15.2A3.2 3.2 0 1 0 12 8.8a3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9z',
  galerie: 'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z',
  ok: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  rond: 'M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
  chevron: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
  accueil: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
  biens: 'M17 11V3H7v4H3v14h8v-4h2v4h8V11h-4zM7 19H5v-2h2v2zm0-4H5v-2h2v2zm0-4H5V9h2v2zm4 4H9v-2h2v2zm0-4H9V9h2v2zm0-4H9V5h2v2zm4 8h-2v-2h2v2zm0-4h-2V9h2v2zm0-4h-2V5h2v2zm4 12h-2v-2h2v2zm0-4h-2v-2h2v2z',
  personnes: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  cle: 'M12.65 10A5.99 5.99 0 0 0 7 6c-3.31 0-6 2.69-6 6s2.69 6 6 6a5.99 5.99 0 0 0 5.65-4H17v4h4v-4h2v-4H12.65zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z',
  reglages: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
  pdf: 'M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6z',
  tel: 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z',
  mail: 'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z',
  fichier: 'M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5a2.5 2.5 0 0 1 5 0v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5a2.5 2.5 0 0 0 5 0V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z',
  quittance: 'M18 17H6v-2h12v2zm0-4H6v-2h12v2zm0-4H6V7h12v2zM3 22l1.5-1.5L6 22l1.5-1.5L9 22l1.5-1.5L12 22l1.5-1.5L15 22l1.5-1.5L18 22l1.5-1.5L21 22V2l-1.5 1.5L18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2 4.5 3.5 3 2v20z',
  document: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  banque: 'M4 10v7h3v-7H4zm6 0v7h3v-7h-3zM2 22h19v-3H2v3zm14-12v7h3v-7h-3zm-4.5-9L2 6v2h19V6l-9.5-5z',
  ajoutPersonne: 'M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  fermer: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  liste: 'M22 7h-9v2h9V7zm0 8h-9v2h9v-2zM5.54 11 2 7.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 11zm0 8L2 15.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 19z'
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

// ---------- Composants ----------
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const enTete = (titre, sous = '') => `<header class="entete"><h1>${esc(titre)}</h1>${sous ? `<p>${esc(sous)}</p>` : ''}</header>`;
const section = t => `<h2 class="section">${esc(t)}</h2>`;
const groupe = contenu => `<div class="groupe">${contenu}</div>`;
const ligne = (lib, val, cls = '') => `<div class="ligne"><span>${esc(lib)}</span><b class="${cls}">${esc(val)}</b></div>`;
const pastille = (t, cls = '') => `<span class="pastille ${cls}">${esc(t)}</span>`;
const pastilleEnCours = () => pastille('En cours', 'positif');
const avatar = (t, cls = '') => {
  const ini = String(t || '').split(/[ -]/).filter(Boolean).slice(0, 2).map(m => m[0].toUpperCase()).join('') || '?';
  return `<span class="avatar ${cls}">${esc(ini)}</span>`;
};
const image = (chemin, cls = '') => `<span class="image ${cls}">${chemin ? `<img alt="" data-fichier="${esc(chemin)}">` : ''}</span>`;
/** Liste groupée : lignes [{titre, sous, debut, fin, action, attrs}] */
const liste = lignes => lignes.length ? `<div class="liste">${lignes.map(l => `
  <div class="rangee" ${l.action ? `data-action="${l.action}"` : ''} ${l.attrs || ''}>
    ${l.debut ? `<div class="debut">${l.debut}</div>` : ''}
    <div class="texte"><b>${esc(l.titre)}</b>${l.sous ? `<span>${esc(l.sous).replace(/\n/g, '<br>')}</span>` : ''}</div>
    ${l.fin ? `<div class="fin">${l.fin}</div>` : ''}
  </div>`).join('')}</div>` : '';
const tuile = (lib, val, detail = '', cls = '', attrs = '') =>
  `<div class="tuile ${cls}" ${attrs}><span>${esc(lib)}</span><b>${esc(val)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</div>`;
/** Champ de formulaire. o : {type, suffixe, erreur, multi, mode, attrs, aide} */
const champ = (nom, label, valeur, o = {}) => `
  <label class="champ ${o.erreur ? 'erreur' : ''}">
    <span>${esc(label)}</span>
    <div class="saisie">
      ${o.multi ? `<textarea name="${nom}" rows="3" ${o.attrs || ''}>${esc(valeur)}</textarea>`
    : `<input name="${nom}" type="${o.type || 'text'}" value="${esc(valeur)}" ${o.mode ? `inputmode="${o.mode}"` : ''} ${o.attrs || ''}>`}
      ${o.suffixe ? `<em>${esc(o.suffixe)}</em>` : ''}
    </div>
    <small class="message">${esc(o.erreur || o.aide || '')}</small>
  </label>`;
const nombre = (nom, label, v, suffixe = '€', attrs = '') => champ(nom, label, L.versTexte(v), { mode: 'decimal', suffixe, attrs });
const choixListe = (nom, label, options, choisi, attrs = '') => `
  <label class="champ"><span>${esc(label)}</span><div class="saisie"><select name="${nom}" ${attrs}>
  ${options.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(choisi) ? 'selected' : ''}>${esc(t)}</option>`).join('')}
  </select></div></label>`;
const segments = (action, options, choisi, attrs = '') => `<div class="segments">${options.map(([v, t]) =>
  `<button type="button" class="${String(v) === String(choisi) ? 'choisi' : ''}" data-action="${action}" data-valeur="${esc(v)}" ${attrs}>${esc(t)}</button>`).join('')}</div>`;
const puces = (action, options, choisi, attrs = '') => `<div class="puces">${options.map(o =>
  `<button type="button" class="puce ${o === choisi ? 'choisi' : ''}" data-action="${action}" data-valeur="${esc(o)}" ${attrs}>${esc(o)}</button>`).join('')}</div>`;
const barre = (titre, actions = '') => `<div class="barre"><button class="icone" data-action="retour" aria-label="Retour">${ic('retour')}</button><h1>${esc(titre)}</h1><div class="actions">${actions}</div></div>`;
const boutonIcone = (icone, action, label, attrs = '') => `<button class="icone" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${ic(icone)}</button>`;
const enregistrer = (action, texte = 'Enregistrer', actif = true) => `<div class="pied"><button class="principal" data-action="${action}" ${actif ? '' : 'disabled'}>${esc(texte)}</button></div>`;
const invitation = (icone, titre, msg) => `<div class="invitation"><span>${ic(icone)}</span><h3>${esc(titre)}</h3><p>${esc(msg)}</p></div>`;
const fab = (icone, texte, action) => `<button class="fab" data-action="${action}">${ic(icone)}<span>${esc(texte)}</span></button>`;

/** Valeurs d'un formulaire (champs nommés) dans le conteneur. */
const valeurs = (racine = document) => {
  const o = {};
  racine.querySelectorAll('input[name], select[name], textarea[name]').forEach(e => { o[e.name] = e.type === 'checkbox' ? e.checked : e.value; });
  return o;
};

// ---------- Messages et dialogues ----------
function annonce(msg) {
  const t = document.createElement('div');
  t.className = 'annonce'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('visible'), 10);
  setTimeout(() => { t.classList.remove('visible'); setTimeout(() => t.remove(), 400); }, 3500);
}
/** Dialogue : boutons [{texte, action(fond), principal, danger}] ; action retourne false pour garder ouvert. */
function dialogue(titre, corps, boutons) {
  const f = document.createElement('div');
  f.className = 'fond-dialogue';
  f.innerHTML = `<div class="dialogue" role="dialog"><h3>${esc(titre)}</h3><div class="corps">${corps}</div>
    <div class="boutons">${boutons.map((b, i) => `<button data-i="${i}" class="${b.principal ? 'principal' : ''} ${b.danger ? 'danger' : ''}">${esc(b.texte)}</button>`).join('')}</div></div>`;
  f.addEventListener('click', e => {
    if (e.target === f) { f.remove(); return; }
    const b = e.target.closest('.boutons button');
    if (!b) return;
    const r = boutons[+b.dataset.i].action?.(f);
    if (r !== false) f.remove();
  });
  document.body.appendChild(f);
  return f;
}
const confirmer = (titre, msg, ok, texte = 'Supprimer') =>
  dialogue(titre, `<p>${esc(msg)}</p>`, [{ texte: 'Annuler' }, { texte, danger: true, action: ok }]);
function visionneuse(chemin, supprimer) {
  const f = dialogue('', `<img class="plein" alt="" data-fichier="${esc(chemin)}">`,
    [...(supprimer ? [{ texte: 'Supprimer la photo', danger: true, action: supprimer }] : []), { texte: 'Fermer', principal: true }]);
  f.classList.add('noir'); hydraterImages(f);
}
async function hydraterImages(racine = document) {
  for (const img of racine.querySelectorAll('img[data-fichier]:not([src])')) {
    const u = await Donnees.urlFichier(img.dataset.fichier);
    if (u) img.src = u; else img.closest('.image')?.classList.add('absente');
  }
}

/** Choix d'un fichier (appareil photo ou galerie/fichier) : retourne une promesse du File choisi. */
function choisirFichier(accept, capture) {
  return new Promise(ok => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    if (capture) i.setAttribute('capture', 'environment');
    i.onchange = () => ok(i.files[0] || null);
    i.click();
  });
}

// ---------- Navigation ----------
const ONGLETS = [['accueil', 'Accueil', 'accueil'], ['biens', 'Biens', 'biens'], ['locataires', 'Locataires', 'personnes'], ['baux', 'Baux', 'cle'], ['reglages', 'Réglages', 'reglages']];
const ECRANS = {};   // rempli par les fichiers d'écrans
const aller = h => { location.hash = h; };

function rendre(garderDefilement = false) {
  const y = window.scrollY;
  const [route, ...args] = (location.hash.replace(/^#\/?/, '') || 'accueil').split('/');
  const ecran = ECRANS[route] || ECRANS.accueil;
  document.body.dataset.ecran = route;
  $('#ecran').innerHTML = ecran(...args.map(a => isNaN(+a) ? a : +a));
  const racine = ONGLETS.some(o => o[0] === route) || !route;
  $('#navigation').hidden = !racine;
  $('#navigation').innerHTML = ONGLETS.map(([r, t, i]) =>
    `<a href="#/${r}" class="${(route || 'accueil') === r ? 'actif' : ''}"><span>${ic(i)}</span>${t}</a>`).join('');
  window.scrollTo(0, garderDefilement ? y : 0);
  hydraterImages();
  if (ECRANS['apres_' + route]) ECRANS['apres_' + route](...args.map(a => isNaN(+a) ? a : +a));
}

// ---------- Actions (délégation d'événements) ----------
const A = {};      // actions au clic : A.nom(element, evenement)
const S = {};      // actions à la saisie : S.nom(element)
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el || !A[el.dataset.action]) return;
  e.preventDefault();
  A[el.dataset.action](el, e);
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-saisie]');
  if (el && S[el.dataset.saisie]) S[el.dataset.saisie](el, e);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  if (el && S[el.dataset.change]) S[el.dataset.change](el, e);
});
A.retour = () => history.length > 1 ? history.back() : aller('#/accueil');
A.aller = el => aller(el.dataset.cible);

// Téléphone : mise en forme pendant la saisie ; e-mail : contrôle
S.tel = el => {
  const f = L.formaterTelephone(el.value);
  if (el.value !== f) el.value = f;
  marquer(el, L.telephoneValide(el.value) ? '' : 'Numéro incomplet : 06 12 34 56 78 ou +33 6 12 34 56 78');
};
S.email = el => marquer(el, L.emailValide(el.value) ? '' : 'Adresse invalide : attendu nom@domaine.fr');
function marquer(el, erreur) {
  const c = el.closest('.champ');
  c.classList.toggle('erreur', !!erreur);
  c.querySelector('.message').textContent = erreur;
}
const champTel = (nom, label, v) => champ(nom, label, L.formaterTelephone(v), { type: 'tel', mode: 'tel', attrs: 'data-saisie="tel"', erreur: L.telephoneValide(v) ? '' : 'Numéro incomplet' });
const champEmail = (nom, label, v) => champ(nom, label, v, { type: 'email', mode: 'email', attrs: 'data-saisie="email" autocapitalize="off"' });
const coordonneesValides = v => L.telephoneValide(v.telephone || '') && L.emailValide(v.email || '');

// ---------- Aides métier ----------
const nomComplet = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '?';
const libelleLot = lot => { if (!lot) return '?'; const b = Donnees.get('biens', lot.bienId); return `${b ? b.nom : '?'} – ${lot.nom}`; };
const bailleur = () => ({ nom: R.get('bailleur_nom', ''), adresse: R.get('bailleur_adresse', '') });
const tauxIndexation = () => +R.get('taux_indexation', 2);
const hypotheses = () => [+R.get('revalorisation', 1), +R.get('frais_revente', 5)];
const titreEdl = t => t === 'ENTREE' ? "État des lieux d'entrée" : 'État des lieux de sortie';
const loyersBien = bienId => {
  // Un seul bail par lot : celui en vigueur, sinon le prochain à venir (pas l'ancien et le nouveau ensemble)
  const baux = Donnees.t('baux');
  return Donnees.t('lots').filter(l => l.bienId === bienId).reduce((t, l) => { const b = L.bailDeReference(l.id, baux); return t + (b ? b.loyerHC : 0); }, 0);
};
function bilanDuBien(bien) {
  if (!(bien.prixAchat > 0)) return null;
  const lots = new Set(Donnees.t('lots').filter(l => l.bienId === bien.id).map(l => l.id));
  const baux = Donnees.t('baux').filter(b => lots.has(b.lotId));
  const ids = new Set(baux.map(b => b.id));
  const [reval, frais] = hypotheses();
  return L.calculerBilan(bien, baux, Donnees.t('paiements').filter(p => ids.has(p.bailId)),
    Donnees.t('prets').filter(p => p.bienId === bien.id), tauxIndexation(), reval, frais);
}
async function enregistrerEtRendre(hash) {
  await Donnees.enregistrer();
  if (hash) aller(hash); else rendre(true);
}
