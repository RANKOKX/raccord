// Vue « écran » : soit le QR code de placement, soit le morceau du mur qui revient à cet appareil.

import { base } from './base.js';
import { E, monAppareil, annoncerGeometrie, aProjeter, toucher, media, videoCommune, arreterVideo } from './etat.js';
import { couleurDe, versEcran, versMur, boite } from './mur.js';
import { h, garderAllume, basculerPleinEcran, pleinEcranPossible } from './outils.js';
import qrcode from '../lib/qrcode.js';

export const LETTRES = ['A', 'B', 'C', 'D']; // haut gauche, haut droite, bas droite, bas gauche

function cheminQR(texte, x, y, t) {
  const q = qrcode(1, 'H'); q.addData(texte, 'Alphanumeric'); q.make();
  const n = q.getModuleCount(), c = t / n; let d = '';
  for (let l = 0; l < n; l++) for (let k = 0; k < n; k++) if (q.isDark(l, k)) d += `M${x + k * c} ${y + l * c}h${c}v${c}h${-c}z`;
  return d;
}

/** Dessine une scène dans un canvas, avec la matrice donnée. */
export function dessinerScene(ctx, mur, matrice, vue, cadre) {
  const { scene, p, t, noir } = cadre;
  ctx.save();
  if (noir) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore(); return; }
  ctx.setTransform(...matrice);
  const m = { ...mur, t, vue, maintenant: base.maintenant(), touches: Object.values(E.touches), media, video: null };
  if (scene.id === 'video') m.video = videoCommune(p.adresse, t, E.projection?.pause != null); else arreterVideo();
  try { scene.dessiner(ctx, m, p); } catch (e) { console.error(scene.id, e); }
  ctx.restore();
}

export function creerEcran(hote, { surMenu, texteMenu }) {
  const canvas = h('canvas'), carte = h('div.placement'), signe = h('div.signe', { hidden: true }), alerte = h('div.alerte-ecran', { hidden: true });
  const barre = h('div.barre-ecran', {},
    h('strong', {}, ''),
    pleinEcranPossible && h('button', { onclick: basculerPleinEcran }, 'Plein écran'),
    h('button', { onclick: surMenu }, texteMenu));
  const vue = h('div.ecran', {}, canvas, carte, alerte, signe, barre);
  hote.append(vue);
  const ctx = canvas.getContext('2d', { alpha: false });
  let L = 0, H = 0, dpr = 1, vivant = true, cleCarte = '', masque = 0, dernierAppel = base.maintenant();

  const montrerBarre = () => { barre.classList.add('visible'); clearTimeout(masque); masque = setTimeout(() => barre.classList.remove('visible'), 4500); };
  montrerBarre();
  garderAllume(true);

  vue.addEventListener('pointerdown', (ev) => {
    if (barre.contains(ev.target)) return;
    montrerBarre();
    const moi = E.mur.ecrans.find((e) => e.id === E.moi);
    if (E.mode === 'projection' && moi && aProjeter().scene.id === 'ondes') { const [x, y] = versMur(moi, ev.clientX, ev.clientY, L, H); toucher(x, y, couleurDe(moi.num)); }
  });

  function mesurer() {
    const r = vue.getBoundingClientRect();
    const l = Math.round(r.width), ht = Math.round(r.height);
    if (!l || !ht || (l === L && ht === H)) return;
    L = l; H = ht;
    // On limite le nombre de pixels dessinés pour rester fluide sur les vieux appareils
    dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2600000 / (L * H)));
    canvas.width = Math.round(L * dpr); canvas.height = Math.round(H * dpr);
    const t = Math.floor(Math.min(L * 0.74, H * 0.58, 1000) / 21) * 21;
    annoncerGeometrie({ w: L, h: H, qr: { x: Math.round((L - t) / 2), y: Math.round((H - t) / 2), t } });
  }

  function dessinerCarte() {
    const a = monAppareil(); if (!a?.geo || !a.num) return;
    const etat = E.vus[E.moi] || '', place = !!E.positions[E.moi];
    const cle = [L, H, a.num, a.nom, etat, place, E.mode].join('|');
    if (cle === cleCarte) return; cleCarte = cle;
    const { x, y, t } = a.geo.qr, c = couleurDe(a.num), b = 16, br = Math.min(L, H) * 0.13, ep = Math.max(8, Math.min(L, H) * 0.022), f = Math.max(17, Math.min(L, H) * 0.055);
    const coin = (cx, cy, sx, sy, i) => `<path d="M${cx + sx * br} ${cy}H${cx}V${cy + sy * br}" fill="none" stroke="${c}" stroke-width="${ep}"/><text x="${cx + sx * (ep * 0.5 + 9)}" y="${cy + sy * (ep * 0.5 + 9) + (sy > 0 ? f * 0.74 : 0)}" font-size="${f}" text-anchor="${sx > 0 ? 'start' : 'end'}">${a.num}${LETTRES[i]}</text>`;
    const info = E.mode === 'projection' ? 'Pas encore placé : scanne-moi avec le monitor'
      : etat === 'place' ? 'Placé ✓' : etat === 'seul' ? 'Vu ! Cadre-moi avec un écran déjà placé' : place ? 'Position connue, tu peux me rescanner' : 'Scanne-moi avec le monitor';
    const sousQR = y + t, reste = H - sousQR, fp = Math.min(15, Math.max(12, L * 0.036));
    carte.innerHTML = `<svg width="${L}" height="${H}" viewBox="0 0 ${L} ${H}" role="img" aria-label="QR code de l’écran ${a.num}">
      <rect width="100%" height="100%" fill="#fff"/><path d="${cheminQR('RC:' + E.moi, x, y, t)}" fill="#000" shape-rendering="crispEdges"/>
      ${coin(b, b, 1, 1, 0)}${coin(L - b, b, -1, 1, 1)}${coin(L - b, H - b, -1, -1, 2)}${coin(b, H - b, 1, -1, 3)}
      <text x="${L / 2}" y="${sousQR + reste * 0.42}" font-size="${Math.min(f, 34)}" text-anchor="middle" class="nom"></text>
      <text x="${L / 2}" y="${sousQR + reste * 0.42 + fp * 1.6}" font-size="${fp}" text-anchor="middle" class="info"></text></svg>`;
    carte.querySelector('.nom').textContent = `${a.num} · ${a.nom}`.slice(0, 26);
    carte.querySelector('.info').textContent = info;
    carte.classList.toggle('ok', etat === 'place');
  }

  function image() {
    if (!vivant) return;
    requestAnimationFrame(image);
    mesurer();
    const a = monAppareil(), moi = E.mur.ecrans.find((e) => e.id === E.moi), montrerQR = E.mode === 'placement' || !moi;
    barre.firstChild.textContent = a?.num ? `${a.num} ${a.nom}` : '';
    carte.hidden = !montrerQR;
    if (montrerQR) { dessinerCarte(); arreterVideo(); } else {
      const M = versEcran(moi, L, H, dpr);
      const v = boite([[0, 0], [L, 0], [L, H], [0, H]].map(([x, y]) => versMur(moi, x, y, L, H)));
      dessinerScene(ctx, E.mur, M, v, aProjeter());
    }
    const pos = E.positions[E.moi], tourne = !montrerQR && pos && (Math.abs(pos.w - L) > L * 0.12 || Math.abs(pos.h - H) > H * 0.12);
    alerte.hidden = !tourne; if (tourne && !alerte.textContent) alerte.textContent = 'Cet écran a changé de sens ou de taille. Rescanne-le.';
    const appel = E.appel[E.moi] || 0;
    if (appel > dernierAppel && a) { dernierAppel = appel; signe.textContent = a.num; signe.style.background = couleurDe(a.num); signe.hidden = false; setTimeout(() => (signe.hidden = true), 2200); }
  }
  requestAnimationFrame(image);
  return { detruire() { vivant = false; vue.remove(); clearTimeout(masque); garderAllume(false); arreterVideo(); } };
}
