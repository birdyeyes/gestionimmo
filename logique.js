/*
 * GestionImmo PWA — calculs (identiques à l'application Android).
 * Fichier sans dépendance : utilisable dans le navigateur et testable avec Node.
 */
'use strict';

const L = {};

// ---------- Formats ----------
L.arrondi2 = v => Math.round(v * 100) / 100;
const fmtEuros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
L.euros = v => fmtEuros.format(v || 0);
L.pourcent = v => (v || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';
L.deux = n => String(n).padStart(2, '0');
L.dateFr = ms => { const d = new Date(ms); return `${L.deux(d.getDate())}/${L.deux(d.getMonth() + 1)}/${d.getFullYear()}`; };
/** jj/mm/aaaa → millisecondes (minuit local), ou null si invalide. */
L.parseDate = t => {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(t || '');
  if (!m) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1]);
  return (d.getDate() === +m[1] && d.getMonth() === +m[2] - 1) ? d.getTime() : null;
};
L.versNombre = t => { const v = parseFloat(String(t ?? '').replace(',', '.').trim()); return isNaN(v) ? 0 : v; };
L.versTexte = v => (!v ? '' : String(v).replace('.', ','));
L.MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
L.MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

// ---------- Rentabilité, révision, régularisation ----------
L.calculerRentabilite = (bien, loyersMensuelsHC) => {
  const cout = bien.prixAchat + bien.fraisAcquisition + bien.travaux;
  const loyers = loyersMensuelsHC * 12;
  const charges = bien.taxeFonciere + bien.assurance + bien.chargesNonRecuperables + bien.fraisGestion;
  return {
    coutTotal: cout, loyersAnnuels: loyers, chargesAnnuelles: charges,
    brute: cout > 0 ? loyers / cout * 100 : 0,
    nette: cout > 0 ? (loyers - charges) / cout * 100 : 0
  };
};
L.calculerRevision = (loyer, indiceBase, nouvelIndice) =>
  (indiceBase <= 0 || nouvelIndice <= 0) ? null :
    { nouveauLoyer: L.arrondi2(loyer * nouvelIndice / indiceBase), variationPourcent: (nouvelIndice / indiceBase - 1) * 100 };
L.calculerRegularisation = (provision, mois, reelles) => {
  const p = provision * mois;
  return { provisionsPayees: L.arrondi2(p), solde: L.arrondi2(reelles - p) };
};

// ---------- Impayés (premier mois au prorata) ----------
L.prorataPremierMois = dateDebut => {
  const d = new Date(dateDebut);
  const jours = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return (jours - d.getDate() + 1) / jours;
};
/** Part du mois idx (année × 12 + mois) couverte par la période [debut, fin[ ; fin = 0 : sans fin. */
L.partMois = (debut, fin, idx) => {
  const a = Math.floor(idx / 12), m = idx % 12;
  const d0 = new Date(a, m, 1).getTime(), d1 = new Date(a, m + 1, 1).getTime();
  const s = Math.max(debut, d0), e = Math.min(fin > 0 ? fin : Infinity, d1);
  if (e <= s) return 0;
  return Math.round((e - s) / 864e5) / Math.round((d1 - d0) / 864e5);
};
/**
 * Fin implicite d'un bail : le début du bail suivant sur le même lot (0 s'il n'y en a pas).
 * Permet de créer le bail du nouveau locataire à l'avance sans compter deux loyers pour le même lot.
 */
L.finBail = (b, baux) => {
  const suivants = baux.filter(x => x.id !== b.id && x.lotId === b.lotId && x.dateDebut > b.dateDebut).map(x => x.dateDebut);
  return suivants.length ? Math.min(...suivants) : 0;
};
/** Bail en vigueur à la date t : actif, commencé, et pas encore remplacé par le bail suivant du lot. */
L.enVigueur = (b, baux, t = Date.now()) => b.actif && b.dateDebut <= t && !(L.finBail(b, baux) > 0 && L.finBail(b, baux) <= t);
/** Bail qui donne le loyer d'un lot : celui en vigueur, sinon le prochain bail actif à venir. */
L.bailDeReference = (lotId, baux, t = Date.now()) => {
  const du = baux.filter(b => b.lotId === lotId && b.actif);
  const v = du.filter(b => L.enVigueur(b, baux, t)).sort((x, y) => y.dateDebut - x.dateDebut)[0];
  return v || du.filter(b => b.dateDebut > t).sort((x, y) => x.dateDebut - y.dateDebut)[0] || null;
};
/** Loyers et provisions exigibles (le 1er du mois) jusqu'à aujourd'hui, au prorata du premier et du dernier mois. */
L.calculerImpaye = (dateDebut, loyerHC, provision, totalPaye, maintenant = Date.now(), fin = 0) => {
  if (dateDebut > maintenant) return { moisEchus: 0, attendu: 0, paye: L.arrondi2(totalPaye), reste: L.arrondi2(-totalPaye) };
  const dernier = L.indexMois(fin > 0 ? Math.min(maintenant, fin - 1) : maintenant);
  let parts = 0, mois = 0;
  for (let idx = L.indexMois(dateDebut); idx <= dernier; idx++) { const p = L.partMois(dateDebut, fin, idx); if (p > 0) { parts += p; mois++; } }
  const attendu = L.arrondi2(parts * (loyerHC + provision));
  return { moisEchus: mois, attendu, paye: L.arrondi2(totalPaye), reste: L.arrondi2(attendu - totalPaye) };
};

// ---------- Projection des loyers ----------
L.indexMois = ms => { const d = new Date(ms); return d.getFullYear() * 12 + d.getMonth(); };
L.loyerHCProjete = (b, cible, actuel, taux) => {
  const debut = L.indexMois(b.dateDebut);
  let rev = 0;
  for (let i = actuel + 1; i <= cible; i++) if (i > debut && (i - debut) % 12 === 0) rev++;
  return b.loyerHC * Math.pow(1 + taux / 100, rev);
};
L.projeterLoyers = (baux, taux, nbMois = 12, maintenant = Date.now()) => {
  const actuel = L.indexMois(maintenant);
  const res = [];
  for (let k = 0; k < nbMois; k++) {
    const cible = actuel + k;
    let hc = 0, ch = 0;
    baux.filter(b => b.actif).forEach(b => {
      const part = L.partMois(b.dateDebut, L.finBail(b, baux), cible);
      if (part > 0) {
        hc += L.loyerHCProjete(b, cible, actuel, taux) * part;
        ch += b.provisionCharges * part;
      }
    });
    res.push({ annee: Math.floor(cible / 12), mois: cible % 12, loyersHC: L.arrondi2(hc), charges: L.arrondi2(ch), total: L.arrondi2(hc) + L.arrondi2(ch) });
  }
  return res;
};
L.prochainAnniversaire = (dateDebut, maintenant = Date.now()) => {
  const auj = new Date(maintenant); auj.setHours(0, 0, 0, 0);
  const d = new Date(dateDebut);
  const a = new Date(auj.getFullYear(), d.getMonth(), d.getDate());
  if (a < auj) a.setFullYear(a.getFullYear() + 1);
  const premier = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate());
  return (a < premier ? premier : a).getTime();
};

// ---------- Crédit ----------
L.mensualite = (capital, taux, duree) => {
  if (capital <= 0 || duree <= 0) return 0;
  const r = taux / 100 / 12;
  return r === 0 ? capital / duree : capital * r / (1 - Math.pow(1 + r, -duree));
};
L.echeancier = p => {
  const m = L.mensualite(p.capital, p.tauxAnnuel, p.dureeMois);
  const r = p.tauxAnnuel / 100 / 12;
  const idx0 = L.indexMois(p.dateDebut);
  let restant = p.capital;
  const res = [];
  for (let k = 1; k <= p.dureeMois; k++) {
    const interets = restant * r;
    const capital = k === p.dureeMois ? restant : m - interets;
    restant = Math.max(0, restant - capital);
    const idx = idx0 + k - 1;
    res.push({ numero: k, annee: Math.floor(idx / 12), mois: idx % 12, interets, capital, assurance: p.assuranceMensuelle, restant });
  }
  return res;
};
L.situationCredit = (prets, maintenant = Date.now()) => {
  const actuel = L.indexMois(maintenant);
  let i = 0, c = 0, a = 0, mens = 0, restant = 0;
  prets.forEach(p => {
    const ech = L.echeancier(p);
    ech.forEach(e => {
      const idx = e.annee * 12 + e.mois;
      if (idx >= actuel && idx < actuel + 12) { i += e.interets; c += e.capital; a += e.assurance; }
      if (idx === actuel) mens += e.interets + e.capital + e.assurance;
    });
    const passees = ech.filter(e => e.annee * 12 + e.mois < actuel);
    if (passees.length) restant += passees[passees.length - 1].restant;
    else if (ech.length && ech[0].annee * 12 + ech[0].mois >= actuel) restant += p.capital;
  });
  const s = {
    interets12: L.arrondi2(i), capital12: L.arrondi2(c), assurance12: L.arrondi2(a),
    mensualiteActuelle: L.arrondi2(mens), capitalRestant: L.arrondi2(restant),
    capitalEmprunte: L.arrondi2(prets.reduce((t, p) => t + p.capital, 0))
  };
  s.annuite12 = s.interets12 + s.capital12 + s.assurance12;
  return s;
};
L.rentabiliteAvecCredit = (cout, loyers, charges, cr) => ({
  cashFlowMensuel: L.arrondi2((loyers - charges - cr.annuite12) / 12),
  netteApresCredit: L.arrondi2(cout > 0 ? (loyers - charges - cr.interets12 - cr.assurance12) / cout * 100 : 0),
  apport: L.arrondi2(Math.max(0, cout - cr.capitalEmprunte))
});
L.parAnnee = p => {
  const g = new Map();
  L.echeancier(p).forEach(e => { if (!g.has(e.annee)) g.set(e.annee, []); g.get(e.annee).push(e); });
  return [...g.entries()].map(([annee, e]) => ({
    annee, interets: L.arrondi2(e.reduce((t, x) => t + x.interets, 0)), capital: L.arrondi2(e.reduce((t, x) => t + x.capital, 0)),
    assurance: L.arrondi2(e.reduce((t, x) => t + x.assurance, 0)), restantFin: L.arrondi2(e[e.length - 1].restant)
  }));
};

// ---------- Bilan d'un bien dans le temps ----------
L.calculerBilan = (bien, baux, paiements, prets, taux, revalo, frais, maintenant = Date.now()) => {
  const actuel = L.indexMois(maintenant);
  const estimee = !(bien.dateAcquisition > 0);
  let debut;
  if (!estimee) debut = L.indexMois(bien.dateAcquisition);
  else {
    const c = [...prets.map(p => L.indexMois(p.dateDebut) - 1), ...baux.map(b => L.indexMois(b.dateDebut)), ...paiements.map(p => L.indexMois(p.date))];
    debut = c.length ? Math.min(Math.min(...c), actuel) : actuel;
  }
  const cout = bien.prixAchat + bien.fraisAcquisition + bien.travaux;
  const apport = Math.max(0, cout - prets.reduce((t, p) => t + p.capital, 0));
  const chargesMois = (bien.taxeFonciere + bien.assurance + bien.chargesNonRecuperables + bien.fraisGestion) / 12;
  const echParMois = new Map();
  const echs = prets.map(p => [p, L.echeancier(p)]);
  echs.forEach(([, ech]) => ech.forEach(e => {
    const idx = e.annee * 12 + e.mois;
    echParMois.set(idx, (echParMois.get(idx) || 0) + e.capital + e.interets + e.assurance);
  }));
  const capitalRestant = idx => echs.reduce((t, [p, ech]) => {
    let r = p.capital;
    for (const e of ech) { if (e.annee * 12 + e.mois <= idx) r = e.restant; else break; }
    return t + r;
  }, 0);
  const finPrets = echs.reduce((m, [, ech]) => ech.length ? Math.max(m, ech[ech.length - 1].annee * 12 + ech[ech.length - 1].mois) : m, 0);
  const bauxParId = new Map(baux.map(b => [b.id, b]));
  const encParMois = new Map();
  paiements.forEach(pa => {
    const b = bauxParId.get(pa.bailId); if (!b) return;
    const part = b.loyerHC + b.provisionCharges > 0 ? b.loyerHC / (b.loyerHC + b.provisionCharges) : 1;
    const idx = L.indexMois(pa.date);
    encParMois.set(idx, (encParMois.get(idx) || 0) + pa.montant * part);
  });
  const valeurDepart = bien.prixAchat + bien.travaux;
  const finMin = Math.max(actuel + 120, finPrets + 12), finMax = debut + 600;
  const points = [];
  let enc = 0, dep = apport, rentable = null, venteOk = null;
  for (let idx = debut; idx <= finMax; idx++) {
    if (idx > debut) dep += chargesMois;
    dep += echParMois.get(idx) || 0;
    if (idx <= actuel) enc += encParMois.get(idx) || 0;
    else baux.filter(b => b.actif).forEach(b => {
      const part = L.partMois(b.dateDebut, L.finBail(b, baux), idx);
      if (part > 0) enc += L.loyerHCProjete(b, idx, actuel, taux) * part;
    });
    const valeur = valeurDepart * Math.pow(1 + revalo / 100, (idx - debut) / 12);
    const pt = { indexMois: idx, encaisse: L.arrondi2(enc), depense: L.arrondi2(dep), netVente: L.arrondi2(valeur * (1 - frais / 100) - capitalRestant(idx)) };
    pt.resultatSiVente = pt.encaisse - pt.depense + pt.netVente;
    points.push(pt);
    if (rentable === null && idx > debut && pt.encaisse >= pt.depense) rentable = idx;
    if (venteOk === null && pt.resultatSiVente >= 0) venteOk = idx;
    if (idx >= finMin && rentable !== null && venteOk !== null) break;
  }
  return { points, indexAujourdhui: actuel, indexRentable: rentable, indexVenteSansPerte: venteOk, dateAcquisitionEstimee: estimee };
};
L.moisCourt = idx => `${L.MOIS_COURTS[idx % 12]} ${Math.floor(idx / 12)}`;
L.echeanceBilan = (bilan, idx) => {
  if (idx === null) return ['Au-delà', `pas avant ${Math.floor(bilan.points[bilan.points.length - 1].indexMois / 12)}`];
  if (idx <= bilan.indexAujourdhui) return ['Atteint', `depuis ${L.moisCourt(idx)}`];
  const ans = Math.floor((idx - bilan.indexAujourdhui) / 12);
  return [L.moisCourt(idx), ans >= 1 ? `dans ${ans} an${ans > 1 ? 's' : ''}` : "dans moins d'un an"];
};

// ---------- Téléphone et e-mail ----------
L.brutTelephone = s => {
  const t = String(s || '').trim();
  let b = (t.startsWith('+') ? '+' : '') + t.replace(/\D/g, '');
  if (b.startsWith('0033')) b = '+33' + b.slice(4);
  if (b.startsWith('+330')) b = '+33' + b.slice(4);
  return b.slice(0, b.startsWith('+33') ? 12 : b.startsWith('+') ? 16 : 10);
};
L.formaterTelephone = s => {
  const b = L.brutTelephone(s);
  const tailles = b.startsWith('+33') ? [3, 1] : b.startsWith('+') ? [3] : [];
  let out = '', g = 0, reste = tailles.length ? tailles[0] : 2;
  for (const c of b) {
    if (reste === 0) { out += ' '; g++; reste = g < tailles.length ? tailles[g] : 2; }
    out += c; reste--;
  }
  return out;
};
L.telephoneValide = s => {
  const b = L.brutTelephone(s);
  return b === '' || /^0\d{9}$/.test(b) || /^\+33\d{9}$/.test(b) || (b.startsWith('+') && !b.startsWith('+33') && /^\+\d{8,15}$/.test(b));
};
L.emailValide = s => !String(s || '').trim() || /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(String(s).trim());

// ---------- Synchronisation : décision (identique à Android) ----------
L.deciderSynchro = (revDistante, revSync, empreinteLocale, empreinteSync, localVide) => {
  const localModifie = empreinteSync == null || empreinteLocale !== empreinteSync;
  const distantModifie = revDistante != null && revDistante !== revSync;
  if (revDistante == null) return 'ENVOYER';
  if (!distantModifie && !localModifie) return 'RIEN';
  if (!distantModifie) return 'ENVOYER';
  if (!localModifie) return 'RECEVOIR';
  if (empreinteSync == null && localVide) return 'RECEVOIR';
  return 'CONFLIT';
};

// ---------- Modèles ----------
L.ETATS_EDL = ['Neuf', 'Bon', 'Usé', 'Mauvais'];
L.ELEMENTS_COMMUNS = ['Sols', 'Murs', 'Plafond', 'Portes', 'Fenêtres / volets', 'Électricité (prises, interrupteurs)', 'Chauffage'];
L.MODELE_LOGEMENT = [
  ['Entrée', L.ELEMENTS_COMMUNS], ['Séjour', L.ELEMENTS_COMMUNS],
  ['Cuisine', [...L.ELEMENTS_COMMUNS, 'Évier / robinetterie', 'Plaques / four', 'Placards']],
  ['Chambre', [...L.ELEMENTS_COMMUNS, 'Placards']],
  ['Salle de bain', [...L.ELEMENTS_COMMUNS, 'Lavabo / robinetterie', 'Douche / baignoire', 'Ventilation']],
  ['WC', ['Sols', 'Murs', 'Plafond', 'Portes', "Cuvette / chasse d'eau"]]
];
L.TYPES_DOCUMENTS = ["Pièce d'identité", 'Justificatif de domicile', 'Contrat de travail ou attestation employeur',
  'Bulletins de salaire', "Avis d'imposition", 'Dossier du garant', 'Autre'];
L.PIECES_ATTENDUES = L.TYPES_DOCUMENTS.filter(t => t !== 'Autre' && t !== 'Dossier du garant');
L.STATUTS_CANDIDAT = ['Nouveau', 'Dossier incomplet', "À l'étude", 'Accepté', 'Refusé'];
L.SITUATIONS = ['CDI', 'CDD', 'Intérim', 'Indépendant', 'Fonctionnaire', 'Étudiant', 'Retraité'];
L.TYPES_LOT = ['Habitation', 'Commerce', 'Bureau', 'Parking', 'Cave'];
L.piecesDuDocument = t => String(t || '').split(';').map(x => x.trim()).filter(Boolean);
L.joindrePieces = p => L.TYPES_DOCUMENTS.filter(t => p.has(t)).join(';') || 'Autre';

if (typeof module !== 'undefined') module.exports = L;
