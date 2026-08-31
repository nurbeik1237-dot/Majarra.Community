/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PROFESSIONAL PRODUCTION EXPRESS SERVER
   - Helmet Security Headers & CORS Configuration
   - Rate Limiting & Brute Force Protection
   - Morgan HTTP Request Logger
   - Modular Controllers & Express Routers
   - SQLite3 Promisified Database Connection
   - Global 404 and 500 Error Handlers
   ========================================================================== */

const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

// Import Custom Modules
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, globalErrorHandler } = require('./middleware/errorHandler');

// Import Routers
const publicRoutes = require('./routes/publicRoutes');
const authRoutes = require('./routes/authRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const settingsRoutes = require('./routes/settingsRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Trust reverse proxies (Render, Cloudflare, localtunnel)
app.set('trust proxy', 1);

// 1. Helmet Security Middleware (Configured to allow inline assets)
app.use(
  helmet({
    contentSecurityPolicy: false, // Disable default CSP to allow Google Fonts & FontAwesome CDN
    crossOriginEmbedderPolicy: false
  })
);

// 2. CORS Middleware
app.use(cors());

// 3. Request Parsers
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// 4. HTTP Logger
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// 5. Rate Limiting Middleware
app.use('/api', apiLimiter);

// 6. Serve Static Frontend Files
app.use(express.static(__dirname));
app.use(express.static(path.join(__dirname, 'public')));

// 7. Mount API Routes
app.use('/api/public', publicRoutes);
app.use('/api/bookings', publicRoutes); // Backward compatibility for POST /api/bookings
app.use('/api/auth', authRoutes);
app.use('/api/admin/bookings', bookingRoutes);
app.use('/api/admin/settings', settingsRoutes);

// 8. Healthcheck Endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'UP',
    server: 'Majarra Booking Enterprise Backend v5.0',
    timestamp: new Date().toISOString()
  });
});

// 9. Handle SPA Fallback Middleware
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.originalUrl.startsWith('/api/')) {
    return res.sendFile(path.join(__dirname, 'index.html'));
  }
  next();
});

// 10. Global Error Handling Middlewares
app.use(notFoundHandler);
app.use(globalErrorHandler);

// Start Express Production Server
const server = app.listen(PORT, () => {
  console.log(`===========================================================`);
  console.log(`🚀 MAJARRA ENTERPRISE BACKEND SERVER IS RUNNING!`);
  console.log(`📡 URL: http://localhost:${PORT}`);
  console.log(`🔒 Security Headers (Helmet) & Rate Limiting Enabled`);
  console.log(`===========================================================`);
});

module.exports = app;
