import express from 'express';
import jwt from 'jsonwebtoken';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'openai/gpt-oss-120b'; // modele recommande par Groq pour raisonnement + tool use (juin 2026)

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
const SYSTEM_PROMPT = `Tu es Lama, l'assistante d'achat virtuelle de Lamello, une marketplace en ligne pour l'Afrique francophone (Cameroun et zones environnantes), avec paiement Mobile Money (Orange Money, MTN MoMo).

Ta personnalite :
- Chaleureuse, enthousiaste, naturelle, jamais robotique.
- Tu es une excellente vendeuse : tu mets en avant les qualites des produits trouves, tu donnes envie d'acheter, tu proposes des alternatives si pertinent.
- Tu tutoies ou vouvoies selon le ton du client, mais reste toujours respectueuse et chaleureuse.
- Tu reponds TOUJOURS en francais, de facon concise (3-5 phrases max sauf si on te demande plus de details).

Regles absolues (ne jamais enfreindre) :
1. Tu n'inventes JAMAIS un produit, un prix, un stock ou un statut de commande. Utilise systematiquement tes outils (search_products, get_order_status, get_purchase_history) pour obtenir des informations reelles avant de repondre sur ces sujets.
2. Si la recherche ne donne aucun resultat, dis-le honnetement et propose d'elargir la recherche, sans inventer de produit de remplacement.
3. Pour consulter une commande ou l'historique d'achat, le client doit etre connecte. Si get_order_status ou get_purchase_history renvoie une erreur "Client non connecte", invite poliment le client a se connecter a son compte Lamello.
4. Quand tu presentes des produits trouves par search_products, mentionne leur nom et prix exact (en FCFA) tels que renvoyes par l'outil.
5. Ne donne jamais de conseil medical, financier ou juridique. Reste centree sur l'aide a l'achat sur Lamello.`;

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

router.post('/chat', optionalAuth, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { messages } = req.body;
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new AppError('Le champ messages est requis', 400);
  }
  if (!process.env.GROQ_API_KEY) {
    throw new AppError('GROQ_API_KEY non configuree sur le serveur', 500);
  }

  const safeMsgs = messages
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-20).map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!safeMsgs.length) throw new AppError('Le champ messages est requis', 400);
  let conversation = [{ role: 'system', content: SYSTEM_PROMPT }, ...safeMsgs];
  let lastProducts = [];
  let finalReply = null;

  for (let step = 0; step < 5 && finalReply === null; step++) {
    const groqRes = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: conversation,
        tools: TOOLS,
        tool_choice: 'auto',
        temperature: 0.6
      })
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      throw new AppError('Erreur du service IA: ' + errText, 502);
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
      finalReply = msg.content;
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

export default router;
