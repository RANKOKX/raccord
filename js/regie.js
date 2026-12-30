// La régie : ce que voient le monitor et le maître. Onglets Scanner, Projeter, Plan, Appareils.

import { base } from './base.js';
import { E, surChangement, projeter, projeterSuite, mettreNoir, mettrePause, recommencer, regler, passerEn, renommer, faireSigne, oublier, prendreRole, ajouterImage, supprimerImage, accueillir, MESSAGES_ACCUEIL, SUITE_DEFAUT } from './etat.js';
import { SCENES, sceneDe, reglagesDe } from './scenes.js';
import { calculerMur, couleurDe } from './mur.js';
import { creerPlan, rangerEnLigne, tournerMur } from './plan.js';
import { creerScanner } from './scanner.js';
import { h, dire, estCodeInvite } from './outils.js';

const ONGLETS = { scanner: 'Scanner', projeter: 'Projeter', plan: 'Plan', appareils: 'Appareils' };

export function creerRegie(hote, { role, onglet, fermer, changerRole }) {
  const contenu = h('div.regie-corps'), nav = h('nav.onglets', { 'aria-label': 'Régie' }), bandeau = h('div.bandeau', { hidden: true });
  const titre = h('h1', {}, role === 'maitre' ? 'Maître' : 'Monitor');
  const vue = h('div.regie', {}, h('header.regie-tete', {}, titre, h('div.rangee', {}, h('button.discret', { onclick: changerRole }, 'Changer de rôle'), fermer && h('button.principal', { onclick: fermer }, 'Mon écran'))), bandeau, contenu, nav);
  hote.append(vue);
  let actuel = null, nom = null, purge = [];
  const liste = role === 'maitre' ? ['projeter', 'plan', 'appareils', 'scanner'] : ['scanner', 'plan', 'appareils', 'projeter'];
  for (const o of liste) nav.append(h('button', { 'data-o': o, onclick: () => aller(o) }, ONGLETS[o]));

  function aller(o) {
    if (o === nom) return;
    actuel?.detruire?.(); purge.forEach((f) => f()); purge = []; contenu.replaceChildren(); nom = o;
    vue.dataset.onglet = o;
    for (const b of nav.children) b.toggleAttribute('aria-current', b.dataset.o === o);
    actuel = { scanner: vScanner, projeter: vProjeter, plan: vPlan, appareils: vAppareils }[o]() || null;
    contenu.scrollTop = 0;
  }
  const suivre = (f) => { purge.push(surChangement(f)); f(); };

  function majBandeau() {
    const autre = role === 'maitre' && E.pret && E.maitre && E.maitre !== E.moi;
    bandeau.hidden = !autre && E.connecte;
    if (!E.connecte) bandeau.replaceChildren('Connexion perdue. Les écrans continuent, les réglages partiront au retour du réseau.');
    else if (autre) bandeau.replaceChildren(`${E.appareils[E.maitre]?.nom || 'Un autre appareil'} est devenu le maître.`, h('button', { onclick: () => base.ecrire('maitre', E.moi) }, 'Reprendre la main'));
    vue.classList.toggle('sans-main', !!autre);
  }
  const stopBandeau = surChangement(majBandeau); majBandeau();

  // --- Scanner
  const vScanner = () => creerScanner(contenu, { surFin: () => { dire('Positions enregistrées. La mire s’affiche pour vérifier l’alignement.'); aller('plan'); } });

  // --- Projeter
  function vProjeter() {
    if (role !== 'maitre') {
      contenu.append(h('div.bloc', {}, h('h2', {}, 'Choisir ce qui est projeté'), h('p', {}, 'C’est le rôle du maître. Cet appareil peut le devenir maintenant.'), h('button.principal', { onclick: () => changerRole('maitre') }, 'Devenir le maître')));
      return null;
    }
    const zonePlan = h('div.apercu'), commandes = h('div.commandes'), reglages = h('div.reglages'), grille = h('div.scenes');
    contenu.append(h('div.projeter', {}, h('div.colonne-plan', {}, zonePlan, commandes, reglages), h('div.colonne-scenes', {}, h('h2', {}, 'Animations'), grille, blocSuite())));
    const plan = creerPlan(zonePlan, { editable: false });
    for (const s of SCENES) grille.append(h('button.scene', { 'data-id': s.id, onclick: () => { projeter(s.id); if (innerWidth < 980) contenu.scrollTo({ top: 0, behavior: 'smooth' }); } }, vignette(s), h('span', {}, h('b', {}, s.nom), h('small', {}, s.desc))));

    let cleC = '', cleR = '';
    suivre(() => {
      const p = E.projection, enCours = E.mode === 'projection';
      const c = JSON.stringify([p?.type, p?.id, p?.pause != null, p?.noir, enCours, !!p, E.mur.ecrans.length > 0]);
      if (c !== cleC) {
        cleC = c;
        for (const b of grille.children) b.toggleAttribute('aria-current', enCours && p?.type === 'scene' && b.dataset.id === p.id);
        commandes.replaceChildren(...(!E.mur.ecrans.length ? [h('p', {}, 'Aucun écran n’est placé.'), h('button', { onclick: () => aller('scanner') }, 'Scanner'), h('button', { onclick: () => aller('plan') }, 'Placer à la main')]
          : !p || !enCours ? [h('p', {}, 'Les écrans montrent leur QR code. Choisis une animation pour lancer la projection.')]
            : [h('button', { onclick: () => mettrePause(p.pause == null) }, p.pause == null ? 'Pause' : 'Reprendre'), h('button', { onclick: recommencer }, 'Recommencer'), h('button', { 'aria-pressed': String(!!p.noir), onclick: () => mettreNoir(!p.noir) }, p.noir ? 'Rallumer' : 'Tout éteindre'), h('button', { onclick: () => passerEn('placement') }, 'Montrer les QR codes')]));
      }
      const id = enCours && p?.type === 'scene' ? p.id : '', r = JSON.stringify([id, id === 'image' ? E.medias : 0]);
      if (r !== cleR) { cleR = r; reglages.replaceChildren(...(id ? champs(sceneDe(id)) : [])); }
    });
    return plan;
  }

  function champs(scene) {
    if (!scene.params.length) return [];
    const val = reglagesDe(scene, E.reglages[scene.id]);
    return [h('h2', {}, `Réglages : ${scene.nom}`), ...scene.params.map((q) => {
      const set = (v) => regler(scene.id, q.cle, v);
      let e;
      if (q.type === 'curseur') {
        const sortie = h('output', {}, fmt(q, val[q.cle])); let t = 0;
        const i = h('input', { type: 'range', min: String(q.min), max: String(q.max), step: String(q.pas), value: String(val[q.cle]) });
        i.oninput = () => { sortie.textContent = fmt(q, +i.value); clearTimeout(t); t = setTimeout(() => set(+i.value), 80); };
        return h('label.champ', {}, h('span', {}, q.label, sortie), i);
      }
      if (q.type === 'choix') { e = h('select', { onchange: (ev) => set(ev.target.value) }, q.options.map(([v, l]) => h('option', { value: v }, l))); e.value = val[q.cle]; }
      else if (q.type === 'couleur') e = h('input', { type: 'color', value: val[q.cle], onchange: (ev) => set(ev.target.value) });
      else if (q.type === 'texte') { let t = 0; e = h('input', { type: 'text', value: val[q.cle], maxLength: 300, oninput: (ev) => { clearTimeout(t); t = setTimeout(() => set(ev.target.value), 350); } }); }
      else if (q.type === 'date') { const d = new Date(val[q.cle] - new Date(val[q.cle]).getTimezoneOffset() * 60000); e = h('input', { type: 'datetime-local', step: '1', value: d.toISOString().slice(0, 19), onchange: (ev) => { const v = new Date(ev.target.value).getTime(); if (v) set(v); } }); }
      else if (q.type === 'image') return choixImage(scene, q, val[q.cle]);
      return h('label.champ', {}, h('span', {}, q.label), e, q.aide && h('small', {}, q.aide));
    })];
  }
  const fmt = (q, v) => String(+(+v).toFixed(2)).replace('.', ',') + (q.unite || '');

  function choixImage(scene, q, valeur) {
    const f = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const x = f.files[0]; if (!x) return; dire('Envoi de l’image…'); try { const id = await ajouterImage(x); await regler(scene.id, q.cle, id); dire('Image ajoutée.'); } catch (e) { console.error(e); dire('Cette image n’a pas pu être ajoutée. Essaie avec un JPG ou un PNG.', true); } } });
    const boutons = Object.entries(E.medias).map(([id, m]) => h('span.image-dispo' + (id === valeur ? '.choisie' : ''), {}, h('button', { onclick: (ev) => { regler(scene.id, q.cle, id); ev.target.closest('.images').querySelectorAll('.choisie').forEach((b) => b.classList.remove('choisie')); ev.target.parentElement.classList.add('choisie'); } }, m.nom), h('button', { 'aria-label': `Supprimer ${m.nom}`, onclick: () => supprimerImage(id) }, '×')));
    return h('div.champ', {}, h('span', {}, q.label), h('div.images', {}, boutons, h('button', { onclick: () => f.click() }, 'Ajouter une image'), f));
  }

  function blocSuite() {
    const choisis = new Set(E.projection?.type === 'suite' ? E.projection.ids : SUITE_DEFAUT), duree = h('input', { type: 'number', min: '5', max: '600', value: String(E.projection?.duree || 20) });
    const cases = SCENES.filter((s) => s.id !== 'mire').map((s) => { const b = h('button.case', { 'aria-pressed': String(choisis.has(s.id)), onclick: () => { choisis.has(s.id) ? choisis.delete(s.id) : choisis.add(s.id); b.setAttribute('aria-pressed', String(choisis.has(s.id))); } }, s.nom); return b; });
    return h('div.bloc', {}, h('h2', {}, 'Enchaînement'), h('p', {}, 'Les animations cochées passent l’une après l’autre, en boucle.'), h('div.cases', {}, cases),
      h('label.champ.court', {}, h('span', {}, 'Secondes par animation'), duree),
      h('button.principal', { onclick: () => { const ids = SCENES.map((s) => s.id).filter((i) => choisis.has(i)); if (!ids.length) return dire('Coche au moins une animation.', true); projeterSuite(ids, Math.max(5, +duree.value || 20)); } }, 'Lancer l’enchaînement'));
  }

  // --- Plan
  function vPlan() {
    const zone = h('div.plan-grand'), outils = h('div.outils-plan'), attente = h('div.bloc');
    contenu.append(h('div.vue-plan', {}, zone, outils, attente));
    let choix = null, cle = '';
    const plan = creerPlan(zone, { editable: true, surChoix: (id) => { choix = id; maj(true); } });
    function maj(force) {
      const sans = Object.entries(E.appareils).filter(([id, a]) => a.place && a.geo && !E.positions[id]);
      if (choix && !E.positions[choix]) choix = null;
      const c = JSON.stringify([choix, choix && E.appareils[choix]?.nom, sans.map((x) => x[0]), E.mur.ecrans.length > 0, E.mode]);
      if (c === cle && force !== true) return; cle = c;
      attente.hidden = !sans.length;
      if (sans.length) attente.replaceChildren(h('h2', {}, sans.length > 1 ? `${sans.length} écrans sans place` : 'Un écran sans place'), h('p', {}, 'Scanne-les, ou pose-les à la main puis glisse-les au bon endroit.'), h('button', { onclick: () => rangerEnLigne(false) }, 'Poser à la main'));
      if (!choix) {
        outils.replaceChildren(...(E.mur.ecrans.length ? [h('p', {}, 'Touche un écran pour le déplacer, le tourner ou l’agrandir.'), h('div.rangee', {}, h('button', { onclick: () => tournerMur(Math.PI / 2) }, 'Tourner le mur de 90°'), h('button', { onclick: () => rangerEnLigne(true) }, 'Tout ranger en ligne'), E.mode === 'projection' && role === 'maitre' ? h('button', { onclick: () => projeter('mire') }, 'Afficher la mire') : null)] : []).flat());
        return;
      }
      const p = E.positions[choix], a = E.appareils[choix], id = choix; let t = 0;
      const ang = h('input', { type: 'range', min: '-180', max: '180', step: '0.5', value: String(((p.a * 180) / Math.PI + 540) % 360 - 180) }), tai = h('input', { type: 'range', min: '-1.6', max: '1.6', step: '0.01', value: String(Math.log(p.s)) });
      const oa = h('output'), ot = h('output'), aff = () => { oa.textContent = `${Math.round(+ang.value)}°`; ot.textContent = `${Math.round(Math.exp(+tai.value) * 100)} %`; };
      ang.oninput = tai.oninput = () => { aff(); clearTimeout(t); t = setTimeout(() => base.modifier(`positions/${id}`, { a: (+ang.value * Math.PI) / 180, s: Math.exp(+tai.value) }), 60); }; aff();
      outils.replaceChildren(h('h2', {}, `${a.num} ${a.nom}`), h('label.champ', {}, h('span', {}, 'Inclinaison', oa), ang), h('label.champ', {}, h('span', {}, 'Taille par rapport aux autres', ot), tai), h('div.rangee', {}, h('button', { onclick: () => faireSigne(id) }, 'Faire signe'), h('button', { onclick: () => base.effacer(`positions/${id}`) }, 'Retirer du mur')));
    }
    suivre(maj);
    return plan;
  }

  // --- Appareils
  function vAppareils() {
    const l = h('ul.appareils'), code = h('input', { type: 'text', maxLength: 5, placeholder: 'KTM47', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Code de l’écran invité' });
    const ajouter = async (ev) => {
      ev.preventDefault(); const c = code.value.trim().toUpperCase();
      if (!estCodeInvite(c)) return dire('Un code invité a 3 lettres puis 2 chiffres, par exemple KTM47.', true);
      const r = await accueillir(c);
      if (r === 'ok') { code.value = ''; dire(`Écran invité ${c} ajouté.`); } else dire(MESSAGES_ACCUEIL[r](c), true);
    };
    contenu.append(h('div.bloc.large', {}, h('h2', {}, 'Appareils de ton mur'), l),
      h('form.bloc', { onsubmit: ajouter }, h('h2', {}, 'Ajouter un écran invité'), h('p', {}, 'Scanne son QR code, ou écris ici le code affiché dessous.'), h('div.rangee.saisie-code', {}, code, h('button.principal', { type: 'submit' }, 'Ajouter'))));
    let cle = '';
    suivre(() => {
      const c = JSON.stringify([E.appareils, E.maitre, Object.keys(E.positions)]); if (c === cle || l.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; cle = c;
      l.replaceChildren(...Object.entries(E.appareils).sort((a, b) => (!!b[1].enLigne - !!a[1].enLigne) || (a[1].num || 99) - (b[1].num || 99)).map(([id, a]) => h('li' + (a.enLigne ? '' : '.absent'), {},
        h('span.pastille', { style: { '--c': a.num ? couleurDe(a.num) : 'var(--trait)' } }, a.num ? String(a.num) : ''),
        h('div', {}, h('input', { value: a.nom || '', maxLength: 24, 'aria-label': 'Nom de l’appareil', onchange: (ev) => renommer(id, ev.target.value.trim() || a.type) }),
          h('small', {}, [id === E.moi ? 'Cet appareil' : a.type, E.maitre === id ? 'maître' : a.role === 'monitor' ? 'monitor' : a.invite ? 'écran invité' : 'écran', a.place && (E.positions[id] ? 'placé' : 'sans place'), !a.enLigne && 'hors ligne'].filter(Boolean).join(', '))),
        h('div.actions', {}, a.enLigne && a.num && h('button', { onclick: () => faireSigne(id) }, 'Faire signe'), (a.invite || !a.enLigne) && h('button', { onclick: () => oublier(id) }, a.invite ? 'Retirer' : 'Oublier')))));
    });
    return null;
  }

  aller(onglet || liste[0]);
  return { aller, detruire() { actuel?.detruire?.(); purge.forEach((f) => f()); stopBandeau(); vue.remove(); } };
}

// Vignettes : la vraie animation, figée, sur trois petits écrans imaginaires
const FAUX = calculerMur({ a: { x: 0, y: 0, a: -0.06, s: 1, w: 120, h: 190 }, b: { x: 170, y: 20, a: 0.05, s: 1, w: 190, h: 130 }, c: { x: 345, y: -10, a: 0.1, s: 1, w: 120, h: 180 } }, { a: { num: 1 }, b: { num: 2 }, c: { num: 3 } });
function vignette(s) {
  const c = h('canvas', { width: 236, height: 116, 'aria-hidden': 'true' }), x = c.getContext('2d'), m = FAUX;
  const dess = () => {
    const k = Math.min(c.width / m.W, c.height / m.H) * 0.96; x.setTransform(k, 0, 0, k, (c.width - m.W * k) / 2, (c.height - m.H * k) / 2);
    x.beginPath(); for (const e of m.ecrans) { e.coins.forEach(([X, Y], i) => (i ? x.lineTo(X, Y) : x.moveTo(X, Y))); x.closePath(); } x.clip();
    const p = reglagesDe(s, {}), t = { compte: 0, texte: 3.4, feux: 4.6, relais: 2.7, ondes: 5 }[s.id] ?? 3.2;
    if (s.id === 'compte') p.cible = 7400;
    if (s.media) { x.fillStyle = '#5B6CFF'; x.fillRect(0, 0, m.W, m.H); x.fillStyle = '#FFC400'; x.beginPath(); if (s.media === 'image') { x.arc(m.W * 0.68, m.H * 0.3, 34, 0, 7); x.fill(); x.fillStyle = '#14162E'; x.beginPath(); x.moveTo(0, m.H); x.lineTo(m.W * 0.3, m.H * 0.35); x.lineTo(m.W * 0.52, m.H * 0.75); x.lineTo(m.W * 0.7, m.H * 0.55); x.lineTo(m.W, m.H); } else { x.moveTo(m.W * 0.4, m.H * 0.22); x.lineTo(m.W * 0.66, m.H * 0.5); x.lineTo(m.W * 0.4, m.H * 0.78); } x.fill(); return; }
    s.dessiner(x, { ...m, t, vue: { x0: 0, y0: 0, x1: m.W, y1: m.H }, maintenant: 0, touches: [], media: () => null }, p);
  };
  dess(); return c;
}
