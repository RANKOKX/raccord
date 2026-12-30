// L'état partagé du mur, tenu à jour en direct, et les actions qui le modifient.

import { base, invites } from './base.js';
import { calculerMur } from './mur.js';
import { sceneDe, reglagesDe } from './scenes.js';
import { typeAppareil, estCodeInvite } from './outils.js';

export const E = {
  moi: null, appareils: {}, positions: {}, projection: null, reglages: {}, mode: 'placement',
  maitre: null, vus: {}, touches: {}, medias: {}, appel: {}, connecte: false, pret: false, invite: false,
  mur: calculerMur({}, {}),
};
const auditeurs = new Set();
export const surChangement = (cb) => { auditeurs.add(cb); return () => auditeurs.delete(cb); };
let prevu = false;
const annoncer = () => { if (prevu) return; prevu = true; queueMicrotask(() => { prevu = false; for (const cb of [...auditeurs]) cb(); }); };

export function ouvrirEtat(id, invite = false) {
  E.moi = id; E.invite = invite;
  const cles = ['appareils', 'positions', 'projection', 'reglages', 'mode', 'maitre', 'vus', 'touches', 'medias', 'appel'];
  let restent = cles.length;
  for (const c of cles) {
    let premier = true;
    base.ecouter(c, (v) => {
      E[c] = v ?? (c === 'projection' || c === 'maitre' ? null : c === 'mode' ? 'placement' : {});
      if (c === 'positions' || c === 'appareils') E.mur = calculerMur(E.positions, E.appareils);
      // Une vieille connexion qui expire peut nous déclarer absents à tort : on se signale à nouveau
      if (c === 'appareils' && present && E.connecte && !E.appareils[id]?.enLigne && (!invite || E.appareils[id])) base.modifier(`appareils/${id}`, { ...mesInfos, enLigne: true });
      if (premier) { premier = false; if (!--restent) E.pret = true; }
      annoncer();
    });
  }
  base.surConnexion((v) => { E.connecte = v; annoncer(); });
}

// --- Cet appareil ---------------------------------------------------------------------

let mesInfos = {}, present = false;
export const monAppareil = () => E.appareils[E.moi];

export async function prendreRole(role, place) {
  mesInfos = { ...mesInfos, type: typeAppareil(), role, place };
  if (E.invite) { // numéro et nom sont donnés par le maître
    if (!present) { present = true; base.presence(E.moi, () => mesInfos); }
    return base.modifier(`appareils/${E.moi}`, { ...mesInfos, enLigne: true });
  }
  if (place) {
    const n = await base.transaction('numeros', (t) => {
      t = t || {};
      if (Object.values(t).includes(E.moi)) return t;
      let i = 1; while (t[`n${i}`]) i++;
      t[`n${i}`] = E.moi; return t;
    });
    mesInfos.num = +Object.keys(n).find((k) => n[k] === E.moi).slice(1);
  } else { delete mesInfos.num; base.effacer(`positions/${E.moi}`); liberer(E.moi); }
  if (!E.appareils[E.moi]?.nom) mesInfos.nom = typeAppareil(); else delete mesInfos.nom;
  if (!present) { present = true; base.presence(E.moi, () => mesInfos); }
  await base.modifier(`appareils/${E.moi}`, { num: null, ...mesInfos, enLigne: true });
  if (role === 'maitre') await base.ecrire('maitre', E.moi);
  else if (E.maitre === E.moi) await base.effacer('maitre');
}
const liberer = (id) => base.transaction('numeros', (t) => { if (t) for (const k in t) if (t[k] === id) t[k] = null; return t; });

/** L'écran annonce sa taille et l'endroit exact de son QR code. */
export function annoncerGeometrie(g) {
  if (JSON.stringify(g) === JSON.stringify(mesInfos.geo)) return;
  mesInfos.geo = g;
  base.modifier(`appareils/${E.moi}`, { geo: g });
}

export const renommer = (id, nom) => { if (id === E.moi) mesInfos.nom = nom; return base.modifier(`appareils/${id}`, { nom }); };
export const faireSigne = (id) => base.ecrire(`appel/${id}`, base.maintenant());
export async function oublier(id) {
  const invite = E.appareils[id]?.invite;
  if (invite) { await invites.renvoyer(id, invite); await liberer(id); return; }
  await base.effacer(`positions/${id}`); await liberer(id); await base.effacer(`appareils/${id}`);
}

/** Fait entrer un écran invité dans le mur. Renvoie 'ok', 'introuvable', 'pris' ou 'refus'. */
let file = Promise.resolve();
export const accueillir = (code) => (file = file.then(() => accueillirUn(code)).catch((e) => { console.error(e); return 'refus'; }));
async function accueillirUn(code) {
  const v = await invites.chercher(code);
  if (!v) return 'introuvable';
  if (v.pris) return 'pris';
  if (E.appareils[code]) return 'ok';
  const n = await base.transaction('numeros', (t) => {
    t = t || {};
    // Les numéros des invités partis redeviennent libres
    for (const k in t) if (estCodeInvite(t[k]) && t[k] !== code && !E.appareils[t[k]]) delete t[k];
    if (Object.values(t).includes(code)) return t;
    let i = 1; while (t[`n${i}`]) i++;
    t[`n${i}`] = code; return t;
  });
  const num = +Object.keys(n).find((k) => n[k] === code).slice(1), type = v.type || 'Appareil';
  await invites.prendre(code, v.uid, { num, nom: `${type} ${code}`, type, role: 'ecran', place: true, invite: v.uid, enLigne: true });
  return 'ok';
}
export const MESSAGES_ACCUEIL = {
  introuvable: (c) => `Le code ${c} n’existe pas. Vérifie qu’il est bien affiché sur l’écran invité.`,
  pris: (c) => `L’écran ${c} appartient déjà à un autre mur.`,
  refus: () => 'La base refuse les invités. Republie les règles de database.rules.json dans Firebase (TUTO.md, étape 4).',
};

// --- Projection -----------------------------------------------------------------------

export const SUITE_DEFAUT = ['circuit', 'aquarium', 'balles', 'vague', 'feux'];
const relatif = () => ({ debut: base.maintenant() + 250, pause: null, vitesse: 1 });

export async function projeter(id) { await base.modifier('', { projection: { type: 'scene', id, noir: false, ...relatif() }, mode: 'projection' }); }
export async function projeterSuite(ids, duree) { await base.modifier('', { projection: { type: 'suite', ids, duree, noir: false, ...relatif() }, mode: 'projection' }); }
export const mettreNoir = (v) => base.modifier('projection', { noir: v });
export const passerEn = (mode) => base.ecrire('mode', mode);
export const recommencer = () => base.modifier('projection', { debut: base.maintenant() + 250, pause: E.projection?.pause != null ? 0 : null });
export function mettrePause(v) {
  const p = E.projection; if (!p) return;
  return v ? base.modifier('projection', { pause: tempsBrut(p) }) : base.modifier('projection', { debut: base.maintenant() - (p.pause / p.vitesse) * 1000, pause: null });
}
export const regler = (scene, cle, v) => base.modifier(`reglages/${scene}`, { [cle]: v });

const tempsBrut = (p) => (p.pause != null ? p.pause : Math.max(0, (base.maintenant() - p.debut) / 1000) * (p.vitesse || 1));

/** Ce qu'il faut dessiner maintenant : la scène, son temps, ses réglages. */
export function aProjeter() {
  const p = E.projection;
  if (!p) return { scene: sceneDe('mire'), p: {}, t: base.maintenant() / 1000 % 3600 };
  let t = tempsBrut(p), id = p.id;
  if (p.type === 'suite') { const ids = p.ids || SUITE_DEFAUT, k = Math.floor(t / p.duree); id = ids[k % ids.length]; t -= k * p.duree; }
  const scene = sceneDe(id);
  return { scene, p: reglagesDe(scene, E.reglages[id]), t, noir: p.noir };
}

export function toucher(x, y, couleur) {
  toucher.n = ((toucher.n || 0) + 1) % 4;
  base.ecrire(`touches/${E.moi}/${toucher.n}`, { x, y, t: base.maintenant(), c: couleur });
}

// --- Images et vidéos -----------------------------------------------------------------

const cache = {};
export function media(id) {
  let i = cache[id];
  if (!i) {
    i = cache[id] = new Image();
    base.lire(`mediasDonnees/${id}`).then((d) => { if (d) i.src = d; else delete cache[id]; }).catch(() => { delete cache[id]; });
  }
  return i.complete && i.naturalWidth ? i : null;
}
export async function ajouterImage(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image(); img.src = url; await img.decode();
    let cote = 1920, q = 0.82, donnees;
    do {
      const k = Math.min(1, cote / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      donnees = c.toDataURL('image/jpeg', q); cote *= 0.8; q -= 0.05;
    } while (donnees.length > 1100000 && cote > 500);
    const id = 'i' + Date.now().toString(36);
    await base.ecrire(`mediasDonnees/${id}`, donnees);
    await base.ecrire(`medias/${id}`, { nom: fichier.name.slice(0, 60) });
    return id;
  } finally { URL.revokeObjectURL(url); }
}
export async function supprimerImage(id) { await base.effacer(`medias/${id}`); await base.effacer(`mediasDonnees/${id}`); }

let video = null;
export function videoCommune(adresse, t, enPause) {
  if (!adresse) { video?.pause(); return null; }
  const url = /^https?:/i.test(adresse) ? adresse : 'medias/' + encodeURIComponent(adresse.trim());
  if (!video) { video = document.createElement('video'); Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto' }); video.setAttribute('playsinline', ''); }
  if (video.dataset.url !== url) { video.dataset.url = url; video.src = url; }
  if (video.readyState >= 1 && video.duration) {
    const but = t % video.duration, ecart = video.currentTime - but;
    if (enPause) { video.pause(); if (Math.abs(ecart) > 0.05 && !video.seeking) video.currentTime = but; }
    else {
      if (video.paused) video.play().catch(() => {});
      if (Math.abs(ecart) > 0.4 && Math.abs(ecart) < video.duration - 0.4) { if (!video.seeking) video.currentTime = but + 0.08; } else video.playbackRate = Math.abs(ecart) > 0.03 && Math.abs(ecart) < 0.4 ? 1 - ecart * 0.5 : 1;
    }
  }
  return video;
}
export const arreterVideo = () => video && !video.paused && video.pause();
