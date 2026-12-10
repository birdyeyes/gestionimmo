/* GestionImmo PWA — écrans : locataires, candidats, baux, paiements, états des lieux, impayés. */
'use strict';

// ======================= LOCATAIRES ET CANDIDATS =======================
const ratioRevenus = c => c.loyerVise > 0 && c.revenusMensuels > 0 ? c.revenusMensuels / c.loyerVise : null;
const pastilleStatut = s => pastille(s, s === 'Accepté' ? 'positif' : s === 'Refusé' ? '' : s === 'Dossier incomplet' ? 'alerte' : 'laiton');

ECRANS.locataires = () => {
  const D = Donnees.D, cand = !!etat.surCandidats;
  const enCours = D.candidats.filter(c => c.statut !== 'Refusé' && c.statut !== 'Accepté').length;
  return `<div class="page">
    ${enTete('Locataires', [D.locataires.length ? pluriel(D.locataires.length, 'locataire') : '', enCours ? `${pluriel(enCours, 'candidature')} en cours` : ''].filter(Boolean).join(', '))}
    ${segments('ongletLocataires', [['l', 'Locataires'], ['c', 'Candidats']], cand ? 'c' : 'l')}
    ${!cand ? (D.locataires.length ? liste(D.locataires.map(l => ({
      titre: nomComplet(l), sous: [L.formaterTelephone(l.telephone), l.email].filter(Boolean).join(', '), debut: avatar(nomComplet(l)),
      fin: D.baux.some(b => b.actif && b.locataireId === l.id) ? pastilleEnCours() : '', action: 'aller', attrs: `data-cible="#/locataire/${l.id}"`
    }))) : invitation('personnes', 'Aucun locataire', 'Ajoutez un locataire pour pouvoir créer son bail.'))
    : (D.candidats.length ? liste(D.candidats.slice().sort((a, b) => b.dateContact - a.dateContact).map(c => {
      const lot = Donnees.get('lots', c.lotId), r = ratioRevenus(c);
      return {
        titre: nomComplet(c), sous: [lot ? libelleLot(lot) : '', r ? `revenus ${r.toFixed(1).replace('.', ',')} × le loyer` : ''].filter(Boolean).join('\n') || `Contact du ${L.dateFr(c.dateContact)}`,
        debut: avatar(nomComplet(c)), fin: pastilleStatut(c.statut), action: 'aller', attrs: `data-cible="#/candidat/${c.id}"`
      };
    })) : invitation('personnes', 'Aucun candidat', 'Enregistrez les personnes intéressées par un logement, avec les documents de leur dossier.'))}
    ${fab('ajoutPersonne', cand ? 'Nouveau candidat' : 'Ajouter un locataire', cand ? 'nouveauCandidat' : 'nouveauLocataire')}
  </div>`;
};
A.ongletLocataires = el => { etat.surCandidats = el.dataset.valeur === 'c'; rendre(true); };
A.nouveauLocataire = () => aller('#/locataire/0');
A.nouveauCandidat = () => aller('#/candidat/0');

ECRANS.locataire = id => {
  const l = id ? Donnees.get('locataires', id) : MODELES.locataires;
  return `<div class="page">${barre(id ? 'Modifier le locataire' : 'Nouveau locataire', id ? boutonIcone('suppr', 'supprimerLocataire', 'Supprimer', `data-id="${id}"`) : '')}
    ${id ? `<div class="contact">${avatar(nomComplet(l), 'grand')}<span></span>
      ${l.telephone ? `<a class="tonal" href="tel:${esc(L.brutTelephone(l.telephone))}">${ic('tel')} Appeler</a>` : ''}
      ${l.email ? `<a class="tonal" href="mailto:${esc(l.email)}">${ic('mail')} Écrire</a>` : ''}</div>` : ''}
    <div id="form-loc">${groupe(champ('prenom', 'Prénom', l.prenom) + champ('nom', 'Nom', l.nom))}
    ${section('Coordonnées')}${groupe(champTel('telephone', 'Téléphone', l.telephone) + champEmail('email', 'E-mail', l.email))}</div>
    ${enregistrer('sauverLocataire')}</div>`;
};
A.sauverLocataire = async () => {
  const v = valeurs($('#form-loc')), id = +location.hash.split('/')[2] || 0;
  if (!v.nom.trim()) return annonce('Indiquez le nom');
  if (!coordonneesValides(v)) return annonce('Corrigez le téléphone ou l\'e-mail');
  Donnees.sauver('locataires', { id, nom: v.nom.trim(), prenom: v.prenom.trim(), telephone: L.formaterTelephone(v.telephone), email: v.email.trim() });
  await Donnees.enregistrer(); history.back();
};
A.supprimerLocataire = el => confirmer('Supprimer ce locataire ?', 'Ses baux, paiements et états des lieux seront aussi supprimés.', () => {
  Donnees.supprimerLocataire(+el.dataset.id); Donnees.enregistrer().then(() => history.back());
});

ECRANS.candidat = id => {
  const c = id ? Donnees.get('candidats', id) : Object.assign({}, MODELES.candidats, { dateContact: Date.now() });
  if (etat.candidatPour !== id) { etat.candidatPour = id; etat.statut = c.statut; etat.situation = c.situation; }
  const docs = Donnees.t('documentsCandidats').filter(d => d.candidatId === id);
  const presents = new Set(docs.flatMap(d => L.piecesDuDocument(d.type)));
  const optionsLots = [['', 'Non précisé'], ...Donnees.t('lots').map(l => [l.id, libelleLot(l)])];
  return `<div class="page">${barre(id ? nomComplet(c) : 'Nouveau candidat', id ? boutonIcone('suppr', 'supprimerCandidat', 'Supprimer', `data-id="${id}"`) : '')}
    <p class="discret">Contact du ${L.dateFr(c.dateContact)}</p>
    ${puces('statutCandidat', L.STATUTS_CANDIDAT, etat.statut)}
    <div id="form-cand" data-saisie="ratio">
    ${section('Identité')}${groupe(champ('prenom', 'Prénom', c.prenom) + champ('nom', 'Nom', c.nom) + champTel('telephone', 'Téléphone', c.telephone) + champEmail('email', 'E-mail', c.email))}
    ${section('Logement visé')}${groupe(choixListe('lotId', 'Lot', optionsLots, c.lotId ?? '', 'data-change="lotCandidat"') + nombre('loyerVise', 'Loyer charges comprises', c.loyerVise))}
    ${section('Situation')}${groupe(puces('situation', L.SITUATIONS, etat.situation) + champ('employeur', 'Employeur ou activité', c.employeur) +
      nombre('revenusMensuels', 'Revenus nets mensuels du foyer', c.revenusMensuels) + champ('garant', 'Garant (nom, lien, revenus)', c.garant, { multi: true }) + '<div id="ratio"></div>')}
    ${section('Documents')}
    ${!id ? '<p class="discret">Enregistrez d\'abord le candidat : vous pourrez ensuite ajouter ses documents.</p>' : `
      ${groupe(`<b>Dossier : ${L.PIECES_ATTENDUES.filter(p => presents.has(p)).length} pièce(s) sur ${L.PIECES_ATTENDUES.length}</b>` +
        L.PIECES_ATTENDUES.map(p => `<div class="coche">${ic(presents.has(p) ? 'ok' : 'rond', presents.has(p) ? 'vert' : 'discret')} ${esc(p)}</div>`).join(''))}
      ${liste(docs.map(d => ({
        titre: d.nom, sous: `${L.piecesDuDocument(d.type).join(', ')}\najouté le ${L.dateFr(d.dateAjout)}`, debut: ic('document', 'primaire'),
        fin: boutonIcone('liste', 'piecesDoc', 'Modifier les pièces', `data-id="${d.id}"`) + boutonIcone('suppr', 'supprimerDoc', 'Supprimer', `data-id="${d.id}"`),
        action: 'ouvrirDoc', attrs: `data-id="${d.id}"`
      })))}
      <div class="deux"><button class="secondaire" data-action="ajoutDoc" data-mode="fichier">${ic('fichier')} Fichier</button>
      <button class="secondaire" data-action="ajoutDoc" data-mode="photo">${ic('photo')} Photo</button></div>
      <p class="discret petit">Ne conservez ces documents que le temps de la sélection, et supprimez les dossiers des candidats non retenus.</p>
      ${etat.statut !== 'Refusé' ? `<button class="tonal large" data-action="retenirCandidat">${ic('ajoutPersonne')} Retenir et créer le locataire</button>` : ''}`}
    ${section('Notes')}${champ('notes', 'Notes (visite, impressions...)', c.notes, { multi: true })}
    </div>${enregistrer('sauverCandidat')}</div>`;
};
ECRANS.apres_candidat = () => S.ratio();
A.statutCandidat = el => { etat.statut = el.dataset.valeur; document.querySelectorAll('[data-action="statutCandidat"]').forEach(b => b.classList.toggle('choisi', b === el)); };
A.situation = el => { etat.situation = etat.situation === el.dataset.valeur ? '' : el.dataset.valeur; document.querySelectorAll('[data-action="situation"]').forEach(b => b.classList.toggle('choisi', b.dataset.valeur === etat.situation)); };
S.lotCandidat = el => {
  const bail = Donnees.t('baux').filter(b => b.lotId === +el.value).sort((a, b) => b.dateDebut - a.dateDebut)[0];
  if (bail) { document.querySelector('[name="loyerVise"]').value = L.versTexte(bail.loyerHC + bail.provisionCharges); S.ratio(); }
};
S.ratio = () => {
  const z = $('#ratio'); if (!z) return;
  const v = valeurs($('#form-cand'));
  const r = ratioRevenus({ loyerVise: L.versNombre(v.loyerVise), revenusMensuels: L.versNombre(v.revenusMensuels) });
  z.innerHTML = r ? `<div class="bandeau ${r >= 3 ? 'positif' : 'alerte'}">Revenus = ${r.toFixed(1).replace('.', ',')} × le loyer${r >= 3 ? '' : ' (repère courant : 3 ×)'}</div>` : '';
};
function candidatSaisi() {
  const v = valeurs($('#form-cand')), id = etat.candidatPour || 0, ancien = id ? Donnees.get('candidats', id) : null;
  return {
    id, nom: v.nom.trim(), prenom: v.prenom.trim(), telephone: L.formaterTelephone(v.telephone), email: v.email.trim(),
    lotId: v.lotId ? +v.lotId : null, loyerVise: L.versNombre(v.loyerVise), dateContact: ancien ? ancien.dateContact : Date.now(),
    situation: etat.situation || '', employeur: v.employeur.trim(), revenusMensuels: L.versNombre(v.revenusMensuels),
    garant: v.garant.trim(), statut: etat.statut || 'Nouveau', notes: v.notes
  };
}
A.sauverCandidat = async () => {
  const c = candidatSaisi();
  if (!c.nom) return annonce('Indiquez le nom');
  if (!coordonneesValides(c)) return annonce('Corrigez le téléphone ou l\'e-mail');
  const r = Donnees.sauver('candidats', c);
  await Donnees.enregistrer();
  if (!c.id) { etat.candidatPour = undefined; history.replaceState(null, '', `#/candidat/${r.id}`); rendre(); } else history.back();
};
A.retenirCandidat = async () => {
  const c = candidatSaisi();
  if (!c.nom || !coordonneesValides(c)) return annonce('Complétez le nom et corrigez les coordonnées');
  c.statut = 'Accepté'; etat.statut = 'Accepté';
  Donnees.sauver('candidats', c);
  Donnees.sauver('locataires', { id: 0, nom: c.nom, prenom: c.prenom, telephone: c.telephone, email: c.email });
  await Donnees.enregistrer(); rendre(true);
  annonce('Locataire créé : vous pouvez maintenant créer son bail');
};
A.supprimerCandidat = el => confirmer('Supprimer ce candidat ?', 'Ses informations et tous ses documents seront effacés.', () => {
  Donnees.supprimerCandidat(+el.dataset.id); Donnees.enregistrer().then(() => history.back());
});
function dialoguePieces(titre, initiales, texteValider, valider) {
  const coches = new Set(initiales);
  const f = dialogue(titre, `<p class="discret petit">Un même document peut regrouper plusieurs pièces : cochez toutes celles qu'il contient.</p>
    ${L.TYPES_DOCUMENTS.map(t => `<label class="case"><input type="checkbox" value="${esc(t)}" ${coches.has(t) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}`,
    [{ texte: 'Annuler' }, { texte: texteValider, principal: true, action: d => {
      const p = new Set([...d.querySelectorAll('input:checked')].map(i => i.value));
      if (!p.size) { annonce('Cochez au moins une pièce'); return false; }
      valider(p);
    } }]);
  return f;
}
A.ajoutDoc = el => {
  const mode = el.dataset.mode, id = etat.candidatPour;
  dialoguePieces('Pièces contenues dans le document', [], mode === 'photo' ? 'Prendre la photo' : 'Choisir le fichier', pieces => {
    choisirFichier(mode === 'photo' ? 'image/*' : 'application/pdf,image/*,*/*', mode === 'photo').then(async f => {
      if (!f) return;
      const chemin = mode === 'photo' ? await Donnees.importerPhoto(f) : await Donnees.importerDocument(f);
      Donnees.sauver('documentsCandidats', { id: 0, candidatId: id, type: L.joindrePieces(pieces), nom: mode === 'photo' ? `Photo du ${L.dateFr(Date.now())}` : f.name, chemin, dateAjout: Date.now() });
      await Donnees.enregistrer(); rendre(true);
    });
  });
};
A.piecesDoc = (el, e) => {
  e.stopPropagation();
  const d = Donnees.get('documentsCandidats', +el.dataset.id);
  dialoguePieces(`Pièces contenues dans « ${d.nom} »`, L.piecesDuDocument(d.type), 'Enregistrer', p => { d.type = L.joindrePieces(p); enregistrerEtRendre(); });
};
A.supprimerDoc = (el, e) => {
  e.stopPropagation();
  const d = Donnees.get('documentsCandidats', +el.dataset.id);
  confirmer('Supprimer ce document ?', `« ${d.nom} » sera effacé de l'application.`, () => {
    Donnees._retirer('documentsCandidats', x => x.id === d.id); Donnees.supprimerFichier(d.chemin); enregistrerEtRendre();
  });
};
A.ouvrirDoc = async (el, e) => {
  if (e.target.closest('button')) return;
  const d = Donnees.get('documentsCandidats', +el.dataset.id);
  const u = await Donnees.urlFichier(d.chemin);
  if (!u) return annonce("Ce document n'est pas encore sur cet appareil : lancez une synchronisation OneDrive.");
  if (/\.(jpe?g|png|webp|gif)$/i.test(d.chemin)) visionneuse(d.chemin); else window.open(u, '_blank');
};

// ======================= BAUX =======================
/** État d'un bail : terminé, remplacé par le bail suivant, à venir ou en cours. */
const pastilleBail = b => {
  const D = Donnees.D, fin = L.finBail(b, D.baux), t = Date.now();
  if (!b.actif) return pastille('Terminé');
  if (b.dateDebut > t) return pastille('À venir', 'laiton');
  if (fin > 0 && fin <= t) return pastille('À clôturer', 'alerte');
  if (fin > 0) return pastille(`Jusqu'au ${L.dateFr(fin - 864e5).slice(0, 5)}`, 'positif');
  return pastilleEnCours();
};
ECRANS.baux = () => {
  const D = Donnees.D, filtre = etat.filtreBaux || 'cours';
  const vis = D.baux.filter(b => filtre === 'tous' || (filtre === 'cours' ? b.actif : !b.actif));
  return `<div class="page">${enTete('Baux', D.baux.length ? `${D.baux.filter(b => b.actif).length} en cours sur ${D.baux.length}` : '')}
    ${D.baux.length ? segments('filtreBaux', [['cours', 'En cours'], ['fin', 'Terminés'], ['tous', 'Tous']], filtre)
      : invitation('cle', 'Aucun bail', "Créez d'abord un bien avec un lot, et un locataire. Vous pourrez ensuite les relier par un bail.")}
    ${liste(vis.map(b => {
      const n = nomComplet(Donnees.get('locataires', b.locataireId));
      return { titre: n, sous: libelleLot(Donnees.get('lots', b.lotId)), debut: avatar(n),
        fin: `<div class="droite"><b>${L.euros(b.loyerHC)}</b>${pastilleBail(b)}</div>`, action: 'aller', attrs: `data-cible="#/bail/${b.id}"` };
    }))}
    ${fab('ajout', 'Nouveau bail', 'nouveauBail')}</div>`;
};
A.filtreBaux = el => { etat.filtreBaux = el.dataset.valeur; rendre(true); };
A.nouveauBail = () => aller('#/bail-form/0');

ECRANS['bail-form'] = id => {
  const b = id ? Donnees.get('baux', id) : Object.assign({}, MODELES.baux, { dateDebut: Date.now() });
  if (etat.bailPour !== id) { etat.bailPour = id; etat.indice = b.typeIndice; }
  return `<div class="page">${barre(id ? 'Modifier le bail' : 'Nouveau bail')}<div id="form-bail">
    ${groupe(choixListe('lotId', 'Lot', [['', 'Choisir…'], ...Donnees.t('lots').map(l => [l.id, libelleLot(l)])], b.lotId || '') +
      choixListe('locataireId', 'Locataire', [['', 'Choisir…'], ...Donnees.t('locataires').map(l => [l.id, nomComplet(l)])], b.locataireId || '') +
      champ('dateDebut', 'Date de début (jj/mm/aaaa)', L.dateFr(b.dateDebut)))}
    ${section('Montants')}${groupe(nombre('loyerHC', 'Loyer mensuel hors charges', b.loyerHC) + nombre('provisionCharges', 'Provision mensuelle sur charges', b.provisionCharges) + nombre('depotGarantie', 'Dépôt de garantie', b.depotGarantie))}
    ${section('Révision du loyer')}${groupe(segments('indiceBail', [['ICC', 'ICC'], ['ILC', 'ILC'], ['IRL', 'IRL']], etat.indice) + nombre('indiceBase', 'Indice de référence du loyer actuel', b.indiceBase, ''))}
    ${groupe(`<label class="interrupteur"><span><b>Bail en cours</b><small>Désactivez à la fin du bail : il ne comptera plus dans les loyers et les impayés. Si vous créez à l'avance le bail du locataire suivant sur ce lot, ce bail s'arrête automatiquement, dans les calculs, la veille de son début.</small></span><input type="checkbox" name="actif" ${b.actif ? 'checked' : ''}></label>`)}
    </div>${enregistrer('sauverBail')}</div>`;
};
A.indiceBail = el => { etat.indice = el.dataset.valeur; document.querySelectorAll('[data-action="indiceBail"]').forEach(b => b.classList.toggle('choisi', b === el)); };
A.sauverBail = async () => {
  const v = valeurs($('#form-bail')), d = L.parseDate(v.dateDebut);
  if (!v.lotId || !v.locataireId) return annonce('Choisissez le lot et le locataire');
  if (d === null) return annonce('Date invalide : utilisez le format 15/03/2025');
  const id = etat.bailPour || 0;
  const b = Donnees.sauver('baux', { id, lotId: +v.lotId, locataireId: +v.locataireId, dateDebut: d, loyerHC: L.versNombre(v.loyerHC),
    provisionCharges: L.versNombre(v.provisionCharges), depotGarantie: L.versNombre(v.depotGarantie), typeIndice: etat.indice, indiceBase: L.versNombre(v.indiceBase), actif: v.actif });
  etat.bailPour = undefined;
  await Donnees.enregistrer();
  if (id) history.back(); else { history.replaceState(null, '', `#/bail/${b.id}`); rendre(); }
};

ECRANS.bail = id => {
  const b = Donnees.get('baux', id); if (!b) return ECRANS.baux();
  const D = Donnees.D, lot = Donnees.get('lots', b.lotId), loc = Donnees.get('locataires', b.locataireId);
  const pai = D.paiements.filter(p => p.bailId === id).sort((a, c) => c.date - a.date);
  const edls = D.etatsDesLieux.filter(e => e.bailId === id);
  const entree = edls.find(e => e.type === 'ENTREE');
  const revs = D.revisions.filter(r => r.bailId === id), reguls = D.regularisations.filter(r => r.bailId === id);
  const auj = new Date();
  return `<div class="page">${barre(nomComplet(loc), boutonIcone('edit', 'aller', 'Modifier', `data-cible="#/bail-form/${id}"`) + boutonIcone('suppr', 'supprimerBail', 'Supprimer', `data-id="${id}"`))}
    <div class="resume"><div class="entre"><b>${esc(libelleLot(lot))}</b>${pastilleBail(b)}</div>
      <div class="montant-grand">${L.euros(b.loyerHC)}</div><p>de loyer par mois, plus ${L.euros(b.provisionCharges)} de provisions</p>
      ${ligne(b.dateDebut > Date.now() ? 'À partir du' : 'Depuis le', L.dateFr(b.dateDebut))}${L.finBail(b, D.baux) ? ligne('Jusqu\'au', `${L.dateFr(L.finBail(b, D.baux) - 864e5)} (bail suivant)`) : ''}${ligne('Dépôt de garantie', L.euros(b.depotGarantie))}${ligne(`Indice ${b.typeIndice} de référence`, L.versTexte(b.indiceBase) || 'non renseigné')}</div>
    ${section('Documents du bail')}
    ${liste([{ titre: 'Contrat de location', sous: etatDocument(id, DOC_CONTRAT), debut: ic('document', Complements.document(id, DOC_CONTRAT)?.chemin ? 'vert' : 'primaire'), fin: ic('chevron', 'discret'), action: 'aller', attrs: `data-cible="#/contrat/${id}"` },
      { titre: 'Acte de cautionnement', sous: etatDocument(id, DOC_CAUTION), debut: ic('document', Complements.document(id, DOC_CAUTION)?.chemin ? 'vert' : 'primaire'), fin: ic('chevron', 'discret'), action: 'aller', attrs: `data-cible="#/caution/${id}"` }])}
    ${blocPieces('bail', id)}
    <button class="principal large" data-action="envoyerDossier">${ic('mail')} Envoyer le dossier de location</button>
    ${section('Paiements')}
    <div id="form-pai">${groupe(`<div class="deux">${champ('date', 'Date de réception', L.dateFr(Date.now()))}${champ('periode', 'Période (aaaa-mm)', `${auj.getFullYear()}-${L.deux(auj.getMonth() + 1)}`)}</div>` +
      nombre('montant', 'Montant reçu', b.loyerHC + b.provisionCharges) + `<button class="principal" data-action="ajouterPaiement">${ic('ajout')} Enregistrer le paiement</button>
      <p class="discret petit">Le montant est prérempli avec le loyer et la provision du bail.</p>`)}</div>
    ${liste(pai.map(p => ({ titre: L.euros(p.montant), sous: `${p.periode || 'Période non précisée'}, reçu le ${L.dateFr(p.date)}`,
      fin: boutonIcone('quittance', 'quittance', 'Quittance', `data-id="${p.id}"`) + boutonIcone('suppr', 'supprimerPaiement', 'Supprimer', `data-id="${p.id}"`) })))}
    ${section('États des lieux')}
    ${liste(['ENTREE', 'SORTIE'].map(t => {
      const e = edls.find(x => x.type === t);
      return e ? { titre: titreEdl(t), sous: `Établi le ${L.dateFr(e.date)}`, debut: ic('liste', 'primaire'), action: 'aller', attrs: `data-cible="#/edl/${e.id}"` }
        : { titre: "Créer l'" + titreEdl(t).replace(/^./, c => c.toLowerCase()), sous: t === 'SORTIE' && entree ? "Reprend les pièces de l'entrée" : '', debut: ic('ajout', 'discret'), action: 'creerEdl', attrs: `data-type="${t}"` };
    }))}
    ${section('Révision du loyer')}
    <div id="form-rev">${groupe(nombre('indice', `Nouvel indice ${b.typeIndice} publié`, 0, '', 'data-saisie="revision"') + '<div id="revision"></div>' +
      (b.indiceBase <= 0 ? '<p class="discret petit">Renseignez l\'indice de référence dans le bail pour calculer la révision.</p>' : '') +
      revs.map(r => ligne(L.dateFr(r.date), `${L.euros(r.ancienLoyer)} → ${L.euros(r.nouveauLoyer)}`)).join(''))}</div>
    ${section('Régularisation des charges')}
    <div id="form-reg" data-saisie="regul">${groupe(`<div class="deux">${champ('annee', 'Année', auj.getFullYear())}${champ('mois', 'Mois occupés', 12, { mode: 'numeric' })}</div>` +
      nombre('reelles', 'Charges réelles récupérables', 0) + '<div id="regul"></div>' +
      reguls.map(r => ligne(`${r.annee} (${r.moisOccupes} mois)`, (r.solde >= 0 ? 'à réclamer ' : 'à rembourser ') + L.euros(Math.abs(r.solde)))).join(''))}</div>
  </div>`;
};
const bailCourant = () => Donnees.get('baux', +location.hash.split('/')[2]);
A.ajouterPaiement = async () => {
  const v = valeurs($('#form-pai')), d = L.parseDate(v.date), m = L.versNombre(v.montant);
  if (d === null) return annonce('Date invalide : utilisez le format 05/11/2026');
  if (!(m > 0)) return annonce('Indiquez le montant reçu');
  Donnees.sauver('paiements', { id: 0, bailId: bailCourant().id, date: d, montant: m, periode: v.periode.trim() });
  await enregistrerEtRendre(); annonce('Paiement enregistré');
};
A.supprimerPaiement = el => { Donnees._retirer('paiements', p => p.id === +el.dataset.id); enregistrerEtRendre(); };
A.supprimerBail = el => confirmer('Supprimer ce bail ?', 'Les paiements, régularisations et états des lieux associés seront supprimés.', () => {
  Donnees.supprimerBaux(new Set([+el.dataset.id])); Donnees.enregistrer().then(() => history.back());
});
S.revision = () => {
  const b = bailCourant(), n = L.versNombre(valeurs($('#form-rev')).indice), r = L.calculerRevision(b.loyerHC, b.indiceBase, n);
  $('#revision').innerHTML = r ? ligne('Nouveau loyer', L.euros(r.nouveauLoyer)) + ligne('Variation', L.pourcent(r.variationPourcent)) +
    '<button class="principal" data-action="appliquerRevision">Appliquer la révision</button>' : '';
};
A.appliquerRevision = async () => {
  const b = bailCourant(), n = L.versNombre(valeurs($('#form-rev')).indice), r = L.calculerRevision(b.loyerHC, b.indiceBase, n); if (!r) return;
  Donnees.sauver('revisions', { id: 0, bailId: b.id, date: Date.now(), ancienLoyer: b.loyerHC, nouveauLoyer: r.nouveauLoyer, ancienIndice: b.indiceBase, nouvelIndice: n });
  Object.assign(b, { loyerHC: r.nouveauLoyer, indiceBase: n });
  await enregistrerEtRendre(); annonce('Loyer révisé');
};
S.regul = () => {
  const b = bailCourant(), v = valeurs($('#form-reg')), m = parseInt(v.mois, 10);
  $('#regul').innerHTML = (m >= 1 && m <= 12 && v.reelles.trim()) ? (() => {
    const r = L.calculerRegularisation(b.provisionCharges, m, L.versNombre(v.reelles));
    return ligne('Provisions versées', L.euros(r.provisionsPayees)) + ligne(r.solde >= 0 ? 'À réclamer au locataire' : 'À rembourser au locataire', L.euros(Math.abs(r.solde))) +
      '<button class="principal" data-action="enregistrerRegul">Enregistrer la régularisation</button>';
  })() : '';
};
A.enregistrerRegul = async () => {
  const b = bailCourant(), v = valeurs($('#form-reg')), m = parseInt(v.mois, 10), a = parseInt(v.annee, 10);
  if (!a) return annonce('Année invalide');
  const r = L.calculerRegularisation(b.provisionCharges, m, L.versNombre(v.reelles));
  Donnees.sauver('regularisations', { id: 0, bailId: b.id, annee: a, moisOccupes: m, chargesReelles: L.versNombre(v.reelles), provisionsPayees: r.provisionsPayees, solde: r.solde });
  await enregistrerEtRendre();
};

// ======================= ÉTATS DES LIEUX =======================
A.creerEdl = el => {
  const b = bailCourant(), type = el.dataset.type;
  const entree = Donnees.t('etatsDesLieux').find(e => e.bailId === b.id && e.type === 'ENTREE');
  const creer = modele => {
    const e = Donnees.sauver('etatsDesLieux', { id: 0, bailId: b.id, type, date: Date.now() });
    let ordre = 0;
    if (type === 'SORTIE' && entree) Donnees.t('elementsEdl').filter(x => x.edlId === entree.id).sort((a, c) => a.ordre - c.ordre || a.id - c.id)
      .forEach(x => Donnees.sauver('elementsEdl', { id: 0, edlId: e.id, piece: x.piece, element: x.element, ordre: x.ordre }));
    else if (modele) L.MODELE_LOGEMENT.forEach(([p, els]) => els.forEach(x => Donnees.sauver('elementsEdl', { id: 0, edlId: e.id, piece: p, element: x, ordre: ++ordre })));
    enregistrerEtRendre(`#/edl/${e.id}`);
  };
  if (type === 'SORTIE' && entree) creer(false);
  else dialogue(titreEdl(type), '<p>Partir du modèle « logement » (entrée, séjour, cuisine, chambre, salle de bain, WC) ou d\'un état vierge où vous créez vos pièces ?</p>',
    [{ texte: 'Vierge', action: () => creer(false) }, { texte: 'Modèle logement', principal: true, action: () => creer(true) }]);
};
const edlCourant = () => Donnees.get('etatsDesLieux', +location.hash.split('/')[2]);
ECRANS.edl = id => {
  const e = Donnees.get('etatsDesLieux', id); if (!e) return ECRANS.baux();
  const els = Donnees.t('elementsEdl').filter(x => x.edlId === id).sort((a, b) => a.ordre - b.ordre || a.id - b.id);
  const photos = Donnees.t('photosEdl');
  const entree = e.type === 'SORTIE' ? Donnees.t('etatsDesLieux').find(x => x.bailId === e.bailId && x.type === 'ENTREE') : null;
  const ref = new Map(entree ? Donnees.t('elementsEdl').filter(x => x.edlId === entree.id).map(x => [x.piece + '|' + x.element, x]) : []);
  const pieces = [...new Set(els.map(x => x.piece))];
  return `<div class="page">${barre(titreEdl(e.type), `<button class="tonal" data-action="pdfEdl">${ic('pdf')} PDF</button>` + boutonIcone('suppr', 'supprimerEdl', 'Supprimer'))}
    <div id="entete-edl" data-saisie="enteteEdl">${groupe(champ('date', 'Date (jj/mm/aaaa)', L.dateFr(e.date)) + '<p class="etiquette">Relevés des compteurs</p>' +
      `<div class="deux">${champ('compteurElec', 'Électricité', e.compteurElec)}${champ('compteurGaz', 'Gaz', e.compteurGaz)}</div>` +
      `<div class="deux">${champ('compteurEauFroide', 'Eau froide', e.compteurEauFroide)}${champ('compteurEauChaude', 'Eau chaude', e.compteurEauChaude)}</div>` +
      champ('cles', 'Clés remises (nombre, type)', e.cles) +
      (e.type === 'SORTIE' && !entree ? '<p class="discret petit">Aucun état des lieux d\'entrée pour ce bail : pas de comparaison possible.</p>' : ''))}</div>
    ${pieces.length ? '' : '<p class="discret">Aucune pièce. Ajoutez-en une avec le bouton ci-dessous.</p>'}
    ${pieces.map(p => `<div class="titre-piece"><h2>${esc(p)}</h2>${boutonIcone('ajout', 'ajoutElement', 'Ajouter un élément', `data-piece="${esc(p)}"`)}${boutonIcone('suppr', 'supprimerPiece', 'Supprimer la pièce', `data-piece="${esc(p)}"`)}</div>` +
      els.filter(x => x.piece === p).map(x => {
        const r = ref.get(x.piece + '|' + x.element);
        return `<div class="element" data-id="${x.id}"><div class="entre"><b>${esc(x.element)}</b>${boutonIcone('fermer', 'supprimerElement', "Supprimer l'élément", `data-id="${x.id}"`)}</div>
          ${r ? `<p class="discret petit">À l'entrée : ${esc(r.etat || 'non renseigné')}${r.commentaire ? ' – ' + esc(r.commentaire) : ''}</p>` : ''}
          ${puces('etatElement', L.ETATS_EDL, x.etat, `data-id="${x.id}"`)}
          ${champ('commentaire', 'Commentaire', x.commentaire, { attrs: `data-saisie="commentaireEdl" data-id="${x.id}"` })}
          <div class="photos">${photos.filter(ph => ph.elementId === x.id).map(ph => `<span data-action="voirPhotoEdl" data-id="${ph.id}">${image(ph.chemin, 'mini')}</span>`).join('')}
            ${boutonIcone('photo', 'photoEdl', 'Prendre une photo', `data-id="${x.id}" data-capture="1"`)}${boutonIcone('galerie', 'photoEdl', 'Ajouter depuis la galerie', `data-id="${x.id}"`)}</div></div>`;
      }).join('')).join('')}
    <button class="secondaire large" data-action="ajoutPiece">${ic('ajout')} Ajouter une pièce</button>
    ${section('Observations générales')}<div data-saisie="enteteEdl">${champ('observations', 'Observations', e.observations, { multi: true })}</div>
    ${blocSignaturesEdl(e)}
    <p class="discret petit">Les saisies sont enregistrées automatiquement. Le bouton PDF génère le document à signer et à partager.</p></div>`;
};
let minuterie;
const enregistrerPlusTard = () => { clearTimeout(minuterie); minuterie = setTimeout(() => Donnees.enregistrer(), 600); };
S.enteteEdl = () => {
  const e = edlCourant(), v = valeurs(document.querySelector('#ecran'));
  ['compteurElec', 'compteurGaz', 'compteurEauFroide', 'compteurEauChaude', 'cles', 'observations'].forEach(k => { if (k in v) e[k] = v[k]; });
  const d = L.parseDate(v.date); if (d !== null) e.date = d;
  enregistrerPlusTard();
};
S.commentaireEdl = el => { Donnees.get('elementsEdl', +el.dataset.id).commentaire = el.value; enregistrerPlusTard(); };
A.etatElement = el => {
  const x = Donnees.get('elementsEdl', +el.dataset.id), v = el.dataset.valeur;
  x.etat = x.etat === v ? '' : v;
  el.parentElement.querySelectorAll('.puce').forEach(b => b.classList.toggle('choisi', b.dataset.valeur === x.etat));
  enregistrerPlusTard();
};
A.photoEdl = async el => {
  const f = await choisirFichier('image/*', !!el.dataset.capture); if (!f) return;
  Donnees.sauver('photosEdl', { id: 0, elementId: +el.dataset.id, chemin: await Donnees.importerPhoto(f) });
  enregistrerEtRendre();
};
A.voirPhotoEdl = el => {
  const ph = Donnees.get('photosEdl', +el.dataset.id);
  visionneuse(ph.chemin, () => { Donnees._retirer('photosEdl', p => p.id === ph.id); Donnees.supprimerFichier(ph.chemin); enregistrerEtRendre(); });
};
const dialogueTexte = (titre, label, ok) => dialogue(titre, champ('texte', label, ''), [{ texte: 'Annuler' }, { texte: 'Ajouter', principal: true, action: f => { const t = valeurs(f).texte.trim(); if (!t) return false; ok(t); } }]);
A.ajoutPiece = () => dialogueTexte('Nouvelle pièce', 'Nom (ex. Chambre 2, Balcon, Cave)', nom => {
  const e = edlCourant();
  if (Donnees.t('elementsEdl').some(x => x.edlId === e.id && x.piece === nom)) return annonce('Cette pièce existe déjà');
  let o = Donnees.t('elementsEdl').filter(x => x.edlId === e.id).reduce((m, x) => Math.max(m, x.ordre), 0);
  L.ELEMENTS_COMMUNS.forEach(x => Donnees.sauver('elementsEdl', { id: 0, edlId: e.id, piece: nom, element: x, ordre: ++o }));
  enregistrerEtRendre();
});
A.ajoutElement = el => dialogueTexte(`Nouvel élément – ${el.dataset.piece}`, 'Élément (ex. Radiateur, Placard)', nom => {
  const e = edlCourant(), dans = Donnees.t('elementsEdl').filter(x => x.edlId === e.id);
  const o = dans.filter(x => x.piece === el.dataset.piece).reduce((m, x) => Math.max(m, x.ordre), 0);
  Donnees.sauver('elementsEdl', { id: 0, edlId: e.id, piece: el.dataset.piece, element: nom, ordre: o });
  enregistrerEtRendre();
});
A.supprimerPiece = el => confirmer(`Supprimer la pièce « ${el.dataset.piece} » ?`, 'Ses éléments, commentaires et photos seront supprimés.', () => {
  const e = edlCourant();
  Donnees.supprimerElementEdl(new Set(Donnees.t('elementsEdl').filter(x => x.edlId === e.id && x.piece === el.dataset.piece).map(x => x.id)));
  enregistrerEtRendre();
});
A.supprimerElement = el => {
  const x = Donnees.get('elementsEdl', +el.dataset.id);
  confirmer(`Supprimer « ${x.element} » ?`, 'Le commentaire et les photos de cet élément seront supprimés.', () => { Donnees.supprimerElementEdl(new Set([x.id])); enregistrerEtRendre(); });
};
A.supprimerEdl = () => confirmer('Supprimer cet état des lieux ?', 'Toutes ses pièces, ses commentaires et ses photos seront supprimés.', () => {
  Donnees.supprimerEdl(new Set([edlCourant().id])); Donnees.enregistrer().then(() => history.back());
});

// ======================= IMPAYÉS =======================
ECRANS.impayes = () => {
  const D = Donnees.D;
  const retards = D.baux.filter(b => b.actif).map(b => [b, L.calculerImpaye(b.dateDebut, b.loyerHC, b.provisionCharges,
    D.paiements.filter(p => p.bailId === b.id).reduce((t, p) => t + p.montant, 0), Date.now(), L.finBail(b, D.baux))]).filter(x => x[1].reste > 0).sort((a, b) => b[1].reste - a[1].reste);
  return `<div class="page">${barre('Loyers impayés')}
    ${!retards.length ? invitation('ok', 'Tout est à jour', 'Les paiements enregistrés couvrent les loyers et provisions de tous les baux en cours.') : `
      <p class="discret">Total en retard</p><div class="montant-grand rouge">${L.euros(retards.reduce((t, x) => t + x[1].reste, 0))}</div>
      ${liste(retards.map(([b, s]) => { const n = nomComplet(Donnees.get('locataires', b.locataireId));
        return { titre: n, sous: `${libelleLot(Donnees.get('lots', b.lotId))}\n${L.euros(s.paye)} reçus sur ${L.euros(s.attendu)} (${s.moisEchus} mois)`,
          debut: avatar(n, 'alerte'), fin: `<b class="rouge">${L.euros(s.reste)}</b>`, action: 'aller', attrs: `data-cible="#/bail/${b.id}"` }; }))}
      <p class="discret petit">Calcul indicatif : loyer et provision de chaque mois écoulé (exigibles le 1er), le premier mois au prorata du jour d'entrée, au montant actuel, moins le total des paiements enregistrés.</p>`}</div>`;
};
