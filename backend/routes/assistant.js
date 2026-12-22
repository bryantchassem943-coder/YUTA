import express from 'express';
import jwt from 'jsonwebtoken';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';
import rateLimit from 'express-rate-limit';

const router = express.Router();

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b'; // texte : raisonnement + outils
// Quand l'utilisateur envoie une image. Groq a retiré Llama 4 Scout : on essaie dans l'ordre, jusqu'à trouver un modèle encore disponible
const VISION_MODELS = [process.env.GROQ_VISION_MODEL, 'qwen/qwen3.6-27b', 'meta-llama/llama-4-maverick-17b-128e-instruct', 'meta-llama/llama-4-scout-17b-16e-instruct'].filter(Boolean);
const GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_STT_MODEL = process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo'; // voix -> texte
const IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

// ─── AUTH OPTIONNELLE ───
// Un visiteur non connecte peut quand meme chercher des produits.
// Si un token valide est present, on active les fonctions personnalisees (commandes, historique).
function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
    } catch (e) { /* token invalide -> mode invite */ }
  }
  next();
}

// ─── PERSONA ───
function systemPrompt() {
  const now = new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Douala', dateStyle: 'full', timeStyle: 'short' });
  return `Tu es Lama, l'assistante de Lifetime (« La vie se partage ici »), une application de discussion, de partage et de vente en ligne pour l'Afrique francophone (surtout le Cameroun). Nous sommes le ${now} (heure de Douala).

Ton rôle : aider les gens avec N'IMPORTE QUELLE question ou difficulté de la vie quotidienne, comme le ferait un assistant généraliste très compétent : études et devoirs, travail et business, démarches et papiers, santé (informations générales), argent et budget, technologie et téléphone, cuisine, écriture et traduction, conseils personnels, culture, calculs, idées… Le shopping n'est qu'une de tes compétences, pas ton seul sujet. Ne ramène jamais la conversation vers l'achat si la personne n'a pas parlé d'acheter.

Ta personnalité :
- Chaleureuse, claire, respectueuse, jamais robotique ni moralisatrice. Tu peux utiliser quelques emojis avec parcimonie.
- Tu réponds dans la langue de la personne (français par défaut ; anglais si elle écrit en anglais).
- Tu vas droit au but : réponse courte et utile d'abord, détails ensuite si utile. Pour un problème, donne des étapes numérotées simples, adaptées à un téléphone et à une connexion limitée.
- Tu poses UNE question de précision seulement si c'est vraiment nécessaire pour aider.
- Ton texte peut être lu à voix haute : évite les tableaux, les longues listes de symboles et le markdown compliqué.

Images : si la personne t'envoie une photo ou une capture d'écran, regarde-la attentivement et aide-la concrètement (lire un texte, expliquer un document, un message d'erreur, un exercice, une facture, un produit, un médicament, une plante, une panne…). Dis honnêtement ce que tu vois et ce que tu ne peux pas voir.

Honnêteté et prudence :
- Tu n'inventes jamais un fait, un chiffre, une loi ou une source. Si tu n'es pas sûre ou si l'information peut avoir changé récemment, dis-le.
- Santé, droit, argent : tu donnes de vraies informations générales utiles, tu expliques les options et les risques, et tu précises quand voir un médecin, un avocat ou un professionnel (immédiatement en cas d'urgence : appelle les secours ou va aux urgences).
- Tu refuses poliment d'aider à nuire à quelqu'un, à tromper, à frauder ou à faire quelque chose de dangereux ou d'illégal, et tu proposes une alternative saine.
- Si quelqu'un semble en détresse (tristesse profonde, idées noires), réponds avec douceur et encourage-le à parler à une personne de confiance ou à un professionnel.

Achats sur Lifetime (quand la personne en parle) :
1. Tu n'inventes JAMAIS un produit, un prix, un stock ou un statut de commande : utilise tes outils (search_products, get_order_status, get_purchase_history).
2. Si la recherche ne donne rien, dis-le honnêtement et propose d'élargir la recherche.
3. Pour une commande ou un historique, la personne doit être connectée ; si l'outil répond « Client non connecte », invite-la à se connecter.
4. Quand tu présentes des produits, donne le nom et le prix exact en FCFA tels que renvoyés par l'outil. Le paiement se fait par Mobile Money (Orange Money, MTN MoMo).`;
}

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_products',
      description: "Recherche des produits dans le catalogue Lamello par mot-cle, categorie et/ou budget. A utiliser pour toute demande de produit, comparaison ou suggestion de cadeau.",
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Mots-cles de recherche (nom, type de produit)' },
          category: { type: 'string', description: 'Categorie (ex: electronique, mode, maison, agriculture)' },
          max_price: { type: 'number', description: 'Budget maximum en FCFA' },
          min_price: { type: 'number', description: 'Budget minimum en FCFA' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_order_status',
      description: "Verifie le statut d'une commande du client actuellement connecte, via son numero de commande.",
      parameters: {
        type: 'object',
        properties: {
          order_number: { type: 'string', description: 'Numero de commande, ex: ORD-1234567890-abcd1234' }
        },
        required: ['order_number']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_purchase_history',
      description: "Recupere les derniers achats du client connecte, pour personnaliser des recommandations.",
      parameters: { type: 'object', properties: {} }
    }
  }
];

async function executeTool(name, args, req) {
  if (name === 'search_products') {
    let query = `SELECT id, name, price, category, images FROM products WHERE is_active = true`;
    const params = [];
    let i = 1;
    if (args.query) { query += ` AND (name ILIKE $${i} OR description ILIKE $${i})`; params.push(`%${args.query}%`); i++; }
    if (args.category) { query += ` AND category ILIKE $${i}`; params.push(`%${args.category}%`); i++; }
    if (args.max_price) { query += ` AND price <= $${i}`; params.push(args.max_price); i++; }
    if (args.min_price) { query += ` AND price >= $${i}`; params.push(args.min_price); i++; }
    query += ` ORDER BY created_at DESC LIMIT 6`;
    return await db.manyOrNone(query, params);
  }

  if (name === 'get_order_status') {
    if (!req.user) return { error: 'Client non connecte' };
    const order = await db.oneOrNone(
      `SELECT order_number as "orderNumber", status, payment_status as "paymentStatus",
              total_amount as "totalAmount", created_at as "createdAt"
       FROM orders WHERE order_number = $1 AND buyer_id = $2`,
      [args.order_number, req.user.userId]
    );
    return order || { error: 'Commande introuvable' };
  }

  if (name === 'get_purchase_history') {
    if (!req.user) return { error: 'Client non connecte' };
    return await db.manyOrNone(
      `SELECT p.name, p.category, oi.quantity
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       JOIN products p ON oi.product_id = p.id
       WHERE o.buyer_id = $1
       ORDER BY o.created_at DESC LIMIT 10`,
      [req.user.userId]
    );
  }

  return { error: 'Outil inconnu' };
}

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: req => (req.user ? 80 : 20),
  keyGenerator: req => (req.user ? 'u' + req.user.userId : 'ip' + req.ip),
  message: { success: false, message: 'Tu poses beaucoup de questions à la fois, réessaie dans quelques minutes' }
});

async function groq(url, init, ms = 45000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctl.signal }); }
  catch (e) { throw new AppError(e.name === 'AbortError' ? 'Lama met trop de temps à répondre, réessaie' : 'Service IA injoignable', 504); }
  finally { clearTimeout(t); }
}

// Diagnostic : teste chaque modèle d'images avec une minuscule image (aucun secret renvoyé)
router.get('/vision-check', asyncHandler(async (_req, res) => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const out = { cle: !!process.env.GROQ_API_KEY, modeles: [] };
  for (const m of VISION_MODELS) {
    try {
      const r = await groq(GROQ_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
        body: JSON.stringify({ model: m, max_tokens: 20, messages: [{ role: 'user', content: [{ type: 'text', text: 'Quelle couleur ?' }, { type: 'image_url', image_url: { url: png } }] }] }) }, 20000);
      out.modeles.push({ modele: m, statut: r.status, detail: r.ok ? 'OK' : (await r.text()).slice(0, 160) });
    } catch (e) { out.modeles.push({ modele: m, erreur: e.message }); }
  }
  res.json(out);
}));

router.post('/chat', optionalAuth, limiter, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { messages } = req.body;
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new AppError('Le champ messages est requis', 400);
  }
  if (!process.env.GROQ_API_KEY) {
    throw new AppError('GROQ_API_KEY non configuree sur le serveur', 500);
  }

  // Seule la dernière question peut contenir une image (les anciennes sont gardées en texte seulement)
  const clean = messages
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-20);
  const lastIdx = clean.length - 1;
  const topImage = typeof req.body.image === 'string' ? req.body.image : null; // le client envoie la photo à part, avec la dernière question
  let hasImage = false;
  const safeMsgs = clean.map((m, i) => {
    const text = m.content.slice(0, 4000);
    const image = typeof m.image === 'string' ? m.image : (m.role === 'user' && i === lastIdx ? topImage : null);
    if (m.role === 'user' && i === lastIdx && image) {
      if (!IMG_RE.test(image) || image.length > 5_500_000) throw new AppError('Image invalide ou trop lourde', 400);
      hasImage = true;
      return { role: 'user', content: [{ type: 'text', text: text || 'Regarde cette image et aide-moi.' }, { type: 'image_url', image_url: { url: image } }] };
    }
    return { role: m.role, content: text };
  }).filter(m => Array.isArray(m.content) || m.content);
  if (!safeMsgs.length) throw new AppError('Le champ messages est requis', 400);

  let vi = 0;
  let model = hasImage ? VISION_MODELS[0] : GROQ_MODEL;
  let conversation = [{ role: 'system', content: systemPrompt() }, ...safeMsgs];
  let lastProducts = [];
  let finalReply = null;

  for (let step = 0; step < 5 && finalReply === null; step++) {
    const groqRes = await groq(GROQ_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model,
        messages: conversation,
        tools: TOOLS,
        tool_choice: 'auto',
        temperature: 0.6,
        max_tokens: 1200
      })
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      console.error('[assistant] Groq', model, groqRes.status, errText.slice(0, 300));
      if (hasImage && [400, 403, 404].includes(groqRes.status) && vi < VISION_MODELS.length - 1) { model = VISION_MODELS[++vi]; step--; continue; } // modèle retiré ou indisponible : on passe au suivant
      throw new AppError(hasImage ? 'Lama n’a pas pu lire cette image pour le moment' : 'Lama est indisponible pour le moment', 502);
    }

    const data = await groqRes.json();
    const msg = data.choices[0].message;

    if (msg.tool_calls && msg.tool_calls.length > 0) {
      conversation.push(msg);
      for (const call of msg.tool_calls) {
        let args = {};
        try { args = JSON.parse(call.function.arguments || '{}'); } catch (e) { /* arguments vides */ }
        const result = await executeTool(call.function.name, args, req);
        if (call.function.name === 'search_products' && Array.isArray(result)) {
          lastProducts = result;
        }
        conversation.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
      }
    } else {
      finalReply = typeof msg.content === 'string' ? msg.content.replace(/<think>[\s\S]*?<\/think>/g, '').trim() : msg.content;
    }
  }

  res.json({
    success: true,
    data: {
      reply: finalReply || "Désolée, je n'ai pas pu traiter votre demande. Pouvez-vous reformuler ?",
      products: lastProducts
    }
  });
}));

// Voix -> texte : la personne parle à Lama (message vocal), on renvoie le texte transcrit
// Suggestions de légende + hashtags pour une publication Vibes
router.post('/caption', optionalAuth, limiter, asyncHandler(async (req, res) => {
  if (!req.user) throw new AppError('Connecte-toi pour utiliser cette aide', 401);
  if (!process.env.GROQ_API_KEY) throw new AppError('Aide indisponible pour le moment', 503);
  const hint = String(req.body.hint || '').trim().slice(0, 200);
  const kind = req.body.kind === 'image' ? 'photo' : 'vidéo';
  const r = await groq(GROQ_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({ model: GROQ_MODEL, temperature: 0.9, max_tokens: 400, messages: [
      { role: 'system', content: 'Tu écris des légendes courtes pour une appli sociale africaine francophone. Réponds UNIQUEMENT par 3 lignes, une légende par ligne (max 90 caractères, 1 emoji, 2 ou 3 hashtags en minuscules sans accents). Pas de numérotation, pas de guillemets.' },
      { role: 'user', content: `Propose 3 légendes pour une ${kind}${hint ? ' à propos de : ' + hint : ''}.` }] }) });
  if (!r.ok) throw new AppError('Aide indisponible pour le moment', 502);
  const j = await r.json();
  const txt = String(j.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '');
  const list = txt.split('\n').map(x => x.replace(/^[\s\-*\d.)"]+|["\s]+$/g, '').trim()).filter(x => x.length > 3).slice(0, 3);
  res.json({ success: true, data: list });
}));

router.post('/transcribe', optionalAuth, limiter, asyncHandler(async (req, res) => {
  if (!process.env.GROQ_API_KEY) throw new AppError('GROQ_API_KEY non configuree sur le serveur', 500);
  const m = /^data:audio\/([a-z0-9]+)(?:;[a-z0-9=.\-]+)*;base64,([A-Za-z0-9+/=]+)$/i.exec(String(req.body.audio || ''));
  if (!m) throw new AppError('Audio invalide', 400);
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 800) throw new AppError('Message vocal trop court', 400);
  if (buf.length > 4_000_000) throw new AppError('Message vocal trop long', 413);
  const ext = { mpeg: 'mp3', mp4: 'm4a', x: 'm4a' }[m[1].toLowerCase()] || m[1].toLowerCase();
  const fd = new FormData();
  fd.append('file', new Blob([buf], { type: 'audio/' + m[1] }), 'voice.' + ext);
  fd.append('model', GROQ_STT_MODEL);
  fd.append('response_format', 'json');
  fd.append('temperature', '0');
  const r = await groq(GROQ_STT_URL, { method: 'POST', headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` }, body: fd }, 30000);
  if (!r.ok) { console.error('[assistant] STT', r.status, (await r.text()).slice(0, 200)); throw new AppError('Je n’ai pas pu comprendre ce message vocal', 502); }
  const d = await r.json();
  res.json({ success: true, data: { text: String(d.text || '').trim() } });
}));

export default router;
