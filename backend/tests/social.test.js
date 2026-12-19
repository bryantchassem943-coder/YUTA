import test from 'node:test';
import assert from 'node:assert/strict';
import { validSticker, validEmoji, checkReservedContent, isEditable } from '../utils/chatContent.js';
import { tagsOf, buildProfile, scorePost, pickFeed, isExplore } from '../services/feedRank.js';

test('sticker : intégré ou image Cloudinary de l\'application uniquement', () => {
  assert.equal(validSticker('::sticker::lamello:merci', 'demo'), true);
  assert.equal(validSticker('::sticker::lamello:<script>', 'demo'), false);
  assert.equal(validSticker('::sticker::https://res.cloudinary.com/demo/image/upload/v1/lamello_stickers/a.png', 'demo'), true);
  assert.equal(validSticker('::sticker::https://res.cloudinary.com/autre/image/upload/v1/a.png', 'demo'), false);
  assert.equal(validSticker('::sticker::https://evil.example/a.png', 'demo'), false);
  assert.equal(validSticker('::sticker::https://res.cloudinary.com/demo/image/upload/a.png" onerror="x', 'demo'), false);
  assert.equal(validSticker('::sticker::https://res.cloudinary.com/demo/image/upload/a.png', ''), false);
});

test('réaction : seulement des emoji', () => {
  for (const e of ['👍', '❤️', '😂', '👨‍👩‍👧', '🇨🇲', '👍🏽']) assert.equal(validEmoji(e), true, e);
  for (const e of ['', 'a', 'ok', '<b>', '👍a', '1', null, undefined, 42]) assert.equal(validEmoji(e), false, String(e));
});

test('messages : un appel ne peut pas être imité et un faux sticker est refusé', () => {
  assert.ok(checkReservedContent('::call::video:ended:12'));
  assert.ok(checkReservedContent('::sticker::https://evil.example/x.png'));
  assert.equal(checkReservedContent('bonjour'), null);
  assert.equal(checkReservedContent('::sticker::lamello:ok'), null);
});

test('modifiable : texte uniquement', () => {
  assert.equal(isEditable('salut'), true);
  for (const c of ['data:image/png;base64,AA', '::sticker::lamello:ok', 'https://res.cloudinary.com/x/video/upload/a.mp4']) assert.equal(isEditable(c), false);
});

test('hashtags : extraits en minuscules, sans doublon', () => {
  assert.deepEqual(tagsOf('Super #Foot et #foot, #Mode_2026 # x'), ['#foot', '#mode_2026']);
  assert.deepEqual(tagsOf(null), []);
});

const mk = (o = {}) => ({ id: 1, userId: 10, caption: '', createdAt: new Date().toISOString(), likes: 0, comments: 0, shares: 0, favs: 0, views: 0, following: false, seen: false, skipped: false, mine: false, ...o });

test('classement : les centres d\'intérêt, les abonnements et la récence comptent, le déjà vu descend', () => {
  const prof = buildProfile([{ userId: 7, caption: 'match #foot', weight: 3 }]);
  const now = Date.now(), old = new Date(now - 20 * 864e5).toISOString();
  assert.ok(scorePost(mk({ caption: '#foot' }), prof, now) > scorePost(mk({ caption: '#cuisine' }), prof, now));
  assert.ok(scorePost(mk({ userId: 7 }), prof, now) > scorePost(mk({ userId: 8 }), prof, now));
  assert.ok(scorePost(mk({ following: true }), prof, now) > scorePost(mk(), prof, now));
  assert.ok(scorePost(mk(), prof, now) > scorePost(mk({ createdAt: old }), prof, now));
  assert.ok(scorePost(mk({ seen: true }), prof, now) < scorePost(mk(), prof, now));
  assert.ok(scorePost(mk({ seen: true, skipped: true }), prof, now) < scorePost(mk({ seen: true }), prof, now));
});

test('fil : environ 25 % de nouveaux créateurs, sans doublon, limite respectée', () => {
  const prof = buildProfile([{ userId: 1, caption: '', weight: 5 }]);
  const cands = [];
  for (let i = 0; i < 40; i++) cands.push(mk({ id: i + 1, userId: 1, likes: 5, views: 500 }));       // créateur aimé (connu)
  for (let i = 0; i < 40; i++) cands.push(mk({ id: 100 + i, userId: 50 + i, views: 3 }));            // nouveaux créateurs
  assert.ok(cands.filter(p => isExplore(p, prof)).length === 40);
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let explore = 0, total = 0;
  for (let r = 0; r < 50; r++) {
    const out = pickFeed(cands, prof, { limit: 10, rand });
    assert.equal(out.length, 10);
    assert.equal(new Set(out.map(p => p.id)).size, 10);
    out.forEach(p => { total++; if (isExplore(p, prof)) explore++; });
  }
  const ratio = explore / total;
  assert.ok(ratio > 0.15 && ratio < 0.35, 'part de nouveaux créateurs : ' + ratio);
});

test('fil : s\'il n\'y a que des nouveaux créateurs, on les montre quand même', () => {
  const prof = buildProfile([]);
  const out = pickFeed([mk({ id: 1, userId: 2 }), mk({ id: 2, userId: 3 })], prof, { limit: 10 });
  assert.equal(out.length, 2);
});
