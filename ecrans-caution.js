/*
 * GestionImmo PWA — acte de cautionnement d'un bail d'habitation.
 * Article 22-1 de la loi n° 89-462 du 6 juillet 1989 et articles 2288 et suivants du Code civil
 * (mention de l'article 2297, dans sa rédaction issue de l'ordonnance n° 2021-1192 du 15 septembre 2021).
 */
'use strict';

const CAU = { TYPES: ['Solidaire', 'Simple'], DUREES: ['Durée déterminée', 'Durée indéterminée'] };

function cautionDuBail(b) {
  const { c: contrat } = contratDuBail(b);
  const ans = dureeAns(contrat);
  const propose = {
    prenom: '', nom: '', dateNaissance: '', lieuNaissance: '', adresse: '', email: '', telephone: '',
    type: 'Solidaire', duree: 'Durée déterminée', annees: String(ans), montant: '',
    lieu: contrat.lieu || '', dateSignature: contrat.dateSignature || L.dateFr(Date.now())
  };
  const c = Object.assign(propose, Complements.lire('cautions', b.id));
  const mois = c.duree === 'Durée indéterminée' ? 12 * ans : 12 * (parseInt(c.annees, 10) || ans);
  c.montantPropose = L.arrondi2((b.loyerHC + b.provisionCharges) * mois);
  c.montantRetenu = L.versNombre(c.montant) > 0 ? L.versNombre(c.montant) : c.montantPropose;
  return { c, contrat };
}
function alertesCaution(b, c) {
  const a = [], bl = bailleur();
  if (!c.nom.trim()) a.push('Indiquez le nom de la caution.');
  if (!c.adresse.trim()) a.push("Indiquez l'adresse de la caution.");
  if (!c.dateNaissance.trim() || !c.lieuNaissance.trim()) a.push('Indiquez la date et le lieu de naissance de la caution.');
  if (!bl.nom || !bl.adresse) a.push("Renseignez le nom et l'adresse du bailleur dans Réglages.");
  if (c.duree === 'Durée déterminée' && !(parseInt(c.annees, 10) > 0)) a.push("Indiquez la durée de l'engagement en années.");
  if (!(c.montantRetenu > 0)) a.push("Indiquez le montant maximal de l'engagement.");
  if (L.parseDate(c.dateSignature) === null) a.push('Date de signature invalide (jj/mm/aaaa).');
  return a;
}

ECRANS.caution = id => {
  const b = Donnees.get('baux', id); if (!b) return ECRANS.baux();
  const { c } = cautionDuBail(b), lot = Donnees.get('lots', b.lotId), loc = Donnees.get('locataires', b.locataireId);
  const cand = Donnees.t('candidats').find(x => x.garant && x.nom.toLowerCase() === ((loc && loc.nom) || '').toLowerCase() && x.prenom.toLowerCase() === ((loc && loc.prenom) || '').toLowerCase());
  const p = (nom, options) => puces('choixCaution', options, c[nom], `data-champ="${nom}"`);
  return `<div class="page">${barre('Acte de cautionnement', `<button class="tonal" data-action="pdfCaution">${ic('pdf')} PDF</button>`)}
    <p class="discret">Caution d'une personne physique pour le bail de ${esc(nomComplet(loc))} (${esc(libelleLot(lot))}).</p>
    <div id="alertes-caution">${blocAlertes(alertesCaution(b, c))}</div>
    <div id="form-caution" data-saisie="caution">
    ${section('La caution')}${groupe(
      (cand ? `<p class="discret petit">Garant indiqué dans le dossier du candidat : ${esc(cand.garant)}</p>` : '') +
      `<div class="deux">${champ('prenom', 'Prénom', c.prenom)}${champ('nom', 'Nom', c.nom)}</div>` +
      `<div class="deux">${champ('dateNaissance', 'Né(e) le (jj/mm/aaaa)', c.dateNaissance)}${champ('lieuNaissance', 'À', c.lieuNaissance)}</div>` +
      champ('adresse', 'Adresse', c.adresse, { multi: true }) +
      `<div class="deux">${champTel('telephone', 'Téléphone', c.telephone)}${champEmail('email', 'E-mail', c.email)}</div>`)}
    ${section('Engagement')}${groupe(
      '<p class="etiquette">Nature du cautionnement</p>' + p('type', CAU.TYPES) +
      `<p class="discret petit">${c.type === 'Solidaire' ? 'Le bailleur peut réclamer les sommes dues directement à la caution, sans poursuivre d\'abord le locataire.' : 'Le bailleur doit d\'abord poursuivre le locataire avant de se tourner vers la caution.'}</p>` +
      '<p class="etiquette">Durée</p>' + p('duree', CAU.DUREES) +
      (c.duree === 'Durée déterminée' ? champ('annees', "Durée de l'engagement", c.annees, { mode: 'numeric', suffixe: 'ans', aide: `À compter du ${L.dateFr(b.dateDebut)}, reconductions comprises.` })
        : '<p class="discret petit">À durée indéterminée, la caution peut résilier son engagement à tout moment ; la résiliation prend effet à la fin du bail en cours.</p>') +
      nombre('montant', 'Montant maximal garanti (principal et accessoires)', c.montant) +
      `<p class="discret petit">Vide : ${L.euros(c.montantPropose)} proposés (loyer et charges sur la durée de l'engagement).</p>`)}
    ${section('Signature')}${groupe(`<div class="deux">${champ('lieu', 'Fait à', c.lieu)}${champ('dateSignature', 'Le (jj/mm/aaaa)', c.dateSignature)}</div>`)}
    </div>
    ${blocSignature(id, DOC_CAUTION)}
    <p class="discret petit">Remettez à la caution un exemplaire du contrat de location. Un bailleur qui a souscrit une assurance loyers impayés ne peut pas exiger de caution, sauf si le locataire est étudiant ou apprenti.</p>
    ${enregistrer('pdfCaution', "Générer l'acte (PDF)")}</div>`;
};
function sauverCaution() {
  const b = bailDuContrat(), f = $('#form-caution'); if (!b || !f) return;
  const c = Object.assign(Complements.lire('cautions', b.id), valeurs(f));
  c.telephone = L.formaterTelephone(c.telephone || '');
  Complements.ecrire('cautions', b.id, c);
  const z = $('#alertes-caution'); if (z) z.innerHTML = blocAlertes(alertesCaution(b, cautionDuBail(b).c));
}
S.caution = () => sauverCaution();
A.choixCaution = el => {
  const b = bailDuContrat(); sauverCaution();
  const c = Complements.lire('cautions', b.id); c[el.dataset.champ] = el.dataset.valeur;
  Complements.ecrire('cautions', b.id, c).then(() => rendre(true));
};

A.pdfCaution = async () => {
  sauverCaution();
  const b = bailDuContrat(); if (!b) return;
  const { c, contrat } = cautionDuBail(b), bl = bailleur();
  const lot = Donnees.get('lots', b.lotId), bien = lot ? Donnees.get('biens', lot.bienId) : null, loc = Donnees.get('locataires', b.locataireId);
  const al = alertesCaution(b, c);
  if (al.length && !A.pdfCaution.forcer) {
    dialogue('Acte incomplet', `<p>${al.length} point(s) à vérifier :</p><ul>${al.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p>Générer quand même un projet d'acte ?</p>`,
      [{ texte: 'Compléter' }, { texte: 'Générer le projet', principal: true, action: () => { A.pdfCaution.forcer = true; A.pdfCaution().finally(() => { A.pdfCaution.forcer = false; }); } }]);
    return;
  }
  const doc = nouveauPdf(); if (!doc) return;
  const M = 50, LARG = 595, HAUT = 842, BAS = 780;
  let y = 60;
  const place = h => { if (y + h > BAS) { doc.addPage(); y = 60; } };
  const texte = (t, { gras = false, italique = false, taille = 10, x = M, gris = false, apres = 0 } = {}) => {
    doc.setFont('helvetica', gras ? 'bold' : italique ? 'italic' : 'normal'); doc.setFontSize(taille); doc.setTextColor(gris ? 90 : 0);
    const h = taille * 1.4;
    doc.splitTextToSize(txt(t), LARG - x - M).forEach(li => { place(h); doc.text(li, x, y); y += h; });
    doc.setTextColor(0); y += apres;
  };
  const titre = t => { place(44); y += 8; doc.setFillColor(230, 236, 245); doc.rect(M, y - 13, LARG - 2 * M, 20, 'F'); texte(t, { gras: true, taille: 11, x: M + 6 }); y += 4; };
  const puce = t => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.splitTextToSize(txt(t), LARG - M - 20 - M).forEach((li, i) => { place(14); if (!i) doc.text('-', M + 10, y); doc.text(li, M + 20, y); y += 14; });
  };

  const solidaire = c.type === 'Solidaire', indeterminee = c.duree === 'Durée indéterminée';
  const annees = parseInt(c.annees, 10) || dureeAns(contrat);
  const nomCaution = `${c.prenom} ${c.nom}`.trim() || '[nom de la caution]';
  const montant = c.montantRetenu;
  const locataires = [nomComplet(loc), ...String(contrat.colocataires || '').split(/\n|;/).map(s => s.trim()).filter(Boolean)];
  const finEngagement = finDuBail(b.dateDebut, annees);
  const FG = contrat.dpe === 'F' || contrat.dpe === 'G';

  if (al.length) texte('PROJET - document incomplet, à ne pas signer en l\'état', { gras: true, taille: 9, gris: true, apres: 4 });
  texte('ACTE DE CAUTIONNEMENT', { gras: true, taille: 20 });
  texte(`Cautionnement ${solidaire ? 'solidaire' : 'simple'} des obligations d'un locataire`, { gras: true, taille: 12, apres: 4 });
  texte('Article 22-1 de la loi n° 89-462 du 6 juillet 1989 et articles 2288 et suivants du Code civil.', { gris: true, taille: 9 });

  titre('1. LES PARTIES');
  texte('La caution', { gras: true });
  texte(`${nomCaution}, né(e) le ${c.dateNaissance || '..../..../........'} à ${c.lieuNaissance || '................'}, demeurant ${c.adresse.replace(/\s*\n\s*/g, ', ') || '[adresse]'}${c.telephone ? `, téléphone : ${c.telephone}` : ''}${c.email ? `, adresse électronique : ${c.email}` : ''}.`, { x: M + 10, apres: 4 });
  texte('Le bailleur (créancier)', { gras: true });
  texte(`${bl.nom || '[nom du bailleur]'}, demeurant ${bl.adresse || '[adresse du bailleur]'}${contrat.mandataire ? `, représenté(e) par ${contrat.mandataire}` : ''}.`, { x: M + 10, apres: 4 });
  texte(`Le${locataires.length > 1 ? 's' : ''} locataire${locataires.length > 1 ? 's' : ''} (débiteur${locataires.length > 1 ? 's' : ''})`, { gras: true });
  texte(`${locataires.join(', ')}.`, { x: M + 10 });

  titre('2. LE CONTRAT DE LOCATION GARANTI');
  puce(`Logement : ${(contrat.adresse || (bien ? bien.adresse : '')).replace(/\s*\n\s*/g, ', ')}${contrat.complement ? ' - ' + contrat.complement : ''}${lot ? ` (${lot.nom})` : ''}`);
  puce(`Contrat de location d'un logement vide à usage de résidence principale, prenant effet le ${L.dateFr(b.dateDebut)}, pour une durée de ${dureeAns(contrat)} ans`);
  puce(`Montant du loyer mensuel : ${L.euros(b.loyerHC)} (${L.enLettres(b.loyerHC)}) hors charges, auquel s'ajoute une provision mensuelle sur charges de ${L.euros(b.provisionCharges)}`);
  puce(FG ? `Conditions de révision : le logement étant classé ${contrat.dpe}, le loyer ne peut être révisé tant que ce classement demeure`
    : `Conditions de révision du loyer : révision chaque année à la date anniversaire du contrat, selon la variation de l'indice de référence des loyers (IRL) publié par l'INSEE${contrat.trimestreIrl ? `, trimestre de référence : ${contrat.trimestreIrl}` : ''}${b.indiceBase ? `, valeur ${L.versTexte(b.indiceBase)}` : ''}`);
  puce(`Dépôt de garantie : ${L.euros(b.depotGarantie)}`);

  titre('3. ENGAGEMENT DE LA CAUTION');
  texte(`La caution déclare se porter caution ${solidaire ? 'solidaire' : 'simple'} du locataire envers le bailleur, pour le paiement des loyers, des charges récupérables, des révisions et régularisations, des réparations locatives, des indemnités d'occupation éventuelles et des frais de procédure, dus au titre du contrat de location désigné ci-dessus, dans la limite de ${L.euros(montant)} (${L.enLettres(montant)}) en principal et accessoires.`, { apres: 3 });
  if (solidaire) texte('Le cautionnement étant solidaire, la caution renonce au bénéfice de discussion et au bénéfice de division : le bailleur peut lui réclamer les sommes dues sans poursuivre préalablement le locataire et, s\'il existe plusieurs cautions, sans diviser ses poursuites entre elles.', { apres: 3 });
  else texte('Le cautionnement étant simple, la caution ne peut être poursuivie qu\'après que le bailleur a vainement poursuivi le locataire (bénéfice de discussion).', { apres: 3 });
  if (indeterminee) {
    texte('Le présent engagement est souscrit pour une durée indéterminée. Conformément à l\'article 22-1 de la loi du 6 juillet 1989 :', { apres: 1 });
    texte('« Lorsque le cautionnement d\'obligations résultant d\'un contrat de location conclu en application du présent titre ne comporte aucune indication de durée ou lorsque la durée du cautionnement est stipulée indéterminée, la caution peut le résilier unilatéralement. La résiliation prend effet au terme du contrat de location, qu\'il s\'agisse du contrat initial ou d\'un contrat reconduit ou renouvelé, au cours duquel le bailleur reçoit notification de la résiliation. »', { x: M + 10, gris: true });
  } else {
    texte(`Le présent engagement est souscrit pour une durée de ${annees} an${annees > 1 ? 's' : ''} à compter de la prise d'effet du contrat, soit jusqu'au ${L.dateFr(finEngagement)}. Il garantit les obligations nées pendant cette durée au titre du contrat initial ainsi que de ses reconductions ou renouvellements.`);
  }

  titre('4. INFORMATION DE LA CAUTION');
  texte('Conformément à l\'article 22-1 de la loi du 6 juillet 1989, le bailleur remet à la caution un exemplaire du contrat de location. La caution reconnaît l\'avoir reçu et avoir pris connaissance du montant du loyer et de ses conditions de révision tels qu\'ils figurent au contrat.');

  place(515);   // la mention et son cadre restent sur la même page
  titre('5. MENTION APPOSÉE PAR LA CAUTION (article 2297 du Code civil)');
  texte('Important : la caution doit recopier elle-même, à la main, le texte ci-dessous dans le cadre prévu. Sans cette mention écrite de sa main, l\'acte de cautionnement n\'est pas valable (article 2297 du Code civil).', { gras: true, apres: 22 });
  texte(`« Je m'engage en qualité de caution à payer à ${bl.nom || '[nom du bailleur]'} ce que lui doit ${locataires.join(' et ')} en cas de défaillance de ${locataires.length > 1 ? 'ceux-ci' : 'celui-ci'}, dans la limite de ${L.euros(montant)} (${L.enLettres(montant)}) en principal et accessoires${solidaire ? `, sans pouvoir exiger de ${bl.nom || 'ce dernier'} qu'il poursuive d'abord ${locataires.length > 1 ? 'les locataires' : 'le locataire'} ou, en cas de pluralité de cautions, qu'il divise ses poursuites entre les cautions` : ''}${indeterminee ? '' : `, et ce jusqu'au ${L.dateFr(finEngagement)}`}. »`, { x: M + 10, italique: true });
  place(300); y += 6;
  doc.setDrawColor(150); doc.rect(M, y, LARG - 2 * M, 290);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(120); doc.text(txt('Mention écrite par la caution'), M + 6, y + 12); doc.setTextColor(0);
  doc.setDrawColor(215); for (let k = 1; k <= 10; k++) doc.line(M + 10, y + 16 + k * 26, LARG - M - 10, y + 16 + k * 26);
  y += 314;

  // Signatures
  place(150);
  texte(`Fait à ${c.lieu || '................................'}, le ${c.dateSignature || '..../..../........'}, en deux exemplaires originaux, dont un remis à la caution.`, { apres: 10 });
  const w = (LARG - 2 * M - 20) / 2;
  [['La caution', nomCaution], ['Le bailleur', bl.nom]].forEach(([qual, nom], k) => {
    const x = M + k * (w + 20);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(txt(`${qual}${nom ? ' : ' + nom : ''}`), x, y);
    doc.setDrawColor(150); doc.rect(x, y + 10, w, 70);
  });
  y += 90;

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(110);
    doc.text(txt(`Acte de cautionnement - ${bien ? bien.nom : ''} - ${nomComplet(loc)}`), M, HAUT - 30);
    doc.text(txt(`Paraphes : ............   Page ${i} / ${n}`), LARG - M, HAUT - 30, { align: 'right' });
    doc.setTextColor(0);
  }
  const nomPdf = `caution-${nomCaution}-${nomComplet(loc)}.pdf`.replace(/[^A-Za-z0-9.-]/g, '_');
  await Complements.enregistrerGenere(b.id, DOC_CAUTION, doc.output('blob'), nomPdf);
  rendre(true);
  await partagerPdf(doc, nomPdf);
};

// Les champs téléphone et e-mail ont leur propre contrôle de saisie : enregistrement à la sortie du champ.
document.addEventListener('change', e => {
  if (e.target.closest('#form-caution')) sauverCaution();
  else if (e.target.closest('#form-contrat')) sauverContrat();
});
