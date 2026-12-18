const API = window.location.origin + '/api';
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

let user = JSON.parse(localStorage.getItem('novahub_user') || 'null');
let token = localStorage.getItem('novahub_token') || null;
let cart = JSON.parse(localStorage.getItem('novahub_cart') || '[]');

// Cache des produits déjà chargés depuis le serveur (évite de refaire un fetch
// pour chaque ajout au panier ou chaque clic sur une carte produit).
let loadedProducts = [];

function cacheProducts(list) {
  list.forEach(p => {
    const idx = loadedProducts.findIndex(x => x.id === p.id);
    if (idx === -1) loadedProducts.push(p);
    else loadedProducts[idx] = p;
  });
}

function findCachedProduct(id) {
  return loadedProducts.find(p => p.id === id);
}

// ─── CHARGEMENT & AFFICHAGE PRODUITS ───
async function fetchProducts(params = {}) {
  const qs = new URLSearchParams();
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.search) qs.set('search', params.search);
  try {
    const res = await fetch(API + '/products?' + qs.toString());
    const data = await res.json();
    if (!data.success) return [];
    cacheProducts(data.data.products);
    return data.data.products;
  } catch (e) {
    return null; // null = erreur reseau, distinct d'une liste vide
  }
}

function renderProductGrid(containerId, list) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (list === null) {
    container.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--soft)"><p style="font-weight:700">Impossible de contacter le serveur</p><p style="margin-top:8px;font-size:13px;">Vérifiez votre connexion et réessayez.</p></div>';
    return;
  }
  if (list.length === 0) {
    container.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--soft)"><p style="font-weight:700">Aucun produit pour le moment</p></div>';
    return;
  }

  container.innerHTML = list.map(p => `
    <div class="pcard" onclick="location.href='product.html?id=${p.id}'">
      <div class="pcard-img">
        ${p.originalPrice ? '<div class="pbadge pb-hot">HOT</div>' : ''}
        <img src="${p.img}" alt="${escapeHtmlApp(p.name)}" loading="lazy">
      </div>
      <div class="pcard-body">
        <div class="pcard-seller">${escapeHtmlApp(p.seller || '')}${p.sellerVerified ? '<svg class="verified-icon" viewBox="0 0 24 24" fill="#06d6a0"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>' : ''}</div>
        <div class="pcard-name">${escapeHtmlApp(p.name)}</div>
        <div class="pcard-price"><strong>${p.price.toLocaleString()} FCFA</strong>${p.originalPrice ? '<del style="color:var(--soft);font-size:11px;margin-left:5px;">'+p.originalPrice.toLocaleString()+' F</del>' : ''}</div>
        <button class="btn-add" onclick="event.stopPropagation(); addToCart(${p.id})">Ajouter au panier</button>
      </div>
    </div>
  `).join('');
}

function escapeHtmlApp(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

async function renderProducts(containerId = 'productsGrid', category = 'all') {
  const list = await fetchProducts({ category });
  renderProductGrid(containerId, list);
}

// ─── PANIER ───
async function addToCart(productId, options = {}) {
  let product = findCachedProduct(productId);
  if (!product) {
    // Le produit n'est pas dans le cache (ex: arrive via Nova ou lien direct) : on le recupere.
    try {
      const res = await fetch(API + '/products/' + productId);
      const data = await res.json();
      if (data.success) { product = data.data.product; cacheProducts([product]); }
    } catch (e) { /* ignore, geree plus bas */ }
  }
  if (!product) { showToast('Produit introuvable'); return; }

  const existing = cart.find(i => i.id === productId);
  if (existing) { existing.qty = (existing.qty || 1) + 1; }
  else {
    cart.push({
      id: product.id,
      name: product.name,
      price: product.price,
      img: product.img,
      color: options.color || (product.colors && product.colors[0]) || '',
      size: options.size || (product.sizes && product.sizes[0]) || '',
      qty: options.qty || 1
    });
  }
  localStorage.setItem('novahub_cart', JSON.stringify(cart));
  updateCartBadge();
  showToast('Ajoute au panier !');
}

function updateCartBadge() {
  const total = cart.reduce((sum, i) => sum + (i.qty || 1), 0);
  document.querySelectorAll('#cartBadge, #cartBadgeDesktop, .bdot').forEach(el => {
    if (total > 0) { el.style.display = 'flex'; el.textContent = total; } else { el.style.display = 'none'; }
  });
}

// ─── MODALES ───
function openModal(id) { const m = document.getElementById(id); if (m) { m.style.display='flex'; m.classList.add('active'); document.body.style.overflow='hidden'; } }
function closeModal(id) { const m = document.getElementById(id); if (m) { m.classList.remove('active'); m.style.display='none'; document.body.style.overflow=''; } }
document.addEventListener('click', function(e) { if (e.target.classList.contains('modal')) closeModal(e.target.id); });
function switchMTab(pane, btn) {
  document.querySelectorAll('.mtab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const paneEl = document.getElementById(pane + 'Pane');
  if (paneEl) paneEl.classList.add('active');
}

// ─── AUTH ───
async function handleLogin() {
  const email = document.getElementById('loginEmail')?.value?.trim();
  const password = document.getElementById('loginPwd')?.value;
  if (!email || !password) { showToast('Remplis tous les champs'); return; }
  try {
    const res = await fetch(API+'/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email,password}) });
    const data = await res.json();
    if (data.success) { user=data.data.user; token=data.data.token; localStorage.setItem('novahub_user',JSON.stringify(user)); localStorage.setItem('novahub_token',token); updateProfileUI(); closeModal('profileModal'); showToast('Connecte ! Bienvenue '+user.firstName); }
    else { showToast('Erreur : '+(data.message||'Identifiants incorrects')); }
  } catch(err) { showToast('Erreur de connexion au serveur'); }
}
async function handleRegister() {
  const firstName = document.getElementById('regFirst')?.value?.trim();
  const email = document.getElementById('regEmail')?.value?.trim();
  const password = document.getElementById('regPwd')?.value;
  if (!firstName||!email||!password) { showToast('Remplis tous les champs'); return; }
  try {
    const res = await fetch(API+'/auth/register', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({firstName,email,password}) });
    const data = await res.json();
    if (data.success) { user=data.data.user; token=data.data.token; localStorage.setItem('novahub_user',JSON.stringify(user)); localStorage.setItem('novahub_token',token); updateProfileUI(); closeModal('profileModal'); showToast('Compte cree ! Bienvenue '+user.firstName); }
    else { showToast('Erreur : '+(data.message||'Inscription echouee')); }
  } catch(err) { showToast('Erreur de connexion au serveur'); }
}
function handleLogout() { user=null; token=null; localStorage.removeItem('novahub_user'); localStorage.removeItem('novahub_token'); updateProfileUI(); closeModal('profileModal'); showToast('Deconnecte'); }
function updateProfileUI() {
  const guest = document.getElementById('guestProfile');
  const logged = document.getElementById('loggedProfile');
  if (!guest||!logged) return;
  if (user) { guest.style.display='none'; logged.style.display='block'; const n=document.getElementById('profileName'); const e=document.getElementById('profileEmail'); const a=document.getElementById('avatarLetter'); if(n) n.textContent='Bonjour, '+user.firstName+' !'; if(e) e.textContent=user.email; if(a) a.textContent=user.firstName.charAt(0).toUpperCase(); }
  else { guest.style.display='block'; logged.style.display='none'; }
}
function showToast(msg) { const t=document.getElementById('toast'); if(!t) return; t.textContent=msg; t.classList.add('active'); setTimeout(()=>t.classList.remove('active'),2500); }

document.addEventListener('DOMContentLoaded', () => {
  renderProducts('productsGrid','all');
  renderProducts('catGrid','all');
  updateCartBadge();
  updateProfileUI();
  initSearch();
});

// ─── RECHERCHE ───
async function renderSearchResults(query, containerId) {
  const list = await fetchProducts({ search: query });
  const container = document.getElementById(containerId);
  if (!container) return;

  if (list === null) {
    container.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--soft)"><p style="font-weight:700">Impossible de contacter le serveur</p></div>';
    return;
  }
  if (list.length === 0) {
    container.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:60px 20px; color:var(--soft);">
      <p style="font-size:18px; font-weight:700;">Aucun résultat pour "${escapeHtmlApp(query)}"</p>
      <p style="margin-top:8px;">Essayez un autre mot-clé</p>
    </div>`;
    return;
  }
  renderProductGrid(containerId, list);
}

function initSearch() {
  document.querySelectorAll('.search-wrap input').forEach(input => {
    let debounceTimer;
    input.addEventListener('input', function() {
      const query = this.value.trim();
      const grid = document.getElementById('productsGrid') || document.getElementById('catGrid');
      if (!grid) return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (query === '') {
          renderProducts(grid.id, 'all');
        } else {
          renderSearchResults(query, grid.id);
        }
      }, 300);
    });
    input.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') { this.value = ''; const grid = document.getElementById('productsGrid') || document.getElementById('catGrid'); if (grid) renderProducts(grid.id, 'all'); }
    });
  });
}