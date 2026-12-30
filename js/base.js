// Accès aux données. Deux moteurs avec les mêmes fonctions :
//   - Firebase (connexion Google + Realtime Database)
//   - essai local : plusieurs onglets du même navigateur, sans compte
// Tout est rangé sous murs/<identifiant du compte Google>/…

import { firebaseConfig } from '../firebase-config.js';

const vide = (v) => !v || String(v).includes('A_REMPLIR');
export const configuree = !vide(firebaseConfig.apiKey) && !vide(firebaseConfig.projectId);
export const configSansBase = configuree && vide(firebaseConfig.databaseURL);
export const essai = new URLSearchParams(location.search).has('essai');

let moteur = null;
export const base = {
  ecouter: (chemin, cb) => moteur.ecouter(chemin, cb),
  lire: (chemin) => moteur.lire(chemin),
  ecrire: (chemin, v) => moteur.ecrire(chemin, v),
  modifier: (chemin, v) => moteur.modifier(chemin, v),
  effacer: (chemin) => moteur.ecrire(chemin, null),
  transaction: (chemin, f) => moteur.transaction(chemin, f),
  presence: (id, infos) => moteur.presence(id, infos),
  surConnexion: (cb) => moteur.surConnexion(cb),
  maintenant: () => Date.now() + (moteur?.decalage || 0),
};
export const compte = {
  surveiller: (cb) => moteur.surveiller(cb),
  connecter: () => moteur.connecter(),
  deconnecter: () => moteur.deconnecter(),
};
/** Écrans invités : ils existent sous invites/<code> jusqu'à ce qu'un maître les prenne dans son mur. */
export const invites = {
  entrer: () => moteur.entrerInvite(),
  reserver: (code, type) => moteur.reserver(code, type),
  suivre: (code, cb) => moteur.suivre(code, cb),
  rejoindre: (mur) => moteur.rejoindre(mur),
  quitter: (code) => moteur.quitter(code),
  chercher: (code) => moteur.chercher(code),
  prendre: (code, invite, fiche) => moteur.prendre(code, invite, fiche),
  renvoyer: (code, invite) => moteur.renvoyer(code, invite),
};

export async function demarrerBase() {
  moteur = essai ? moteurLocal() : await moteurFirebase();
}

// --- Firebase -------------------------------------------------------------------------

async function moteurFirebase() {
  const [{ initializeApp }, A, D] = await Promise.all([
    import('../lib/firebase-app.js'), import('../lib/firebase-auth.js'), import('../lib/firebase-database.js'),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  auth.languageCode = 'fr';
  const db = D.getDatabase(app);
  let uid = null, murRejoint = null;
  const R = (chemin) => D.ref(db, `murs/${murRejoint || uid}/${chemin}`), racine = (chemin) => D.ref(db, chemin);
  // Lecture unique : passe par le même canal que les écoutes en direct
  const lireUneFois = (ref) => new Promise((ok, non) => D.onValue(ref, ok, non, { onlyOnce: true }));
  const m = {
    decalage: 0,
    surveiller: (cb) => A.onAuthStateChanged(auth, (u) => { uid = u?.uid || null; cb(u && { nom: u.displayName || u.email, email: u.email, invite: u.isAnonymous }); }),
    entrerInvite: () => A.signInAnonymously(auth),
    connecter() {
      const g = new A.GoogleAuthProvider();
      g.setCustomParameters({ prompt: 'select_account' });
      return A.signInWithPopup(auth, g);
    },
    deconnecter: async () => { D.goOffline(db); await A.signOut(auth); location.reload(); },
    // --- Côté invité
    async reserver(code, type) {
      try { await D.update(racine(`invites/${code}`), { uid, type }); return true; } catch (e) { if (/permission/i.test(e.message)) return false; throw e; }
    },
    suivre: (code, cb) => D.onValue(racine(`invites/${code}/mur`), (s) => cb(s.val()), () => cb(null)),
    rejoindre: (mur) => { murRejoint = mur; },
    async quitter(code) {
      if (murRejoint) await D.set(R(`appareils/${code}`), null).catch(() => {});
      await D.set(racine(`invites/${code}`), null).catch(() => {});
    },
    // --- Côté maître ou monitor
    async chercher(code) {
      const v = (await lireUneFois(racine(`invites/${code}`))).val();
      return v && { uid: v.uid, type: v.type, pris: !!v.mur && v.mur !== uid };
    },
    // En une seule écriture : l'invité reçoit l'accès au moment même où il est prévenu
    prendre: (code, invite, fiche) => D.update(D.ref(db), { [`invites/${code}/mur`]: uid, [`murs/${uid}/invites/${invite}/${code}`]: true, [`murs/${uid}/appareils/${code}`]: fiche }),
    renvoyer: (code, invite) => D.update(D.ref(db), { [`invites/${code}/mur`]: null, [`murs/${uid}/invites/${invite}/${code}`]: null, [`murs/${uid}/appareils/${code}`]: null, [`murs/${uid}/positions/${code}`]: null }),
    ecouter: (chemin, cb) => D.onValue(R(chemin), (s) => cb(s.val()), (e) => window.dispatchEvent(new CustomEvent('raccord-refus', { detail: e }))),
    lire: async (chemin) => (await lireUneFois(R(chemin))).val(),
    ecrire: (chemin, v) => D.set(R(chemin), v),
    modifier: (chemin, v) => D.update(R(chemin), v),
    transaction: async (chemin, f) => (await D.runTransaction(R(chemin), f)).snapshot.val(),
    surConnexion: (cb) => D.onValue(D.ref(db, '.info/connected'), (s) => cb(!!s.val())),
    presence(id, infos) {
      return D.onValue(D.ref(db, '.info/connected'), async (s) => {
        if (!s.val()) return;
        await D.onDisconnect(R(`appareils/${id}/enLigne`)).set(false);
        await D.update(R(`appareils/${id}`), { ...infos(), enLigne: true });
        synchroniser(id);
      });
    },
  };

  // Heure commune : aller-retour vers le serveur, on garde la mesure la plus rapide.
  let minuteur = null, enCours = false;
  async function synchroniser(id) {
    if (enCours) return; enCours = true; clearTimeout(minuteur);
    try {
      let meilleur = { rtt: Infinity };
      for (let i = 0; i < 7; i++) {
        const t0 = Date.now();
        await D.set(R(`horloge/${id}`), D.serverTimestamp());
        const t1 = Date.now();
        const serveur = (await lireUneFois(R(`horloge/${id}`))).val();
        if (t1 - t0 < meilleur.rtt) meilleur = { rtt: t1 - t0, decalage: serveur - (t0 + t1) / 2 };
      }
      m.decalage = meilleur.decalage; m.rtt = meilleur.rtt;
    } catch { /* on réessaiera */ }
    enCours = false;
    minuteur = setTimeout(() => synchroniser(id), 120000);
  }
  D.onValue(D.ref(db, '.info/serverTimeOffset'), (s) => { if (!m.rtt) m.decalage = s.val() || 0; });
  return m;
}

// --- Essai local ----------------------------------------------------------------------

function moteurLocal() {
  const CLE = 'raccord-essai', canal = new BroadcastChannel(CLE), abonnes = new Set();
  const tout = () => { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } };
  const parts = (c) => c.split('/').filter(Boolean);
  const lire = (o, c) => parts(c).reduce((v, k) => v?.[k], o) ?? null;
  const poser = (o, c, v) => {
    const p = parts(c), f = p.pop(); let n = o;
    for (const k of p) n = n[k] && typeof n[k] === 'object' ? n[k] : (n[k] = {});
    if (v === null || v === undefined) delete n[f]; else n[f] = v;
  };
  const prevenir = () => { const o = tout(); for (const a of abonnes) { const v = lire(o, a.chemin), j = JSON.stringify(v); if (j !== a.j) { a.j = j; a.cb(v); } } };
  canal.onmessage = prevenir;
  const changer = (f) => { const o = tout(); f(o); localStorage.setItem(CLE, JSON.stringify(o)); canal.postMessage(1); queueMicrotask(prevenir); };
  return {
    decalage: 0,
    surveiller(cb) {
      const dire = () => { const r = sessionStorage.getItem('raccord-essai-compte'); cb(r && { nom: 'Essai', email: '', invite: r === 'invite' }); };
      this.entrer = (r) => { sessionStorage.setItem('raccord-essai-compte', r); dire(); }; setTimeout(dire, 0);
    },
    async connecter() { this.entrer('compte'); }, async entrerInvite() { this.entrer('invite'); },
    deconnecter: async () => { sessionStorage.removeItem('raccord-essai-compte'); location.reload(); },
    async reserver(code, type) { changer((o) => { poser(o, `invitesLibres/${code}/uid`, 'essai'); poser(o, `invitesLibres/${code}/type`, type); }); return true; },
    suivre(code, cb) { return this.ecouter(`invitesLibres/${code}/mur`, cb); }, rejoindre() {},
    async quitter(code) { changer((o) => { poser(o, `appareils/${code}`, null); poser(o, `invitesLibres/${code}`, null); }); },
    chercher: async (code) => lire(tout(), `invitesLibres/${code}`),
    prendre: async (code, _, fiche) => changer((o) => { poser(o, `appareils/${code}`, fiche); poser(o, `invitesLibres/${code}/mur`, 'essai'); }),
    renvoyer: async (code) => changer((o) => { poser(o, `invitesLibres/${code}/mur`, null); poser(o, `appareils/${code}`, null); poser(o, `positions/${code}`, null); }),
    ecouter(chemin, cb) { const a = { chemin, cb, j: undefined }; abonnes.add(a); queueMicrotask(prevenir); return () => abonnes.delete(a); },
    lire: async (c) => lire(tout(), c),
    ecrire: async (c, v) => changer((o) => poser(o, c, v)),
    modifier: async (c, v) => changer((o) => { for (const k in v) poser(o, `${c}/${k}`, v[k]); }),
    transaction: async (c, f) => { let r; changer((o) => { r = f(lire(o, c)); poser(o, c, r); }); return r; },
    surConnexion: (cb) => cb(true),
    presence(id, infos) {
      this.modifier(`appareils/${id}`, { ...infos(), enLigne: true });
      addEventListener('pagehide', () => changer((o) => { if (lire(o, `appareils/${id}`)) poser(o, `appareils/${id}/enLigne`, false); }));
    },
  };
}
