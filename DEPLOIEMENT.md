# Mettre LAMELLO en ligne (Render + Supabase)

## 0. Avant de commencer
- Dans Supabase (SQL Editor), exécute dans l'ordre : `backend/database/migrations/0002_phone_login.sql` puis `0003_vibes.sql` `0004_moments_reports.sql` et `0005_groups.sql`.
- Teste en local d'abord (`npm start`) : inscription par numéro, message de bienvenue, publication d'une vidéo.

## 1. Mettre le code sur GitHub (dépôt privé)
Le `.gitignore` exclut déjà `.env` et `node_modules` : ne les envoie jamais.

## 2. Créer le service sur Render (render.com)
New → Web Service → ton dépôt.
- Root Directory : `backend`
- Build Command : `npm install`
- Start Command : `npm start`
- Instance : **payante** (une instance gratuite s'endort : le temps réel et le premier chargement seraient cassés).

## 3. Variables d'environnement (onglet Environment)
| Variable | Valeur |
|---|---|
| NODE_ENV | production |
| JWT_SECRET | nouvelle valeur aléatoire de 48 octets (jamais celle d'un ancien zip) |
| FRONTEND_URL | l'adresse https de ton service Render |
| DB_HOST / DB_PORT / DB_NAME / DB_USER / DB_PASSWORD / DB_SSL | les mêmes que ton `.env` local (pooler Supabase), DB_SSL=true |
| CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET | console Cloudinary (indispensable pour Vibes) |
| MONEROO_SECRET_KEY / MONEROO_WEBHOOK_SECRET | dashboard Moneroo |
| ADMIN_USER_IDS | ton identifiant uniquement |
| TEAM_USER_ID | (facultatif) ton identifiant, pour lire les réponses faites à « Équipe Lamello » |
| GROQ_API_KEY, BREVO_API_KEY, BREVO_SENDER_EMAIL | si tu utilises l'assistant et les e-mails |

## 4. Après le déploiement
1. Ouvre l'adresse sur ton téléphone : crée un compte, vérifie le message de bienvenue, publie une vidéo.
2. Dans Moneroo, déclare le webhook : `https://TON-ADRESSE/api/payments/moneroo/webhook`.
3. Installe l'app (Profil → Installer l'application, ou « Ajouter à l'écran d'accueil »).
4. Profil → Inviter des amis : partage ton lien.
5. Plus tard : nom de domaine perso (Render → Custom Domains) puis mets-le dans FRONTEND_URL.
