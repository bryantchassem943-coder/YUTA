// Contenus spéciaux des messages : stickers et réactions emoji (validés côté serveur, jamais fiés au client).
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');

export const STICKER_PREFIX = '::sticker::';
const BUILTIN = /^::sticker::lamello:[a-z0-9_-]{1,32}$/;

export const isSticker = c => typeof c === 'string' && c.startsWith(STICKER_PREFIX);

// Sticker intégré (lamello:xx) ou image Cloudinary de l'application (sticker créé par un utilisateur)
export function validSticker(c, cloud = process.env.CLOUDINARY_CLOUD_NAME) {
  if (!isSticker(c) || c.length > 600) return false;
  if (BUILTIN.test(c)) return true;
  if (!cloud) return false;
  const re = new RegExp(`^https://res\\.cloudinary\\.com/${escRe(cloud)}/image/upload/[A-Za-z0-9_\\-./,%]+$`);
  return re.test(c.slice(STICKER_PREFIX.length));
}

// Réaction : un ou quelques emoji uniquement (pas de texte libre)
const EMOJI_RE = /^(?:[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F])+$/u;
export const validEmoji = e => typeof e === 'string' && e.length >= 1 && e.length <= 24 && EMOJI_RE.test(e);

// Un message ne peut pas se faire passer pour un message système (appel) et un sticker doit être valide
export function checkReservedContent(content) {
  if (content.startsWith('::call::')) return 'Message invalide';
  if (content.startsWith('::') && isSticker(content) && !validSticker(content)) return 'Sticker invalide';
  return null;
}

export const isEditable = c => typeof c === 'string' && !c.startsWith('data:') && !c.startsWith('::') && !/^https:\/\//.test(c);
