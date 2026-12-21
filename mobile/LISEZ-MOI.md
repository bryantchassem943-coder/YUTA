# Application Android Lifetime (APK avec sonnerie d'appel écran verrouillé)

L'appli est une coque Android qui charge ton site (https://lifetime.creat.workers.dev) :
quand tu changes le site, l'appli est à jour sans refaire d'APK.
Elle ajoute : notifications fiables (FCM), sonnerie d'appel même écran verrouillé, icône avec pastille.

## 1. Firebase (gratuit, 10 minutes)
1. https://console.firebase.google.com → Ajouter un projet « Lifetime » (Analytics inutile).
2. Dans le projet : ⚙ Paramètres → Général → « Ajouter une application » → Android.
   Nom du package : `com.lifetime.app` → Enregistrer → **Télécharger google-services.json**.
3. ⚙ Paramètres → Comptes de service → **Générer une nouvelle clé privée** → un fichier .json est téléchargé.

## 2. Render (serveur)
Variable d'environnement `FIREBASE_SERVICE_ACCOUNT` = tout le contenu du fichier .json de l'étape 1.3
(colle le texte complet, de `{` à `}`). Redéploie. Au démarrage, le serveur installe `firebase-admin` tout seul.

## 3. GitHub (compilation gratuite de l'APK)
1. Mets le projet sur GitHub (dépôt privé) avec les dossiers `backend`, `frontend`, `mobile` et `.github`.
2. Encode google-services.json en base64 (PowerShell) :
   `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Downloads\google-services.json")) | Set-Clipboard`
3. Dépôt → Settings → Secrets and variables → Actions → New repository secret :
   nom `GOOGLE_SERVICES_JSON_B64`, valeur = ce qui est dans le presse-papiers.
4. Onglet Actions → « Application Android (APK) » → Run workflow. Attends ~8 minutes.
5. Ouvre l'exécution terminée → Artifacts → **Lifetime-apk** → télécharge, installe `app-debug.apk` sur le téléphone.

## 4. Sur le téléphone
- Accepte les notifications au premier lancement.
- Android 14 et plus : Paramètres → Applications → Lifetime → Notifications → « Notifications plein écran » = autorisé.
- Ne partage pas le fichier APK par WhatsApp (avertissement Google Play Protect) : donne le lien de l'exécution GitHub, ou publie plus tard sur le Play Store.
