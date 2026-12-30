// Le plan du mur : aperçu en direct, et réglage à la main (glisser, tourner, agrandir).

import { base } from './base.js';
import { E, aProjeter } from './etat.js';
import { calculerMur, couleurDe } from './mur.js';
import { dessinerScene } from './ecran.js';
import { h } from './outils.js';

export function creerPlan(hote, { editable, surChoix }) {
  const canvas = h('canvas.plan', { 'aria-label': 'Plan du mur' }), vide = h('p.plan-vide', {}, 'Aucun écran placé pour l’instant.');
  const boiteP = h('div.plan-boite', {}, canvas, vide); hote.append(boiteP);
  const ctx = canvas.getContext('2d'), tampon = document.createElement('canvas'), tctx = tampon.getContext('2d');
  let vivant = true, choix = null, geste = null, local = null, derniere = 0, vueFigee = null;

  const cadre = (mur, L, H) => {
    const mg = 22, k = Math.min((L - mg * 2) / mur.W, (H - mg * 2) / mur.H, 1.2);
    return { k, x: (L - mur.W * k) / 2, y: (H - mur.H * k) / 2 };
  };

  function image(ts) {
    if (!vivant) return;
    requestAnimationFrame(image);
    if (ts - derniere < 30 || !canvas.isConnected) return; derniere = ts; // 30 images/s suffisent ici
    const r = boiteP.getBoundingClientRect(), L = Math.round(r.width), H = Math.round(r.height); if (!L || !H) return;
    const d = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(L * d) || canvas.height !== Math.round(H * d)) { for (const c of [canvas, tampon]) { c.width = Math.round(L * d); c.height = Math.round(H * d); } }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    const mur = local ? calculerMur({ ...E.positions, [choix]: local }, E.appareils) : E.mur;
    vide.hidden = mur.ecrans.length > 0; if (!mur.ecrans.length) return;
    // Pendant un geste on fige le cadrage, sinon le plan bougerait sous le doigt
    const c = vueFigee ? { ...vueFigee, x: vueFigee.x + (mur.x0 - vueFigee.x0) * vueFigee.k, y: vueFigee.y + (mur.y0 - vueFigee.y0) * vueFigee.k } : cadre(mur, L, H);
    image.mur = mur; image.c = c;
    const M = [c.k * d, 0, 0, c.k * d, c.x * d, c.y * d];
    const trace = (g) => { g.beginPath(); for (const e of mur.ecrans) { e.coins.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); } };
    // Le contenu : très pâle partout, net dans les écrans
    tctx.setTransform(1, 0, 0, 1, 0, 0); tctx.clearRect(0, 0, tampon.width, tampon.height);
    const projette = E.mode === 'projection';
    if (projette) {
      dessinerScene(tctx, mur, M, { x0: 0, y0: 0, x1: mur.W, y1: mur.H }, aProjeter());
      ctx.save(); ctx.setTransform(...M); ctx.beginPath(); ctx.rect(0, 0, mur.W, mur.H); ctx.clip(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.16; ctx.drawImage(tampon, 0, 0); ctx.restore();
      ctx.save(); ctx.setTransform(...M); trace(ctx); ctx.clip(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(tampon, 0, 0); ctx.restore();
    }
    ctx.setTransform(...M);
    for (const e of mur.ecrans) {
      const col = couleurDe(e.num), actif = E.appareils[e.id]?.enLigne;
      ctx.beginPath(); e.coins.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
      if (!projette) { ctx.fillStyle = '#fff'; ctx.fill(); }
      ctx.lineWidth = (e.id === choix ? 5 : 2.5) / c.k; ctx.strokeStyle = col; ctx.globalAlpha = actif ? 1 : 0.45; ctx.stroke(); ctx.globalAlpha = 1;
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.a);
      const R = Math.min(15 / c.k, Math.min(e.w, e.h) * 0.42);
      if (projette) ctx.translate(-e.w / 2 + R * 1.25, -e.h / 2 + R * 1.25);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
      ctx.fillStyle = '#14162E'; ctx.font = `800 ${R * 1.15}px "Bricolage", sans-serif`; ctx.textAlign = 'center'; ctx.fillText(e.num, 0, R * 0.4);
      ctx.restore();
    }
  }
  image.mur = E.mur;
  requestAnimationFrame(image);

  const point = (ev) => { const r = canvas.getBoundingClientRect(), c = image.c; return c ? [(ev.clientX - r.left - c.x) / c.k, (ev.clientY - r.top - c.y) / c.k] : [0, 0]; };
  const sous = ([x, y]) => [...image.mur.ecrans].reverse().find((e) => { const cs = Math.cos(e.a), s = Math.sin(e.a), X = x - e.x, Y = y - e.y; return Math.abs(cs * X + s * Y) < e.w / 2 && Math.abs(-s * X + cs * Y) < e.h / 2; });
  if (editable) {
    canvas.addEventListener('pointerdown', (ev) => {
      const e = sous(point(ev)); choisir(e?.id || null);
      if (!e) return;
      const p = E.positions[e.id];
      geste = { x: ev.clientX, y: ev.clientY, p }; vueFigee = { ...image.c, x0: image.mur.x0, y0: image.mur.y0 };
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!geste) return;
      const dx = (ev.clientX - geste.x) / vueFigee.k, dy = (ev.clientY - geste.y) / vueFigee.k;
      if (!local && Math.hypot(dx, dy) * vueFigee.k < 4) return;
      local = { ...geste.p, x: geste.p.x + dx, y: geste.p.y + dy };
    });
    const fin = () => { if (local && choix) { const p = local, id = choix; E.positions = { ...E.positions, [id]: p }; E.mur = calculerMur(E.positions, E.appareils); base.ecrire(`positions/${id}`, p); } geste = local = vueFigee = null; };
    canvas.addEventListener('pointerup', fin); canvas.addEventListener('pointercancel', fin);
  } else canvas.style.touchAction = 'auto';
  function choisir(id) { choix = id; surChoix?.(id); }
  return { detruire() { vivant = false; boiteP.remove(); }, choisir };
}

/** Pose à droite du mur les écrans qui n'ont pas encore de place. */
export async function rangerEnLigne(tous) {
  const pos = tous ? {} : { ...E.positions };
  const liste = Object.entries(E.appareils).filter(([id, a]) => a.place && a.geo && !pos[id]).sort((a, b) => a[1].num - b[1].num);
  let x = Object.values(pos).reduce((m, p) => Math.max(m, p.x + (Math.hypot(p.w, p.h) * p.s) / 2), 0);
  const y = Object.values(pos).reduce((s, p, _, t) => s + p.y / t.length, 0);
  for (const [id, a] of liste) { const { w, h: ht } = a.geo; pos[id] = { x: x + w / 2 + 40, y, a: 0, s: 1, w, h: ht }; x += w + 40; }
  await base.ecrire('positions', pos);
  return liste.length;
}

export async function tournerMur(angle) {
  const m = E.mur, cx = m.x0 + m.W / 2, cy = m.y0 + m.H / 2, c = Math.cos(angle), s = Math.sin(angle), pos = {};
  for (const id in E.positions) { const p = E.positions[id], X = p.x - cx, Y = p.y - cy; pos[id] = { ...p, x: cx + c * X - s * Y, y: cy + s * X + c * Y, a: p.a + angle }; }
  await base.ecrire('positions', pos);
}
