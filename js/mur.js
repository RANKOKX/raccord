// Le mur : l'ensemble des écrans placés, ramené dans un rectangle commun.
// Tous les appareils font exactement le même calcul, donc voient la même chose.

export const COULEURS = ['#FFC400', '#12B5D6', '#2DB564', '#E0368C', '#F0503C', '#5B6CFF', '#FF8A1F', '#9B5DE5'];
export const couleurDe = (num) => COULEURS[((num || 1) - 1) % COULEURS.length];

export function calculerMur(positions, appareils) {
  const ecrans = Object.keys(positions || {})
    .filter((id) => appareils?.[id] && positions[id]?.w)
    .map((id) => {
      const p = positions[id];
      return { id, num: appareils[id].num || 1, nom: appareils[id].nom || '', x: p.x, y: p.y, a: p.a, s: p.s, w: p.w * p.s, h: p.h * p.s };
    })
    .sort((a, b) => a.num - b.num || (a.id < b.id ? -1 : 1));
  if (!ecrans.length) return { W: 1, H: 1, u: 1, x0: 0, y0: 0, ecrans };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const e of ecrans) {
    e.coins = coins(e);
    for (const [x, y] of e.coins) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  for (const e of ecrans) { e.x -= x0; e.y -= y0; e.coins = e.coins.map(([x, y]) => [x - x0, y - y0]); }
  const cotes = ecrans.map((e) => Math.min(e.w, e.h)).sort((a, b) => a - b);
  return { W: x1 - x0, H: y1 - y0, u: cotes[cotes.length >> 1], x0, y0, ecrans };
}

export function coins(e) {
  const c = Math.cos(e.a), s = Math.sin(e.a), a = e.w / 2, b = e.h / 2;
  return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, y]) => [e.x + c * x - s * y, e.y + s * x + c * y]);
}

/** Matrice canvas : mur → pixels de l'écran e (largeur w, hauteur h, densité dpr). */
export function versEcran(e, w, h, dpr) {
  const k = dpr / e.s, c = Math.cos(e.a) * k, s = Math.sin(e.a) * k;
  return [c, -s, s, c, (w / 2) * dpr - (c * e.x + s * e.y), (h / 2) * dpr - (-s * e.x + c * e.y)];
}

/** Point de l'écran (px) → point du mur. */
export function versMur(e, px, py, w, h) {
  const c = Math.cos(e.a) * e.s, s = Math.sin(e.a) * e.s, x = px - w / 2, y = py - h / 2;
  return [e.x + c * x - s * y, e.y + s * x + c * y];
}

export const boite = (pts) => ({
  x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])),
  x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])),
});
