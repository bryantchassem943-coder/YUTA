import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { Server } from 'socket.io';
import http from 'http';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import path from 'path';
import { fileURLToPath } from 'url';

// Import routes
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import shopRoutes from './routes/shops.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import monerooPaymentRoutes from './routes/payments-moneroo.js';
import cartRoutes from './routes/cart.js';
import messageRoutes from './routes/messages.js';
import videoRoutes from './routes/videos.js';
import momentRoutes from './routes/moments.js';
import reportRoutes from './routes/reports.js';
import groupRoutes from './routes/groups.js';
import chatRoutes from './routes/chats.js';
import reactionRoutes from './routes/reactions.js';
import stickerRoutes from './routes/stickers.js';
import adminRoutes from './routes/admin.js';
import { touchSeen } from './services/lastSeen.js';
import { createCallManager, turnCheck } from './services/callManager.js';
import { callStore } from './services/callStore.js';
import { trackPresence } from './services/presence.js';
import { pushTo } from './services/push.js';
import { ensureSchema } from './config/ensureSchema.js';
import kycRoutes from './routes/kyc.js';
import assistantRoutes from './routes/assistant.js';
import reviewRoutes from './routes/reviews.js';
import contactRoutes from './routes/contacts.js';
import pushRoutes from './routes/push.js';
import startCheckoutReminderJob from './jobs/checkoutReminder.js';

// Import middleware
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/logger.js';

// Load environment variables
dotenv.config();

if (!process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32)) {
  console.error('JWT_SECRET manquant ou trop court (32 caracteres minimum en production). Arret.');
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) console.warn('[securite] JWT_SECRET < 32 caracteres : a remplacer avant la production.');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('etag');
app.set('trust proxy', 1); // derriere le proxy Render : IP client correcte pour le rate-limit
// Derrière le relais Cloudflare (optionnel) : si le relais envoie le bon secret, on prend la vraie IP du visiteur pour les limites de requêtes
app.use((req, _res, next) => {
  const sec = process.env.EDGE_SECRET, ip = req.headers['cf-connecting-ip'];
  if (sec && ip && req.headers['x-lt-edge'] === sec) Object.defineProperty(req, 'ip', { value: String(ip), configurable: true });
  next();
});
const server = http.createServer(app);
const io = new Server(server, {
  pingInterval: 10000,
  pingTimeout: 10000,
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:8000',
    methods: ['GET', 'POST']
  }
});
app.set('io', io);

const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// ─── MIDDLEWARE ───
// Compression gzip/brotli des réponses (module optionnel : si absent, le serveur démarre quand même)
try { const { default: compression } = await import('compression'); app.use(compression()); }
catch (e) { console.warn('[perf] module « compression » absent : npm install compression'); }
app.use(helmet({
  contentSecurityPolicy: false
}));
app.use(cors(process.env.FRONTEND_URL ? { origin: process.env.FRONTEND_URL } : undefined));
app.use(morgan('combined'));
app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => { req.rawBody = buf; }
}));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(requestLogger);
// Servir le frontend
app.use(express.static(path.join(__dirname, '../frontend'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-store');
    } else if (/\.(png|jpe?g|webp|svg|ico|woff2?)$/.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');   // icônes et images : 30 jours
    } else if (/\.(js|css)$/.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');   // revalidation rapide (304) au lieu de tout retélécharger
    }
  }
}));
// Rate limiting
// Vibes envoie des signaux de lecture : limite large par IP (les réseaux mobiles partagent des IP)
app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, max: 1500 }));
const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Trop de tentatives, reessayez plus tard' }
});
app.use('/api/auth/login', strictLimiter);
app.use('/api/auth/register', strictLimiter);

// ─── ROUTES ───
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/shops', shopRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
// IMPORTANT : la route Moneroo doit être branchée AVANT '/api/payments'
// (plus spécifique en premier) pour éviter tout conflit de chemin.
app.use('/api/payments/moneroo', monerooPaymentRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/messages', messageRoutes);
app.get('/api/turn-check', async (_req, res) => res.json(await turnCheck()));
app.use('/api/videos', videoRoutes);
app.use('/api/moments', momentRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/reactions', reactionRoutes);
app.use('/api/stickers', stickerRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/kyc', kycRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/reviews', reviewRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    environment: NODE_ENV,
    uptime: process.uptime()
  });
});

// ─── SOCKET.IO (authentifie) ───
// Le client doit fournir son JWT ; la room est derivee du token (jamais d'un identifiant envoye par le client).
// Les messages ne sont emis que par l'API, apres enregistrement en base.
io.use((socket, next) => {
  try {
    const decoded = jwt.verify(socket.handshake.auth?.token || '', process.env.JWT_SECRET);
    socket.userId = decoded.userId;
    next();
  } catch (e) {
    next(new Error('unauthorized'));
  }
});
io.on('connection', (socket) => {
  socket.join(`user-${socket.userId}`);
  touchSeen(socket.userId);
  socket.on('disconnect', () => touchSeen(socket.userId));
});
createCallManager({ io, store: callStore, notify: pushTo }).register(io);
trackPresence(io);
ensureSchema();

// ─── ERROR HANDLING ───
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.path
  });
});

app.use(errorHandler);

// ─── SERVER START ───
server.listen(PORT, () => {
  startCheckoutReminderJob();
  console.log(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(` LAMELLO Backend Server`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(` Environment: ${NODE_ENV}`);
  console.log(` Port: ${PORT}`);
  console.log(`🌐 URL: http://localhost:${PORT}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`);
});

export { app, io };