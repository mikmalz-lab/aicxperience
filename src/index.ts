import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { connectDB } from './config/database';
import { connectRedis } from './config/redis';
import { runMigrations } from './database/migrate';
import { startNotificationWorker } from './services/notification.service';
import { logger } from './utils/logger';

// Routes
import webhookRoutes from './api/routes/webhook.routes';
import outletRoutes from './api/routes/outlet.routes';
import orderRoutes from './api/routes/order.routes';
import reservationRoutes from './api/routes/reservation.routes';
import bigorderRoutes from './api/routes/bigorder.routes';
import conversationRoutes from './api/routes/conversation.routes';
import analyticsRoutes from './api/routes/analytics.routes';
import { pool } from './config/database';
import { redis, SessionStore } from './config/redis';

const app = express();

// ── Middleware ────────────────────────────────────────────────────────────────
const allowedOrigins = env.isDev
  ? ['http://localhost:3000', 'http://localhost:5173']
  : ['https://admin.waroengss.com', 'https://dashboard.waroengss.com'];

app.use(cors({
  origin: (origin, cb) => {
    // Allow requests with no origin (mobile apps, curl, Postman, webhook providers)
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
}));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logger
app.use((req, _res, next) => {
  logger.debug({ method: req.method, path: req.path }, '→ Request');
  next();
});

// ── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  let dbOk = false;
  let redisOk = false;

  try { await pool.query('SELECT 1'); dbOk = true; } catch { /* db down */ }
  try { await redis.ping(); redisOk = true; } catch { /* redis down */ }

  const healthy = dbOk && redisOk;
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'Waroeng AI Assistant',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    dependencies: { postgres: dbOk ? 'ok' : 'down', redis: redisOk ? 'ok' : 'down' },
  });
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/webhook', webhookRoutes);
app.use('/api/outlets', outletRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/big-orders', bigorderRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api', orderRoutes);           // Still handles /api/orders
app.use('/api/analytics', analyticsRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ err: err.message, stack: err.stack }, '❌ Unhandled error');
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ── Bootstrap ─────────────────────────────────────────────────────────────────
async function bootstrap(): Promise<void> {
  logger.info('🚀 Starting Waroeng AI Assistant...');

  // Connect to services
  await connectDB();
  await connectRedis();

  // Run DB migrations
  await runMigrations();

  // Start notification worker (BullMQ)
  startNotificationWorker();

  // Start HTTP server
  const server = app.listen(env.port, () => {
    logger.info(`✅ Server running on http://localhost:${env.port}`);
    logger.info(`📌 Environment: ${env.nodeEnv}`);
    logger.info(`📡 Evolution API: ${env.evolution.apiUrl}`);
    logger.info(`🤖 LLM Model: ${env.openai.model}`);
    logger.info('');
    logger.info('🔗 Webhook endpoints:');
    logger.info(`   POST http://localhost:${env.port}/webhook/evolution  (Evolution API)`);
    logger.info(`   GET  http://localhost:${env.port}/webhook/meta       (Meta verification)`);
    logger.info(`   POST http://localhost:${env.port}/webhook/meta       (Meta messages)`);
    logger.info('');
    logger.info('📊 Admin API:');
    logger.info(`   GET  http://localhost:${env.port}/api/outlets`);
    logger.info(`   GET  http://localhost:${env.port}/api/reservations`);
    logger.info(`   GET  http://localhost:${env.port}/api/orders`);
    logger.info(`   GET  http://localhost:${env.port}/api/analytics/overview`);
  });
}

bootstrap().catch((err) => {
  logger.error({ err }, '❌ Fatal startup error');
  process.exit(1);
});

// ── Graceful Shutdown ────────────────────────────────────────────────────────
function buildShutdownHandler(signal: string) {
  return function shutdown() {
    logger.info(`${signal} received — shutting down gracefully...`);
    // Give in-flight requests 10 s to complete
    const timer = setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000);
    timer.unref();

    Promise.allSettled([
      pool.end(),
      SessionStore.quit(),
    ]).then(() => {
      redis.disconnect();
      logger.info('Connections closed. Goodbye! 👋');
      process.exit(0);
    }).catch((err) => {
      logger.error({ err }, 'Error during shutdown');
      process.exit(1);
    });
  };
}

process.on('SIGTERM', buildShutdownHandler('SIGTERM'));
process.on('SIGINT', buildShutdownHandler('SIGINT'));

export default app;
