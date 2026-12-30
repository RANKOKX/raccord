// Calcul des positions : à partir des QR codes vus par la caméra, on retrouve
// la place, l'inclinaison et la taille de chaque écran sur un même plan.
//
// Chaque écran est décrit par 4 nombres (A, B, x, y) : un point p de l'écran
// (en pixels, mesuré depuis son centre) se trouve sur le mur en
//   X = A·px − B·py + x      Y = B·px + A·py + y
// Chaque image de la caméra a sa propre transformation mur → image.

const PX = 1000; // les pixels sont ramenés à des milliers pour des calculs stables

export function resoudre(A, b) {
  // Élimination de Gauss avec pivot
  const n = b.length;
  const M = A.map((l, i) => [...l, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let l = c + 1; l < n; l++) if (Math.abs(M[l][c]) > Math.abs(M[p][c])) p = l;
    if (Math.abs(M[p][c]) < 1e-14) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let l = c + 1; l < n; l++) {
      const f = M[l][c] / M[c][c];
      if (f) for (let k = c; k <= n; k++) M[l][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let l = n - 1; l >= 0; l--) {
    let s = M[l][n];
    for (let k = l + 1; k < n; k++) s -= M[l][k] * x[k];
    x[l] = s / M[l][l];
  }
  return x;
}

function moindresCarres(lignes, valeurs) {
  const n = lignes[0].length;
  const A = Array.from({ length: n }, () => new Array(n).fill(0));
  const b = new Array(n).fill(0);
  lignes.forEach((l, i) => {
    for (let r = 0; r < n; r++) {
      if (!l[r]) continue;
      b[r] += l[r] * valeurs[i];
      for (let c = 0; c < n; c++) A[r][c] += l[r] * l[c];
    }
  });
  return resoudre(A, b);
}

/** Homographie (8 nombres) qui envoie les points src sur dst (4 points ou plus). */
export function homographie(src, dst) {
  const L = [], v = [];
  src.forEach(([x, y], i) => {
    const [X, Y] = dst[i];
    L.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); v.push(X);
    L.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); v.push(Y);
  });
  return moindresCarres(L, v);
}

/** Similitude (A, B, x, y) qui envoie src sur dst au mieux. */
export function similitude(src, dst) {
  const L = [], v = [];
  src.forEach(([x, y], i) => {
    L.push([x, -y, 1, 0]); v.push(dst[i][0]);
    L.push([y, x, 0, 1]); v.push(dst[i][1]);
  });
  return moindresCarres(L, v);
}

export const appliquerH = (h, [x, y]) => {
  const d = h[6] * x + h[7] * y + 1;
  return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d];
};
export const appliquerS = (s, [x, y]) => [s[0] * x - s[1] * y + s[2], s[1] * x + s[0] * y + s[3]];

export function inverserH(h) {
  const [a, b, c, d, e, f, g, i] = h;
  const m = [
    e - f * i, c * i - b, b * f - c * e,
    f * g - d, a - c * g, c * d - a * f,
    d * i - e * g, b * g - a * i, a * e - b * d,
  ];
  return m.slice(0, 8).map((v) => v / m[8]);
}

/** Les 4 coins du QR code, en milliers de pixels depuis le centre de l'écran. */
export function coinsQR(g) {
  const x0 = (g.qr.x - g.w / 2) / PX, y0 = (g.qr.y - g.h / 2) / PX, t = g.qr.t / PX;
  return [[x0, y0], [x0 + t, y0], [x0 + t, y0 + t], [x0, y0 + t]];
}

/** Les 4 coins de l'écran entier (haut gauche, haut droite, bas droite, bas gauche). */
export function coinsEcran(g) {
  const a = g.w / 2 / PX, b = g.h / 2 / PX;
  return [[-a, -b], [a, -b], [a, b], [-a, b]];
}

const matriceS = (s) => [s[0], -s[1], s[2], s[1], s[0], s[3], 0, 0];

/**
 * vues    : [{ [id]: [[x,y] ×4] }]  coins de QR en coordonnées image (divisées par la largeur)
 * ecrans  : { [id]: {w, h, qr:{x,y,t}} }
 * plat    : true  = écrans sur un même plan, la perspective est corrigée
 *           false = écrans à des profondeurs différentes, on garde le point de vue de la caméra
 * Renvoie { places: {id: {x, y, s, a}}, nonRelies: [id], erreur }
 */
export function placer(vues, ecrans, plat = true) {
  const modele = {};
  for (const id in ecrans) modele[id] = coinsQR(ecrans[id]);
  const F = vues.map((v) => Object.keys(v).filter((id) => modele[id])).map((ids, i) => ({ ids, pts: vues[i], h: null }));
  const vus = [...new Set(F.flatMap((f) => f.ids))];
  if (!vus.length) return { places: {}, nonRelies: [], erreur: 0 };

  // L'image qui montre le plus d'écrans donne le départ ; on relie les autres de proche en proche.
  const D = {};
  const depart = F.reduce((m, f) => (f.ids.length > m.ids.length ? f : m), F[0]);
  const aire = (q) => Math.abs(q.reduce((s, p, i) => { const n = q[(i + 1) % 4]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
  const ref = depart.ids.reduce((m, id) => (aire(depart.pts[id]) > aire(depart.pts[m]) ? id : m), depart.ids[0]);
  D[ref] = [1, 0, 0, 0];

  let avance = true;
  while (avance) {
    avance = false;
    // On prend d'abord les images qui partagent le plus d'écrans déjà placés
    const pretes = F.filter((f) => !f.h && f.ids.some((id) => D[id]))
      .sort((a, b) => b.ids.filter((i) => D[i]).length - a.ids.filter((i) => D[i]).length);
    const f = pretes[0];
    if (!f) break;
    const src = [], dst = [];
    for (const id of f.ids) if (D[id]) modele[id].forEach((q, k) => { src.push(appliquerS(D[id], q)); dst.push(f.pts[id][k]); });
    // Départ sans perspective : beaucoup plus sûr quand un seul QR code sert de repère
    const s = similitude(src, dst);
    if (!s) { f.h = [1, 0, 0, 0, 1, 0, 0, 0]; f.exclue = true; avance = true; continue; }
    f.h = matriceS(s);
    if (plat && src.length >= 8) f.h = homographie(src, dst) || f.h;
    const inv = inverserH(f.h);
    for (const id of f.ids) {
      if (D[id]) continue;
      const d = similitude(modele[id], f.pts[id].map((p) => appliquerH(inv, p)));
      if (d) D[id] = d;
    }
    avance = true;
    // Quelques tours d'ajustement à chaque ajout : l'erreur ne s'accumule pas en chemin
    ajuster(F.filter((x) => x.h && !x.exclue), D, modele, ref, plat, 12);
  }

  const erreur = ajuster(F.filter((x) => x.h && !x.exclue), D, modele, ref, plat, 40);

  // Orientation : le haut du mur est le haut de la première image.
  const p0 = Object.values(D);
  const c = [p0.reduce((s, d) => s + d[2], 0) / p0.length, p0.reduce((s, d) => s + d[3], 0) / p0.length];
  const o = appliquerH(depart.h, c), e = appliquerH(depart.h, [c[0] + 0.01, c[1]]);
  const angle = Math.atan2(e[1] - o[1], e[0] - o[0]);
  // Échelle : un pixel d'écran « moyen » vaut 1 unité de mur.
  const tailles = p0.map((d) => Math.hypot(d[0], d[1])).sort((a, b) => a - b);
  const ech = 1 / tailles[tailles.length >> 1];
  const cs = Math.cos(angle) * ech, sn = Math.sin(angle) * ech;

  const places = {};
  for (const id in D) {
    const d = D[id];
    const X = d[2] - c[0], Y = d[3] - c[1];
    places[id] = {
      x: (cs * X - sn * Y) * PX,
      y: (sn * X + cs * Y) * PX,
      s: Math.hypot(d[0], d[1]) * ech,
      a: Math.atan2(d[1], d[0]) + angle,
    };
  }
  return { places, nonRelies: vus.filter((id) => !D[id]), erreur };
}

/** Ajustement de Levenberg-Marquardt sur toutes les images et tous les écrans à la fois. */
function ajuster(F, D, modele, ref, plat, tours) {
  const ids = Object.keys(D).filter((id) => id !== ref);
  const nh = plat ? 8 : 4;
  const colD = {}; ids.forEach((id, i) => (colD[id] = F.length * nh + i * 4));
  const N = F.length * nh + ids.length * 4;
  const PRIOR = 2e-3; // sans information, la perspective reste proche de zéro

  const lire = () => {
    const x = new Array(N);
    F.forEach((f, i) => { const h = plat ? f.h : [f.h[0], f.h[3], f.h[2], f.h[5]]; for (let k = 0; k < nh; k++) x[i * nh + k] = h[k]; });
    ids.forEach((id) => { for (let k = 0; k < 4; k++) x[colD[id] + k] = D[id][k]; });
    return x;
  };
  const ecrire = (x) => {
    F.forEach((f, i) => { const h = x.slice(i * nh, i * nh + nh); f.h = plat ? h : matriceS(h); });
    ids.forEach((id) => { D[id] = x.slice(colD[id], colD[id] + 4); });
  };

  const passe = (avecJ) => {
    const H = avecJ && Array.from({ length: N }, () => new Float64Array(N)), g = avecJ && new Float64Array(N);
    let cout = 0, somme = 0, nb = 0;
    const ajoute = (cols, jac, r, p) => {
      for (let i = 0; i < cols.length; i++) {
        g[cols[i]] -= p * jac[i] * r;
        for (let j = 0; j < cols.length; j++) H[cols[i]][cols[j]] += p * jac[i] * jac[j];
      }
    };
    F.forEach((f, fi) => {
      const h = f.h, o = fi * nh;
      if (plat) for (const k of [6, 7]) {
        cout += (PRIOR * h[k]) ** 2;
        if (avecJ) ajoute([o + k], [PRIOR], PRIOR * h[k], 1);
      }
      for (const id of f.ids) {
        if (!D[id]) continue;
        const d = D[id];
        modele[id].forEach((q, k) => {
          const [X, Y] = appliquerS(d, q);
          const w = h[6] * X + h[7] * Y + 1;
          const u = (h[0] * X + h[1] * Y + h[2]) / w, v = (h[3] * X + h[4] * Y + h[5]) / w;
          const ru = u - f.pts[id][k][0], rv = v - f.pts[id][k][1];
          const r = Math.hypot(ru, rv), seuil = 0.004;
          const p = r > seuil ? seuil / r : 1; // une mesure ratée pèse moins lourd
          cout += r > seuil ? 2 * seuil * r - seuil * seuil : r * r;
          somme += r * r; nb++;
          if (!avecJ) return;
          const uX = (h[0] - u * h[6]) / w, uY = (h[1] - u * h[7]) / w;
          const vX = (h[3] - v * h[6]) / w, vY = (h[4] - v * h[7]) / w;
          let cols, ju, jv;
          if (plat) {
            cols = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => o + c);
            ju = [X / w, Y / w, 1 / w, 0, 0, 0, -u * X / w, -u * Y / w];
            jv = [0, 0, 0, X / w, Y / w, 1 / w, -v * X / w, -v * Y / w];
          } else {
            cols = [o, o + 1, o + 2, o + 3];
            ju = [X, -Y, 1, 0]; jv = [Y, X, 0, 1];
          }
          if (id !== ref) {
            const c = colD[id];
            cols = [...cols, c, c + 1, c + 2, c + 3];
            ju = [...ju, uX * q[0] + uY * q[1], -uX * q[1] + uY * q[0], uX, uY];
            jv = [...jv, vX * q[0] + vY * q[1], -vX * q[1] + vY * q[0], vX, vY];
          }
          ajoute(cols, ju, ru, p); ajoute(cols, jv, rv, p);
        });
      }
    });
    return { cout, H, g, rms: Math.sqrt(somme / Math.max(nb, 1)) };
  };

  if (!N) return 0;
  let lambda = 1e-3, x = lire(), etat = passe(true);
  for (let t = 0; t < tours; t++) {
    const M = etat.H.map((l, i) => { const c = Array.from(l); c[i] += lambda * (c[i] + 1e-9); return c; });
    const dx = resoudre(M, Array.from(etat.g));
    if (!dx) { lambda *= 10; if (lambda > 1e8) break; continue; }
    ecrire(x.map((v, i) => v + dx[i]));
    const essai = passe(false);
    if (essai.cout < etat.cout) {
      const gain = (etat.cout - essai.cout) / etat.cout;
      x = lire(); etat = passe(true); lambda = Math.max(lambda / 5, 1e-9);
      if (gain < 1e-7) break;
    } else {
      ecrire(x); lambda *= 6;
      if (lambda > 1e8) break;
    }
  }
  return etat.rms;
}

/** Recale de nouvelles places sur les anciennes, pour compléter un mur déjà scanné. */
export function recaler(nouvelles, anciennes) {
  const communs = Object.keys(nouvelles).filter((id) => anciennes[id]);
  if (!communs.length) return nouvelles;
  const pts = (p) => { const c = Math.cos(p.a) * p.s * 200, s = Math.sin(p.a) * p.s * 200; return [[p.x + c, p.y + s], [p.x - s, p.y + c], [p.x - c, p.y - s]]; };
  const m = similitude(communs.flatMap((id) => pts(nouvelles[id])), communs.flatMap((id) => pts(anciennes[id])));
  if (!m) return nouvelles;
  const ech = Math.hypot(m[0], m[1]), rot = Math.atan2(m[1], m[0]);
  const r = {};
  for (const id in nouvelles) {
    const p = nouvelles[id], [x, y] = appliquerS(m, [p.x, p.y]);
    r[id] = { x, y, s: p.s * ech, a: p.a + rot };
  }
  return r;
}
