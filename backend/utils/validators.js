export const ORDER_STATUSES = ['confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

// Valide et fusionne les lignes d'une commande (quantités entières 1..100, produits uniques).
export function parseOrderItems(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) return { error: 'Panier invalide' };
  const merged = new Map();
  for (const it of items) {
    const productId = Number(it?.productId);
    const quantity = Number(it?.quantity);
    if (!Number.isInteger(productId) || productId < 1) return { error: 'Produit invalide' };
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) return { error: 'Quantité invalide (1 à 100)' };
    const prev = merged.get(productId);
    const total = (prev?.quantity || 0) + quantity;
    if (total > 100) return { error: 'Quantité invalide (1 à 100)' };
    const variants = it.variants && typeof it.variants === 'object' ? it.variants : (prev?.variants || {});
    merged.set(productId, { productId, quantity: total, variants });
  }
  return { items: [...merged.values()] };
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Numéro au format international (+237690000000) ou null s'il est invalide.
export function normalizePhone(v) {
  if (!v) return null;
  let s = String(v).trim().replace(/[\s().-]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  // Numéros camerounais saisis sans le « + » : 690000000 ou 237690000000
  if (!s.startsWith('+')) {
    if (/^237[26]\d{8}$/.test(s)) s = '+' + s;
    else if (/^[26]\d{8}$/.test(s)) s = '+237' + s;
  }
  return /^\+\d{8,15}$/.test(s) ? s : null;
}
