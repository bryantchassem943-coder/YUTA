# Lamello – Vibes sociales, discussions, stickers, administration

## Mise en route
- La migration `backend/database/migrations/0007_social.sql` s'applique toute seule au démarrage du serveur
  (`config/ensureSchema.js`). Tu peux aussi la lancer à la main dans l'éditeur SQL de Supabase.
- Variable d'environnement : `ADMIN_USER_IDS` = identifiants des administrateurs, séparés par des virgules (ex. `1,7`).
  Optionnel : `ADMIN_TZ` (défaut `Africa/Douala`) pour le décompte « aujourd'hui » du tableau de bord.
- Page d'administration : `/admin.html` (compteurs d'utilisateurs, activité, signalements). Réservée à `ADMIN_USER_IDS`.

## Vibes
| Route | Rôle |
|---|---|
| `GET /api/videos/feed?mode=foryou\|following\|saved\|user\|latest&kind=video\|image&tag=&user=&offset=&exclude=&limit=` | Flux (vidéos et photos) |
| `POST /api/videos` `{url, kind, caption}` | Publier |
| `POST /api/videos/:id/like` (`{keep:true}` = ne jamais retirer, utilisé par le double appui) | J'aime |
| `POST /api/videos/:id/fav` / `/share` / `/view` / `/signal` | Enregistrer, partager, vue, signal de lecture |
| `GET/POST /api/videos/:id/comments`, `DELETE /api/videos/:id/comments/:cid` | Commentaires |
| `GET /api/users/:id/profile`, `POST/DELETE /api/users/:id/follow` | Page créateur, abonnements |
| `GET /api/videos/upload-signature?type=image\|video&for=post\|sticker` | Envoi direct vers Cloudinary |

Le classement « Pour toi » (`services/feedRank.js`) mélange fraîcheur, engagement, affinité avec le créateur
et signaux de lecture (vu en entier, ignoré).

## Discussions
- `GET/PUT /api/chats/prefs` : épingler (3 max), archiver, favori, silence (`dm`, `group`, `ai`).
- `POST /api/reactions {kind:'dm'|'group', messageId, emoji}` : ajoute / retire une réaction.
- `GET /api/stickers/mine`, `POST /api/stickers {url}`, `DELETE /api/stickers/:id` : stickers personnels.
- Contenus réservés : `::sticker::lamello:<id>` (sticker intégré), `::sticker::<url>` (sticker personnel).
- `POST /api/moments/:id/reply {text}` : répondre à un moment (texte, emoji ou sticker) ; arrive en message privé avec citation.
- Lien d'invitation de groupe : `POST /api/groups/:id/invite-link {reset?}`, `DELETE /api/groups/:id/invite-link`,
  `GET/POST /api/groups/join/:code`. Lien partagé : `https://ton-domaine/?g=CODE`.

## Découvrir
`GET /api/products/meta` (catégories, pays, bornes de prix) et filtres sur `GET /api/products` :
`category, minPrice, maxPrice, country, inStock, verified, sort=new|price_asc|price_desc|rating`.

## Administration
`GET /api/admin/check`, `GET /api/admin/stats`, `GET /api/admin/reports?status=open|closed`,
`PUT /api/admin/reports/:id {action:'dismiss'|'remove'}`.
