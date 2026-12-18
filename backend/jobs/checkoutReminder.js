import cron from 'node-cron';
import db from '../config/database.js';
import { sendCheckoutReminderEmail } from '../services/emailService.js';

// Toutes les 30 minutes, on cherche les paiements crees depuis plus d'1h,
// toujours en attente, et pour lesquels aucune relance n'a encore ete envoyee.
function startCheckoutReminderJob() {
  cron.schedule('*/30 * * * *', async () => {
    try {
      const pending = await db.manyOrNone(`
        SELECT p.id as "paymentId", p.amount, o.id as "orderId", o.order_number as "orderNumber",
               o.total_amount as "totalAmount", o.buyer_id as "buyerId"
        FROM payments p
        JOIN orders o ON p.order_id = o.id
        WHERE p.status = 'pending'
          AND p.reminder_sent = false
          AND p.created_at < NOW() - INTERVAL '1 hour'
      `);

      for (const row of pending) {
        const buyer = await db.oneOrNone('SELECT email, first_name as "firstName" FROM users WHERE id = $1', [row.buyerId]);
        if (!buyer) continue;
        const sent = await sendCheckoutReminderEmail(buyer, row);
        if (sent) {
          await db.none('UPDATE payments SET reminder_sent = true WHERE id = $1', [row.paymentId]);
        }
      }

      if (pending.length > 0) {
        console.log(`[relance] ${pending.length} email(s) de relance traite(s)`);
      }
    } catch (e) {
      console.error('[relance] Erreur job de relance:', e.message);
    }
  });
  console.log('[relance] Job de relance paiement programme (toutes les 30 min)');
}

export default startCheckoutReminderJob;
