/*
 * GestionImmo PWA — contrat de location d'un logement vide (résidence principale).
 * Contenu conforme au contrat type du décret n° 2015-587 du 29 mai 2015 (loi n° 89-462 du 6 juillet 1989),
 * avec les mentions ajoutées depuis : performance énergétique et dépenses d'énergie (loi Climat et résilience),
 * clause résolutoire à six semaines (loi du 27 juillet 2023).
 *
 * Les montants, dates et indice viennent de la fiche du bail ; l'identité du bailleur, des Réglages.
 * Les compléments propres au contrat (description du logement, annexes...) sont enregistrés
 * sur l'appareil (clé « contrat_bail_<id> »), sans modifier le fichier partagé avec l'application Android.
 */
'use strict';

// ======================= MONTANTS EN LETTRES =======================
L.enLettres = n => {
  const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize',
    'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
  const D = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
  const moinsDeCent = (x, final = true) => {
    if (x < 20) return U[x];
    const d = Math.floor(x / 10), u = x % 10;
    if (d === 7 || d === 9) return D[d] + (d === 7 && u === 1 ? ' et ' : '-') + U[10 + u];
    if (u === 0) return D[d] + (d === 8 && final ? 's' : '');
    return D[d] + (u === 1 && d !== 8 ? ' et un' : '-' + U[u]);
  };
  const moinsDeMille = (x, final) => {        // final : le nombre n'est pas suivi de « mille »
    const c = Math.floor(x / 100), r = x % 100;
    let t = c === 0 ? '' : (c === 1 ? 'cent' : U[c] + ' cent' + (r === 0 && final ? 's' : ''));
    if (r) t += (t ? ' ' : '') + moinsDeCent(r, final);
    return t;
  };
  const entier = x => {
    if (x === 0) return 'zéro';
    const parts = [];
    const mds = Math.floor(x / 1e9), mil = Math.floor(x / 1e6) % 1000, k = Math.floor(x / 1000) % 1000, r = x % 1000;
    if (mds) parts.push(moinsDeMille(mds, true) + ' milliard' + (mds > 1 ? 's' : ''));
    if (mil) parts.push(moinsDeMille(mil, true) + ' million' + (mil > 1 ? 's' : ''));
    if (k) parts.push(k === 1 ? 'mille' : moinsDeMille(k, false) + ' mille');
    if (r) parts.push(moinsDeMille(r, true));
    return parts.join(' ');
  };
  const total = Math.round((n || 0) * 100), e = Math.floor(total / 100), c = total % 100;
  const de = (e >= 1e6 && e % 1e6 === 0) ? "d'" : '';
  let t = entier(e) + ' ' + (de ? de + 'euros' : 'euro' + (e > 1 ? 's' : ''));
  if (c) t += ' et ' + entier(c) + ' centime' + (c > 1 ? 's' : '');
  return t;
};

// ======================= DONNÉES DU CONTRAT =======================
const CT = {
  QUALITES: ['Personne physique', 'SCI familiale', 'Personne morale'],
  HABITATS: ['Immeuble collectif', 'Maison individuelle'],
  REGIMES: ['Copropriété', 'Monopropriété'],
  PERIODES: ['Avant 1949', 'De 1949 à 1974', 'De 1975 à 1989', 'De 1989 à 2005', 'Depuis 2005'],
  MODES: ['Individuel', 'Collectif'],
  DPE: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  DESTINATIONS: ['Habitation', 'Mixte'],
  TERMES: ['À échoir', 'À terme échu'],
  ANNEXES: [
    "Notice d'information relative aux droits et obligations des locataires et des bailleurs",
    'Diagnostic de performance énergétique (DPE)',
    "Constat de risque d'exposition au plomb (logement construit avant 1949)",
    "État relatif à la présence ou à l'absence d'amiante (permis de construire antérieur au 1er juillet 1997)",
    "État de l'installation intérieure d'électricité (installation de plus de 15 ans)",
    "État de l'installation intérieure de gaz (installation de plus de 15 ans)",
    'État des risques et pollutions',
    "Diagnostic bruit (zone d'exposition au bruit d'un aérodrome)",
    'Extrait du règlement de copropriété (destination, usage des parties privatives et communes, quote-part des charges)',
    "État des lieux d'entrée",
    'Acte de cautionnement',
    'Grille de vétusté'
  ],
  // Pièce du lot correspondant à chaque annexe (pour signaler celles déjà jointes au lot)
  PIECE_ANNEXE: { 0: "Notice d'information", 1: 'DPE', 2: 'Constat plomb (CREP)', 3: 'Diagnostic amiante', 4: 'Diagnostic électricité',
    5: 'Diagnostic gaz', 6: 'État des risques et pollutions', 7: 'Diagnostic bruit', 8: 'Règlement de copropriété' },
  lire: id => Complements.lire('contrats', id),
  ecrire: (id, o) => Complements.ecrire('contrats', id, o)
};

/** Contrat complet du bail : données de l'application + compléments enregistrés (ou valeurs proposées). */
function contratDuBail(b) {
  const lot = Donnees.get('lots', b.lotId), bien = lot ? Donnees.get('biens', lot.bienId) : null;
  const loc = Donnees.get('locataires', b.locataireId);
  const cand = loc ? Donnees.t('candidats').find(c => c.statut === 'Accepté' && c.nom.toLowerCase() === (loc.nom || '').toLowerCase() &&
    c.prenom.toLowerCase() === (loc.prenom || '').toLowerCase()) : null;
  const propose = {
    qualite: 'Personne physique', bailleurEmail: '', mandataire: '',
    colocataires: '', garant: cand ? cand.garant : '',
    adresse: bien ? bien.adresse : '', complement: lot && lot.etage ? `Étage : ${lot.etage}` : '',
    habitat: 'Immeuble collectif', regime: 'Copropriété', periode: '',
    surface: lot && lot.surface ? L.versTexte(lot.surface) : '', pieces: '',
    autresParties: '', equipements: '', chauffage: 'Individuel', eauChaude: 'Individuel',
    dpe: '', depensesEnergie: '', destination: 'Habitation',
    accessoires: '', communs: '', internet: '',
    zoneTendue: false, encadrement: false, loyerReference: '', loyerReferenceMajore: '', complementLoyer: '', justificationComplement: '',
    dernierLoyer: '', dateDernierLoyer: '', dateDerniereRevision: '', trimestreIrl: '',
    jourPaiement: '1', terme: 'À échoir', modePaiement: 'Virement bancaire',
    travaux: '', honoraires: '', conditions: '',
    annexes: null, lieu: '', dateSignature: L.dateFr(Date.now()), exemplaires: ''
  };
  const cau = Complements.lire('cautions', b.id);
  if (cau.nom) propose.garant = [`${cau.prenom || ''} ${cau.nom}`.trim(), (cau.adresse || '').replace(/\s*\n\s*/g, ', ')].filter(Boolean).join(', ');
  const c = Object.assign(propose, CT.lire(b.id));
  if (!Array.isArray(c.annexes)) {
    c.annexes = CT.ANNEXES.filter((a, i) => [0, 1, 6, 9].includes(i) || (i === 2 && c.periode === 'Avant 1949') || (i === 8 && c.regime === 'Copropriété') || (i === 10 && !!cau.nom));
  }
  return { c, lot, bien, loc };
}

/** Points à corriger ou à vérifier avant de faire signer. */
function alertesContrat(b, c) {
  const a = [], bl = bailleur();
  if (!bl.nom || !bl.adresse) a.push("Renseignez le nom et l'adresse du bailleur dans Réglages.");
  if (!c.adresse.trim()) a.push("Indiquez l'adresse du logement.");
  if (!(L.versNombre(c.surface) > 0)) a.push('Indiquez la surface habitable (mention obligatoire).');
  if (!(parseInt(c.pieces, 10) > 0)) a.push('Indiquez le nombre de pièces principales.');
  if (!c.periode) a.push('Choisissez la période de construction.');
  if (!c.dpe) a.push('Indiquez la classe énergétique du DPE (mention obligatoire).');
  if (c.dpe === 'G') a.push('Un logement classé G ne peut plus être proposé à la location depuis le 1er janvier 2025 (critère de décence). Pour la classe F, ce sera à partir de 2028.');
  if (b.typeIndice !== 'IRL') a.push(`Le bail utilise l'indice ${b.typeIndice} : pour un logement, la révision se fait sur l'IRL. Modifiez la fiche du bail.`);
  if (!(b.indiceBase > 0)) a.push("Renseignez l'indice IRL de référence dans la fiche du bail.");
  if (b.depotGarantie > b.loyerHC + 0.005) a.push(`Le dépôt de garantie est limité à un mois de loyer hors charges (${L.euros(b.loyerHC)}).`);
  if (!(b.loyerHC > 0)) a.push('Le loyer du bail est à zéro.');
  if (c.encadrement && L.versNombre(c.surface) > 0 && L.versNombre(c.loyerReferenceMajore) > 0) {
    const plafond = L.versNombre(c.loyerReferenceMajore) * L.versNombre(c.surface);
    const base = b.loyerHC - L.versNombre(c.complementLoyer);
    if (base > plafond + 0.005) a.push(`Hors complément, le loyer (${L.euros(base)}) dépasse le loyer de référence majoré × surface (${L.euros(plafond)}).`);
  }
  if (L.versNombre(c.complementLoyer) > 0 && !c.justificationComplement.trim()) a.push('Justifiez le complément de loyer (caractéristiques exceptionnelles du logement).');
  if (L.versNombre(c.complementLoyer) > 0 && (c.dpe === 'F' || c.dpe === 'G')) a.push("Aucun complément de loyer n'est permis pour un logement classé F ou G.");
  const j = parseInt(c.jourPaiement, 10); if (!(j >= 1 && j <= 31)) a.push('Le jour de paiement doit être compris entre 1 et 31.');
  if (L.parseDate(c.dateSignature) === null) a.push('Date de signature invalide (jj/mm/aaaa).');
  a.push(...alertesPiecesLot(b.lotId, L.parseDate(c.dateSignature) || Date.now()));
  return a;
}

const dureeAns = c => c.qualite === 'Personne morale' ? 6 : 3;
const finDuBail = (debut, ans) => { const d = new Date(debut); d.setFullYear(d.getFullYear() + ans); d.setDate(d.getDate() - 1); return d.getTime(); };
function premiereEcheance(b) {
  const d = new Date(b.dateDebut), total = b.loyerHC + b.provisionCharges;
  const jours = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return d.getDate() === 1 ? { montant: total, prorata: false } : { montant: L.arrondi2(total * (jours - d.getDate() + 1) / jours), prorata: true, jours: jours - d.getDate() + 1, sur: jours };
}

// ======================= ÉCRAN =======================
ECRANS.contrat = id => {
  const b = Donnees.get('baux', id); if (!b) return ECRANS.baux();
  const { c, lot, loc } = contratDuBail(b), bl = bailleur(), al = alertesContrat(b, c);
  const piecesLot = new Set(Complements.pieces('lot', b.lotId).map(p => p.type));
  const p = (champNom, options) => puces('choixContrat', options, c[champNom], `data-champ="${champNom}"`);
  const bascule = (nom, titre, aide) => `<label class="interrupteur"><span><b>${esc(titre)}</b><small>${esc(aide)}</small></span>
    <input type="checkbox" name="${nom}" data-change="basculeContrat" ${c[nom] ? 'checked' : ''}></label>`;
  return `<div class="page">${barre('Contrat de location', `<button class="tonal" data-action="pdfContrat">${ic('pdf')} PDF</button>`)}
    <p class="discret">Logement vide, résidence principale du locataire (loi du 6 juillet 1989, contrat type du décret du 29 mai 2015).</p>
    <div id="alertes-contrat">${blocAlertes(al)}</div>
    <div id="form-contrat" data-saisie="contrat">
    ${section('Données du bail')}${groupe(ligne('Locataire', nomComplet(loc)) + ligne('Logement', libelleLot(lot)) +
      ligne('Prise d\'effet', L.dateFr(b.dateDebut)) + ligne('Durée', `${dureeAns(c)} ans, jusqu'au ${L.dateFr(finDuBail(b.dateDebut, dureeAns(c)))}`) +
      ligne('Loyer hors charges', L.euros(b.loyerHC)) + ligne('Provision sur charges', L.euros(b.provisionCharges)) +
      ligne('Dépôt de garantie', L.euros(b.depotGarantie)) + ligne(`Indice ${b.typeIndice} de référence`, L.versTexte(b.indiceBase) || 'non renseigné') +
      `<p class="discret petit">Ces valeurs se modifient dans la <a href="#/bail-form/${id}">fiche du bail</a>.</p>`)}

    ${section('Bailleur')}${groupe(ligne('Nom', bl.nom || 'à renseigner dans Réglages') + ligne('Adresse', bl.adresse || 'à renseigner dans Réglages') +
      '<p class="etiquette">Qualité du bailleur</p>' + p('qualite', CT.QUALITES) +
      '<p class="discret petit">Bail de 3 ans pour une personne physique ou une SCI familiale, de 6 ans pour une personne morale.</p>' +
      champEmail('bailleurEmail', 'E-mail du bailleur (facultatif)', c.bailleurEmail) +
      champ('mandataire', 'Mandataire ou agence (nom, adresse, carte professionnelle), sinon vide', c.mandataire))}

    ${section('Locataires')}${groupe(champ('colocataires', 'Autres locataires signataires (conjoint, colocataires)', c.colocataires, { multi: true }) +
      champ('garant', 'Garant (nom, adresse)', c.garant, { multi: true, aide: "L'acte de cautionnement est un document séparé, signé par le garant." }))}

    ${section('Logement')}${groupe(champ('adresse', 'Adresse du logement', c.adresse, { multi: true }) +
      champ('complement', 'Bâtiment, étage, porte', c.complement) +
      '<p class="etiquette">Type d\'habitat</p>' + p('habitat', CT.HABITATS) +
      '<p class="etiquette">Régime juridique de l\'immeuble</p>' + p('regime', CT.REGIMES) +
      '<p class="etiquette">Période de construction</p>' + p('periode', CT.PERIODES) +
      `<div class="deux">${nombre('surface', 'Surface habitable', c.surface, 'm²')}${champ('pieces', 'Pièces principales', c.pieces, { mode: 'numeric' })}</div>` +
      champ('autresParties', 'Autres parties (grenier, terrasse, balcon, jardin...)', c.autresParties) +
      champ('equipements', 'Équipements (cuisine équipée, sanitaires...)', c.equipements, { multi: true }) +
      '<p class="etiquette">Chauffage</p>' + p('chauffage', CT.MODES) +
      '<p class="etiquette">Eau chaude sanitaire</p>' + p('eauChaude', CT.MODES) +
      '<p class="etiquette">Classe énergétique (DPE)</p>' + p('dpe', CT.DPE) +
      champ('depensesEnergie', 'Dépenses annuelles d\'énergie estimées (DPE)', c.depensesEnergie, { aide: 'Ex. : entre 900 € et 1 250 € par an, prix de référence 2021' }) +
      '<p class="etiquette">Destination des locaux</p>' + p('destination', CT.DESTINATIONS) +
      champ('accessoires', 'Locaux et équipements privatifs (cave, parking, garage...)', c.accessoires) +
      champ('communs', 'Parties communes (local vélos, ascenseur, espaces verts...)', c.communs) +
      champ('internet', 'Accès aux télécommunications (fibre, câble, prise téléphone...)', c.internet))}

    ${section('Loyer')}${groupe(
      bascule('zoneTendue', 'Zone tendue', "Commune de la zone d'encadrement de l'évolution des loyers à la relocation (préavis du locataire d'un mois).") +
      (c.zoneTendue ? '<p class="etiquette">Loyer du précédent locataire</p>' +
        `<div class="deux">${nombre('dernierLoyer', 'Dernier loyer acquitté', c.dernierLoyer)}${champ('dateDernierLoyer', 'Date de versement', c.dateDernierLoyer)}</div>` +
        champ('dateDerniereRevision', 'Date de la dernière révision', c.dateDerniereRevision, { aide: "À laisser vide si le logement n'était pas loué dans les 18 derniers mois." }) : '') +
      bascule('encadrement', 'Encadrement des loyers', 'Commune soumise à un loyer de référence fixé par arrêté préfectoral (Paris, Lille, Lyon, Bordeaux, Montpellier...).') +
      (c.encadrement ? `<div class="deux">${nombre('loyerReference', 'Loyer de référence', c.loyerReference, '€/m²')}${nombre('loyerReferenceMajore', 'Loyer de référence majoré', c.loyerReferenceMajore, '€/m²')}</div>` +
        nombre('complementLoyer', 'Complément de loyer (inclus dans le loyer)', c.complementLoyer) +
        champ('justificationComplement', 'Caractéristiques justifiant le complément', c.justificationComplement, { multi: true }) : '') +
      champ('trimestreIrl', 'Trimestre de référence de l\'IRL', c.trimestreIrl, { aide: `Ex. : 2e trimestre 2026 (valeur ${L.versTexte(b.indiceBase) || 'à renseigner'} reprise du bail)` }))}

    ${section('Paiement')}${groupe(`<div class="deux">${champ('jourPaiement', 'Jour de paiement', c.jourPaiement, { mode: 'numeric', suffixe: 'du mois' })}${champ('modePaiement', 'Mode de paiement', c.modePaiement)}</div>` +
      '<p class="etiquette">Paiement</p>' + p('terme', CT.TERMES))}

    ${section('Clauses complémentaires')}${groupe(
      champ('travaux', 'Travaux réalisés depuis le dernier bail (nature, montant)', c.travaux, { multi: true }) +
      champ('honoraires', 'Honoraires de location (vide : location sans intermédiaire)', c.honoraires, { multi: true }) +
      champ('conditions', 'Autres conditions particulières', c.conditions, { multi: true }))}

    ${section('Annexes')}${groupe(CT.ANNEXES.map((a, i) => {
      const joint = CT.PIECE_ANNEXE[i] ? piecesLot.has(CT.PIECE_ANNEXE[i]) : (i === 10 ? !!Complements.lire('cautions', b.id).nom : false);
      return `<label class="case"><input type="checkbox" name="annexe_${i}" ${c.annexes.includes(a) ? 'checked' : ''}> <span>${esc(a)}${joint ? ` <small class="vert">${i === 10 ? '(acte saisi)' : '(joint au lot)'}</small>` : ''}</span></label>`;
    }).join('') + `<p class="discret petit">Les diagnostics et la notice se joignent dans la <a href="#/lot-form/${lot ? lot.bienId : 0}/${b.lotId}">fiche du lot</a>.</p>`)}

    ${section('Signature')}${groupe(`<div class="deux">${champ('lieu', 'Fait à', c.lieu)}${champ('dateSignature', 'Le (jj/mm/aaaa)', c.dateSignature)}</div>` +
      champ('exemplaires', 'Nombre d\'exemplaires', c.exemplaires, { mode: 'numeric', aide: 'Vide : un par partie (bailleur + locataires).' }))}
    </div>
    ${blocSignature(id, DOC_CONTRAT)}
    <p class="discret petit">Saisie enregistrée automatiquement et synchronisée avec OneDrive. Joignez au contrat les annexes cochées, faites parapher chaque page et signer les parties, puis joignez ici la version signée.</p>
    ${enregistrer('pdfContrat', 'Générer le bail (PDF)')}</div>`;
};
const blocAlertes = al => al.length ? `<div class="bandeau alerte"><p>À vérifier avant signature :</p><ul>${al.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '<div class="bandeau positif">Toutes les mentions obligatoires sont renseignées.</div>';
const bailDuContrat = () => Donnees.get('baux', +location.hash.split('/')[2]);

/** Lit le formulaire et enregistre les compléments. */
function sauverContrat() {
  const b = bailDuContrat(); if (!b) return;
  const f = $('#form-contrat'); if (!f) return;
  const v = valeurs(f), c = CT.lire(b.id);
  Object.keys(v).forEach(k => { if (!k.startsWith('annexe_')) c[k] = v[k]; });
  c.annexes = CT.ANNEXES.filter((a, i) => v['annexe_' + i]);
  delete c.dateSignatureRecue;
  CT.ecrire(b.id, c);
  const z = $('#alertes-contrat'); if (z) z.innerHTML = blocAlertes(alertesContrat(b, contratDuBail(b).c));
}
S.contrat = () => sauverContrat();
S.basculeContrat = () => { sauverContrat(); rendre(true); };
A.choixContrat = el => {
  const b = bailDuContrat(), nom = el.dataset.champ;
  sauverContrat();
  const c = CT.lire(b.id); c[nom] = el.dataset.valeur;
  CT.ecrire(b.id, c).then(() => rendre(true));
};

// ======================= PDF =======================
A.pdfContrat = async () => {
  sauverContrat();
  const b = bailDuContrat(); if (!b) return;
  const { c, bien, loc } = contratDuBail(b), bl = bailleur();
  const al = alertesContrat(b, c);
  if (al.length && !A.pdfContrat.forcer) {
    dialogue('Contrat incomplet', `<p>${al.length} point(s) à vérifier :</p><ul>${al.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p>Générer quand même un projet de contrat ?</p>`,
      [{ texte: 'Compléter' }, { texte: 'Générer le projet', principal: true, action: () => { A.pdfContrat.forcer = true; A.pdfContrat().finally(() => { A.pdfContrat.forcer = false; }); } }]);
    return;
  }
  const doc = nouveauPdf(); if (!doc) return;
  const projet = al.length > 0;
  const M = 50, LARG = 595, HAUT = 842, BAS = 780;
  let y = 60;
  const place = h => { if (y + h > BAS) { doc.addPage(); y = 60; } };
  const texte = (t, { gras = false, taille = 10, x = M, gris = false, apres = 0 } = {}) => {
    doc.setFont('helvetica', gras ? 'bold' : 'normal'); doc.setFontSize(taille); doc.setTextColor(gris ? 90 : 0);
    const h = taille * 1.4;
    doc.splitTextToSize(txt(t), LARG - x - M).forEach(li => { place(h); doc.text(li, x, y); y += h; });
    doc.setTextColor(0); y += apres;
  };
  const titre = t => { place(44); y += 8; doc.setFillColor(230, 236, 245); doc.rect(M, y - 13, LARG - 2 * M, 20, 'F'); texte(t, { gras: true, taille: 11, x: M + 6 }); y += 4; };
  const sousTitre = t => { place(30); y += 2; texte(t, { gras: true }); };
  const puce = t => {   // tiret et retrait des lignes suivantes
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.splitTextToSize(txt(t), LARG - M - 20 - M).forEach((li, i) => { place(14); if (!i) doc.text('-', M + 10, y); doc.text(li, M + 20, y); y += 14; });
  };
  const rubrique = (lib, val, requis = false) => puce(`${lib} : ${val || (requis ? '[à compléter]' : 'néant')}`);

  const locataires = [nomComplet(loc) + (loc && loc.email ? ` (adresse électronique : ${loc.email})` : ''), ...c.colocataires.split(/\n|;/).map(s => s.trim()).filter(Boolean)];
  const ans = dureeAns(c), fin = finDuBail(b.dateDebut, ans);
  const debut = new Date(b.dateDebut), anniv = `${debut.getDate() === 1 ? '1er' : debut.getDate()} ${L.MOIS[debut.getMonth()]}`;
  const j = parseInt(c.jourPaiement, 10) || 1;
  const ech = premiereEcheance(b);
  const nbEx = parseInt(c.exemplaires, 10) || (locataires.length + 1);
  const FG = c.dpe === 'F' || c.dpe === 'G';

  // En-tête
  if (projet) texte('PROJET - document incomplet, à ne pas signer en l\'état', { gras: true, taille: 9, gris: true, apres: 4 });
  texte('CONTRAT DE LOCATION', { gras: true, taille: 20 });
  texte('Logement non meublé - résidence principale du locataire', { gras: true, taille: 12, apres: 4 });
  texte('Soumis au titre Ier de la loi n° 89-462 du 6 juillet 1989 tendant à améliorer les rapports locatifs, modifiée. Établi selon le contrat type défini par le décret n° 2015-587 du 29 mai 2015.', { gris: true, taille: 9 });

  titre('I. DÉSIGNATION DES PARTIES');
  texte('Le présent contrat est conclu entre les soussignés :', { apres: 4 });
  texte(`${bl.nom || '[nom du bailleur]'}, ${c.qualite.toLowerCase()}, demeurant ${bl.adresse || '[adresse du bailleur]'}${c.bailleurEmail ? `, adresse électronique : ${c.bailleurEmail}` : ''},`, { x: M + 10 });
  texte('désigné(e) ci-après « le bailleur » ;', { x: M + 10, apres: 4 });
  if (c.mandataire.trim()) texte(`représenté(e) par son mandataire : ${c.mandataire.trim()} ;`, { x: M + 10, apres: 4 });
  texte('et', { x: M + 10, apres: 4 });
  texte(`${locataires.join(', ')},`, { x: M + 10 });
  texte(`désigné(e)${locataires.length > 1 ? 's' : ''} ci-après « le locataire ».`, { x: M + 10, apres: 4 });
  texte('Il a été convenu ce qui suit.');

  titre('II. OBJET DU CONTRAT');
  texte('Le présent contrat a pour objet la location d\'un logement ainsi déterminé :', { apres: 2 });
  sousTitre('A. Consistance du logement');
  rubrique('Localisation', `${c.adresse.replace(/\s*\n\s*/g, ', ')}${c.complement ? ' - ' + c.complement : ''}`);
  rubrique('Type d\'habitat', c.habitat.toLowerCase());
  rubrique('Régime juridique de l\'immeuble', c.regime.toLowerCase());
  rubrique('Période de construction', (c.periode || '').toLowerCase(), true);
  rubrique('Surface habitable', L.versNombre(c.surface) > 0 ? `${L.versTexte(L.versNombre(c.surface))} mètres carrés` : '', true);
  rubrique('Nombre de pièces principales', c.pieces, true);
  rubrique('Autres parties du logement', c.autresParties);
  rubrique('Éléments d\'équipement du logement', c.equipements.replace(/\s*\n\s*/g, ' ; '));
  rubrique('Modalité de production de chauffage', c.chauffage.toLowerCase());
  rubrique('Modalité de production d\'eau chaude sanitaire', c.eauChaude === 'Individuel' ? 'individuelle' : 'collective');
  rubrique('Niveau de performance énergétique du logement (DPE)', c.dpe ? `classe ${c.dpe}` : '', true);
  rubrique('Montant estimé des dépenses annuelles d\'énergie pour un usage standard', c.depensesEnergie || 'voir le diagnostic de performance énergétique annexé');
  sousTitre('B. Destination des locaux');
  texte(c.destination === 'Mixte' ? 'Usage mixte professionnel et d\'habitation.' : 'Usage d\'habitation exclusivement.', { x: M + 10 });
  sousTitre('C. Locaux et équipements accessoires à usage privatif');
  texte(c.accessoires || 'Néant.', { x: M + 10 });
  sousTitre('D. Locaux, parties, équipements et accessoires à usage commun');
  texte(c.communs || 'Néant.', { x: M + 10 });
  sousTitre('E. Équipement d\'accès aux technologies de l\'information et de la communication');
  texte(c.internet || 'Néant.', { x: M + 10 });

  titre('III. DATE DE PRISE D\'EFFET ET DURÉE DU CONTRAT');
  rubrique('Date de prise d\'effet du contrat', L.dateFr(b.dateDebut));
  rubrique('Durée du contrat', `${ans === 3 ? 'trois' : 'six'} ans, soit jusqu'au ${L.dateFr(fin)}`);
  texte(`À défaut de congé ou de proposition de renouvellement délivrés dans les conditions de forme et de délai prévues par la loi, le contrat est reconduit tacitement pour une durée de ${ans === 3 ? 'trois' : 'six'} ans, dans les mêmes conditions.`, { apres: 3 });
  texte(`Le locataire peut mettre fin au contrat à tout moment en donnant congé par lettre recommandée avec avis de réception, acte de commissaire de justice ou remise en main propre contre récépissé, avec un préavis de ${c.zoneTendue ? 'un mois, le logement étant situé dans une zone mentionnée au premier alinéa du I de l\'article 17 de la loi du 6 juillet 1989' : 'trois mois, réduit à un mois dans les cas prévus à l\'article 15 de la loi du 6 juillet 1989 (notamment mutation, perte d\'emploi, nouvel emploi consécutif à une perte d\'emploi, état de santé, bénéficiaire du RSA ou de l\'AAH, attribution d\'un logement social)'}.`, { apres: 3 });
  texte('Le bailleur peut donner congé pour la fin du contrat, avec un préavis de six mois, soit pour reprendre le logement, soit pour le vendre, soit pour un motif légitime et sérieux, dans les conditions de l\'article 15 de la loi du 6 juillet 1989.');

  titre('IV. CONDITIONS FINANCIÈRES');
  sousTitre('A. Loyer');
  texte(`1° Le loyer mensuel est fixé à ${L.euros(b.loyerHC)} (${L.enLettres(b.loyerHC)}), hors charges.`, { apres: 3 });
  texte(`2° Le loyer ${c.zoneTendue ? 'est' : 'n\'est pas'} soumis au décret fixant annuellement le montant maximum d'évolution des loyers à la relocation.`);
  if (c.encadrement) {
    texte('Le loyer est soumis au loyer de référence majoré fixé par arrêté préfectoral :', { apres: 1 });
    rubrique('Montant du loyer de référence', L.versNombre(c.loyerReference) > 0 ? `${L.euros(L.versNombre(c.loyerReference))} par mètre carré de surface habitable` : '');
    rubrique('Montant du loyer de référence majoré', L.versNombre(c.loyerReferenceMajore) > 0 ? `${L.euros(L.versNombre(c.loyerReferenceMajore))} par mètre carré de surface habitable` : '');
    if (L.versNombre(c.complementLoyer) > 0) {
      rubrique('Complément de loyer', `${L.euros(L.versNombre(c.complementLoyer))}, inclus dans le loyer ci-dessus (loyer de base : ${L.euros(b.loyerHC - L.versNombre(c.complementLoyer))})`);
      rubrique('Caractéristiques du logement justifiant le complément de loyer', c.justificationComplement.replace(/\s*\n\s*/g, ' ; '));
    }
  } else texte('Le loyer n\'est pas soumis au loyer de référence majoré fixé par arrêté préfectoral.');
  if (c.zoneTendue) {
    texte('3° Informations relatives au loyer du précédent locataire :', { apres: 1 });
    if (L.versNombre(c.dernierLoyer) > 0) {
      rubrique('Montant du dernier loyer acquitté par le précédent locataire', L.euros(L.versNombre(c.dernierLoyer)));
      rubrique('Date de versement', c.dateDernierLoyer);
      rubrique('Date de la dernière révision du loyer', c.dateDerniereRevision);
    } else texte('Le logement n\'a pas été loué au cours des dix-huit mois précédant la signature du présent contrat.', { x: M + 10 });
  }
  y += 3;
  if (FG) texte(`${c.zoneTendue ? '4' : '3'}° Révision : le logement étant classé ${c.dpe} au diagnostic de performance énergétique, son loyer ne peut faire l'objet d'aucune révision, majoration ni réévaluation tant que ce classement demeure (article 17-1 de la loi du 6 juillet 1989).`);
  else {
    texte(`${c.zoneTendue ? '4' : '3'}° Révision : le loyer est révisé chaque année à la date anniversaire du contrat, soit le ${anniv}, en fonction de la variation de l'indice de référence des loyers (IRL) publié par l'INSEE. L'augmentation ne peut excéder la variation sur un an de l'indice du même trimestre.`, { apres: 1 });
    rubrique('Trimestre de référence de l\'IRL', c.trimestreIrl, true);
    rubrique('Valeur de l\'indice de référence', L.versTexte(b.indiceBase), true);
  }
  sousTitre('B. Charges récupérables');
  texte(`Les charges récupérables sont payées par provisions mensuelles de ${L.euros(b.provisionCharges)} (${L.enLettres(b.provisionCharges)}), avec régularisation annuelle. Un mois avant la régularisation, le bailleur communique au locataire le décompte des charges par nature et, en immeuble collectif, le mode de répartition entre les locataires ; les pièces justificatives sont tenues à sa disposition pendant six mois.`);
  sousTitre('C. Modalités de paiement');
  rubrique('Périodicité du paiement', `mensuelle, ${c.terme === 'À échoir' ? 'à échoir (payable d\'avance)' : 'à terme échu'}`);
  rubrique('Date de paiement', `le ${j === 1 ? '1er' : j} de chaque mois`);
  rubrique('Mode de paiement', c.modePaiement);
  rubrique('Montant mensuel total', `${L.euros(b.loyerHC + b.provisionCharges)} (loyer ${L.euros(b.loyerHC)} et provision sur charges ${L.euros(b.provisionCharges)})`);
  rubrique('Montant de la première échéance', ech.prorata ? `${L.euros(ech.montant)}, au prorata de ${ech.jours} jours sur ${ech.sur}` : L.euros(ech.montant));
  texte('Le bailleur est tenu de transmettre gratuitement une quittance au locataire qui en fait la demande.', { x: M + 10 });

  titre('V. TRAVAUX');
  texte(`Travaux d'amélioration ou de mise en conformité réalisés depuis la fin du dernier contrat de location ou depuis le dernier renouvellement : ${c.travaux.trim() || 'néant'}.`);

  titre('VI. GARANTIES');
  texte(`Le locataire verse au bailleur, à la signature du présent contrat, un dépôt de garantie de ${L.euros(b.depotGarantie)} (${L.enLettres(b.depotGarantie)}), qui ne peut excéder un mois de loyer hors charges et ne porte pas intérêt. Il est restitué dans un délai maximal d'un mois à compter de la remise des clés si l'état des lieux de sortie est conforme à l'état des lieux d'entrée, de deux mois dans le cas contraire, déduction faite des sommes restant dues au bailleur et dûment justifiées.`, { apres: 3 });
  if (c.garant.trim()) texte(`Les obligations du locataire sont garanties par le cautionnement de : ${c.garant.trim().replace(/\s*\n\s*/g, ', ')}, selon l'acte de cautionnement annexé.`);

  titre('VII. CLAUSE DE SOLIDARITÉ');
  texte('En cas de pluralité de locataires, ceux-ci sont tenus solidairement et indivisiblement de l\'ensemble des obligations du présent contrat. Le locataire qui donne congé reste tenu solidairement du paiement du loyer et des charges jusqu\'à la date d\'effet du congé d\'un nouveau colocataire figurant au bail ou, à défaut, pendant six mois au plus après l\'expiration du préavis (article 8-1 de la loi du 6 juillet 1989).');

  titre('VIII. CLAUSE RÉSOLUTOIRE');
  texte('Le présent contrat sera résilié de plein droit, sans qu\'il soit besoin de faire ordonner cette résiliation en justice :', { apres: 1 });
  puce('six semaines après un commandement de payer demeuré infructueux, à défaut de paiement aux termes convenus de tout ou partie du loyer et des charges dûment justifiées, ou de versement du dépôt de garantie ;');
  puce('un mois après un commandement demeuré infructueux, à défaut pour le locataire de justifier d\'une assurance contre les risques locatifs ;');
  puce('en cas de troubles de voisinage constatés par une décision de justice passée en force de chose jugée.');

  titre('IX. OBLIGATIONS DES PARTIES');
  texte('Le bailleur est tenu de remettre au locataire un logement décent, d\'en assurer la jouissance paisible, de l\'entretenir en état de servir à l\'usage prévu et d\'y faire toutes les réparations autres que locatives.', { apres: 3 });
  texte('Le locataire est tenu de payer le loyer et les charges aux termes convenus ; d\'user paisiblement des locaux suivant leur destination ; de répondre des dégradations et pertes survenant pendant la durée du contrat ; de prendre à sa charge l\'entretien courant du logement et les menues réparations définies par le décret n° 87-712 du 26 août 1987 ; de ne pas transformer les locaux sans l\'accord écrit du bailleur ; de ne pas sous-louer sans l\'accord écrit du bailleur ; de s\'assurer contre les risques locatifs et d\'en justifier lors de la remise des clés puis chaque année à la demande du bailleur.');

  titre('X. HONORAIRES DE LOCATION');
  texte(c.honoraires.trim() || 'Néant : le présent contrat est conclu directement entre le bailleur et le locataire, sans intermédiaire.');

  titre('XI. AUTRES CONDITIONS PARTICULIÈRES');
  texte(c.conditions.trim() || 'Néant.');

  titre('XII. ANNEXES');
  texte('Sont annexés et joints au présent contrat les documents suivants :', { apres: 1 });
  (c.annexes.length ? c.annexes : ['Néant']).forEach(a => puce(a));

  // Signatures
  const nbSign = locataires.length + 1;
  place(60 + Math.ceil(nbSign / 2) * 104); y += 16;
  texte(`Fait à ${c.lieu || '................................'}, le ${c.dateSignature || '..../..../........'}, en ${nbEx} exemplaires originaux, dont un remis à chacune des parties.`, { apres: 10 });
  const colonnes = [['Le bailleur', bl.nom], ...locataires.map(n => ['Le locataire', n.replace(/ \(adresse.*$/, '')])];
  const parLigne = 2, w = (LARG - 2 * M - 20) / parLigne;
  for (let i = 0; i < colonnes.length; i += parLigne) {
    place(110);
    colonnes.slice(i, i + parLigne).forEach(([qual, nom], k) => {
      const x = M + k * (w + 20);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(txt(`${qual}${nom ? ' : ' + nom : ''}`), x, y);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(90); doc.text(txt('Signature précédée de « lu et approuvé »'), x, y + 12); doc.setTextColor(0);
      doc.setDrawColor(150); doc.rect(x, y + 18, w, 70);
    });
    y += 104;
  }

  // Pied de page : pagination et paraphes
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(110);
    doc.text(txt(`Bail - ${bien ? bien.nom : ''} - ${nomComplet(loc)}`), M, HAUT - 30);
    doc.text(txt(`Paraphes : ............   Page ${i} / ${n}`), LARG - M, HAUT - 30, { align: 'right' });
    doc.setTextColor(0);
  }
  const nomPdf = `bail-${nomComplet(loc)}-${L.dateFr(b.dateDebut).split('/').reverse().join('-')}.pdf`.replace(/[^A-Za-z0-9.-]/g, '_');
  await Complements.enregistrerGenere(b.id, DOC_CONTRAT, doc.output('blob'), nomPdf);
  rendre(true);
  await partagerPdf(doc, nomPdf);
};
