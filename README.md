# LAMELLO (ex-NovaHub)
Marketplace + messagerie panafricaine. Node/Express + Postgres (Supabase) + Socket.IO, frontend statique servi par Express, PWA (manifest + service worker).

## Démarrer
1. `cd backend && cp .env.example .env` puis remplir (voir `KEYS_A_RECUPERER.md`)
2. `npm install && npm test && npm start` → http://localhost:3000
3. Base : exporter le schéma réel (`pg_dump --schema-only`) dans `backend/database/migrations/0000_baseline.sql`. `legacy_schema.OBSOLETE.sql` ne sert qu'à titre d'archive.

## Ce lot (sécurité + fondations)
XSS chat corrigé, Socket.IO authentifié, commandes validées (transaction, prix relus en base), `GET /users/:id` sans e-mail/téléphone, e-mails normalisés, rate-limit corrigé derrière proxy, URLs `localhost` supprimées, onglet Ventes réel (`GET /api/orders/seller/me`), tunnel de paiement unique (Moneroo) + page de retour, OTP/plans/achats simulés retirés, PWA hors-ligne de base, thème violet.
Les clés `localStorage` gardent le préfixe `novahub_` (le renommer déconnecterait tous les utilisateurs).

## Migrations SQL à exécuter dans Supabase (SQL Editor)
`backend/database/migrations/0002_phone_login.sql` : connexion par numéro (e-mail facultatif, numéro unique).
`backend/database/migrations/0003_vibes.sql` : vidéos courtes (Vibes) et likes.
`backend/database/migrations/0004_moments_reports.sql` : Moments (statuts 24 h) et signalements.
`backend/database/migrations/0005_groups.sql` : groupes de discussion.
`backend/database/migrations/0006_privacy.sql` : présence en ligne et confirmations de lecture (appliquée aussi automatiquement au démarrage du serveur).
