// Point de départ : connexion, choix du rôle, affichage de la bonne vue.

import { compte, invites, demarrerBase, configuree, configSansBase, essai } from './base.js';
import { E, ouvrirEtat, prendreRole, surChangement } from './etat.js';
import { creerEcran, creerAttente } from './ecran.js';
import { creerRegie } from './regie.js';
import { calculerMur } from './mur.js';
import { sceneDe, reglagesDe, POLICE } from './scenes.js';
import { h, dire, idFenetre, nouveauCode, typeAppareil } from './outils.js';

const racine = document.getElementById('app');
let vues = [];
const nettoyer = () => { vues.forEach((v) => v.detruire?.()); vues = []; racine.replaceChildren(); };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

const ERREURS = {
  'auth/unauthorized-domain': () => `Firebase ne connaît pas encore cette adresse. Ajoute « ${location.hostname} » dans Authentication, Paramètres, Domaines autorisés (TUTO.md, étape 3).`,
  'auth/operation-not-allowed': () => 'La connexion Google n’est pas activée dans Firebase (TUTO.md, étape 3).',
  'auth/configuration-not-found': () => 'Authentication n’est pas encore activé dans Firebase (TUTO.md, étape 3).',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': () => 'La clé apiKey de firebase-config.js n’est pas la bonne (TUTO.md, étape 5).',
  'auth/popup-blocked': () => 'Le navigateur a bloqué la fenêtre Google. Autorise les fenêtres pour ce site et réessaie.',
  'auth/network-request-failed': () => 'Pas de réseau. Vérifie la connexion internet et réessaie.',
};
addEventListener('raccord-refus', () => { if (!E.invite) panneBase(); }); // un invité retiré du mur perd l'accès : c'est normal
addEventListener('unhandledrejection', (e) => { if (!E.invite && /permission[_ ]denied/i.test(e.reason?.message || e.reason?.code || '')) panneBase(); });
let pannePublee = false;
function panneBase() { if (pannePublee) return; pannePublee = true; nettoyer(); accueil(h('h1', {}, 'La base refuse l’accès'), h('p', {}, 'Les règles de sécurité ne sont pas publiées. Dans Firebase, ouvre Realtime Database, onglet Règles, colle le contenu de database.rules.json puis clique sur Publier (TUTO.md, étape 4).'), h('button.principal', { onclick: () => location.reload() }, 'Réessayer')); }

// --- Page d'accueil : un vrai petit mur, avec le vrai moteur ----------------------------

function accueil(...contenu) {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  racine.append(h('main.accueil', {}, h('div.vitrine', {}, canvas), h('div.accueil-texte', {}, contenu)));
  const mur = calculerMur({ a: { x: 0, y: 0, a: -0.12, s: 1, w: 300, h: 560 }, b: { x: 560, y: -90, a: 0.05, s: 1, w: 620, h: 400 }, c: { x: 480, y: 330, a: -0.04, s: 1, w: 400, h: 300 }, d: { x: 980, y: 250, a: 0.14, s: 1, w: 280, h: 500 } }, { a: { num: 1 }, b: { num: 2 }, c: { num: 3 }, d: { num: 4 } });
  const x = canvas.getContext('2d'), doux = matchMedia('(prefers-reduced-motion: reduce)').matches; let vivant = true;
  const suite = ['circuit', 'aquarium', 'balles', 'vague'];
  (function image(ts = 0) {
    if (!vivant) return;
    if (!doux) requestAnimationFrame(image); else setTimeout(() => vivant && image(3000), 1000);
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), L = Math.round(r.width * d), H = Math.round(r.height * d); if (!L) return;
    if (canvas.width !== L || canvas.height !== H) { canvas.width = L; canvas.height = H; }
    const k = Math.min(L / mur.W, H / mur.H) * 0.9, t = ts / 1000, s = sceneDe(suite[Math.floor(t / 9) % suite.length]);
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, L, H); x.setTransform(k, 0, 0, k, (L - mur.W * k) / 2, (H - mur.H * k) / 2);
    const trace = (e, m) => { x.beginPath(); x.save(); x.translate(e.x, e.y); x.rotate(e.a); x.roundRect(-e.w / 2 - m, -e.h / 2 - m, e.w + 2 * m, e.h + 2 * m, 26 + m); x.restore(); };
    for (const e of mur.ecrans) { x.fillStyle = '#14162E'; trace(e, 15); x.fill(); }
    x.save(); const tout = new Path2D(); for (const e of mur.ecrans) { const q = new Path2D(); q.roundRect(-e.w / 2, -e.h / 2, e.w, e.h, 22); tout.addPath(q, new DOMMatrix([Math.cos(e.a), Math.sin(e.a), -Math.sin(e.a), Math.cos(e.a), e.x, e.y])); } x.clip(tout);
    s.dessiner(x, { ...mur, t: t + 3, vue: { x0: 0, y0: 0, x1: mur.W, y1: mur.H }, maintenant: Date.now(), touches: [], media: () => null }, reglagesDe(s, {})); x.restore();
  })();
  vues.push({ detruire() { vivant = false; } });
}

function pageConnexion() {
  nettoyer();
  const erreur = h('p.erreur-texte', { role: 'alert', hidden: true });
  const tenter = (f, siInterdit) => async () => {
    b.disabled = i.disabled = true; erreur.hidden = true;
    try { await f(); } catch (e) {
      if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) { console.error(e); erreur.textContent = (['auth/operation-not-allowed', 'auth/admin-restricted-operation'].includes(e.code) ? siInterdit : ERREURS[e.code]?.()) || `La connexion a échoué (${e.code || e.message}).`; erreur.hidden = false; }
    }
    b.disabled = i.disabled = false;
  };
  const b = h('button.principal.google', { onclick: tenter(compte.connecter, ERREURS['auth/operation-not-allowed']()) }, essai ? 'Continuer avec un compte d’essai' : 'Se connecter avec Google');
  const i = h('button.invite', { onclick: tenter(invites.entrer, 'Le mode invité n’est pas activé dans Firebase : active « Anonyme » dans les modes de connexion (TUTO.md, étape 3).') }, 'Continuer en tant qu’invité');
  accueil(h('h1', {}, 'Raccord'), h('p.grand', {}, 'Tous tes appareils, un seul écran.'), h('div.entrees', {}, b, h('small', {}, 'Pour diriger les écrans, ou en être un.'), i, h('small', {}, 'Sans compte : cet appareil devient un écran, à faire scanner par le maître.')), erreur);
}

function pageConfig() {
  nettoyer();
  accueil(h('h1', {}, 'Raccord'), h('p.grand', {}, 'Il reste à brancher Firebase.'),
    h('p', {}, configSansBase ? 'Il manque la ligne databaseURL dans firebase-config.js. Elle se trouve en haut de la page Realtime Database (TUTO.md, étape 5).' : 'Remplis firebase-config.js en suivant TUTO.md, puis recharge cette page.'),
    h('button', { onclick: () => { location.search = '?essai'; } }, 'Essayer sans Firebase, avec plusieurs fenêtres'));
}

// --- Rôles ----------------------------------------------------------------------------

const memoire = (cle, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(cle)); localStorage.setItem(cle, JSON.stringify(v)); } catch { return null; } };

function pageRoles(utilisateur) {
  nettoyer();
  const c = h('input', { type: 'checkbox' }); c.checked = !!memoire('raccord-maitre-place');
  const choix = (role, nom, texte, plus) => h('div.role', {}, h('button', { onclick: () => { memoire('raccord-maitre-place', c.checked); lancer(role, role === 'ecran' || (role === 'maitre' && c.checked)); } }, h('b', {}, nom), h('span', {}, texte)), plus);
  accueil(h('h1', {}, 'Que fait cet appareil\u00a0?'),
    h('div.roles', {},
      choix('ecran', 'Écran', 'Il affiche son QR code, puis son morceau de l’image.'),
      choix('monitor', 'Monitor', 'Le téléphone qui scanne les QR codes pour situer les écrans.'),
      choix('maitre', 'Maître', 'Il choisit ce qui est projeté et dirige tous les écrans.', h('label.coche', {}, c, 'Le maître sert aussi d’écran et prend une place'))),
    h('p.compte', {}, essai ? 'Mode essai : ouvre d’autres fenêtres de cette page.' : utilisateur.email, ' ', h('button.lien', { onclick: () => compte.deconnecter() }, essai ? 'Quitter' : 'Se déconnecter')));
}

// --- Invité : un écran sans compte Google ----------------------------------------------

let partir = false;
async function parcoursInvite(place) {
  nettoyer(); racine.append(h('p.attente', {}, 'Chargement…'));
  const garde = memoire('raccord-invites') || {};
  let code = garde[place], ok = false;
  try {
    for (let n = 0; n < 6 && !ok; n++) { if (!code || n) code = nouveauCode(); ok = await invites.reserver(code, typeAppareil()); } // code déjà pris : on en tire un autre
  } catch (e) { console.error(e); }
  if (!ok) { E.invite = false; return panneBase(); }
  garde[place] = code; memoire('raccord-invites', garde);
  quitterInvite = async () => { partir = true; await invites.quitter(code); const g = memoire('raccord-invites') || {}; delete g[place]; memoire('raccord-invites', g); await compte.deconnecter(); };
  nettoyer(); vues.push(creerAttente(racine, { code, surMenu: quitterInvite }));
  let mur = null;
  invites.suivre(code, (m) => {
    if (partir) return;
    if (!m) { if (mur) location.reload(); return; } // le maître a retiré cet écran
    if (mur) return; mur = m;
    invites.rejoindre(m); ouvrirEtat(code, true);
    const stop = surChangement(() => { if (E.pret && E.appareils[code]) { stop(); lancer('ecran', true); } });
  });
}
let quitterInvite = null;

let utilisateurActuel = null;
async function lancer(role, place, onglet) {
  nettoyer(); if (!E.invite) memoire('raccord-role-' + E.moi, { role, place });
  try { await Promise.race([prendreRole(role, place), new Promise((_, r) => setTimeout(() => r(new Error('attente')), 12000))]); }
  catch (e) { if (pannePublee) return; if (e.message !== 'attente') console.error(e); dire('La base ne répond pas. Vérifie le réseau et la ligne databaseURL.', true); }
  if (pannePublee) return;
  const changerRole = (r) => { if (typeof r === 'string') return lancer(r, r === 'maitre' && !!memoire('raccord-maitre-place')); memoire('raccord-role-' + E.moi, null); pageRoles(utilisateurActuel); };
  if (role === 'ecran') { vues.push(creerEcran(racine, E.invite ? { surMenu: quitterInvite, texteMenu: 'Quitter' } : { surMenu: () => changerRole(), texteMenu: 'Changer de rôle' })); return; }
  if (!place) { vues.push(creerRegie(racine, { role, onglet, changerRole })); return; }

  // Maître qui est aussi un écran : la régie se pose par-dessus et se referme
  let regie = null;
  const ouvrir = () => { if (!regie) regie = creerRegie(panneau, { role, changerRole, fermer, onglet: 'projeter' }); panneau.hidden = false; };
  const fermer = () => { regie?.detruire(); regie = null; panneau.hidden = true; };
  const ecran = creerEcran(racine, { surMenu: ouvrir, texteMenu: 'Ouvrir la régie' });
  const panneau = h('div.panneau', { hidden: true }); racine.append(h('button.bouton-regie', { onclick: ouvrir }, 'Régie'), panneau);
  let mode = E.mode, jeScanne = () => panneau.querySelector('.scanner');
  const stop = surChangement(() => { if (E.mode !== mode) { mode = E.mode; if (mode === 'placement' && regie && !jeScanne() && document.visibilityState === 'visible') fermer(); } });
  vues.push(ecran, { detruire() { stop(); fermer(); } });
  if (E.mode === 'projection') ouvrir();
}

// --- Démarrage ------------------------------------------------------------------------

document.fonts?.load(`800 20px ${POLICE}`); document.fonts?.load(`600 20px ${POLICE}`);

if (!essai && (!configuree || configSansBase)) pageConfig();
else {
  const { id, place } = await idFenetre();
  try { await demarrerBase(); } catch (e) { console.error(e); accueil(h('h1', {}, 'Raccord'), h('p', {}, 'Firebase n’a pas pu démarrer. Vérifie firebase-config.js : guillemets, virgules, et la ligne databaseURL.')); throw e; }
  let ouvert = false;
  compte.surveiller((u) => {
    if (!u) return pageConnexion();
    if (ouvert) return; ouvert = true; utilisateurActuel = u;
    if (u.invite) return parcoursInvite(place);
    nettoyer(); racine.append(h('p.attente', {}, 'Chargement…'));
    const lent = setTimeout(() => dire('La base ne répond pas. Vérifie le réseau et la ligne databaseURL de firebase-config.js.', true), 10000);
    ouvrirEtat(id);
    const stop = surChangement(() => {
      if (!E.pret) return; stop(); clearTimeout(lent);
      const r = memoire('raccord-role-' + id); // au redémarrage, l'appareil reprend son rôle tout seul
      if (r?.role) lancer(r.role, r.place); else pageRoles(u);
    });
  });
}
