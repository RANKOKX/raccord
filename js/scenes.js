// Les animations. Chacune est une fonction du temps commun : dessiner(ctx, m, p).
// Elle dessine TOUT le mur ; chaque écran n'en montre que son morceau.
// Règle d'or : jamais de Math.random() ni d'état gardé en mémoire, sinon les
// écrans ne seraient plus d'accord entre eux. Pour du hasard, utiliser hasard(n).
//
// m = { t, W, H, u, ecrans, vue, maintenant, touches, media(id), video }
//   t   : secondes depuis le début      W,H : taille du mur
//   u   : petit côté d'un écran moyen   vue : partie visible {x0,y0,x1,y1}

const TAU = Math.PI * 2;
export const POLICE = '"Bricolage", system-ui, sans-serif';

export function hasard(n, s = 0) {
  let x = Math.imul((n | 0) + 1, 374761393) ^ Math.imul(s + 1, 668265263);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
const mod = (a, b) => ((a % b) + b) % b;
const mix = (a, b, k) => a + (b - a) * k;
const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const triangle = (x) => 1 - Math.abs(mod(x, 2) - 1);
const visible = (m, x, y, r) => x + r > m.vue.x0 && x - r < m.vue.x1 && y + r > m.vue.y0 && y - r < m.vue.y1;

const PALETTES = {
  mire: ['#FFC400', '#12B5D6', '#2DB564', '#E0368C', '#F0503C', '#5B6CFF'],
  coucher: ['#FF6B35', '#F7B32B', '#D7263D', '#8E2DE2', '#FF9F80'],
  ocean: ['#0FA3B1', '#3D7DFF', '#7BDFF2', '#1B4DDB', '#B8F2E6'],
  jungle: ['#2DB564', '#A7D129', '#0B8457', '#F8D847', '#5FD6A0'],
  bonbon: ['#FF5DA2', '#9B5DE5', '#00BBF9', '#FEE440', '#00F5D4'],
};
const palette = { cle: 'palette', label: 'Couleurs', type: 'choix', def: 'mire', options: [['mire', 'Mire'], ['coucher', 'Coucher de soleil'], ['ocean', 'Océan'], ['jungle', 'Jungle'], ['bonbon', 'Bonbon']] };
const pal = (p) => PALETTES[p.palette] || PALETTES.mire;

const fond = (ctx, m, style) => { ctx.fillStyle = style; ctx.fillRect(m.vue.x0 - 2, m.vue.y0 - 2, m.vue.x1 - m.vue.x0 + 4, m.vue.y1 - m.vue.y0 + 4); };
const chemin = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };

/** Écrit un texte centré, réduit s'il dépasse de la boîte. */
function texteDans(ctx, txt, x, y, w, h, couleur) {
  ctx.font = `800 100px ${POLICE}`;
  const l = ctx.measureText(txt).width || 1;
  const k = Math.min((w * 0.92) / l, (h * 0.8) / 100);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.fillStyle = couleur; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(txt, 0, 35);
  ctx.restore();
}
/** Le même contenu, soit une fois sur tout le mur, soit droit sur chaque écran. */
function placerContenu(ctx, m, parEcran, dessin) {
  if (!parEcran) return dessin(m.W / 2, m.H / 2, m.W, m.H);
  for (const e of m.ecrans) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.a); dessin(0, 0, e.w, e.h); ctx.restore(); }
}
/** La hauteur où une ligne de texte traverse le plus d'écrans (et le moins de vide). */
function meilleureHauteur(m, T) {
  let mieux = m.H / 2, note = -1;
  for (let i = 0; i <= 40; i++) {
    const y = T / 2 + ((m.H - T) * i) / 40; let n = 0;
    for (const e of m.ecrans) {
      const ys = e.coins.map((c) => c[1]), r = Math.max(0, Math.min(y + T / 2, Math.max(...ys)) - Math.max(y - T / 2, Math.min(...ys))) / T;
      n += r * r * (1 + (0.5 * e.w) / m.W);
    }
    n -= (Math.abs(y - m.H / 2) / m.H) * 0.2;
    if (n > note) { note = n; mieux = y; }
  }
  return mieux;
}
const surQuoi = { cle: 'ou', label: 'Affichage', type: 'choix', def: 'mur', options: [['mur', 'Un seul, étalé sur tous les écrans'], ['chacun', 'Le même en entier sur chaque écran']] };

// --- Parcours qui passe par tous les écrans -------------------------------------------

let cacheParcours = { cle: '', r: null };
export function parcours(m, ordre = 'court') {
  const cle = ordre + m.ecrans.map((e) => `${e.id},${e.x | 0},${e.y | 0},${e.w | 0},${e.h | 0}`).join(';');
  if (cacheParcours.cle === cle) return cacheParcours.r;
  const E = m.ecrans;
  let pts;
  const cx = E.reduce((s, e) => s + e.x, 0) / E.length, cy = E.reduce((s, e) => s + e.y, 0) / E.length;
  let xx = 0, yy = 0, xy = 0;
  for (const e of E) { xx += (e.x - cx) ** 2; yy += (e.y - cy) ** 2; xy += (e.x - cx) * (e.y - cy); }
  const tr = (xx + yy) / 2, d = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
  const grand = Math.sqrt((tr + d) / E.length), petit = Math.sqrt(Math.max(0, tr - d) / E.length);
  if (E.length === 1) {
    const e = E[0];
    pts = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU, x = Math.cos(a) * e.w * 0.33, y = Math.sin(a) * e.h * 0.33; return [e.x + Math.cos(e.a) * x - Math.sin(e.a) * y, e.y + Math.sin(e.a) * x + Math.cos(e.a) * y]; });
  } else if (ordre === 'court' && petit < Math.max(grand * 0.22, m.u * 0.2)) {
    // Écrans en ligne : aller d'un côté, retour de l'autre
    const ang = 0.5 * Math.atan2(2 * xy, xx - yy), ux = Math.cos(ang), uy = Math.sin(ang);
    const L = [...E].sort((a, b) => (a.x - b.x) * ux + (a.y - b.y) * uy);
    const cote = (e, s) => { const k = Math.min(e.w, e.h) * 0.24 * s; return [e.x - uy * k, e.y + ux * k]; };
    const bout = (e, s) => { const k = Math.min(e.w, e.h) * 0.3 * s; return [e.x + ux * k, e.y + uy * k]; };
    pts = [bout(L[0], -1), ...L.map((e) => cote(e, -1)), bout(L[L.length - 1], 1), ...[...L].reverse().map((e) => cote(e, 1))];
  } else {
    let o = [...E];
    if (ordre === 'court') {
      // Plus proche voisin, puis on décroise la boucle
      const reste = [...E]; o = [reste.shift()];
      while (reste.length) { const q = o[o.length - 1]; reste.sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y)); o.push(reste.shift()); }
      const n = o.length, D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      for (let tour = 0, mieux = true; mieux && tour < 60; tour++) {
        mieux = false;
        for (let i = 0; i < n - 1; i++) for (let j = i + 2; j < n; j++) {
          const a = o[i], b = o[i + 1], c = o[j], dd = o[(j + 1) % n];
          if (a === dd) continue;
          if (D(a, c) + D(b, dd) < D(a, b) + D(c, dd) - 1e-6) { o = [...o.slice(0, i + 1), ...o.slice(i + 1, j + 1).reverse(), ...o.slice(j + 1)]; mieux = true; }
        }
      }
    }
    pts = o.map((e) => [e.x, e.y]);
    if (pts.length === 2) pts = [pts[0], [(pts[0][0] + pts[1][0]) / 2 + m.u * 0.2, (pts[0][1] + pts[1][1]) / 2 - m.u * 0.2], pts[1], [(pts[0][0] + pts[1][0]) / 2 - m.u * 0.2, (pts[0][1] + pts[1][1]) / 2 + m.u * 0.2]];
  }
  // Courbe lisse fermée passant par les points, découpée en pas réguliers
  const fin = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[mod(i - 1, n)], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    const dn = (a, b) => Math.max(Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])), 1e-3);
    const t0 = 0, t1 = t0 + dn(p0, p1), t2 = t1 + dn(p1, p2), t3 = t2 + dn(p2, p3);
    for (let k = 0; k < 48; k++) {
      const t = mix(t1, t2, k / 48);
      fin.push([0, 1].map((c) => {
        const A1 = ((t1 - t) * p0[c] + (t - t0) * p1[c]) / (t1 - t0), A2 = ((t2 - t) * p1[c] + (t - t1) * p2[c]) / (t2 - t1), A3 = ((t3 - t) * p2[c] + (t - t2) * p3[c]) / (t3 - t2);
        const B1 = ((t2 - t) * A1 + (t - t0) * A2) / (t2 - t0), B2 = ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1);
        return ((t2 - t) * B1 + (t - t1) * B2) / (t2 - t1);
      }));
    }
  }
  const cumul = [0];
  for (let i = 1; i <= fin.length; i++) { const a = fin[i - 1], b = fin[i % fin.length]; cumul.push(cumul[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
  const longueur = cumul[cumul.length - 1];
  const en = (s) => {
    s = mod(s, longueur);
    let a = 0, b = cumul.length - 1;
    while (b - a > 1) { const c = (a + b) >> 1; if (cumul[c] <= s) a = c; else b = c; }
    const p = fin[a], q = fin[(a + 1) % fin.length], k = (s - cumul[a]) / Math.max(cumul[a + 1] - cumul[a], 1e-6);
    return { x: mix(p[0], q[0], k), y: mix(p[1], q[1], k), a: Math.atan2(q[1] - p[1], q[0] - p[0]) };
  };
  cacheParcours = { cle, r: { points: fin, longueur, en } };
  return cacheParcours.r;
}

function voiture(ctx, L, couleur, num) {
  const l = L * 0.52;
  const pave = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
  ctx.fillStyle = 'rgba(255,240,190,.16)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(L * 0.48, s * l * 0.28); ctx.lineTo(L * 1.9, s * l * 0.28 - l * 0.55); ctx.lineTo(L * 1.9, s * l * 0.28 + l * 0.55); ctx.fill(); }
  ctx.fillStyle = '#0c0d1c';
  for (const x of [-0.36, 0.2]) for (const y of [-0.56, 0.38]) pave(x * L, y * l, L * 0.2, l * 0.18, L * 0.03);
  ctx.fillStyle = couleur; pave(-L / 2, -l * 0.46, L, l * 0.92, [L * 0.1, L * 0.24, L * 0.24, L * 0.1]);
  ctx.fillStyle = 'rgba(255,255,255,.85)'; pave(-L * 0.5, -l * 0.09, L, l * 0.18, 0);
  ctx.fillStyle = '#171a38'; pave(-L * 0.24, -l * 0.36, L * 0.46, l * 0.72, L * 0.1);
  ctx.fillStyle = couleur; pave(-L * 0.17, -l * 0.31, L * 0.26, l * 0.62, L * 0.05);
  ctx.fillStyle = '#fff'; ctx.font = `800 ${l * 0.5}px ${POLICE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(num, -L * 0.04, l * 0.18);
  ctx.fillStyle = '#FFF3C4'; for (const s of [-1, 1]) pave(L * 0.42, s * l * 0.28 - l * 0.08, L * 0.07, l * 0.16, L * 0.02);
  ctx.fillStyle = '#FF3B30'; for (const s of [-1, 1]) pave(-L * 0.5, s * l * 0.28 - l * 0.09, L * 0.05, l * 0.18, L * 0.02);
}

function feux(ctx, m, t, intervalle, couleurs) {
  const k1 = Math.floor(t / intervalle), k0 = Math.floor((t - 4) / intervalle);
  for (let k = Math.max(0, k0); k <= k1; k++) {
    const age = t - (k + hasard(k, 1) * 0.8) * intervalle;
    if (age < 0 || age > 4) continue;
    const x = mix(0.06, 0.94, hasard(k, 2)) * m.W, y = mix(0.12, 0.62, hasard(k, 3)) * m.H, c = couleurs[(hasard(k, 4) * couleurs.length) | 0];
    const R = m.u * mix(0.55, 1.05, hasard(k, 5)), montee = 1.1;
    if (age < montee) {
      for (let q = 0; q < 9; q++) {
        const f = borne((age - q * 0.02) / montee), e = 1 - (1 - f) ** 2, py = mix(m.H * 1.05, y, e), px = x + Math.sin(f * 9) * m.u * 0.012;
        ctx.globalAlpha = (1 - q / 9) * 0.9; ctx.fillStyle = '#FFE9B0';
        ctx.beginPath(); ctx.arc(px, py, m.u * 0.011 * (1 - q / 12), 0, TAU); ctx.fill();
      }
    } else {
      const v = age - montee, vie = 2.6;
      if (v > vie || !visible(m, x, y, R * 2)) { ctx.globalAlpha = 1; continue; }
      const flash = borne(1 - v * 5);
      if (flash) { ctx.globalAlpha = flash * 0.8; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, R * 0.35, 0, TAU); ctx.fill(); }
      const n = 72; ctx.lineCap = 'round'; ctx.lineWidth = m.u * 0.012;
      for (let i = 0; i < n; i++) {
        const a = hasard(k * 131 + i, 6) * TAU, r = R * Math.sqrt(hasard(k * 131 + i, 7));
        const pos = (z) => { const f = 1 - Math.exp(-2.4 * z); return [x + Math.cos(a) * r * f, y + Math.sin(a) * r * f + m.u * 0.14 * z * z]; };
        const s = 1 - v / vie, [x1, y1] = pos(v), [x0, y0] = pos(Math.max(0, v - 0.1));
        ctx.globalAlpha = s * (v > 1.4 ? 0.5 + 0.5 * hasard(i, Math.floor(v * 14)) : 1);
        ctx.strokeStyle = i % 6 ? c : '#FFF6DA';
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1 + 0.01); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
}

export function prochainNouvelAn() {
  const d = new Date();
  return new Date(d.getFullYear() + 1, 0, 1).getTime();
}

function remplirImage(ctx, m, src, sw, sh, p) {
  fond(ctx, m, '#000');
  const dess = (x, y, w, h) => {
    let k = (p.cadrage === 'entier' ? Math.min : Math.max)(w / sw, h / sh);
    let dx = 0, dy = 0;
    if (p.mouvement === 'zoom') k *= 1.12 + 0.12 * Math.sin(m.t * 0.22);
    if (p.mouvement === 'balade') { k *= 1.25; dx = Math.sin(m.t * 0.21) * (sw * k - w) * 0.45; dy = Math.cos(m.t * 0.17) * (sh * k - h) * 0.45; }
    ctx.save(); ctx.beginPath(); ctx.rect(x - w / 2, y - h / 2, w, h); ctx.clip();
    ctx.drawImage(src, x + dx - (sw * k) / 2, y + dy - (sh * k) / 2, sw * k, sh * k);
    ctx.restore();
  };
  placerContenu(ctx, m, p.ou === 'chacun', dess);
}
const cadrage = { cle: 'cadrage', label: 'Cadrage', type: 'choix', def: 'plein', options: [['plein', 'Remplir le mur'], ['entier', 'Tout montrer']] };

// --------------------------------------------------------------------------------------

export const SCENES = [
  {
    id: 'mire', nom: 'Mire', desc: 'Des lignes continues pour vérifier l’alignement', params: [],
    dessiner(ctx, m) {
      fond(ctx, m, '#1A1D3F');
      const pas = m.u / 3, L = Math.hypot(m.W, m.H);
      ctx.lineWidth = m.u * 0.006; ctx.strokeStyle = 'rgba(255,255,255,.22)';
      ctx.beginPath();
      for (let x = mod(m.W / 2, pas); x < m.W; x += pas) { ctx.moveTo(x, 0); ctx.lineTo(x, m.H); }
      for (let y = mod(m.H / 2, pas); y < m.H; y += pas) { ctx.moveTo(0, y); ctx.lineTo(m.W, y); }
      ctx.stroke();
      ctx.lineWidth = m.u * 0.022;
      const c = PALETTES.mire;
      for (let i = 1; i < 60 && i * m.u * 0.75 < L; i++) { ctx.strokeStyle = c[i % c.length]; ctx.beginPath(); ctx.arc(m.W / 2, m.H / 2, i * m.u * 0.75, 0, TAU); ctx.stroke(); }
      ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(m.W, m.H); ctx.moveTo(m.W, 0); ctx.lineTo(0, m.H); ctx.stroke();
      const a = m.t * 0.7; // aiguille qui balaie tout le mur
      ctx.lineWidth = m.u * 0.05; ctx.strokeStyle = '#FFC400'; ctx.beginPath(); ctx.moveTo(m.W / 2, m.H / 2); ctx.lineTo(m.W / 2 + Math.cos(a) * L, m.H / 2 + Math.sin(a) * L); ctx.stroke();
      for (const e of m.ecrans) {
        ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.a);
        ctx.fillStyle = '#1A1D3F'; ctx.beginPath(); ctx.arc(0, 0, m.u * 0.2, 0, TAU); ctx.fill();
        texteDans(ctx, String(e.num), 0, 0, m.u * 0.3, m.u * 0.34, '#fff'); ctx.restore();
      }
    },
  },
  {
    id: 'circuit', nom: 'Circuit', desc: 'Une course qui passe par tous les écrans',
    params: [
      { cle: 'voitures', label: 'Voitures', type: 'curseur', def: 5, min: 1, max: 12, pas: 1 },
      { cle: 'allure', label: 'Vitesse', type: 'curseur', def: 1.4, min: 0.3, max: 4, pas: 0.1 },
      { cle: 'ordre', label: 'Trajet', type: 'choix', def: 'court', options: [['court', 'Le plus court'], ['numero', 'Dans l’ordre des numéros']] },
    ],
    dessiner(ctx, m, p) {
      fond(ctx, m, '#1E6B4F');
      const g = m.u * 0.34; // bandes de gazon
      ctx.fillStyle = '#237A5A';
      for (let x = Math.floor(m.vue.x0 / g / 2) * 2 * g; x < m.vue.x1; x += 2 * g) ctx.fillRect(x, m.vue.y0 - 2, g, m.vue.y1 - m.vue.y0 + 4);
      const r = parcours(m, p.ordre), large = m.u * 0.34;
      chemin(ctx, r.points); ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
      ctx.lineWidth = large * 1.16; ctx.strokeStyle = '#fff'; ctx.stroke();
      const nb = Math.round(r.longueur / (large * 0.42) / 2) * 2, tiret = r.longueur / nb;
      ctx.setLineDash([tiret, tiret]); ctx.strokeStyle = '#F0503C'; ctx.stroke(); ctx.setLineDash([]);
      ctx.lineWidth = large; ctx.strokeStyle = '#2B2E4A'; ctx.stroke();
      ctx.setLineDash([tiret * 0.9, tiret * 1.1]); ctx.lineWidth = large * 0.035; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.stroke(); ctx.setLineDash([]);
      const d = r.en(0); // ligne d'arrivée
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.a);
      const q = large / 8; for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = (i + j) % 2 ? '#fff' : '#15172c'; ctx.fillRect(j * q, -large / 2 + i * q, q + 0.3, q + 0.3); }
      ctx.restore();
      const L = large * 0.52, c = PALETTES.mire;
      for (let i = 0; i < p.voitures; i++) {
        const v = p.allure * m.u * (1 + 0.05 * (hasard(i, 9) - 0.5));
        const s = m.t * v + Math.sin(m.t * (0.3 + hasard(i, 10) * 0.4) + i) * m.u * 0.25 - i * L * 1.35;
        const o = r.en(s), dev = Math.sin(m.t * (0.5 + hasard(i, 11) * 0.5) + i * 2.1) * 0.12 + (i % 2 ? 0.2 : -0.2);
        const x = o.x - Math.sin(o.a) * dev * large, y = o.y + Math.cos(o.a) * dev * large;
        if (!visible(m, x, y, L * 2.2)) continue;
        ctx.save(); ctx.translate(x, y); ctx.rotate(o.a); voiture(ctx, L, c[i % c.length], i + 1); ctx.restore();
      }
    },
  },
  {
    id: 'balles', nom: 'Balles', desc: 'Elles rebondissent d’un écran à l’autre',
    params: [
      { cle: 'nombre', label: 'Nombre', type: 'curseur', def: 12, min: 1, max: 40, pas: 1 },
      { cle: 'taille', label: 'Taille', type: 'curseur', def: 1.5, min: 0.3, max: 3, pas: 0.1 },
      { cle: 'allure', label: 'Vitesse', type: 'curseur', def: 1, min: 0.2, max: 4, pas: 0.1 }, palette,
    ],
    dessiner(ctx, m, p) {
      fond(ctx, m, '#15173A');
      const c = pal(p);
      for (let i = 0; i < p.nombre; i++) {
        const r = Math.min(m.u * 0.14 * p.taille * mix(0.7, 1.3, hasard(i, 1)), m.W / 2.2, m.H / 2.2), a = hasard(i, 2) * TAU, v = m.u * 0.9 * p.allure * mix(0.7, 1.3, hasard(i, 3));
        const vx = Math.max(Math.abs(Math.cos(a)), 0.35) * v, vy = Math.max(Math.abs(Math.sin(a)), 0.25) * v;
        const pos = (t) => [r + (m.W - 2 * r) * triangle(hasard(i, 4) * 2 + (t * vx) / (m.W - 2 * r)), r + (m.H - 2 * r) * triangle(hasard(i, 5) * 2 + (t * vy) / (m.H - 2 * r))];
        const col = c[i % c.length]; ctx.fillStyle = col;
        for (let k = 12; k > 0; k--) { const [x, y] = pos(m.t - k * 0.035); if (!visible(m, x, y, r)) continue; ctx.globalAlpha = 0.16 * (1 - k / 13); ctx.beginPath(); ctx.arc(x, y, r * (1 - k / 22), 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 1;
        const [x, y] = pos(m.t);
        if (!visible(m, x, y, r)) continue;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.26, r * 0.16, -0.7, 0, TAU); ctx.fill();
      }
    },
  },
  {
    id: 'vague', nom: 'Vagues', desc: 'Des bandes de couleur traversent tout le mur',
    params: [
      { cle: 'angle', label: 'Direction', type: 'curseur', def: 20, min: 0, max: 360, pas: 5, unite: '°' },
      { cle: 'largeur', label: 'Largeur', type: 'curseur', def: 0.6, min: 0.15, max: 2, pas: 0.05 },
      { cle: 'allure', label: 'Vitesse', type: 'curseur', def: 0.7, min: 0, max: 4, pas: 0.1 }, palette,
    ],
    dessiner(ctx, m, p) {
      const c = pal(p), L = Math.hypot(m.W, m.H) / 2 + m.u, b = m.u * p.largeur, off = m.t * p.allure * m.u;
      fond(ctx, m, c[0]);
      ctx.save(); ctx.translate(m.W / 2, m.H / 2); ctx.rotate((p.angle * Math.PI) / 180);
      const bord = (y) => Math.sin(y / (m.u * 0.45) + m.t * 0.9) * b * 0.28 + Math.sin(y / (m.u * 1.1) - m.t * 0.5) * b * 0.3;
      for (let k = Math.floor((-L - off) / b) - 1; k * b + off < L; k++) {
        const x = k * b + off;
        ctx.fillStyle = c[mod(k, c.length)]; ctx.beginPath(); ctx.moveTo(x + bord(-L), -L);
        for (let y = -L; y <= L; y += m.u * 0.08) ctx.lineTo(x + bord(y), y);
        ctx.lineTo(L * 1.5, L); ctx.lineTo(L * 1.5, -L); ctx.fill();
      }
      ctx.restore();
    },
  },
  {
    id: 'texte', nom: 'Texte défilant', desc: 'Ton message traverse les écrans',
    params: [
      { cle: 'texte', label: 'Message', type: 'texte', def: 'Bienvenue !' },
      { cle: 'allure', label: 'Vitesse', type: 'curseur', def: 1, min: 0, max: 5, pas: 0.1 },
      { cle: 'taille', label: 'Taille', type: 'curseur', def: 0.6, min: 0.1, max: 1.2, pas: 0.05 },
      { cle: 'couleur', label: 'Texte', type: 'couleur', def: '#FFC400' }, { cle: 'fond', label: 'Fond', type: 'couleur', def: '#1A1D3F' }, surQuoi,
    ],
    dessiner(ctx, m, p) {
      fond(ctx, m, p.fond);
      const txt = p.texte || ' ';
      placerContenu(ctx, m, p.ou === 'chacun', (x, y, w, h) => {
        if (!p.allure) return texteDans(ctx, txt, x, y, w, h * p.taille, p.couleur);
        // Un mur très haut ne doit pas donner des lettres plus larges que les écrans
        const T = Math.min(h, m.u * 1.6) * p.taille, k = T / 100;
        if (p.ou !== 'chacun') y = meilleureHauteur(m, T);
        ctx.save();
        if (p.ou === 'chacun') { ctx.beginPath(); ctx.rect(x - w / 2, y - h / 2, w, h); ctx.clip(); }
        ctx.font = `800 100px ${POLICE}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = p.couleur;
        const l = ctx.measureText(txt).width * k, pas = l + T * 1.2, d = m.t * p.allure * m.u * 0.7;
        // Copies successives : chacune entre par la droite et sort par la gauche
        for (let i = Math.max(0, Math.ceil((d - w - l) / pas)); i <= d / pas; i++) {
          ctx.save(); ctx.translate(x + w / 2 - d + i * pas, y); ctx.scale(k, k); ctx.fillText(txt, 0, 35); ctx.restore();
        }
        ctx.restore();
      });
    },
  },
  {
    id: 'aquarium', nom: 'Aquarium', desc: 'Les poissons nagent d’écran en écran',
    params: [{ cle: 'poissons', label: 'Poissons', type: 'curseur', def: 18, min: 1, max: 50, pas: 1 }, { cle: 'allure', label: 'Vitesse', type: 'curseur', def: 1, min: 0.2, max: 3, pas: 0.1 }, palette],
    dessiner(ctx, m, p) {
      const g = ctx.createLinearGradient(0, 0, 0, m.H); g.addColorStop(0, '#1FA2C4'); g.addColorStop(0.55, '#12609B'); g.addColorStop(1, '#0B2A5B'); fond(ctx, m, g);
      for (let i = 0; i < 7; i++) { // rayons de lumière
        const x = m.W * (i / 6) + Math.sin(m.t * 0.25 + i * 1.7) * m.u * 0.3, l = m.u * mix(0.12, 0.34, hasard(i, 1));
        ctx.fillStyle = 'rgba(210,245,255,.07)'; ctx.beginPath(); ctx.moveTo(x, -1); ctx.lineTo(x + l, -1); ctx.lineTo(x + l * 2.4 - m.H * 0.35, m.H); ctx.lineTo(x - m.H * 0.35, m.H); ctx.fill();
      }
      const na = Math.ceil(m.W / (m.u * 0.16)); // algues
      ctx.lineCap = 'round';
      for (let i = 0; i < na; i++) {
        const x = (i + hasard(i, 20)) * m.u * 0.16, h = m.u * mix(0.12, 0.6, hasard(i, 21) ** 2);
        if (!visible(m, x, m.H - h / 2, h)) continue;
        ctx.strokeStyle = ['#1C8A6B', '#157A5B', '#2FA36B'][i % 3]; ctx.lineWidth = m.u * mix(0.018, 0.04, hasard(i, 22));
        const b = Math.sin(m.t * 0.9 + i) * h * 0.22; ctx.beginPath(); ctx.moveTo(x, m.H + 2); ctx.quadraticCurveTo(x - b, m.H - h * 0.5, x + b, m.H - h); ctx.stroke();
      }
      for (let i = 0; i < Math.ceil((m.W * m.H) / (m.u * m.u) * 5); i++) { // bulles
        const v = mix(0.12, 0.3, hasard(i, 31)) * m.u, y = m.H - mod(m.t * v + hasard(i, 32) * m.H * 1.1, m.H * 1.1), x = hasard(i, 33) * m.W + Math.sin(m.t * 1.4 + i) * m.u * 0.03, r = m.u * mix(0.006, 0.022, hasard(i, 34));
        if (!visible(m, x, y, r)) continue;
        ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = m.u * 0.004; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      }
      const c = pal(p);
      for (let i = 0; i < p.poissons; i++) {
        const T = m.u * mix(0.16, 0.5, hasard(i, 1) ** 1.6), sens = hasard(i, 2) > 0.5 ? 1 : -1, v = m.u * mix(0.25, 0.6, hasard(i, 3)) * p.allure, tour = m.W + 3 * T;
        const x = mod(hasard(i, 4) * tour + sens * v * m.t, tour) - 1.5 * T, w = 0.5 + hasard(i, 5) * 0.6, y = mix(0.1, 0.86, hasard(i, 6)) * m.H + Math.sin(m.t * w + i) * m.u * 0.1;
        if (!visible(m, x, y, T)) continue;
        const col = c[i % c.length], q = Math.sin(m.t * 7 * p.allure + i) * 0.35;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.cos(m.t * w + i) * 0.12 * sens); ctx.scale(sens, 1);
        ctx.fillStyle = col; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.moveTo(-T * 0.38, 0); ctx.lineTo(-T * 0.72, -T * 0.26 + q * T * 0.2); ctx.lineTo(-T * 0.62, q * T * 0.2); ctx.lineTo(-T * 0.72, T * 0.26 + q * T * 0.2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-T * 0.12, -T * 0.2); ctx.quadraticCurveTo(0, -T * 0.46, T * 0.2, -T * 0.18); ctx.fill();
        ctx.globalAlpha = 1; ctx.beginPath(); ctx.moveTo(T * 0.5, 0); ctx.bezierCurveTo(T * 0.25, -T * 0.36, -T * 0.25, -T * 0.3, -T * 0.45, 0); ctx.bezierCurveTo(-T * 0.25, T * 0.3, T * 0.25, T * 0.36, T * 0.5, 0); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(T * 0.06, 0, T * 0.045, T * 0.2, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(T * 0.29, -T * 0.06, T * 0.062, 0, TAU); ctx.fill();
        ctx.fillStyle = '#10122B'; ctx.beginPath(); ctx.arc(T * 0.305, -T * 0.06, T * 0.034, 0, TAU); ctx.fill();
        ctx.restore();
      }
    },
  },
  {
    id: 'relais', nom: 'Relais', desc: 'La couleur saute d’un écran au suivant',
    params: [{ cle: 'duree', label: 'Temps par écran', type: 'curseur', def: 0.8, min: 0.4, max: 4, pas: 0.1, unite: ' s' }, palette],
    dessiner(ctx, m, p) {
      fond(ctx, m, '#15173A');
      const n = m.ecrans.length, k = Math.floor(m.t / p.duree), f = m.t / p.duree - k, c = pal(p);
      m.ecrans.forEach((e, i) => {
        const d = mod(k - i, n);
        ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.a);
        ctx.beginPath(); ctx.rect(-e.w / 2 - 1, -e.h / 2 - 1, e.w + 2, e.h + 2); ctx.clip();
        const R = Math.hypot(e.w, e.h) / 2;
        if (d === 0) { ctx.fillStyle = c[mod(k, c.length)]; ctx.beginPath(); ctx.arc(0, 0, R * borne(f * 2.2) ** 0.7, 0, TAU); ctx.fill(); }
        else if (d === 1) { ctx.fillStyle = c[mod(k - 1, c.length)]; ctx.beginPath(); ctx.arc(0, 0, R * 1.1, 0, TAU); ctx.arc(0, 0, R * 1.1 * borne(f * 1.6) ** 0.7, 0, TAU, true); ctx.fill(); }
        texteDans(ctx, String(e.num), 0, 0, e.w * 0.6, Math.min(e.w, e.h) * 0.6, d === 0 ? '#15173A' : 'rgba(255,255,255,.28)');
        ctx.restore();
      });
    },
  },
  {
    id: 'ondes', nom: 'Ondes', desc: 'Touche un écran, l’onde se propage aux autres',
    params: [{ cle: 'auto', label: 'Gouttes automatiques', type: 'curseur', def: 0.5, min: 0, max: 3, pas: 0.1, unite: ' /s' }, palette],
    dessiner(ctx, m, p) {
      fond(ctx, m, '#0F2A4A');
      const c = pal(p), L = Math.hypot(m.W, m.H), v = m.u * 1.1;
      const onde = (x, y, age, col, force) => {
        for (let k = 0; k < 4; k++) {
          const r = (age - k * 0.16) * v; if (r <= 0 || r > L * 1.1) continue;
          ctx.globalAlpha = force * (1 - k * 0.22) * Math.max(0, 1 - r / (L * 1.1)); ctx.strokeStyle = col; ctx.lineWidth = m.u * 0.045 * (1 - k * 0.2);
          ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      };
      const vie = (L * 1.1) / v + 1;
      if (p.auto > 0) for (let k = Math.max(0, Math.floor((m.t - vie) * p.auto)); k <= Math.floor(m.t * p.auto); k++) onde(hasard(k, 1) * m.W, hasard(k, 2) * m.H, m.t - k / p.auto, c[mod(k, c.length)], 0.55);
      for (const o of m.touches) { const age = (m.maintenant - o.t) / 1000; if (age > 0 && age < vie) onde(o.x, o.y, age, o.c, 1); }
    },
  },
  {
    id: 'etoiles', nom: 'Espace', desc: 'Un voyage à travers les étoiles',
    params: [{ cle: 'allure', label: 'Vitesse', type: 'curseur', def: 0.35, min: 0.05, max: 2, pas: 0.05 }, { cle: 'densite', label: 'Étoiles', type: 'curseur', def: 500, min: 50, max: 1500, pas: 50 }],
    dessiner(ctx, m, p) {
      fond(ctx, m, '#060818');
      const R = Math.hypot(m.W, m.H) / 2, cx = m.W / 2, cy = m.H / 2; ctx.lineCap = 'round';
      for (let i = 0; i < p.densite; i++) {
        const a = hasard(i, 1) * TAU, d = mix(0.02, 1, hasard(i, 2)) * R * 0.5, z = 1 - mod(hasard(i, 3) + m.t * p.allure * 0.5, 1), z2 = Math.min(1, z + 0.02 + p.allure * 0.03);
        const r = d / z, r2 = d / z2; if (r > R * 1.3) continue;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (!visible(m, x, y, r - r2 + 4)) continue;
        ctx.globalAlpha = borne((1 - z) * 1.6); ctx.strokeStyle = ['#fff', '#BFD4FF', '#FFE7B8'][i % 3]; ctx.lineWidth = m.u * 0.004 * (0.6 + (1 - z) * 2.6);
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.lineTo(x + 0.01, y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'feux', nom: 'Feu d’artifice', desc: 'Il éclate sur toute la surface',
    params: [{ cle: 'cadence', label: 'Fusées par seconde', type: 'curseur', def: 1.4, min: 0.3, max: 5, pas: 0.1 }, palette],
    dessiner(ctx, m, p) { const g = ctx.createLinearGradient(0, 0, 0, m.H); g.addColorStop(0, '#070A22'); g.addColorStop(1, '#241A4A'); fond(ctx, m, g); feux(ctx, m, m.t, 1 / p.cadence, pal(p)); },
  },
  {
    id: 'signes', nom: 'Pluie de signes', desc: 'Des caractères tombent en colonnes',
    params: [{ cle: 'allure', label: 'Vitesse', type: 'curseur', def: 1, min: 0.2, max: 3, pas: 0.1 }, { cle: 'couleur', label: 'Couleur', type: 'couleur', def: '#5FD6A0' }],
    dessiner(ctx, m, p) {
      fond(ctx, m, '#071512');
      const s = 'ABCDEFGHJKLMNPRSTUVXYZ0123456789+*<>/=#%&', T = m.u * 0.085, H = Math.ceil(m.H / T) + 22;
      ctx.font = `600 ${T}px ${POLICE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      for (let c = Math.floor(m.vue.x0 / T) - 1; c * T < m.vue.x1 + T; c++) {
        const q = c + 5000, v = mix(5, 13, hasard(q, 1)) * p.allure, tete = m.t * v + hasard(q, 2) * H, li = Math.floor(tete);
        for (let k = 0; k < 20; k++) {
          const l = mod(li - k, H) - 1, y = l * T; if (y < m.vue.y0 - T || y > m.vue.y1 + T) continue;
          ctx.globalAlpha = k ? (1 - k / 20) ** 1.3 : 1; ctx.fillStyle = k ? p.couleur : '#fff';
          ctx.fillText(s[(hasard(q * 97 + l, Math.floor(m.t * 2 + hasard(q, l + 40) * 9)) * s.length) | 0], (c + 0.5) * T, y);
        }
      }
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'compte', nom: 'Compte à rebours', desc: 'Jusqu’à minuit, ou l’heure que tu veux',
    params: [
      { cle: 'cible', label: 'Jusqu’à', type: 'date', def: prochainNouvelAn },
      { cle: 'message', label: 'Message à zéro', type: 'texte', def: 'Bonne année !' }, surQuoi, palette,
    ],
    dessiner(ctx, m, p) {
      const g = ctx.createLinearGradient(0, 0, 0, m.H); g.addColorStop(0, '#0B0F33'); g.addColorStop(1, '#2A1B55'); fond(ctx, m, g);
      const c = pal(p), reste = (p.cible - m.maintenant) / 1000, ch = p.ou === 'chacun';
      if (reste <= 0) { feux(ctx, m, -reste, 0.45, c); placerContenu(ctx, m, ch, (x, y, w, h) => texteDans(ctx, p.message, x, y, w, h * 0.6, '#fff')); return; }
      const s = Math.ceil(reste), f = 1 - (s - reste);
      if (s <= 10) {
        ctx.fillStyle = c[s % c.length]; ctx.beginPath(); ctx.arc(m.W / 2, m.H / 2, Math.hypot(m.W, m.H) * 0.55 * (1 - f) ** 0.6, 0, TAU); ctx.fill();
        return placerContenu(ctx, m, ch, (x, y, w, h) => texteDans(ctx, String(s), x, y, w, h, '#fff'));
      }
      const j = Math.floor(s / 86400), d2 = (n) => String(n).padStart(2, '0');
      const hms = `${d2(Math.floor(s / 3600) % 24)}:${d2(Math.floor(s / 60) % 60)}:${d2(s % 60)}`;
      const lignes = j ? [`${j} jour${j > 1 ? 's' : ''}`, hms] : [hms];
      placerContenu(ctx, m, ch, (x, y, w, h) => { const hl = Math.min(h / lignes.length, w * 0.5); lignes.forEach((l, i) => texteDans(ctx, l, x, y + (i - (lignes.length - 1) / 2) * hl * 0.9, w, hl, i || !j ? '#fff' : c[0])); });
    },
  },
  {
    id: 'image', nom: 'Image', desc: 'Une photo découpée entre les écrans', media: 'image',
    params: [
      { cle: 'image', label: 'Image', type: 'image', def: '' }, cadrage,
      { cle: 'mouvement', label: 'Mouvement', type: 'choix', def: 'fixe', options: [['fixe', 'Immobile'], ['zoom', 'Zoom lent'], ['balade', 'Balade']] }, surQuoi,
    ],
    dessiner(ctx, m, p) {
      const i = p.image && m.media(p.image);
      if (i) return remplirImage(ctx, m, i, i.naturalWidth, i.naturalHeight, p);
      fond(ctx, m, '#1A1D3F'); placerContenu(ctx, m, false, (x, y, w, h) => texteDans(ctx, p.image ? 'Chargement…' : 'Choisis une image', x, y, w, h * 0.4, '#fff'));
    },
  },
  {
    id: 'video', nom: 'Vidéo', desc: 'Une vidéo jouée sur l’ensemble des écrans', media: 'video',
    params: [{ cle: 'adresse', label: 'Fichier ou adresse', type: 'texte', def: '', aide: 'Le nom d’un fichier du dossier medias du dépôt (ex. : film.mp4), ou l’adresse complète d’un .mp4' }, cadrage, surQuoi],
    dessiner(ctx, m, p) {
      const v = m.video;
      if (v && v.readyState >= 2) return remplirImage(ctx, m, v, v.videoWidth, v.videoHeight, { ...p, mouvement: 'fixe' });
      fond(ctx, m, '#1A1D3F'); placerContenu(ctx, m, false, (x, y, w, h) => texteDans(ctx, !p.adresse ? 'Choisis une vidéo' : v?.error ? 'Vidéo introuvable' : 'Chargement…', x, y, w, h * 0.4, '#fff'));
    },
  },
  {
    id: 'couleur', nom: 'Couleur unie', desc: 'Tous les écrans de la même couleur',
    params: [{ cle: 'couleur', label: 'Couleur', type: 'couleur', def: '#5B6CFF' }, { cle: 'effet', label: 'Effet', type: 'choix', def: 'fixe', options: [['fixe', 'Fixe'], ['souffle', 'Respiration lente']] }],
    dessiner(ctx, m, p) { fond(ctx, m, p.couleur); if (p.effet === 'souffle') { ctx.globalAlpha = 0.35 - 0.35 * Math.cos(m.t * 1.2); fond(ctx, m, '#000'); ctx.globalAlpha = 1; } },
  },
];

export const sceneDe = (id) => SCENES.find((s) => s.id === id) || SCENES[0];
export function reglagesDe(scene, r) {
  const p = {};
  for (const q of scene.params) p[q.cle] = r?.[q.cle] ?? (typeof q.def === 'function' ? q.def() : q.def);
  return p;
}
