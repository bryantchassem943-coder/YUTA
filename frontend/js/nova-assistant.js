(function() {
  console.log('Nova script charge - VERSION AVEC DRAG (v2)');
  const API = window.location.origin + '/api';
  let history = [];
  let isOpen = false;
  let isSending = false;

  const css = `
    #nova-fab{position:fixed;bottom:22px;right:22px;width:58px;height:58px;border-radius:50%;
      background:linear-gradient(135deg,#8b3dff,#5a2be0);border:none;cursor:pointer;z-index:9998;
      box-shadow:0 8px 24px rgba(139,61,255,0.45);display:flex;align-items:center;justify-content:center;
      transition:transform 0.2s;}
    #nova-fab:hover{transform:scale(1.08);}
    #nova-fab svg{width:26px;height:26px;color:#fff;}
    #nova-panel{position:fixed;bottom:92px;right:22px;width:360px;max-width:92vw;height:520px;max-height:75vh;
      background:#12121c;border:1px solid #26233a;border-radius:18px;box-shadow:0 16px 48px rgba(0,0,0,0.22);z-index:9999;
      display:none;flex-direction:column;overflow:hidden;font-family:'Inter',system-ui,sans-serif;}
    #nova-panel.open{display:flex;}
    #nova-head{background:linear-gradient(135deg,#8b3dff,#5a2be0);padding:16px 18px;color:#fff;
      display:flex;align-items:center;gap:10px;flex-shrink:0;}
    #nova-head .nova-avatar{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,0.25);
      display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;flex-shrink:0;}
    #nova-head .nova-title{font-weight:800;font-size:14px;}
    #nova-head .nova-sub{font-size:11px;opacity:0.85;}
    #nova-close{margin-left:auto;background:none;border:none;color:#fff;cursor:pointer;padding:4px;opacity:0.85;}
    #nova-msgs{flex:1;overflow-y:auto;padding:16px;background:#08080f;display:flex;flex-direction:column;gap:10px;}
    .nova-bubble{max-width:82%;padding:10px 14px;border-radius:14px;font-size:13.5px;line-height:1.5;word-break:break-word;}
    .nova-bubble.bot{background:#1b1b2a;color:#f4f1ff;align-self:flex-start;box-shadow:0 1px 4px rgba(0,0,0,0.06);border-bottom-left-radius:4px;}
    .nova-bubble.user{background:linear-gradient(135deg,#8b3dff,#5a2be0);color:#fff;align-self:flex-end;border-bottom-right-radius:4px;}
    .nova-typing{align-self:flex-start;background:#1b1b2a;padding:10px 14px;border-radius:14px;border-bottom-left-radius:4px;
      box-shadow:0 1px 4px rgba(0,0,0,0.06);display:flex;gap:4px;}
    .nova-typing span{width:6px;height:6px;border-radius:50%;background:#999;animation:nova-bounce 1.2s infinite ease-in-out;}
    .nova-typing span:nth-child(2){animation-delay:0.15s;} .nova-typing span:nth-child(3){animation-delay:0.3s;}
    @keyframes nova-bounce{0%,80%,100%{transform:translateY(0);opacity:0.5;}40%{transform:translateY(-4px);opacity:1;}}
    .nova-products{display:flex;gap:10px;overflow-x:auto;padding:2px 0 6px;align-self:flex-start;max-width:100%;}
    .nova-pcard{flex-shrink:0;width:130px;background:#1b1b2a;border-radius:12px;box-shadow:0 1px 6px rgba(0,0,0,0.08);
      cursor:pointer;overflow:hidden;border:1px solid #26233a;}
    .nova-pcard img{width:100%;height:90px;object-fit:cover;display:block;background:#26233a;}
    .nova-pcard .nova-pname{font-size:11px;font-weight:700;padding:6px 8px 2px;color:#f4f1ff;
      display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
    .nova-pcard .nova-pprice{font-size:12px;font-weight:800;padding:0 8px 8px;color:#8b3dff;}
    #nova-inputbar{display:flex;gap:8px;padding:12px;border-top:1px solid #26233a;background:#12121c;flex-shrink:0;}
    #nova-input{flex:1;border:1.5px solid #26233a;background:#08080f;color:#f4f1ff;border-radius:22px;padding:10px 16px;font-size:13px;
      font-family:inherit;outline:none;}
    #nova-input:focus{border-color:#8b3dff;}
    #nova-send{width:38px;height:38px;border-radius:50%;border:none;background:linear-gradient(135deg,#8b3dff,#5a2be0);
      color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
    /* Sur mobile, la bottom-nav de NovaHub occupe le bas de l'ecran (~64px).
       On remonte le bouton Nova au-dessus pour ne plus cacher "Compte". */
    @media (max-width:480px){
      #nova-fab{right:14px;bottom:78px;width:52px;height:52px;}
      #nova-panel{right:8px;bottom:140px;width:94vw;max-height:65vh;}
    }
  `;

  function injectStyles() {
    const s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  }

  function buildUI() {
    const fab = document.createElement('button');
    fab.id = 'nova-fab';
    fab.title = 'Parler à Nova';
    fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';

    const panel = document.createElement('div');
    panel.id = 'nova-panel';
    panel.innerHTML = `
      <div id="nova-head">
        <div class="nova-avatar">N</div>
        <div>
          <div class="nova-title">Nova</div>
          <div class="nova-sub">Assistante d'achat NovaHub</div>
        </div>
        <button id="nova-close" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
      </div>
      <div id="nova-msgs"></div>
      <div id="nova-inputbar">
        <input id="nova-input" type="text" placeholder="Posez votre question..." autocomplete="off">
        <button id="nova-send"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></button>
      </div>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    fab.addEventListener('click', handleFabClick);
    document.getElementById('nova-close').addEventListener('click', togglePanel);
    document.getElementById('nova-send').addEventListener('click', sendMessage);
    document.getElementById('nova-input').addEventListener('keydown', e => { if (e.key === 'Enter') sendMessage(); });

    enableDrag(fab);
  }

  // ─── BOUTON DEPLAÇABLE ───
  function enableDrag(fab) {
    let dragging = false;
    let moved = false;
    let startX = 0, startY = 0;
    let startLeft = 0, startTop = 0;

    // Restaure une position sauvegardee, sinon garde la position CSS par defaut
    const saved = JSON.parse(localStorage.getItem('nova_fab_pos') || 'null');
    if (saved) {
      fab.style.left = saved.left + 'px';
      fab.style.top = saved.top + 'px';
      fab.style.right = 'auto';
      fab.style.bottom = 'auto';
    }

    function getXY(e) {
      if (e.touches && e.touches.length > 0) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      return { x: e.clientX, y: e.clientY };
    }

    function onStart(e) {
      dragging = true;
      moved = false;
      const p = getXY(e);
      startX = p.x; startY = p.y;
      const rect = fab.getBoundingClientRect();
      startLeft = rect.left; startTop = rect.top;
      document.addEventListener('mousemove', onMove);
      document.addEventListener('touchmove', onMove, { passive: false });
      document.addEventListener('mouseup', onEnd);
      document.addEventListener('touchend', onEnd);
    }

    function onMove(e) {
      if (!dragging) return;
      const p = getXY(e);
      const dx = p.x - startX;
      const dy = p.y - startY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      e.preventDefault();

      let newLeft = startLeft + dx;
      let newTop = startTop + dy;

      // On garde le bouton dans l'ecran visible
      const maxLeft = window.innerWidth - fab.offsetWidth - 4;
      const maxTop = window.innerHeight - fab.offsetHeight - 4;
      newLeft = Math.max(4, Math.min(newLeft, maxLeft));
      newTop = Math.max(4, Math.min(newTop, maxTop));

      fab.style.left = newLeft + 'px';
      fab.style.top = newTop + 'px';
      fab.style.right = 'auto';
      fab.style.bottom = 'auto';
    }

    function onEnd() {
      dragging = false;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('mouseup', onEnd);
      document.removeEventListener('touchend', onEnd);

      if (moved) {
        const rect = fab.getBoundingClientRect();
        localStorage.setItem('nova_fab_pos', JSON.stringify({ left: rect.left, top: rect.top }));
        // On repositionne aussi le panel juste au-dessus/a cote du bouton dans sa nouvelle position
        positionPanelNearFab();
      }
    }

    fab.addEventListener('mousedown', onStart);
    fab.addEventListener('touchstart', onStart, { passive: true });

    // Empeche le clic d'ouvrir le panneau si on vient de faire un drag
    fab.wasDragged = () => moved;
  }

  function positionPanelNearFab() {
    const fab = document.getElementById('nova-fab');
    const panel = document.getElementById('nova-panel');
    if (!fab || !panel) return;
    const rect = fab.getBoundingClientRect();
    const panelWidth = panel.offsetWidth || 360;
    const panelHeight = panel.offsetHeight || 520;

    let left = rect.left;
    let top = rect.top - panelHeight - 12;

    // Si le panneau deborderait en haut, on l'affiche plutot en dessous du bouton
    if (top < 8) top = rect.bottom + 12;
    // On garde le panneau dans l'ecran horizontalement
    left = Math.max(8, Math.min(left, window.innerWidth - panelWidth - 8));

    panel.style.left = left + 'px';
    panel.style.top = Math.max(8, top) + 'px';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  }

  function handleFabClick() {
    const fab = document.getElementById('nova-fab');
    if (fab.wasDragged && fab.wasDragged()) return; // on vient de deplacer, pas de clic
    positionPanelNearFab();
    togglePanel();
  }

  function togglePanel() {
    isOpen = !isOpen;
    const panel = document.getElementById('nova-panel');
    panel.classList.toggle('open', isOpen);
    if (isOpen && history.length === 0) {
      addBotMessage("Bonjour ! Je suis Nova 👋 Dites-moi ce que vous cherchez, ou demandez-moi le statut d'une commande.");
    }
  }

  function scrollToBottom() {
    const m = document.getElementById('nova-msgs');
    m.scrollTop = m.scrollHeight;
  }

  function addUserMessage(text) {
    const m = document.getElementById('nova-msgs');
    const div = document.createElement('div');
    div.className = 'nova-bubble user';
    div.textContent = text;
    m.appendChild(div);
    scrollToBottom();
  }

  function addBotMessage(text, products) {
    const m = document.getElementById('nova-msgs');
    const div = document.createElement('div');
    div.className = 'nova-bubble bot';
    div.textContent = text;
    m.appendChild(div);

    if (products && products.length > 0) {
      const row = document.createElement('div');
      row.className = 'nova-products';
      row.innerHTML = products.map(p => `
        <div class="nova-pcard" onclick="location.href='product.html?id=${p.id}'">
          <img src="${(p.images && p.images[0]) || ''}" alt="${escapeHtml(p.name)}">
          <div class="nova-pname">${escapeHtml(p.name)}</div>
          <div class="nova-pprice">${Number(p.price).toLocaleString()} FCFA</div>
        </div>
      `).join('');
      m.appendChild(row);
    }
    scrollToBottom();
  }

  function showTyping() {
    const m = document.getElementById('nova-msgs');
    const div = document.createElement('div');
    div.className = 'nova-typing';
    div.id = 'nova-typing-indicator';
    div.innerHTML = '<span></span><span></span><span></span>';
    m.appendChild(div);
    scrollToBottom();
  }

  function hideTyping() {
    const t = document.getElementById('nova-typing-indicator');
    if (t) t.remove();
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  async function sendMessage() {
    if (isSending) return;
    const input = document.getElementById('nova-input');
    const text = input.value.trim();
    if (!text) return;

    addUserMessage(text);
    history.push({ role: 'user', content: text });
    input.value = '';
    isSending = true;
    showTyping();

    try {
      const token = localStorage.getItem('novahub_token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = 'Bearer ' + token;

      const res = await fetch(API + '/assistant/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({ messages: history })
      });
      const data = await res.json();
      hideTyping();

      if (data.success) {
        history.push({ role: 'assistant', content: data.data.reply });
        addBotMessage(data.data.reply, data.data.products);
      } else {
        addBotMessage(data.message || "Une erreur est survenue, réessayez.");
      }
    } catch (e) {
      hideTyping();
      addBotMessage("Erreur de connexion au serveur. Réessayez dans un instant.");
    } finally {
      isSending = false;
    }
  }

  function init() {
    injectStyles();
    buildUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();