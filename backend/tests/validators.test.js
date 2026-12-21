import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOrderItems, escapeHtml, normalizePhone } from '../utils/validators.js';

test('refuse quantités négatives, nulles, décimales ou trop grandes', () => {
  for (const q of [-1, 0, 1.5, 101, 'abc', null]) {
    assert.ok(parseOrderItems([{ productId: 1, quantity: q }]).error, `qty ${q}`);
  }
});
test('refuse panier vide ou produit invalide', () => {
  assert.ok(parseOrderItems([]).error);
  assert.ok(parseOrderItems([{ productId: 'x', quantity: 1 }]).error);
});
test('fusionne les doublons', () => {
  const r = parseOrderItems([{ productId: 2, quantity: 1 }, { productId: 2, quantity: 3 }]);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].quantity, 4);
});
test('échappe le HTML', () => {
  assert.equal(escapeHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
});
test('normalise les numéros de téléphone', () => {
  assert.equal(normalizePhone('+237 690 00 00 00'), '+237690000000');
  assert.equal(normalizePhone('00237690000000'), '+237690000000');
  assert.equal(normalizePhone('690000000'), '+237690000000');
  assert.equal(normalizePhone('12345'), null);
  assert.equal(normalizePhone('abc'), null);
});
