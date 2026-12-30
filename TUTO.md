# Installer Raccord, pas à pas

Compte 15 minutes, sur un ordinateur. Tout est gratuit : forfait **Spark** de Firebase, sans carte bancaire.

Les menus de Firebase changent parfois de place. Pour chaque étape il y a un lien direct : il te demande de choisir ton projet, puis ouvre la bonne page.

---

## 1. Créer le projet Firebase

1. Ouvre [console.firebase.google.com](https://console.firebase.google.com/) avec ton compte Google.
2. Clique sur **Créer un projet** et appelle-le `raccord`.
3. Google Analytics : désactive-le, il ne sert pas ici.
4. Attends la fin de la création, puis clique sur **Continuer**.

## 2. Enregistrer l'application web

1. Sur la page d'accueil du projet, clique sur l'icône **Web** `</>` (ou **Ajouter une application**, puis Web).
2. Surnom : `raccord`. Ne coche pas « Firebase Hosting ».
3. Clique sur **Enregistrer l'application**. Un bloc `firebaseConfig` s'affiche : laisse cet onglet ouvert, on y revient à l'étape 5.

## 3. Activer la connexion Google et le mode invité

1. Ouvre [Authentication](https://console.firebase.google.com/project/_/authentication/providers) (menu **Sécurité**, puis **Authentication**). Clique sur **Commencer** si c'est demandé.
2. Onglet **Mode de connexion**, choisis **Google**, active-le, choisis ton adresse comme e-mail d'assistance, puis **Enregistrer**.
3. Au même endroit, clique sur **Ajouter un fournisseur**, choisis **Anonyme**, active-le, puis **Enregistrer**. C'est ce qui permet le mode invité.
4. Ouvre l'onglet [Paramètres](https://console.firebase.google.com/project/_/authentication/settings), rubrique **Domaines autorisés**, et clique sur **Ajouter un domaine** :

   ```
   rankokx.github.io
   ```

   Juste le domaine : pas de `https://`, pas de `/raccord`. Si tu publies avec un autre compte GitHub, mets `ton-pseudo.github.io`.

## 4. Créer la base de données

Attention, c'est **Realtime Database**, pas Firestore (celle de tes autres projets).

1. Ouvre [Realtime Database](https://console.firebase.google.com/project/_/database) (menu **Bases de données et stockage**).
2. Clique sur **Créer une base de données**.
3. Emplacement : **Belgique (europe-west1)**. Plus c'est près, mieux les écrans sont synchronisés.
4. Choisis le **mode verrouillé**, puis **Activer**.
5. Onglet **Règles** : efface tout, colle le contenu de `database.rules.json`, puis clique sur **Publier**.

Ces règles font que chaque compte Google ne voit que ses propres écrans. Un invité n'a accès qu'au mur du maître qui l'a ajouté, et ne peut rien y changer d'autre que son propre écran.

## 5. Remplir `firebase-config.js`

1. Retourne sur le bloc `firebaseConfig` de l'étape 2. Si tu l'as perdu : [Paramètres du projet](https://console.firebase.google.com/project/_/settings/general), tout en bas, **Vos applications**.
2. Ouvre `firebase-config.js` avec un éditeur de texte et remplace chaque `A_REMPLIR` par ta valeur.
3. **La ligne `databaseURL` manque souvent dans le bloc de Firebase**, car la base a été créée après. Copie alors l'adresse affichée en haut de la page Realtime Database. Elle ressemble à :

   ```
   https://raccord-1a2b3-default-rtdb.europe-west1.firebasedatabase.app
   ```

Ces clés peuvent être publiques : ce sont les règles de l'étape 4 qui protègent les données. Si GitHub t'envoie une alerte « Google API Key », c'est normal pour Firebase.

## 6. Mettre en ligne sur GitHub

1. Sur [github.com/new](https://github.com/new), crée un dépôt nommé `raccord`, en **Public**.
2. Clique sur **uploading an existing file**.
3. Ouvre le dossier décompressé, sélectionne **tout ce qu'il contient** (pas le dossier lui-même) et glisse-le dans la page. `index.html` doit être à la racine.
4. Clique sur **Commit changes**.
5. Va dans **Settings**, **Pages**. Source : **Deploy from a branch**, branche **main**, dossier **/ (root)**, puis **Save**.
6. Après une ou deux minutes, le site est ici :

   ```
   https://rankokx.github.io/raccord/
   ```

## 7. Installer sur chaque appareil

| Appareil | Comment |
|---|---|
| iPhone, iPad | Safari, bouton **Partager**, **Sur l'écran d'accueil** |
| Android | Chrome, menu **⋮**, **Installer l'application** |
| Mac, PC | Chrome ou Edge, icône d'installation dans la barre d'adresse |

Ouvre l'application installée, puis choisis :

- **Se connecter avec Google** sur le maître et sur le monitor, avec **le même compte** ;
- **Continuer en tant qu'invité** sur les autres, si tu ne veux pas y mettre ton compte.

Sur iPhone, l'installation est importante : c'est la seule façon d'avoir le vrai plein écran.

---

# S'en servir

### 1. Donner un rôle à chaque appareil

- **Écran** : il affiche son QR code, avec ses quatre coins nommés (3A, 3B, 3C, 3D pour l'écran 3).
- **Monitor** : ton téléphone, qui scanne.
- **Maître** : il choisit ce qui est projeté. Coche « Le maître sert aussi d'écran » s'il doit prendre une place dans le mur.

Chaque appareil retient son rôle et le reprend au prochain lancement.

**Un invité est toujours un écran.** Il affiche un code unique, 3 lettres et 2 chiffres (par exemple `KTM47`), avec son QR code. Il rejoint ton mur dès que tu le scannes. Tu peux aussi taper son code dans l'onglet **Appareils**, puis le placer à la main dans **Plan**. Pour l'enlever : **Appareils**, **Retirer**.

### 2. Placer les écrans

Installe-les à leur place définitive, en plein écran. Ensuite, tu n'y touches plus.

### 3. Scanner avec le monitor

1. Vise **au moins deux QR codes à la fois**. Le site relie les écrans qu'il voit ensemble.
2. Avance doucement vers les suivants, en gardant toujours **un écran déjà placé dans l'image**.
3. Chaque écran affiche « Placé ✓ » dès que c'est bon.
4. Quand tous sont placés, appuie sur **Terminer**.

La **mire** s'affiche : les lignes et les cercles doivent continuer d'un écran à l'autre. Si un écran est décalé, rescanne-le, ou corrige-le au doigt dans l'onglet **Plan**.

Dans **Disposition**, choisis « Écrans à plat » s'ils sont tous sur la même table ou le même mur. Choisis « Écrans dans la pièce » s'ils sont à des profondeurs différentes. Dans ce cas l'image est juste vue de l'endroit où tu as scanné.

### 4. Projeter avec le maître

Touche une animation : elle part sur tous les écrans. Ses réglages apparaissent sous l'aperçu. **Enchaînement** fait tourner plusieurs animations en boucle.

- **Image** : ajoute une photo depuis l'appareil, elle est découpée entre les écrans.
- **Vidéo** : mets un `.mp4` (moins de 25 Mo) dans le dossier `medias` du dépôt, puis écris son nom, par exemple `film.mp4`. Elle est jouée sans le son.
- **Compte à rebours** : réglé d'office sur le prochain Nouvel An, avec feu d'artifice à zéro.

---

# Si ça coince

| Ce que tu vois | Quoi faire |
|---|---|
| « Il reste à brancher Firebase » | `firebase-config.js` contient encore `A_REMPLIR`, ou il manque `databaseURL` (étape 5) |
| « Firebase ne connaît pas encore cette adresse » | Ajoute `rankokx.github.io` aux domaines autorisés (étape 3) |
| « La base refuse l'accès » | Les règles ne sont pas publiées (étape 4) |
| « La base ne répond pas » | L'adresse `databaseURL` est fausse, ou il n'y a pas de réseau |
| « Le mode invité n'est pas activé » | Active « Anonyme » dans les modes de connexion (étape 3) |
| « La base refuse les invités » | Republie les règles (étape 4) |
| La fenêtre Google ne s'ouvre pas | Autorise les fenêtres surgissantes pour ce site |
| Une télé refuse la connexion Google | Choisis « Continuer en tant qu'invité » |
| Un QR code n'est pas lu | Baisse un peu la luminosité de l'écran, évite les reflets, rapproche-toi |
| Un écran est tourné ou décalé | L'appareil a pivoté : verrouille la rotation, puis rescanne-le |
| La vidéo ne démarre pas sur iPhone | Désactive le mode économie d'énergie |
| Une modification du dépôt n'apparaît pas | Attends 2 minutes, ferme l'application puis rouvre-la |

**Tester sans Firebase :** ajoute `?essai` à l'adresse et ouvre plusieurs fenêtres du même navigateur. Chaque fenêtre devient un appareil.

**Limite du forfait gratuit :** 100 appareils connectés en même temps.
