# LAMELLO : clés et comptes à récupérer

## Obligatoire pour que ce zip fonctionne (backend/.env)
| Fonction | Variables | Où les obtenir |
|---|---|---|
| Base de données | DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD | Supabase > Project Settings > Database > Connection string (utiliser le pooler) |
| Sessions | JWT_SECRET (32+ car., sinon le serveur refuse de démarrer en production) | `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| Admin KYC | ADMIN_USER_IDS (ids séparés par des virgules) | `id` de ton compte dans la table users |
| Images | CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET | Console Cloudinary > Dashboard |
| Paiement Mobile Money / carte | MONEROO_SECRET_KEY, **MONEROO_WEBHOOK_SECRET** | Dashboard Moneroo > développeurs. Webhook à déclarer : `https://TON-DOMAINE/api/payments/moneroo/webhook` |
| Assistant IA | GROQ_API_KEY | console.groq.com |
| E-mails | BREVO_API_KEY, BREVO_SENDER_EMAIL (expéditeur validé) | app.brevo.com |
| Liens/CORS | FRONTEND_URL, NODE_ENV=production | ton domaine |
| Hébergement | Instance **toujours active** (une offre gratuite qui s'endort casse le temps réel) | Render payant, Railway, VPS |

Règle : si une clé a déjà circulé (ancien zip, capture, chat), la régénérer.

## Pour les prochains lots (pas encore dans le code)
| Fonction | À récupérer |
|---|---|
| Reels / vidéos | Compte Cloudflare Stream, Mux ou Bunny Stream (identifiant de compte + token API) |
| Notifications push | Clés VAPID : `npx web-push generate-vapid-keys` ; projet Firebase (FCM) pour l'app Android |
| Temps réel à l'échelle, files | REDIS_URL (Upstash ou autre Redis managé) |
| OTP SMS/WhatsApp | Compte chez un prestataire couvrant tes pays (ex. Twilio, Termii, Africa's Talking) |
| Suivi d'erreurs | SENTRY_DSN (optionnel) |
| Publication Android | Compte Google Play Developer, nom de domaine, vérification de la marque LAMELLO |

## Appels : serveur TURN (recommandé avant le lancement public)
| Variable | Valeur |
|---|---|
| TURN_URLS | une ou plusieurs adresses `turn:` ou `turns:` séparées par des virgules |
| TURN_SECRET | (coturn) secret partagé : identifiants temporaires d'une heure, recommandé |
| TURN_USERNAME / TURN_CREDENTIAL | (autre fournisseur) identifiants fixes : à éviter si possible |
Sans ces variables, les appels fonctionnent avec STUN seul (Google).

## Appels : TURN Cloudflare (déjà utilisé par l'application)
| Variable | Rôle |
|---|---|
| CLOUDFLARE_TURN_KEY_ID | identifiant de la clé TURN (Cloudflare, Calls, TURN) |
| CLOUDFLARE_TURN_KEY_TOKEN | jeton de cette clé (à ne jamais partager) |
| EDGE_SECRET | (facultatif) secret partagé avec le relais Cloudflare pour garder la vraie IP des visiteurs |
