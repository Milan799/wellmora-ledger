import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import authRouter, { ensureDefaultAdmin } from './routes/auth.js';
import { verifyToken } from './middleware/auth.js';
import transactionRouter from './routes/transactions.js';
import bankTransactionRouter from './routes/bankTransactions.js';
import bankAccountsRouter from './routes/bankAccounts.js';
import partnerFlowRouter from './routes/partnerFlows.js';
import backupRouter from './routes/backups.js';
import reportsRouter from './routes/reports.js';
import digestRouter, { dispatchDigest, getPersistedDigestConfig } from './routes/digest.js';
import ordersRouter from './routes/orders.js';
import wholesalePurchaseRouter from './routes/wholesalePurchases.js';
import mastersRouter from './routes/masters.js';
import { createBackup, pruneOldBackups } from './backupManager.js';
import cron from 'node-cron';
import Transaction from './models/Transaction.js';
import WholesalePurchase from './models/WholesalePurchase.js';
import BankTransaction from './models/BankTransaction.js';
import PartnerFlow from './models/PartnerFlow.js';
import User from './models/User.js';

dotenv.config();

const app = express();

// Trust reverse proxy header from Render / Nginx for express-rate-limit
app.set('trust proxy', 1);

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/wellmora_ledger';

// 1. Fully Permissive CORS Middleware with Preflight OPTIONS Support
const corsOptions = {
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin',
    'Cache-Control',
    'cache-control',
    'Pragma',
    'pragma',
    'Expires',
    'expires',
    'Surrogate-Control'
  ],
  credentials: false
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Explicit CORS Header Fallback for Preflight Requests
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin, Cache-Control, cache-control, Pragma, pragma, Expires, expires, Surrogate-Control');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// 2. Security HTTP Headers with cross-origin policies configured for API access
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  crossOriginEmbedderPolicy: false
}));

// Anti-caching HTTP headers for all API routes to ensure real-time consistency across devices
app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

// 3. NoSQL Query Injection Prevention
app.use(mongoSanitize());

// 4. Body Parsing Middleware (Increased limit to 50mb for image/receipt uploads & batch processing)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// 5. Rate Limiting for API routes (Allowing high throughput for real-time data sync)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 2000, // High throughput limit for multi-device sync
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === 'GET' || req.originalUrl.startsWith('/api/auth') || req.originalUrl.startsWith('/auth'),
  message: { message: 'Too many requests from this IP, please try again after 15 minutes.' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // Limit each IP to 20 auth attempts per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again after 15 minutes.' }
});

app.use('/api/auth', authLimiter);
app.use('/auth', authLimiter);

// 6. Public Authentication Routes (Support both /api/auth and /auth prefixes)
app.use('/api/auth', authRouter);
app.use('/auth', authRouter);

// 7. Protected Financial Data Routes & Orders Endpoint (Protected by verifyToken and apiLimiter)
app.use('/api/transactions', apiLimiter, verifyToken, transactionRouter);
app.use('/api/bank-transactions', apiLimiter, verifyToken, bankTransactionRouter);
app.use('/api/bank-accounts', apiLimiter, verifyToken, bankAccountsRouter);
app.use('/api/partner-flows', apiLimiter, verifyToken, partnerFlowRouter);
app.use('/api/backups', apiLimiter, verifyToken, backupRouter);
app.use('/api/reports', apiLimiter, verifyToken, reportsRouter);
app.use('/api/digest', apiLimiter, verifyToken, digestRouter);
app.use('/api/orders', apiLimiter, verifyToken, ordersRouter);
app.use('/api/wholesale-purchases', apiLimiter, verifyToken, wholesalePurchaseRouter);
app.use('/api/masters', apiLimiter, verifyToken, mastersRouter);

// Also mount data routes on root level fallback with rate-limiting for convenience
app.use('/transactions', apiLimiter, verifyToken, transactionRouter);
app.use('/bank-transactions', apiLimiter, verifyToken, bankTransactionRouter);
app.use('/bank-accounts', apiLimiter, verifyToken, bankAccountsRouter);
app.use('/partner-flows', apiLimiter, verifyToken, partnerFlowRouter);
app.use('/backups', apiLimiter, verifyToken, backupRouter);
app.use('/reports', apiLimiter, verifyToken, reportsRouter);
app.use('/digest', apiLimiter, verifyToken, digestRouter);
app.use('/orders', apiLimiter, verifyToken, ordersRouter);
app.use('/wholesale-purchases', apiLimiter, verifyToken, wholesalePurchaseRouter);
app.use('/masters', apiLimiter, verifyToken, mastersRouter);

// Health Check Endpoint
app.get(['/api/health', '/health'], (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// Root Endpoint
app.get('/', (req, res) => {
  res.send('Business Expense & Ledger Tracking System API is running...');
});

// 404 Not Found Fallback Handler
app.use((req, res) => {
  res.status(404).json({ message: `API Endpoint Not Found: ${req.method} ${req.originalUrl}` });
});

// Centralized Error Handling Middleware
app.use((err, req, res, next) => {
  console.error('⚠️ Express Error:', err);
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Uploaded file payload is too large (max 50MB)' });
  }
  const status = err.status || err.statusCode || 500;
  const isProd = process.env.NODE_ENV === 'production';
  res.status(status).json({
    message: err.message || 'Internal Server Error',
    ...(isProd ? {} : { stack: err.stack, error: err })
  });
});

// Global process error handlers for production stability
process.on('unhandledRejection', (reason, promise) => {
  console.error('⚠️ Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('⚠️ Uncaught Exception thrown:', err);
});

// Register index error event handlers on models to prevent startup crashes
User.on('index', err => {
  if (err) console.error('⚠️ User model auto-indexing failed:', err.message);
});
Transaction.on('index', err => {
  if (err) console.error('⚠️ Transaction model auto-indexing failed:', err.message);
});
BankTransaction.on('index', err => {
  if (err) console.error('⚠️ BankTransaction model auto-indexing failed:', err.message);
});

// Connect to MongoDB
mongoose.connect(MONGODB_URI)
  .then(async () => {
    console.log('Connected to MongoDB successfully at:', MONGODB_URI);
    
    // Ensure default secure admin credentials exist
    await ensureDefaultAdmin();

    // Automatically capture a safety snapshot on startup
    createBackup()
      .then(filePath => console.log(`💾 Startup auto-backup snapshot created: ${filePath}`))
      .catch(err => console.error(`⚠️ Startup auto-backup failed: ${err.message}`));

    // Schedule automated daily backup snapshot at midnight
    cron.schedule('0 0 * * *', async () => {
      try {
        console.log('⏰ Running scheduled midnight database backup & prune operation...');
        await createBackup();
        await pruneOldBackups(30);
      } catch (err) {
        console.error('⚠️ Midnight backup cron failed:', err.message);
      }
    });

    // Schedule automated financial digest dispatcher (checks every minute for configured scheduleTime)
    let lastSentDigestMinute = '';
    cron.schedule('* * * * *', async () => {
      try {
        const config = await getPersistedDigestConfig();
        if (!config || !config.enabled) return;

        const now = new Date();
        const currentHours = String(now.getHours()).padStart(2, '0');
        const currentMinutes = String(now.getMinutes()).padStart(2, '0');
        const currentTimeStr = `${currentHours}:${currentMinutes}`;
        const localYear = now.getFullYear();
        const localMonth = String(now.getMonth() + 1).padStart(2, '0');
        const localDay = String(now.getDate()).padStart(2, '0');
        const todayDateStr = `${localYear}-${localMonth}-${localDay}`;
        const minuteKey = `${todayDateStr}_${currentTimeStr}`;

        if (config.scheduleTime === currentTimeStr && lastSentDigestMinute !== minuteKey) {
          lastSentDigestMinute = minuteKey;
          console.log(`⏰ Dispatching scheduled financial digest at ${currentTimeStr}...`);
          await dispatchDigest();
        }
      } catch (err) {
        console.error('⚠️ Scheduled digest runner error:', err.message);
      }
    });

    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });


