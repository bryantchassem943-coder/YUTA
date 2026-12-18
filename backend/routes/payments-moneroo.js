// backend/routes/payments-moneroo.js
// Intégration paiement Moneroo (MTN MoMo Cameroun / Orange Money Cameroun)

import express from 'express';
import axios from 'axios';
import crypto from 'crypto';
import db from '../config/database.js';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { sendOrderConfirmationEmail } from '../services/emailService.js';

const router = express.Router();

const MONEROO_SECRET_KEY = process.env.MONEROO_SECRET_KEY;
const MONEROO_WEBHOOK_SECRET = process.env.MONEROO_WEBHOOK_SECRET;
const MONEROO_API_URL = 'https://api.moneroo.io/v1';

// ─────────────────────────────────────────────
// 1. INITIALISER UN PAIEMENT
// Le frontend appelle cette route après avoir créé la commande (POST /api/orders).
// Le montant est relu depuis la base (jamais depuis le frontend) pour éviter
// qu'un client modifie le prix côté navigateur.
// ─────────────────────────────────────────────
router.post('/initialize', verifyToken, asyncHandler(async (req, res, next) => {
  const { orderId, customerEmail, customerFirstName, customerLastName } = req.body;

  if (!orderId) {
    throw new AppError('orderId est requis', 400);
  }

  // On vérifie que la commande existe bien et appartient à l'utilisateur connecté
  const order = await db.oneOrNone(
    `SELECT id, order_number as "orderNumber", total_amount as "totalAmount", payment_status as "paymentStatus"
     FROM orders
     WHERE id = $1 AND buyer_id = $2`,
    [orderId, req.user.userId]
  );

  if (!order) {
    throw new AppError('Commande introuvable ou non autorisée', 403);
  }

  if (order.paymentStatus === 'paid') {
    throw new AppError('Cette commande a déjà été payée', 400);
  }

  const currency = 'XAF';

  const response = await axios.post(
    `${MONEROO_API_URL}/payments/initialize`,
    {
      amount: order.totalAmount,
      currency: currency,
      description: `Commande Lamello ${order.orderNumber}`,
      customer: {
        email: customerEmail || 'client@novahub.africa',
        first_name: customerFirstName || 'Client',
        last_name: customerLastName || 'Lamello'
      },
      return_url: `${process.env.FRONTEND_URL || 'https://novahub45.onrender.com'}/checkout-success.html?order=${order.id}`,
      metadata: {
        order_id: String(order.id)
      }
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${MONEROO_SECRET_KEY}`,
        'Accept': 'application/json'
      }
    }
  );

  const { id: monerooPaymentId, checkout_url } = response.data.data;

  // On trace la tentative de paiement directement sur la commande.
  // (Optionnel : si tu as/veux une table "payments" dédiée pour l'historique
  // multi-tentatives, on peut la créer et y insérer une ligne ici aussi.)
  await db.none(
    `UPDATE orders SET payment_method = $1, payment_reference = $2 WHERE id = $3`,
    ['moneroo', monerooPaymentId, order.id]
  ).catch((err) => {
    // Si la colonne payment_reference n'existe pas encore, on log sans bloquer le paiement
    console.error('Impossible de sauvegarder payment_reference (colonne manquante ?):', err.message);
  });

  res.json({
    success: true,
    checkout_url: checkout_url,
    payment_id: monerooPaymentId
  });
}));

// ─────────────────────────────────────────────
// 2. WEBHOOK MONEROO
// Reçoit les notifications de paiement (succès / échec)
// server.js sauvegarde déjà le corps brut dans req.rawBody (voir express.json verify),
// donc pas besoin de express.raw() ici — on utilise directement req.rawBody.
// ─────────────────────────────────────────────
router.post('/webhook', async (req, res) => {
  if (!MONEROO_WEBHOOK_SECRET) {
    console.error('MONEROO_WEBHOOK_SECRET manquant : webhook refuse (aucune commande ne sera marquee payee).');
    return res.status(503).json({ error: 'Webhook non configure' });
  }
  try {
    const signature = req.headers['x-moneroo-signature'];
    const rawBody = req.rawBody; // Buffer brut sauvegardé par le verify callback dans server.js

    if (!signature || !rawBody) {
      console.warn('Webhook Moneroo reçu sans signature ou sans rawBody — rejeté');
      return res.status(403).json({ error: 'Signature manquante' });
    }

    // Calcul de la signature attendue : HMAC-SHA256(secret, rawBody)
    const expectedSignature = crypto
      .createHmac('sha256', MONEROO_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    const sigBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);

    const signatureValid =
      sigBuffer.length === expectedBuffer.length &&
      crypto.timingSafeEqual(sigBuffer, expectedBuffer);

    if (!signatureValid) {
      console.warn('Webhook Moneroo : signature invalide');
      return res.status(403).json({ error: 'Signature invalide' });
    }

    // Signature valide : req.body est déjà un objet JSON parsé (grâce à express.json global)
    const event = req.body;
    const eventType = event.event; // ex: "payment.success", "payment.failed"
    const paymentData = event.data;

    console.log(`Webhook Moneroo reçu : ${eventType} (payment ${paymentData?.id})`);

    if (eventType === 'payment.success') {
      const orderId = paymentData.metadata?.order_id;

      if (!orderId) {
        console.warn('Webhook payment.success sans order_id dans metadata — ignoré');
        return res.status(200).json({ received: true });
      }

      // On revérifie le statut directement auprès de Moneroo (recommandé par leur doc,
      // pour ne jamais se fier uniquement au contenu du webhook)
      const verifyResponse = await axios.get(
        `${MONEROO_API_URL}/payments/${paymentData.id}/verify`,
        { headers: { 'Authorization': `Bearer ${MONEROO_SECRET_KEY}` } }
      );

      if (verifyResponse.data.data.status === 'success') {
        const paidOrder = await db.oneOrNone(
          `UPDATE orders SET payment_status = 'paid' WHERE id = $1 AND payment_status <> 'paid'
           RETURNING id, order_number as "orderNumber", buyer_id as "buyerId", total_amount as "totalAmount"`,
          [orderId]
        );
        if (paidOrder) {
          const buyer = await db.oneOrNone('SELECT email, first_name as "firstName" FROM users WHERE id = $1', [paidOrder.buyerId]);
          if (buyer) sendOrderConfirmationEmail(buyer, paidOrder).catch(() => {});
        }

        console.log(`Paiement confirmé pour la commande #${orderId}`);
      }

    } else if (eventType === 'payment.failed') {
      const orderId = paymentData.metadata?.order_id;

      if (orderId) {
        await db.none(
          `UPDATE orders SET payment_status = $1 WHERE id = $2 AND payment_status <> 'paid'`,
          ['failed', orderId]
        );
      }

      console.log(`Paiement échoué pour le payment ${paymentData.id}`);
    }

    // Toujours répondre 200 rapidement, comme demandé par Moneroo
    res.status(200).json({ received: true });

  } catch (error) {
    console.error('Erreur traitement webhook Moneroo:', error.message);
    res.status(200).json({ received: true, error: 'internal_processing_error' });
  }
});

export default router;