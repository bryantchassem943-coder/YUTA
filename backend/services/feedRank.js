// Classement « Pour toi » : récence, popularité, intérêts (hashtags), créateurs aimés ou suivis, déjà vu, et environ 25 % de nouveaux créateurs.
// Les fonctions sont pures (pas de base de données) pour pouvoir être testées.
export const tagsOf = caption => [...new Set(String(caption || '').toLowerCase().match(/#[\p{L}\p{N}_]{2,30}/gu) || [])];

// rows : publications avec lesquelles la personne a interagi, chacune avec un poids (j'aime, enregistré, commenté, regardé en entier, sauté)
export function buildProfile(rows) {
  const tags = new Map(), creators = new Map(), kinds = new Map();
  for (const r of rows || []) {
    const w = Number(r.weight) || 0;
    if (!w) continue;
    creators.set(r.userId, (creators.get(r.userId) || 0) + w);
    if (r.kind) kinds.set(r.kind, (kinds.get(r.kind) || 0) + w);
    for (const t of tagsOf(r.caption)) tags.set(t, (tags.get(t) || 0) + w);
  }
  return { tags, creators, kinds };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function scorePost(p, prof, now = Date.now()) {
  const ageH = Math.max(0, (now - new Date(p.createdAt).getTime()) / 36e5);
  const recency = 3 * Math.exp(-ageH / 72);
  const pop = Math.log1p((p.likes || 0) * 2 + (p.comments || 0) * 3 + (p.shares || 0) * 4 + (p.favs || 0) * 3);
  const views = p.views || 0;
  const rate = views > 20 ? Math.min(1, ((p.likes || 0) + (p.comments || 0) * 2 + (p.favs || 0) * 2 + (p.shares || 0) * 3) / views) * 3 : 0;
  const interest = tagsOf(p.caption).reduce((a, t) => a + clamp(prof.tags.get(t) || 0, -2, 3), 0);
  const aff = clamp(prof.creators.get(p.userId) || 0, -2, 4);
  const follow = p.following ? 2.5 : 0;
  const kind = clamp((prof.kinds && prof.kinds.get(p.kind)) || 0, -2, 3) * 0.5;
  const seen = p.seen ? (p.skipped ? -8 : -5) : 0;
  return recency + 0.6 * pop + rate + 1.2 * interest + 0.8 * aff + follow + kind + seen + (p.mine ? -3 : 0);
}

// Nouveau créateur pour cette personne : ni suivi, ni aimé, peu de vues, jamais vu
export const isExplore = (p, prof) => !p.following && !((prof.creators.get(p.userId) || 0) > 0) && (p.views || 0) < 200 && !p.seen && !p.mine;

export function pickFeed(cands, prof, { limit = 10, now = Date.now(), rand = Math.random, exploreRatio = 0.25 } = {}) {
  const known = [], explore = [];
  for (const p of cands) {
    if (isExplore(p, prof)) explore.push({ p, k: new Date(p.createdAt).getTime() - rand() * 2 * 864e5 });
    else known.push({ p, s: scorePost(p, prof, now) + rand() * 1.4 });
  }
  known.sort((a, b) => b.s - a.s);
  explore.sort((a, b) => b.k - a.k);
  const out = [];
  while (out.length < limit && (known.length || explore.length)) {
    const useExplore = explore.length && (!known.length || rand() < exploreRatio);
    out.push((useExplore ? explore.shift() : known.shift()).p);
  }
  return out;
}
