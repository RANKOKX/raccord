// Petites fonctions communes.

/** h('button.principal', { onclick }, 'Texte', enfant…) */
export function h(sel, props, ...enfants) {
  const [tag, ...cl] = sel.split('.');
  const e = document.createElement(tag || 'div');
  if (cl.length) e.className = cl.join(' ');
  for (const k in props || {}) {
    const v = props[k];
    if (v === null || v === undefined || v === false) continue;
    if (k === 'style' && typeof v === 'object') for (const s in v) e.style.setProperty(s, v[s]);
    else if (k.startsWith('on') || k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

let boiteMsg;
export function dire(texte, erreur = false) {
  boiteMsg?.remove();
  boiteMsg = h('div.annonce' + (erreur ? '.erreur' : ''), { role: 'status' }, texte);
  document.body.append(boiteMsg);
  const b = boiteMsg; setTimeout(() => b.remove(), erreur ? 7000 : 3200);
}

export function typeAppareil() {
  const u = navigator.userAgent;
  if (/iPhone/.test(u)) return 'iPhone';
  if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/TV|Tizen|Web0S|BRAVIA|AFT/.test(u)) return 'Télé';
  if (/Android/.test(u)) return /Mobile/.test(u) ? 'Téléphone' : 'Tablette';
  if (/Macintosh/.test(u)) return 'Mac';
  if (/CrOS/.test(u)) return 'Chromebook';
  if (/Windows/.test(u)) return 'PC';
  return 'Appareil';
}

const LETTRES_CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sans I ni O, trop proches de 1 et 0
const tirer = (liste, n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => liste[v % liste.length]).join('');
/** Code d'un écran invité : 3 lettres et 2 chiffres au hasard. */
export const nouveauCode = () => tirer(LETTRES_CODE, 3) + tirer('0123456789', 2);
export const estCodeInvite = (t) => /^[A-Z]{3}[0-9]{2}$/.test(t);

/** Identifiant propre à cette fenêtre : deux fenêtres ouvertes = deux écrans différents. */
export async function idFenetre() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const nouveau = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => alphabet[b % 32]).join('');
  let ids; try { ids = JSON.parse(localStorage.getItem('raccord-ids')) || []; } catch { ids = []; }
  const garder = (i) => { if (!ids[i]) { ids[i] = nouveau(); try { localStorage.setItem('raccord-ids', JSON.stringify(ids)); } catch { /* navigation privée */ } } try { sessionStorage.setItem('raccord-place', i); } catch { /* idem */ } return { place: i, id: ids[i] }; };
  if (!navigator.locks) return garder(0);
  const prendre = (i, attente) => new Promise((ok) => {
    const arret = attente ? AbortSignal.timeout(attente) : undefined;
    navigator.locks.request(`raccord-fenetre-${i}`, attente ? { signal: arret } : { ifAvailable: true }, (v) => { if (!v) return ok(false); ok(true); return new Promise(() => {}); }).catch(() => ok(false));
  });
  const ancien = sessionStorage.getItem('raccord-place');
  if (ancien !== null && (await prendre(+ancien, 900))) return garder(+ancien);
  for (let i = 0; i < 40; i++) if (await prendre(i)) return garder(i);
  return garder(0);
}

let verrou = null, veilleVoulue = false;
async function demanderVeille() { try { if (veilleVoulue && document.visibilityState === 'visible') verrou = await navigator.wakeLock?.request('screen'); } catch { /* refusé : batterie faible, etc. */ } }
export function garderAllume(oui) { veilleVoulue = oui; if (oui) demanderVeille(); else { verrou?.release().catch(() => {}); verrou = null; } }
document.addEventListener('visibilitychange', demanderVeille);
document.addEventListener('pointerdown', () => { if (veilleVoulue && (!verrou || verrou.released)) demanderVeille(); });

export const pleinEcranPossible = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
export function basculerPleinEcran() {
  const d = document, r = d.documentElement;
  if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  else Promise.resolve((r.requestFullscreen || r.webkitRequestFullscreen)?.call(r)).catch(() => {});
}
