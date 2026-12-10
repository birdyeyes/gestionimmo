/* GestionImmo PWA — écrans : accueil, biens, lots, prêts, bilan. */
'use strict';

// ======================= ACCUEIL =======================
ECRANS.accueil = () => {
  const D = Donnees.D, maintenant = Date.now(), auj = new Date();
  const actifs = D.baux.filter(b => b.actif);
  const lotsOccupes = new Set(actifs.filter(b => L.enVigueur(b, D.baux, maintenant)).map(b => b.lotId)).size;
  const encaisse = D.paiements.filter(p => new Date(p.date).getFullYear() === auj.getFullYear()).reduce((t, p) => t + p.montant, 0);
  const impayes = actifs.reduce((t, b) => t + Math.max(0, L.calculerImpaye(b.dateDebut, b.loyerHC, b.provisionCharges,
    D.paiements.filter(p => p.bailId === b.id).reduce((s, p) => s + p.montant, 0), maintenant, L.finBail(b, D.baux)).reste), 0);
  const taux = tauxIndexation();
  const proj = L.projeterLoyers(D.baux, taux);
  const ceMois = proj[0];
  const rentas = D.biens.map(b => [b, L.calculerRentabilite(b, loyersBien(b.id))]);
  const cout = rentas.reduce((t, [, r]) => t + r.coutTotal, 0);
  const loyers = rentas.reduce((t, [, r]) => t + r.loyersAnnuels, 0);
  const charges = rentas.reduce((t, [, r]) => t + r.chargesAnnuelles, 0);
  const hcProj = proj.reduce((t, m) => t + m.loyersHC, 0);
  const credit = L.situationCredit(D.prets);
  const rc = L.rentabiliteAvecCredit(cout, loyers, charges, credit);
  const horizon = maintenant + 90 * 864e5;
  const revisions = actifs.map(b => [b, L.prochainAnniversaire(b.dateDebut), L.finBail(b, D.baux)])
    .filter(x => x[1] <= horizon && !(x[2] > 0 && x[2] <= x[1])).map(x => [x[0], x[1]]).sort((a, b) => a[1] - b[1]);
  const pc = x => cout > 0 ? x / cout * 100 : 0;

  return `
  <div class="page">
    <header class="entete"><h1>${L.MOIS[auj.getMonth()].replace(/^./, c => c.toUpperCase())} ${auj.getFullYear()}</h1>
    ${D.biens.length ? `<p>Attendu ce mois-ci</p><div class="montant-grand">${L.euros(ceMois.total)}</div>
      ${ceMois.charges > 0 ? `<p>dont ${L.euros(ceMois.charges)} de provisions sur charges</p>` : ''}`
    : '<p>Ajoutez vos biens, lots, locataires et baux : vos loyers et votre rentabilité apparaîtront ici.</p>'}</header>
    ${panneauProjection(proj, taux)}
    <div class="tuiles">
      ${tuile('Occupation', `${lotsOccupes} / ${D.lots.length}`, D.lots.length ? `${Math.floor(lotsOccupes * 100 / D.lots.length)} % des lots loués` : 'aucun lot')}
      ${tuile('Impayés', L.euros(impayes), impayes > 0 ? 'Voir le détail' : 'Tout est à jour', impayes > 0 ? 'alerte' : 'positif', 'data-action="aller" data-cible="#/impayes"')}
      ${tuile(`Encaissé en ${auj.getFullYear()}`, L.euros(encaisse), 'paiements enregistrés')}
      ${tuile('Rentabilité nette', L.pourcent(pc(loyers - charges)), `brute ${L.pourcent(pc(loyers))}`, 'vert')}
    </div>
    ${section('Patrimoine')}
    ${groupe(ligne("Coût total d'acquisition", L.euros(cout)) + ligne('Loyers annuels hors charges', L.euros(loyers)) +
      ligne('Charges annuelles du propriétaire', L.euros(charges)) + ligne('Cash-flow annuel avant crédit et impôts', L.euros(loyers - charges)) +
      ligne('Rentabilité nette sur 12 mois projetés', L.pourcent(pc(hcProj - charges)), 'vert') +
      (D.prets.length ? ligne('Mensualités de prêts ce mois-ci', L.euros(credit.mensualiteActuelle)) + ligne('Capital restant dû', L.euros(credit.capitalRestant)) +
        ligne('Cash-flow mensuel après crédit', L.euros(rc.cashFlowMensuel), rc.cashFlowMensuel >= 0 ? 'vert' : 'rouge') +
        ligne('Rentabilité nette après crédit', L.pourcent(rc.netteApresCredit), 'vert') : ''))}
    ${rentas.length ? section('Vos biens') + rentas.map(([b, r]) => widgetBien(b, r)).join('') : ''}
    ${section('Révisions de loyer à venir')}
    ${revisions.length ? liste(revisions.map(([b, d]) => {
      const lot = Donnees.get('lots', b.lotId);
      return { titre: libelleLot(lot), sous: `Indice ${b.typeIndice}`, fin: `<b>${L.dateFr(d)}</b>`, action: 'aller', attrs: `data-cible="#/bail/${b.id}"` };
    })) : '<p class="discret">Aucune révision dans les 90 prochains jours.</p>'}
  </div>`;
};

function widgetBien(b, r) {
  const prets = Donnees.t('prets').filter(p => p.bienId === b.id);
  const cf = prets.length ? L.rentabiliteAvecCredit(r.coutTotal, r.loyersAnnuels, r.chargesAnnuelles, L.situationCredit(prets)).cashFlowMensuel : null;
  const bilan = bilanDuBien(b);
  const jalon = (t, v, cls) => `<div class="jalon ${cls}"><span>${t}</span><b>${esc(v[0])}</b><small>${esc(v[1])}</small></div>`;
  return `<div class="widget" data-action="aller" data-cible="#/bien/${b.id}">
    <div class="haut">${image(b.photo, 'vignette')}<div class="texte"><b>${esc(b.nom)}</b>
      <span>${L.euros(r.loyersAnnuels / 12)} par mois${cf !== null ? `, cash-flow ${L.euros(cf)}` : ''}</span></div>
      <div class="droite"><b class="vert">${L.pourcent(r.nette)}</b><small>nette</small></div>${ic('chevron', 'discret')}</div>
    ${bilan ? `<div class="jalons">${jalon('Revente sans perte', L.echeanceBilan(bilan, bilan.indexVenteSansPerte), 'laiton')}${jalon('Rentable', L.echeanceBilan(bilan, bilan.indexRentable), 'vert')}</div>`
      : '<p class="discret">Renseignez le prix d\'achat pour calculer les seuils de revente et de rentabilité.</p>'}
  </div>`;
}

function panneauProjection(mois, taux) {
  const max = Math.max(1, ...mois.map(m => m.total));
  const total = mois.reduce((t, m) => t + m.total, 0);
  const i = etat.moisChoisi;
  const m = i != null ? mois[i] : null;
  const l = 100 / mois.length;
  const barres = mois.map((x, k) => {
    const hL = x.loyersHC / max * 140, hC = x.charges / max * 140;
    const op = i == null || i === k ? 1 : .45;
    return `<g data-action="moisProj" data-i="${k}">
      <rect x="${k * l}%" y="0" width="${l}%" height="150" fill="${i === k ? 'rgba(255,255,255,.08)' : 'transparent'}"/>
      <rect x="${k * l + l * .12}%" y="${150 - hL - hC - (hC > 0 ? 2 : 0)}" width="${l * .76}%" height="${hC}" rx="4" class="barre-charges"/>
      <rect x="${k * l + l * .12}%" y="${150 - hL}" width="${l * .76}%" height="${hL}" rx="4" class="barre-loyer" opacity="${op}"/></g>`;
  }).join('');
  return `<div class="panneau">
    <h3>Les 12 prochains mois</h3><div class="montant-laiton">${L.euros(total)}</div>
    <p>${m ? `${L.MOIS[m.mois].replace(/^./, c => c.toUpperCase())} ${m.annee} : ${L.euros(m.total)}, dont ${L.euros(m.loyersHC)} de loyer`
      : 'loyers et provisions attendus. Touchez un mois pour le détail.'}</p>
    <svg class="histogramme" viewBox="0 0 100 150" preserveAspectRatio="none" width="100%" height="150">${barres}</svg>
    <div class="mois">${mois.map(x => `<span>${['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'aoû', 'sep', 'oct', 'nov', 'déc'][x.mois]}</span>`).join('')}</div>
    <div class="legende"><i class="pt laiton"></i>Loyers <i class="pt clair"></i>Provisions
      <button class="puce sombre" data-action="indexation">Indexation ${L.versTexte(taux) || '0'} % ${ic('edit')}</button></div>
  </div>`;
}
A.moisProj = el => { const k = +el.dataset.i; etat.moisChoisi = etat.moisChoisi === k ? null : k; rendre(true); };
A.indexation = () => dialogue('Indexation annuelle',
  `<p>Hypothèse utilisée pour la projection : le loyer hors charges augmente de ce taux à chaque date anniversaire de bail. Les provisions restent fixes.</p>
   ${champ('taux', 'Taux annuel', L.versTexte(tauxIndexation()) || '0', { mode: 'decimal', suffixe: '%' })}`,
  [{ texte: 'Annuler' }, { texte: 'Appliquer', principal: true, action: f => { R.set('taux_indexation', L.versNombre(valeurs(f).taux)); rendre(true); } }]);

// ======================= BIENS =======================
ECRANS.biens = () => {
  const D = Donnees.D;
  return `<div class="page">
    ${enTete('Biens', D.biens.length ? `${pluriel(D.biens.length, 'bien')}, ${pluriel(D.lots.length, 'lot')}` : '')}
    ${D.biens.length ? '' : invitation('biens', "Aucun bien pour l'instant", "Ajoutez votre premier bien avec le bouton en bas de l'écran, puis ses lots.")}
    ${D.biens.map(b => {
      const lots = D.lots.filter(l => l.bienId === b.id).length;
      const loyer = loyersBien(b.id);
      return `<div class="carte-bien" data-action="aller" data-cible="#/bien/${b.id}">
        ${image(b.photo, 'fond')}<div class="voile"></div>
        <span class="pastille sombre">${pluriel(lots, 'lot')}</span>
        <div class="bas"><div><h3>${esc(b.nom)}</h3>${b.adresse ? `<p>${esc(b.adresse)}</p>` : ''}</div>
        ${loyer > 0 ? `<div class="droite"><b>${L.euros(loyer)}</b><small>par mois</small></div>` : ''}</div></div>`;
    }).join('')}
    ${fab('ajout', 'Ajouter un bien', 'nouveauBien')}
  </div>`;
};
A.nouveauBien = () => aller('#/bien-form/0');

ECRANS.bien = id => {
  const b = Donnees.get('biens', id);
  if (!b) return ECRANS.biens();
  const D = Donnees.D;
  const lots = D.lots.filter(l => l.bienId === id);
  const loyers = loyersBien(id);
  const r = L.calculerRentabilite(b, loyers);
  const prets = D.prets.filter(p => p.bienId === id);
  const cr = L.situationCredit(prets);
  const rc = L.rentabiliteAvecCredit(r.coutTotal, r.loyersAnnuels, r.chargesAnnuelles, cr);
  return `<div class="page sans-marge-haut">
    <div class="heros" ${b.photo ? `data-action="voirPhotoBien" data-id="${id}"` : ''}>${image(b.photo, 'fond')}<div class="voile"></div>
      <div class="boutons-heros">${boutonIcone('retour', 'retour', 'Retour')}<span></span>
        ${boutonIcone('edit', 'aller', 'Modifier', `data-cible="#/bien-form/${id}"`)}${boutonIcone('suppr', 'supprimerBien', 'Supprimer', `data-id="${id}"`)}</div>
      <div class="bas"><h1>${esc(b.nom)}</h1>${b.adresse ? `<p>${esc(b.adresse)}</p>` : ''}</div></div>
    <div class="contenu">
      <div class="tuiles">${tuile('Loyers', L.euros(loyers), 'par mois')}${tuile('Nette', L.pourcent(r.nette), `brute ${L.pourcent(r.brute)}`, 'vert')}
      ${prets.length ? tuile('Cash-flow', L.euros(rc.cashFlowMensuel), 'par mois après crédit', rc.cashFlowMensuel >= 0 ? 'positif' : 'alerte') +
      tuile('Après crédit', L.pourcent(rc.netteApresCredit), 'nette, intérêts déduits') : ''}</div>
      ${loyers === 0 ? '<p class="discret">Aucun bail en cours sur ce bien : ajoutez un bail pour calculer la rentabilité.</p>' : ''}
      ${section('Rentabilité')}
      ${groupe(ligne("Coût total d'acquisition", L.euros(r.coutTotal)) + ligne('Loyers annuels hors charges', L.euros(r.loyersAnnuels)) +
        ligne('Charges annuelles du propriétaire', L.euros(r.chargesAnnuelles)) + ligne('Rentabilité brute', L.pourcent(r.brute)) +
        ligne('Rentabilité nette', L.pourcent(r.nette), 'vert') +
        (prets.length ? ligne('Intérêts et assurance sur 12 mois', L.euros(cr.interets12 + cr.assurance12)) + ligne('Capital remboursé sur 12 mois', L.euros(cr.capital12)) +
          ligne('Rentabilité nette après crédit', L.pourcent(rc.netteApresCredit), 'vert') + ligne('Apport personnel', L.euros(rc.apport)) : ''))}
      ${section('Financement')}
      ${liste(prets.map(p => ({
        titre: p.libelle || 'Prêt',
        sous: `${L.euros(p.capital)} à ${L.versTexte(p.tauxAnnuel) || '0'} % sur ${L.versTexte(p.dureeMois / 12)} ans\nreste dû ${L.euros(L.situationCredit([p]).capitalRestant)}`,
        debut: ic('banque', 'primaire'), fin: `<div class="droite"><b>${L.euros(L.mensualite(p.capital, p.tauxAnnuel, p.dureeMois) + p.assuranceMensuelle)}</b><small>par mois</small></div>`,
        action: 'aller', attrs: `data-cible="#/pret-form/${id}/${p.id}"`
      })))}
      <button class="secondaire large" data-action="aller" data-cible="#/pret-form/${id}/0">${ic('ajout')} ${prets.length ? 'Ajouter un autre prêt' : 'Ajouter un prêt immobilier'}</button>
      ${section('Lots')}
      ${liste(lots.map(l => ({
        titre: l.nom, sous: [l.type, l.surface > 0 ? `${L.versTexte(l.surface)} m²` : '', l.etage].filter(Boolean).join(', '),
        debut: avatar(l.nom), fin: D.baux.some(x => x.lotId === l.id && L.enVigueur(x, D.baux)) ? pastilleEnCours() : D.baux.some(x => x.lotId === l.id && x.actif && x.dateDebut > Date.now()) ? pastille('À venir', 'laiton') : pastille('Vacant'),
        action: 'aller', attrs: `data-cible="#/lot-form/${id}/${l.id}"`
      })))}
      <button class="secondaire large" data-action="aller" data-cible="#/lot-form/${id}/0">${ic('ajout')} Ajouter un lot</button>
      ${section('Bilan dans le temps')}
      ${carteBilan(b)}
      ${b.notes ? section('Notes') + `<p>${esc(b.notes).replace(/\n/g, '<br>')}</p>` : ''}
    </div></div>`;
};
A.voirPhotoBien = (el, e) => { if (e.target.closest('button')) return; visionneuse(Donnees.get('biens', +el.dataset.id).photo); };
A.supprimerBien = el => confirmer('Supprimer ce bien ?', 'Les lots, baux, paiements, prêts et états des lieux associés seront aussi supprimés.', () => {
  Donnees.supprimerBien(+el.dataset.id); enregistrerEtRendre('#/biens');
});

// ---------- Bilan : courbes encaissements / dépenses ----------
function carteBilan(b) {
  const bilan = bilanDuBien(b);
  if (!bilan) return '<p class="discret">Renseignez le prix d\'achat du bien pour afficher son bilan dans le temps.</p>';
  const [reval, frais] = hypotheses();
  const v = L.echeanceBilan(bilan, bilan.indexVenteSansPerte), r = L.echeanceBilan(bilan, bilan.indexRentable);
  etat.bilan = bilan;
  return `<div class="tuiles">${tuile('Revente sans perte', v[0], v[1], 'laiton')}${tuile('Rentable', r[0], r[1], 'positif')}</div>
  <div class="groupe">
    <p class="discret" id="lecture-bilan">Touchez ou faites glisser sur le graphique pour lire un mois.</p>
    ${graphiqueBilan(bilan)}
    <div class="legende"><i class="pt vert"></i>Encaissements <i class="pt rouge"></i>Dépenses <span class="discret">pointillés : projection</span></div>
    <button class="puce" data-action="hypotheses">Revalorisation ${L.versTexte(reval) || '0'} %/an, frais de revente ${L.versTexte(frais) || '0'} % ${ic('edit')}</button>
    ${bilan.dateAcquisitionEstimee ? '<p class="rouge petit">Date d\'acquisition non renseignée : le départ est estimé à partir du premier prêt ou bail. Indiquez-la dans la fiche du bien pour un bilan exact.</p>' : ''}
    <p class="discret petit">Rentable : les loyers encaissés depuis l'achat couvrent tout l'argent sorti (apport, charges, mensualités). Revente sans perte : vendre ce mois-là, après remboursement du prêt et frais de revente, vous rendrait au moins votre mise. Hors impôts.</p>
  </div>`;
}
function graphiqueBilan(bilan) {
  const pts = bilan.points, n = pts.length, deb = pts[0].indexMois;
  const W = 320, H = 200, mh = 22, mb = 16, md = 40, w = W - md, h = H - mh - mb;
  const max = Math.max(1, ...pts.map(p => Math.max(p.encaisse, p.depense)));
  const x = i => n <= 1 ? 0 : i / (n - 1) * w, y = v => mh + h - v / max * h;
  const iAuj = bilan.indexAujourdhui - deb;
  const chemin = (f, de, a) => { let s = ''; for (let i = Math.max(0, de); i <= Math.min(n - 1, a); i++) s += (s ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(f(pts[i])).toFixed(1); return s; };
  const k = v => Math.abs(v) >= 1000 ? `${Math.round(v / 1000)} k€` : `${Math.round(v)} €`;
  let annees = '';
  const pas = Math.max(1, Math.floor(n / 12 / 5)) * 12;
  for (let i = (12 - deb % 12) % 12; i < n; i += pas) annees += `<text x="${x(i)}" y="${H - 3}" class="axe" text-anchor="middle">${Math.floor((deb + i) / 12)}</text>`;
  const repere = (idx, cls, texte, rang) => {
    if (idx === null) return ''; const i = idx - deb; if (i < 0 || i >= n) return '';
    return `<line x1="${x(i)}" x2="${x(i)}" y1="${mh}" y2="${mh + h}" class="repere ${cls}"/><text x="${Math.min(Math.max(x(i), 20), w - 20)}" y="${9 + rang * 11}" class="axe ${cls}" text-anchor="middle">${texte}</text>`;
  };
  const proche = bilan.indexVenteSansPerte !== null && Math.abs(bilan.indexVenteSansPerte - bilan.indexAujourdhui) < n / 6;
  return `<svg class="courbes" viewBox="0 0 ${W} ${H}" data-n="${n}" data-w="${w}">
    ${[0, max / 2, max].map(v => `<line x1="0" x2="${w}" y1="${y(v)}" y2="${y(v)}" class="grille"/><text x="${w + 4}" y="${y(v) + 3}" class="axe">${k(v)}</text>`).join('')}
    ${annees}
    ${repere(bilan.indexAujourdhui, 'gris', "aujourd'hui", 0)}${repere(bilan.indexVenteSansPerte, 'laiton', 'revente', proche ? 1 : 0)}${repere(bilan.indexRentable, 'vert', 'rentable', 1)}
    <path d="${chemin(p => p.depense, 0, iAuj)}" class="trait rouge"/><path d="${chemin(p => p.depense, iAuj, n - 1)}" class="trait rouge pointille"/>
    <path d="${chemin(p => p.encaisse, 0, iAuj)}" class="trait vert"/><path d="${chemin(p => p.encaisse, iAuj, n - 1)}" class="trait vert pointille"/>
    <g id="curseur-bilan"></g>
    <rect x="0" y="0" width="${w}" height="${H}" fill="transparent" class="zone-lecture"/>
  </svg>`;
}
ECRANS.apres_bien = () => {
  const svg = document.querySelector('svg.courbes'); if (!svg) return;
  const lire = ev => {
    const bilan = etat.bilan, pts = bilan.points, n = pts.length;
    const r = svg.getBoundingClientRect(), w = +svg.dataset.w;
    const px = (ev.clientX - r.left) / r.width * 320;
    const i = Math.max(0, Math.min(n - 1, Math.round(px / w * (n - 1))));
    const p = pts[i], max = Math.max(1, ...pts.map(q => Math.max(q.encaisse, q.depense)));
    const x = i / (n - 1) * w, y = v => 22 + 162 - v / max * 162;
    svg.querySelector('#curseur-bilan').innerHTML = `<line x1="${x}" x2="${x}" y1="22" y2="184" class="curseur"/><circle cx="${x}" cy="${y(p.depense)}" r="4" class="pt-rouge"/><circle cx="${x}" cy="${y(p.encaisse)}" r="4" class="pt-vert"/>`;
    $('#lecture-bilan').textContent = `${L.MOIS[p.indexMois % 12].replace(/^./, c => c.toUpperCase())} ${Math.floor(p.indexMois / 12)} : encaissé ${L.euros(p.encaisse)}, dépensé ${L.euros(p.depense)}, résultat si vente ${L.euros(p.resultatSiVente)}`;
  };
  svg.addEventListener('pointerdown', e => { lire(e); svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') lire(e); });
};
A.hypotheses = () => {
  const [r, f] = hypotheses();
  dialogue('Hypothèses de revente', `<p>Valables pour tous les biens.</p>
    ${champ('reval', 'Revalorisation annuelle du bien', L.versTexte(r) || '0', { mode: 'decimal', suffixe: '%' })}
    ${champ('frais', 'Frais de revente (agence, diagnostics)', L.versTexte(f) || '0', { mode: 'decimal', suffixe: '%' })}`,
    [{ texte: 'Annuler' }, { texte: 'Appliquer', principal: true, action: d => { const v = valeurs(d); R.set('revalorisation', L.versNombre(v.reval)); R.set('frais_revente', L.versNombre(v.frais)); rendre(true); } }]);
};

// ---------- Formulaire du bien ----------
ECRANS['bien-form'] = id => {
  const b = id ? Donnees.get('biens', id) : null;
  const v = b || MODELES.biens;
  if (etat.photoBien === undefined || etat.photoBienPour !== id) { etat.photoBien = v.photo; etat.photoBienPour = id; }
  return `<div class="page">${barre(id ? 'Modifier le bien' : 'Nouveau bien')}
    <div class="zone-photo">${etat.photoBien ? image(etat.photoBien, 'fond') : ''}
      <div class="boutons-photo"><button class="tonal" data-action="photoBien" data-capture="1">${ic('photo')} Photo</button>
      <button class="tonal" data-action="photoBien">${ic('galerie')} Galerie</button>
      ${etat.photoBien ? '<button class="tonal" data-action="retirerPhotoBien">Retirer</button>' : ''}</div></div>
    <div id="form-bien">
    ${section('Identité')}${groupe(champ('nom', 'Nom', v.nom) + champ('adresse', 'Adresse', v.adresse))}
    ${section('Acquisition')}${groupe(champ('dateAcquisition', "Date d'acquisition (jj/mm/aaaa)", v.dateAcquisition ? L.dateFr(v.dateAcquisition) : '') +
      nombre('prixAchat', "Prix d'achat", v.prixAchat) + nombre('fraisAcquisition', "Frais d'acquisition (notaire, agence)", v.fraisAcquisition) + nombre('travaux', 'Travaux', v.travaux))}
    ${section('Charges annuelles du propriétaire')}${groupe(nombre('taxeFonciere', 'Taxe foncière', v.taxeFonciere) + nombre('assurance', 'Assurance PNO', v.assurance) +
      nombre('chargesNonRecuperables', 'Charges non récupérables', v.chargesNonRecuperables) + nombre('fraisGestion', 'Frais de gestion', v.fraisGestion))}
    ${section('Notes')}${champ('notes', 'Notes', v.notes, { multi: true })}
    </div>${enregistrer('sauverBien')}</div>`;
};
A.photoBien = async el => {
  const f = await choisirFichier('image/*', !!el.dataset.capture); if (!f) return;
  const garde = valeurs($('#form-bien'));
  etat.photoBien = await Donnees.importerPhoto(f);
  rendre(true);
  Object.entries(garde).forEach(([k, x]) => { const i = document.querySelector(`[name="${k}"]`); if (i) i.value = x; });
};
A.retirerPhotoBien = () => { const garde = valeurs($('#form-bien')); etat.photoBien = ''; rendre(true); Object.entries(garde).forEach(([k, x]) => { const i = document.querySelector(`[name="${k}"]`); if (i) i.value = x; }); };
A.sauverBien = async () => {
  const v = valeurs($('#form-bien'));
  if (!v.nom.trim()) return annonce('Indiquez le nom du bien');
  const date = v.dateAcquisition.trim() ? L.parseDate(v.dateAcquisition) : 0;
  if (date === null) return annonce('Date d\'acquisition invalide : utilisez le format 10/01/2020');
  const id = etat.photoBienPour;
  const ancien = id ? Donnees.get('biens', id) : null;
  const b = Donnees.sauver('biens', Object.assign({}, ancien || {}, {
    id: id || 0, nom: v.nom.trim(), adresse: v.adresse.trim(), dateAcquisition: date, notes: v.notes, photo: etat.photoBien || '',
    ...Object.fromEntries(['prixAchat', 'fraisAcquisition', 'travaux', 'taxeFonciere', 'assurance', 'chargesNonRecuperables', 'fraisGestion'].map(k => [k, L.versNombre(v[k])]))
  }));
  if (ancien && ancien.photo && ancien.photo !== b.photo) Donnees.supprimerFichier(ancien.photo);
  etat.photoBien = undefined;
  await Donnees.enregistrer();
  history.replaceState(null, '', `#/bien/${b.id}`); rendre();
};

// ---------- Lot ----------
ECRANS['lot-form'] = (bienId, lotId) => {
  const l = lotId ? Donnees.get('lots', lotId) : Object.assign({}, MODELES.lots);
  etat.typeLot = etat.lotPour === lotId ? etat.typeLot : l.type; etat.lotPour = lotId;
  const autre = !L.TYPES_LOT.includes(etat.typeLot);
  return `<div class="page">${barre(lotId ? 'Modifier le lot' : 'Nouveau lot', lotId ? boutonIcone('suppr', 'supprimerLot', 'Supprimer', `data-id="${lotId}" data-bien="${bienId}"`) : '')}
    <div id="form-lot">${groupe(champ('nom', 'Nom du lot (ex. Appartement 2B)', l.nom) +
      `<p class="etiquette">Type</p>${puces('typeLot', [...L.TYPES_LOT, 'Autre'], autre ? 'Autre' : etat.typeLot)}` +
      (autre ? champ('typeAutre', 'Autre type', etat.typeLot === 'Autre' ? '' : etat.typeLot) : '') +
      `<div class="deux">${nombre('surface', 'Surface', l.surface, 'm²')}${champ('etage', 'Étage', l.etage)}</div>`)}</div>
    ${section('Documents du lot')}
    ${lotId ? blocPieces('lot', lotId) : '<p class="discret">Enregistrez d\'abord le lot : vous pourrez ensuite joindre le DPE, la notice d\'information, l\'état des risques et le règlement de copropriété.</p>'}
    ${enregistrer('sauverLot')}</div>`;
};
A.typeLot = el => { const g = valeurs($('#form-lot')); etat.typeLot = el.dataset.valeur; rendre(true); ['nom', 'surface', 'etage'].forEach(k => document.querySelector(`[name="${k}"]`).value = g[k]); };
A.sauverLot = async () => {
  const v = valeurs($('#form-lot'));
  const [, , bienId, lotId] = location.hash.split('/').map(Number);
  if (!v.nom.trim()) return annonce('Indiquez le nom du lot');
  const type = L.TYPES_LOT.includes(etat.typeLot) ? etat.typeLot : (v.typeAutre || '').trim() || 'Autre';
  Donnees.sauver('lots', { id: lotId || 0, bienId, nom: v.nom.trim(), type, surface: L.versNombre(v.surface), etage: v.etage.trim() });
  etat.lotPour = undefined;
  await Donnees.enregistrer(); history.back();
};
A.supprimerLot = el => confirmer('Supprimer ce lot ?', 'Les baux, paiements et états des lieux de ce lot seront aussi supprimés.', () => {
  Donnees.supprimerLots(new Set([+el.dataset.id])); Donnees.enregistrer().then(() => history.back());
});

// ---------- Prêt ----------
ECRANS['pret-form'] = (bienId, pretId) => {
  const p = pretId ? Donnees.get('prets', pretId) : null;
  return `<div class="page">${barre(pretId ? 'Prêt' : 'Nouveau prêt', p ? boutonIcone('suppr', 'supprimerPret', 'Supprimer', `data-id="${pretId}"`) : '')}
    <div id="form-pret" data-saisie="simulation">${groupe(champ('libelle', 'Libellé', p ? p.libelle : 'Prêt principal') +
      nombre('capital', 'Montant emprunté', p ? p.capital : 0) +
      `<div class="deux">${nombre('taux', 'Taux nominal', p ? p.tauxAnnuel : 0, '%')}${nombre('duree', 'Durée', p ? p.dureeMois / 12 : 20, 'ans')}</div>` +
      champ('debut', 'Date de la 1re échéance (jj/mm/aaaa)', L.dateFr(p ? p.dateDebut : Date.now())) +
      nombre('assurance', 'Assurance emprunteur par mois', p ? p.assuranceMensuelle : 0))}</div>
    <div id="simulation"></div>${enregistrer('sauverPret')}</div>`;
};
function pretSaisi() {
  const v = valeurs($('#form-pret'));
  const duree = Math.round(L.versNombre(v.duree) * 12), debut = L.parseDate(v.debut);
  if (!(L.versNombre(v.capital) > 0) || duree <= 0 || debut === null) return null;
  const [, , bienId, pretId] = location.hash.split('/').map(Number);
  return { id: pretId || 0, bienId, libelle: v.libelle.trim(), capital: L.versNombre(v.capital), tauxAnnuel: L.versNombre(v.taux), dureeMois: duree, dateDebut: debut, assuranceMensuelle: L.versNombre(v.assurance) };
}
S.simulation = () => {
  const p = pretSaisi(), z = $('#simulation');
  if (!p) { z.innerHTML = ''; return; }
  const m = L.mensualite(p.capital, p.tauxAnnuel, p.dureeMois), ech = L.echeancier(p), d = ech[ech.length - 1];
  z.innerHTML = `${section('Simulation')}<div class="resume"><div class="montant-grand">${L.euros(m + p.assuranceMensuelle)}</div>
    <p>par mois, dont ${L.euros(p.assuranceMensuelle)} d'assurance</p>
    ${ligne('Mensualité hors assurance', L.euros(m))}${ligne('Coût total des intérêts', L.euros(ech.reduce((t, e) => t + e.interets, 0)))}
    ${ligne("Coût total de l'assurance", L.euros(p.assuranceMensuelle * p.dureeMois))}${ligne('Dernière échéance', `${L.MOIS[d.mois]} ${d.annee}`)}
    ${ligne("Capital restant dû aujourd'hui", L.euros(L.situationCredit([p]).capitalRestant))}</div>
    ${section("Tableau d'amortissement par année")}
    <div class="groupe"><table class="tableau"><tr><th>Année</th><th>Intérêts</th><th>Capital</th><th>Restant dû</th></tr>
    ${L.parAnnee(p).map(a => `<tr><td>${a.annee}</td><td>${L.euros(a.interets)}</td><td>${L.euros(a.capital)}</td><td>${L.euros(a.restantFin)}</td></tr>`).join('')}</table></div>`;
};
ECRANS['apres_pret-form'] = () => S.simulation();
A.sauverPret = async () => {
  const p = pretSaisi(); if (!p) return annonce('Complétez le montant, la durée et la date de 1re échéance');
  Donnees.sauver('prets', p); await Donnees.enregistrer(); history.back();
};
A.supprimerPret = el => confirmer('Supprimer ce prêt ?', 'Il ne sera plus pris en compte dans la rentabilité du bien.', () => {
  Donnees._retirer('prets', p => p.id === +el.dataset.id); Donnees.enregistrer().then(() => history.back());
});
