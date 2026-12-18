const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';
const SENDER = {
  name: 'Lamello',
  email: process.env.BREVO_SENDER_EMAIL || 'no-reply@novahub.com'
};
const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:3000';

async function sendEmail({ to, toName, subject, html }) {
  if (!process.env.BREVO_API_KEY) {
    console.error('[email] BREVO_API_KEY non configuree - email NON envoye:', subject, '->', to);
    return false;
  }
  try {
    const res = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        sender: SENDER,
        to: [{ email: to, name: toName || to }],
        subject,
        htmlContent: html
      })
    });
    if (!res.ok) {
      console.error('[email] Erreur Brevo:', await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error('[email] Erreur envoi:', e.message);
    return false;
  }
}

function wrapTemplate(title, bodyHtml) {
  return `
  <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#fff;">
    <div style="background:linear-gradient(135deg,#E91E8C,#8B5CF6);padding:24px;text-align:center;">
      <h1 style="color:#fff;margin:0;font-size:22px;">Nova<span style="opacity:0.85">Hub</span></h1>
    </div>
    <div style="padding:28px;color:#1a1a1a;">
      <h2 style="font-size:18px;margin-top:0;">${title}</h2>
      ${bodyHtml}
    </div>
    <div style="padding:16px;text-align:center;color:#9ca3af;font-size:12px;">Lamello — Marketplace en ligne</div>
  </div>`;
}

// ─── BIENVENUE (a l'inscription) ───
export async function sendWelcomeEmail(user) {
  const html = wrapTemplate(`Bienvenue sur Lamello, ${user.firstName} !`, `
    <p>Votre compte a été créé avec succès. Vous pouvez dès maintenant explorer les boutiques, contacter des vendeurs et faire vos premiers achats.</p>
    <p style="margin-top:20px;"><a href="${FRONTEND}" style="background:#E91E8C;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block;">Découvrir Lamello</a></p>
  `);
  return sendEmail({ to: user.email, toName: user.firstName, subject: 'Bienvenue sur Lamello !', html });
}

// ─── CONFIRMATION DE COMMANDE (apres paiement reussi) ───
export async function sendOrderConfirmationEmail(user, order) {
  const html = wrapTemplate(`Commande confirmée #${order.orderNumber}`, `
    <p>Bonjour ${user.firstName}, votre paiement a été reçu avec succès.</p>
    <p><strong>Montant :</strong> ${Number(order.totalAmount).toLocaleString()} FCFA</p>
    <p>Le vendeur va maintenant préparer votre commande. Vous pouvez suivre son statut depuis votre compte.</p>
  `);
  return sendEmail({ to: user.email, toName: user.firstName, subject: `Commande confirmée - ${order.orderNumber}`, html });
}

// ─── RELANCE (commande creee mais jamais payee) ───
export async function sendCheckoutReminderEmail(user, order) {
  const html = wrapTemplate(`Votre commande vous attend encore`, `
    <p>Bonjour ${user.firstName}, vous avez commencé une commande de <strong>${Number(order.totalAmount).toLocaleString()} FCFA</strong> mais le paiement n'a pas été finalisé.</p>
    <p>Terminez votre achat avant que les articles ne soient plus disponibles !</p>
    <p style="margin-top:20px;"><a href="${FRONTEND}/cart.html" style="background:#E91E8C;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block;">Finaliser ma commande</a></p>
  `);
  return sendEmail({ to: user.email, toName: user.firstName, subject: 'Vous avez oublié quelque chose...', html });
}

// ─── STATUT KYC (approuve ou refuse) ───
export async function sendKycStatusEmail(user, status, note) {
  const isApproved = status === 'approved';
  const html = wrapTemplate(
    isApproved ? 'Votre identité a été vérifiée !' : 'Votre demande de vérification a été refusée',
    isApproved
      ? `<p>Bonjour ${user.firstName}, félicitations ! Votre boutique est maintenant certifiée "Vérifié" sur Lamello, ce qui rassure vos acheteurs.</p>`
      : `<p>Bonjour ${user.firstName}, votre demande de vérification n'a pas pu être validée.</p>${note ? `<p><strong>Raison :</strong> ${note}</p>` : ''}<p>Vous pouvez soumettre une nouvelle demande depuis votre tableau de bord.</p>`
  );
  return sendEmail({
    to: user.email,
    toName: user.firstName,
    subject: isApproved ? 'Boutique vérifiée ✓' : 'Vérification KYC refusée',
    html
  });
}
