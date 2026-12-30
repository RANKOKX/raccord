// Vue « monitor » : la caméra lit les QR codes et en déduit la place de chaque écran.

import { base } from './base.js';
import { E, projeter, passerEn, surChangement, accueillir, MESSAGES_ACCUEIL } from './etat.js';
import { placer, recaler, homographie, appliquerH, coinsQR, coinsEcran } from './geometrie.js';
import { couleurDe } from './mur.js';
import { LETTRES } from './ecran.js';
import { h, dire, garderAllume, estCodeInvite } from './outils.js';

const MAX_VUES = 36;

export function creerScanner(hote, { surFin }) {
  const video = h('video', { muted: true, playsInline: true, autoplay: true }), calque = h('canvas');
  const message = h('p.scan-message', { role: 'status' }, 'Démarrage de la caméra…'), puces = h('div.puces');
  const profondeur = h('select', { 'aria-label': 'Disposition', onchange: () => { plat = profondeur.value === 'plat'; calculer(); } },
    h('option', { value: 'plat' }, 'Écrans à plat : même table ou même mur'), h('option', { value: 'piece' }, 'Écrans dans la pièce : profondeurs différentes'));
  const bFin = h('button.principal', { onclick: finir }, 'Terminer');
  const vue = h('section.scanner', {}, h('div.camera', {}, video, calque, message),
    h('div.scan-bas', {}, puces, h('label.champ', {}, h('span', {}, 'Disposition'), profondeur),
      h('div.rangee', {}, h('button', { onclick: zero }, 'Repartir de zéro'), bFin)));
  hote.append(vue);

  let vivant = true, plat = true, flux = null, ouvrier = null, occupe = false, vues = [], dernier = [], dernierT = 0, ancien = { ...E.positions }, scannes = {}, seuls = new Set(), etatsEnvoyes = {}, envoi = 0, pret = false, panne = '';
  const cap = document.createElement('canvas'), cctx = cap.getContext('2d', { willReadFrequently: true });

  passerEn('placement'); base.effacer('vus'); garderAllume(true);
  demarrer();
  const stop = surChangement(majPuces); majPuces();

  async function demarrer() {
    ouvrier = new Worker(new URL('./lecteur-qr.js', import.meta.url));
    ouvrier.onmessage = ({ data }) => {
      if (data.pret) { pret = true; return; }
      if (data.panne) { panne = 'Le lecteur de QR codes n’a pas pu se charger. Recharge la page.'; message.textContent = panne; return; }
      occupe = false; if (vivant) recevoir(data.codes);
    };
    if (!navigator.mediaDevices?.getUserMedia) return bloquer('La caméra n’est disponible que sur une adresse en https.');
    try {
      flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      return bloquer(e.name === 'NotAllowedError' ? 'La caméra est bloquée. Autorise-la pour ce site dans les réglages du navigateur, puis rouvre cet onglet.' : 'Aucune caméra trouvée sur cet appareil. Range les écrans à la main dans l’onglet Plan.');
    }
    if (!vivant) return couper();
    video.srcObject = flux; await video.play().catch(() => {});
    boucle();
  }
  function bloquer(t) { panne = t; message.textContent = t; }
  function couper() { flux?.getTracks().forEach((t) => t.stop()); }

  function boucle() {
    if (!vivant) return;
    requestAnimationFrame(boucle);
    const vw = video.videoWidth, vh = video.videoHeight;
    if (vw && pret && !occupe) {
      const k = Math.min(1, 1440 / Math.max(vw, vh)), w = Math.round(vw * k), ht = Math.round(vh * k);
      if (cap.width !== w || cap.height !== ht) { cap.width = w; cap.height = ht; }
      cctx.drawImage(video, 0, 0, w, ht);
      const px = cctx.getImageData(0, 0, w, ht).data.buffer;
      occupe = true; ouvrier.postMessage({ pixels: px, w, h: ht }, [px]);
    }
    dessiner(vw, vh);
  }

  // Un écran invité jamais vu entre dans le mur dès que son QR code est lu
  const essais = {};
  async function inviter(code) {
    if (essais[code] > performance.now()) return;
    essais[code] = performance.now() + 6000;
    const r = await accueillir(code); if (!vivant) return;
    if (r === 'ok') dire(`Écran invité ${code} ajouté.`); else dire(MESSAGES_ACCUEIL[r](code), true);
  }

  function recevoir(codes) {
    for (const c of codes) if (!E.appareils[c.id] && estCodeInvite(c.id)) inviter(c.id);
    const w = cap.width, ici = {};
    for (const c of codes) if (E.appareils[c.id]?.geo && E.appareils[c.id].place) ici[c.id] = c.pts.map(([x, y]) => [x / w, y / w]);
    const ids = Object.keys(ici);
    if (ids.length) { dernier = ici; dernierT = performance.now(); }
    if (!ids.length) return guider(ids);
    garderVue(ici, ids); guider(ids);
  }

  // On ne garde que les images utiles : nouveaux écrans ensemble, ou autre angle de vue.
  function garderVue(ici, ids) {
    const cle = ids.sort().join(), memes = vues.filter((v) => v.cle === cle), t = performance.now();
    const der = memes[memes.length - 1];
    if (der) {
      const bouge = Math.max(...ids.map((id) => Math.hypot(ici[id][0][0] - der.pts[id][0][0], ici[id][0][1] - der.pts[id][0][1])));
      if (memes.length >= 6 || (bouge < 0.04 && t - der.t < 900)) return;
    }
    if (ids.length === 1 && der) return;
    vues.push({ cle, pts: ici, t, n: ids.length });
    if (vues.length > MAX_VUES) { // on enlève une image dont le groupe est le mieux fourni
      const nb = {}; vues.forEach((v) => (nb[v.cle] = (nb[v.cle] || 0) + 1));
      const i = vues.findIndex((v) => nb[v.cle] === Math.max(...Object.values(nb))); vues.splice(i, 1);
    }
    calculer();
  }

  function calculer() {
    const geos = {}; for (const id in E.appareils) if (E.appareils[id].geo) geos[id] = E.appareils[id].geo;
    const r = placer(vues.map((v) => v.pts), geos, plat);
    seuls = new Set(r.nonRelies.filter((id) => !ancien[id]));
    const nb = Object.keys(geos).filter((id) => E.appareils[id].place).length;
    // Un écran vu tout seul n'a de place que s'il est le seul, ou si l'ancien mur le connaît
    const relies = Object.keys(r.places);
    if (relies.length === 1 && nb > 1 && !ancien[relies[0]]) seuls.add(relies[0]);
    const pl = recaler(r.places, ancien);
    scannes = {};
    if (relies.length > 1 || nb === 1) for (const id of relies) { const p = pl[id], g = geos[id]; scannes[id] = { x: +p.x.toFixed(2), y: +p.y.toFixed(2), a: +p.a.toFixed(5), s: +p.s.toFixed(5), w: g.w, h: g.h }; }
    clearTimeout(envoi); envoi = setTimeout(enregistrer, 250);
    majPuces();
  }
  function total() {
    // Sans écran en commun avec l'ancien mur, les deux plans ne sont pas comparables : le nouveau remplace.
    const ids = Object.keys(scannes); if (!ids.length) return ancien;
    return ids.some((id) => ancien[id]) ? { ...ancien, ...scannes } : scannes;
  }
  async function enregistrer() {
    clearTimeout(envoi);
    if (Object.keys(scannes).length) await base.ecrire('positions', total());
    const v = {}; for (const id in scannes) v[id] = 'place'; for (const id of seuls) if (!v[id]) v[id] = 'seul';
    if (JSON.stringify(v) !== JSON.stringify(etatsEnvoyes)) { etatsEnvoyes = v; await base.ecrire('vus', v); }
  }

  function cibles() { return Object.entries(E.appareils).filter(([, a]) => a.place && a.enLigne).sort((a, b) => a[1].num - b[1].num); }
  function guider(ids) {
    if (panne) return;
    const c = cibles(), reste = c.filter(([id]) => !scannes[id]);
    let t;
    if (!c.length) t = 'Vise le QR code d’un écran, connecté ou invité.';
    else if (!ids.length) t = Object.keys(scannes).length ? 'Vise un écran déjà placé avec son voisin.' : 'Vise les QR codes, deux écrans à la fois au minimum.';
    else if (!reste.length) t = 'Tous les écrans sont placés. Tu peux terminer.';
    else if (ids.length === 1 && c.length > 1) t = `Écran ${E.appareils[ids[0]].num} vu. Recule pour en avoir un deuxième dans l’image.`;
    else t = `Il reste ${reste.map(([, a]) => a.num).join(', ')}. Garde un écran déjà placé dans l’image.`;
    if (message.textContent !== t) message.textContent = t;
  }
  function majPuces() {
    puces.replaceChildren(...cibles().map(([id, a]) => h('span.puce' + (scannes[id] ? '.ok' : seuls.has(id) ? '.seul' : ''), { style: { '--c': couleurDe(a.num) } }, h('b', {}, String(a.num)), scannes[id] ? 'placé' : seuls.has(id) ? 'à relier' : ancien[id] ? 'déjà connu' : 'à scanner')));
    bFin.disabled = !Object.keys(scannes).length && !Object.keys(ancien).length;
  }

  function dessiner(vw, vh) {
    const r = calque.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), L = Math.round(r.width * d), H = Math.round(r.height * d);
    if (calque.width !== L || calque.height !== H) { calque.width = L; calque.height = H; }
    const x = calque.getContext('2d'); x.clearRect(0, 0, L, H);
    if (!vw || performance.now() - dernierT > 450) return;
    const k = Math.max(L / vw, H / vh) * vw, ox = (L - k) / 2, oy = (H - (k * vh) / vw) / 2;
    for (const id in dernier) {
      const a = E.appareils[id]; if (!a?.geo) continue;
      const H8 = homographie(coinsQR(a.geo), dernier[id]); if (!H8) continue;
      const pts = coinsEcran(a.geo).map((p) => appliquerH(H8, p)).map(([X, Y]) => [ox + X * k, oy + Y * k]), c = couleurDe(a.num);
      x.beginPath(); pts.forEach(([X, Y], i) => (i ? x.lineTo(X, Y) : x.moveTo(X, Y))); x.closePath();
      x.lineWidth = 4 * d; x.strokeStyle = c; x.stroke(); if (scannes[id]) { x.globalAlpha = 0.28; x.fillStyle = c; x.fill(); x.globalAlpha = 1; }
      x.font = `800 ${15 * d}px "Bricolage", sans-serif`; x.textAlign = 'center';
      pts.forEach(([X, Y], i) => { const t = a.num + LETTRES[i], l = x.measureText(t).width + 12 * d; x.fillStyle = c; x.beginPath(); x.roundRect(X - l / 2, Y - 12 * d, l, 24 * d, 6 * d); x.fill(); x.fillStyle = '#14162E'; x.fillText(t, X, Y + 5.5 * d); });
    }
  }

  async function zero() {
    vues = []; ancien = {}; scannes = {}; seuls = new Set(); etatsEnvoyes = {};
    await base.effacer('positions'); await base.effacer('vus'); majPuces(); dire('Positions effacées. Scanne à nouveau tous les écrans.');
  }
  async function finir() { bFin.disabled = true; await enregistrer(); await base.effacer('vus'); await projeter('mire'); surFin(); }

  return { detruire() { vivant = false; stop(); couper(); ouvrier?.terminate(); clearTimeout(envoi); garderAllume(false); vue.remove(); } };
}
