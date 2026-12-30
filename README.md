# Raccord

Plusieurs appareils, un seul écran. Chaque appareil ouvre le site, avec le même compte Google ou en invité, et affiche un QR code. Un téléphone les scanne, le site calcule la place, l'inclinaison et la taille de chaque écran, puis une même animation s'étale sur l'ensemble.

**Pour l'installer, suis [TUTO.md](TUTO.md).**

## Les fichiers

| Fichier | Rôle |
|---|---|
| `firebase-config.js` | **Le seul à modifier** : les clés de ton projet Firebase |
| `database.rules.json` | Règles de sécurité à coller dans Firebase |
| `index.html`, `css/`, `manifest.webmanifest`, `sw.js`, `icons/` | La page, le style, l'installation en PWA |
| `js/app.js` | Connexion et choix du rôle |
| `js/base.js` | Firebase, heure commune, mode essai |
| `js/etat.js` | Données partagées entre les appareils |
| `js/ecran.js` | Écran : QR code et projection |
| `js/scanner.js`, `js/lecteur-qr.js` | Monitor : caméra et lecture des QR codes |
| `js/geometrie.js` | Calcul des positions à partir des QR codes |
| `js/regie.js`, `js/plan.js` | Maître : animations, réglages, plan du mur |
| `js/scenes.js` | **Les animations** |
| `medias/` | Tes vidéos `.mp4` |
| `lib/` | Bibliothèques incluses : Firebase, zxing-wasm, qrcode-generator, police Bricolage Grotesque |

## Ajouter une animation

Dans `js/scenes.js`, ajoute un objet à la liste `SCENES`. Elle apparaît toute seule chez le maître.

```js
{
  id: 'soleil', nom: 'Soleil', desc: 'Un disque qui traverse le mur',
  params: [{ cle: 'allure', label: 'Vitesse', type: 'curseur', def: 1, min: 0.1, max: 5, pas: 0.1 }],
  dessiner(ctx, m, p) {
    fond(ctx, m, '#15173A');
    ctx.fillStyle = '#FFC400';
    ctx.beginPath();
    ctx.arc((m.t * p.allure * m.u) % m.W, m.H / 2, m.u * 0.3, 0, Math.PI * 2);
    ctx.fill();
  },
},
```

`m.W` et `m.H` sont la taille du mur entier, `m.u` le petit côté d'un écran moyen, `m.t` le temps commun en secondes. N'utilise jamais `Math.random()` : les écrans ne seraient plus d'accord. Utilise `hasard(n)`.
