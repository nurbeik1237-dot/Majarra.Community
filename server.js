/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PROFESSIONAL PRODUCTION EXPRESS SERVER (v6.0)
   - Complete API, Database, Nodemailer Email Notifications & Multer Uploads
   - Helmet Security Headers & CORS Configuration
   - Rate Limiting & Brute Force Protection
   - Dual Admin Auth (PIN Code: 1234 & Credentials: admin@majarra.org / Admin@2026)
   - Modular Controllers & Express Routers
   - SQLite3 Promisified Database Connection & Attachments Support
   - SPA Fallback & Global 404/500 Error Handlers
   ========================================================================== */

// Force Turkey/Istanbul timezone (UTC+3) across the entire application runtime
process.env.TZ = process.env.TZ || 'Europe/Istanbul';

const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

// Import Validated Persistent Storage & Database
const { DATA_DIR, UPLOADS_DIR } = require('./config/storage');
const { db, dbGet, dbRun } = require('./config/database');
const { authenticateToken, requireModulePermission } = require('./middleware/authMiddleware');
const { startAutoBackupScheduler } = require('./services/backupService');
const { getAllSettings, getSettingGroupSync, initSettingsStore } = require('./services/settingsService');
const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'majarra_secret_jwt_key_2026_secure';

// Import Custom Modules & Middlewares
const { apiLimiter, eventRegistrationLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, globalErrorHandler } = require('./middleware/errorHandler');

// Import Routers
const publicRoutes = require('./routes/publicRoutes');
const authRoutes = require('./routes/authRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const settingsRoutes = require('./routes/settingsRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Trust Render reverse proxy for accurate client IP & HTTPS detection
app.set('trust proxy', 1);

// Configure EJS View Engine for Server-Side Rendered (SSR) Vouchers
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Persistent uploads directory inside DATA_DIR
const uploadsDir = UPLOADS_DIR;

// 1. Helmet Security Middleware
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://cdnjs.cloudflare.com", "https://cdn.tailwindcss.com", "https://cdn.jsdelivr.net", "https://unpkg.com"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net"],
        fontSrc: ["'self'", "data:", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net"],
        imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
        frameSrc: ["'self'", "https://www.youtube.com", "https://www.youtube-nocookie.com"],
        connectSrc: ["'self'", "https://generativelanguage.googleapis.com"]
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

// 2. CORS Middleware (Always allows same-origin requests in production, plus any explicit ALLOWED_ORIGINS)
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  : null;

app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    const host = req.headers.host;

    // Non-browser or same-origin requests without Origin header
    if (!origin) {
      return callback(null, { origin: true, credentials: true });
    }

    // Always allow exact same-origin (e.g., https://your-app.onrender.com calling its own /api)
    if (host && (origin === `https://${host}` || origin === `http://${host}`)) {
      return callback(null, { origin: true, credentials: true });
    }

    if (!allowedOrigins || allowedOrigins.length === 0) {
      if (process.env.NODE_ENV === 'production') {
        return callback(new Error('CORS Policy: غير مصرح بالوصول من هذا النطاق'));
      }
      return callback(null, { origin: true, credentials: true });
    }

    if (allowedOrigins.includes(origin)) {
      return callback(null, { origin: true, credentials: true });
    }

    return callback(new Error('CORS Policy: غير مصرح بالوصول من هذا النطاق'));
  })
);

// 3. Request Parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 4. HTTP Logger
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// 4.5 Strict File & Directory Access Firewall (Blocks .db, .env, .zip, backups, and backend source files)
app.use((req, res, next) => {
  const decodedPath = decodeURIComponent(req.path || '').toLowerCase();

  // Block any hidden dotfiles (.env, .git, .htaccess, etc.)
  if (/(^|\/)\.[^\/]+/.test(decodedPath)) {
    return res.status(403).json({ success: false, message: 'غير مصرح بالوصول إلى هذا الملف' });
  }

  // Block sensitive file extensions from direct HTTP access
  if (/\.(db|db-wal|db-shm|sqlite|sqlite3|env|zip|tar|gz|bak|sql|log|xlsx|py|sh|yaml|yml|md)$/i.test(decodedPath)) {
    return res.status(403).json({ success: false, message: 'غير مصرح بالوصول المباشر إلى ملفات النظام أو قواعد البيانات' });
  }

  // Block any backend source files anywhere in the URL path (e.g. /server.js, /public/server.js)
  const blockedFileNames = [
    'server.js',
    'package.json',
    'package-lock.json',
    'nodemon.json',
    'render.yaml',
    'dockerfile',
    'procfile',
    'ecosystem.config.js',
    'deploy-vps.sh'
  ];
  const pathParts = decodedPath.split('/').filter(Boolean);
  if (pathParts.some(part => blockedFileNames.includes(part))) {
    return res.status(403).json({ success: false, message: 'غير مصرح بالوصول إلى ملفات الخادم' });
  }

  // Block backend source directories and configuration files
  const blockedPrefixes = [
    '/config',
    '/controllers',
    '/middleware',
    '/routes',
    '/services',
    '/scripts',
    '/views',
    '/tests',
    '/storage',
    '/backups',
    '/node_modules'
  ];
  if (blockedPrefixes.some((prefix) => decodedPath === prefix || decodedPath.startsWith(prefix + '/'))) {
    return res.status(403).json({ success: false, message: 'غير مصرح بالوصول إلى ملفات الخادم' });
  }

  next();
});

// 5. Disable API, HTML, JS & CSS Stale Caching
app.use((req, res, next) => {
  if (
    req.path.endsWith('.html') ||
    req.path.endsWith('.js') ||
    req.path.endsWith('.css') ||
    req.url === '/' ||
    req.url.startsWith('/admin') ||
    req.url.startsWith('/book') ||
    req.url.startsWith('/bio') ||
    req.url.startsWith('/api')
  ) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  }
  next();
});
app.use('/api', apiLimiter);

// 5.5 Maintenance Mode Guard (Allows Admin & static assets, protects public pages & API)
app.use((req, res, next) => {
  const siteConfig = getSettingGroupSync('site_config') || {};
  if (!siteConfig.maintenanceMode) return next();

  // Whitelisted paths for admin management and essential assets during maintenance
  const isWhitelisted = 
    req.path.startsWith('/admin') ||
    req.path.startsWith('/api/admin') ||
    req.path.startsWith('/api/auth') ||
    req.path.startsWith('/assets') ||
    req.path === '/favicon.ico' ||
    req.path === '/favicon.png' ||
    req.path === '/favicon.svg' ||
    req.path === '/styles.css' ||
    req.path === '/app.js' ||
    req.path === '/settings-client-sync.js';

  if (isWhitelisted) return next();

  // Allow authenticated admin users through
  const authHeader = req.headers['authorization'];
  const token = (authHeader && authHeader.split(' ')[1]) || req.query.token;
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded && (decoded.role === 'superadmin' || decoded.role === 'admin' || decoded.is_owner || decoded.role === 'archiver')) {
        return next();
      }
    } catch (e) {}
  }

  // API endpoints return HTTP 503 JSON
  if (req.path.startsWith('/api')) {
    return res.status(503).json({
      success: false,
      maintenance: true,
      message: siteConfig.maintenanceMessage || 'المنصة قيد أعمال الصيانة والتحديث الدوري. سنعاود العمل قريباً!'
    });
  }

  // Public HTML pages return friendly RTL maintenance page
  res.status(503).send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>أعمال الصيانة | ${siteConfig.siteName || 'مركز مجرّة المجتمعي'}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Cairo', sans-serif; }
    body {
      background: #060911;
      color: #f8fafc;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      text-align: center;
    }
    .card {
      max-width: 520px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(212, 175, 55, 0.3);
      border-radius: 24px;
      padding: 48px 32px;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7);
    }
    .icon { font-size: 56px; margin-bottom: 20px; }
    h1 { font-size: 24px; font-weight: 800; color: #ffffff; margin-bottom: 12px; }
    p { font-size: 15px; color: #94a3b8; line-height: 1.8; margin-bottom: 28px; }
    .badge {
      display: inline-block;
      padding: 6px 16px;
      border-radius: 9999px;
      background: rgba(212, 175, 55, 0.12);
      border: 1px solid rgba(212, 175, 55, 0.3);
      color: #e8c677;
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 24px;
    }
    .admin-link {
      color: #64748b;
      font-size: 12px;
      text-decoration: none;
      transition: color 0.2s;
    }
    .admin-link:hover { color: #94a3b8; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">🌌</div>
    <div class="badge">أعمال الصيانة الدورية والتحديث</div>
    <h1>${siteConfig.siteName || 'مركز مجرّة المجتمعي'}</h1>
    <p>${siteConfig.maintenanceMessage || 'المنصة قيد أعمال الصيانة والتحديث الدوري لتقديم أفضل تجربة ممكنة. سنعاود العمل قريباً!'}</p>
    <a href="/admin.html" class="admin-link">دخول الإدارة وفريق العمل</a>
  </div>
</body>
</html>`);
});

const publicController = require('./controllers/publicController');

// 6. Standalone Routes
app.get(['/book', '/booking', '/book.html', '/booking.html'], (req, res) => {
  if (req.query.event) {
    return res.redirect(`/e/${encodeURIComponent(req.query.event)}`);
  }
  res.sendFile('book.html', { root: __dirname });
});

app.get(['/calendar', '/calendar.html'], (req, res) => {
  res.sendFile('calendar.html', { root: __dirname });
});

// Clean direct route for booking vouchers
app.get(['/voucher/:id', '/voucher'], (req, res, next) => {
  publicController.renderVoucherHTML(req, res, next);
});

app.get(['/bio', '/bio.html'], (req, res) => {
  res.sendFile('bio.html', { root: __dirname });
});

app.get(['/builder', '/builder.html'], (req, res) => {
  res.sendFile('builder.html', { root: __dirname });
});

app.get(['/admin', '/admin.html'], (req, res) => {
  res.sendFile('admin.html', { root: __dirname });
});

app.get(['/pc', '/pc.html', '/pc-booking', '/pc-booking.html', '/book-pc', '/book-pc.html'], (req, res) => {
  res.sendFile('pc-booking.html', { root: __dirname });
});

// Dynamic Event Registration Engine Routes (/e/:slug & /events/:slug)
app.get(['/e/:slug', '/events/:slug'], async (req, res) => {
  const slug = req.params.slug;
  try {
    let event = null;
    try {
      event = await dbGet(`SELECT * FROM events WHERE slug = ? OR id = ?`, [slug, slug]);
      if (!event) {
        const formRow = await dbGet(`SELECT * FROM forms WHERE slug = ? OR id = ?`, [slug, slug]);
        if (formRow) {
          event = {
            id: formRow.id,
            slug: formRow.slug,
            title: formRow.title,
            description: formRow.description || '',
            banner_url: '',
            max_capacity: formRow.max_responses || 0,
            is_active: formRow.is_active,
            custom_fields: formRow.questions_json,
            registration_deadline: formRow.deadline || null
          };
        }
      }

      // Handle aliases for ruya / rawya / roeya club seamlessly
      if (!event && (slug === 'rawya-club' || slug === 'ruya-club' || slug === 'roeya-club')) {
        event = await dbGet(`SELECT * FROM events WHERE slug IN ('roeya-club', 'rawya-club', 'ruya-club')`);
        if (!event) {
          const formRow = await dbGet(`SELECT * FROM forms WHERE slug IN ('roeya-club', 'rawya-club', 'ruya-club')`);
          if (formRow) {
            event = {
              id: formRow.id,
              slug: formRow.slug,
              title: formRow.title,
              description: formRow.description || '',
              banner_url: '',
              max_capacity: formRow.max_responses || 0,
              is_active: formRow.is_active,
              custom_fields: formRow.questions_json,
              registration_deadline: formRow.deadline || null
            };
          }
        }
      }
    } catch (e) {}

    let customFields = [];
    if (!event) {
      if (slug === 'share-your-idea' || slug === 'workshop-lead-generation') {
        let defaultTitle = slug === 'share-your-idea' ? 'شارك فكرتك مع مركز مجرة المجتمعي' : 'استمارة قيادة ورشة عمل / فعالية';
        event = {
          id: slug,
          slug: slug,
          title: defaultTitle,
          eventType: 'فعالية مجتمعية',
          description: 'يسعدنا استقبال مقترحاتكم وأفكاركم المتميزة في مركز مجرّة المجتمعي.',
          isActive: 1,
          isRegistrationOpen: 1,
          registration_deadline: null
        };
      } else {
        return res.status(404).send('الفعالية أو الاستمارة المطلوبة غير موجودة');
      }
    } else {
      const rawFields = event.custom_fields || event.customFields;
      if (rawFields) {
        try { customFields = typeof rawFields === 'string' ? JSON.parse(rawFields) : rawFields; } catch(e){}
      }
    }

    let isExpired = false;
    const deadlineVal = event ? (event.registration_deadline || event.deadline) : null;
    if (deadlineVal) {
      const dl = new Date(deadlineVal);
      if (!isNaN(dl.getTime()) && dl.getTime() <= Date.now()) {
        isExpired = true;
      }
    }

    const isClosed = isExpired || (event.is_active !== undefined ? !event.is_active : (!event.isActive || !event.isRegistrationOpen));
    res.render('templates/event-registration', { event, customFields, isClosed, isExpired });
  } catch (err) {
    res.status(500).send('Error loading form page');
  }
});
app.post('/api/events/:slug/register', eventRegistrationLimiter, publicController.registerForEvent);
app.post('/api/forms/:formId/submit', publicController.submitUserFormResponse);
app.get('/admin/forms-legacy', publicController.renderUserAdminPage);
app.get('/admin/export/:formId', authenticateToken, publicController.exportUserFormCSV);

const eventRoutes = require('./routes/eventRoutes');

// 7. Mount API Routes
app.get('/api/calendar/public', publicController.getPublicCalendarSlots);
app.use('/api/public', publicRoutes);
app.use('/api/bookings', publicRoutes); // Public bookings submission, availability check, tracking
app.use('/api/auth', authRoutes);
app.use('/api/admin', authRoutes); // Compatibility for /api/admin/login-pin, /api/admin/login, /api/admin/users
const analyticsRoutes = require('./routes/analyticsRoutes');
const communityMembersRoutes = require('./routes/communityMembersRoutes');
const monthlyActivitiesRoutes = require('./routes/monthlyActivitiesRoutes');
const teamTasksRoutes = require('./routes/teamTasksRoutes');

app.use('/api/admin/events', eventRoutes);
app.use('/api/admin/bookings/events', eventRoutes);
app.use('/api/admin/community-members', communityMembersRoutes);
app.use('/api/admin/monthly-activities', monthlyActivitiesRoutes);
app.use('/api/admin/team-tasks', teamTasksRoutes);
app.use('/api/admin/bookings', bookingRoutes);
app.use('/api/admin/settings', settingsRoutes);
app.use('/api/admin/analytics', analyticsRoutes);

const pcRoutes = require('./routes/pcRoutes');
app.use('/api/public/pc', pcRoutes);
app.use('/api/pc', pcRoutes);
app.use('/api/admin/pc', pcRoutes);

const omnisearchRoutes = require('./routes/omnisearchRoutes');
app.use('/api/admin/omnisearch', omnisearchRoutes);

const aiAssistantRoutes = require('./routes/aiAssistantRoutes');
app.use('/api/admin/ai', aiAssistantRoutes);

// High-fidelity Styled Excel Export Route (Protected by authenticateToken)
const { execFile } = require('child_process');
const os = require('os');

app.post('/api/admin/export-excel', authenticateToken, express.json({ limit: '15mb' }), async (req, res) => {
  try {
    const data = req.body || {};
    try {
      const allSettings = await getAllSettings();
      if (!data.centerName && allSettings && allSettings.site_config) {
        data.centerName = `${allSettings.site_config.siteName} — ${allSettings.site_config.siteSubtitle || 'Majarra Community Center'}`;
      }
    } catch (e) {}
    const filename = (data.filename || `سجل_مجرة_${Date.now()}.xlsx`).replace(/[^a-zA-Z0-9_\u0600-\u06FF.-]/g, '_');
    
    const tmpDir = os.tmpdir();
    const tempInput = path.join(tmpDir, `export_in_${Date.now()}_${Math.random().toString(36).substring(7)}.json`);
    const tempOutput = path.join(tmpDir, `export_out_${Date.now()}_${Math.random().toString(36).substring(7)}.xlsx`);
    
    fs.writeFileSync(tempInput, JSON.stringify(data), 'utf8');
    
    const scriptPath = path.join(__dirname, 'scripts', 'export_excel.py');
    execFile('python3', [scriptPath, tempInput, tempOutput], (err, stdout, stderr) => {
      try { if (fs.existsSync(tempInput)) fs.unlinkSync(tempInput); } catch(e){}
      
      if (err) {
        console.error('Python excel export error:', err, stderr);
        try { if (fs.existsSync(tempOutput)) fs.unlinkSync(tempOutput); } catch(e){}
        return res.status(500).json({ success: false, error: 'Excel generation failed' });
      }
      
      if (!fs.existsSync(tempOutput)) {
        return res.status(500).json({ success: false, error: 'Output file missing' });
      }
      
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
      
      const readStream = fs.createReadStream(tempOutput);
      readStream.pipe(res);
      readStream.on('close', () => {
        try { if (fs.existsSync(tempOutput)) fs.unlinkSync(tempOutput); } catch(e){}
      });
    });
  } catch (err) {
    console.error('API export-excel route error:', err);
    res.status(500).json({ success: false, error: 'حدث خطأ أثناء تصدير ملف الإكسل' });
  }
});

// 8. Safe Healthcheck Endpoint for Render (verifies SQLite & Persistent Disk without leaking sensitive info)
app.get('/api/health', async (req, res) => {
  try {
    const dbCheck = await dbGet('SELECT 1 as ok');
    const storageReady = Boolean(dbCheck && dbCheck.ok === 1 && fs.existsSync(DATA_DIR));
    if (!storageReady) {
      return res.status(503).json({
        status: 'DEGRADED',
        database: 'DISCONNECTED',
        timestamp: new Date().toISOString()
      });
    }
    res.json({
      status: 'UP',
      database: 'CONNECTED',
      persistentStorage: 'MOUNTED',
      server: 'Majarra Center Backend System',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({
      status: 'DOWN',
      database: 'ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

// 8.5 Protect Private Uploaded Attachments (requires authentication & view permission)
app.use('/uploads', authenticateToken, requireModulePermission(['bookings', 'calendar', 'events', 'archive'], 'view'), express.static(uploadsDir));

// 8.6 Serve Only Whitelisted Public Frontend Static Assets (from __dirname and /assets)
app.use('/assets', express.static(path.join(__dirname, 'assets')));
const ALLOWED_STATIC_FILES = new Set([
  '/index.html',
  '/admin.html',
  '/book.html',
  '/pc-booking.html',
  '/calendar.html',
  '/bio.html',
  '/builder.html',
  '/app.js',
  '/settings-client-sync.js',
  '/styles.css',
  '/html2pdf.bundle.min.js',
  '/xlsx.full.min.js',
  '/bakat_majarra.pdf',
  '/favicon.ico',
  '/favicon.png',
  '/favicon.svg',
  '/favicon-180.png',
  '/favicon-64.png',
  '/favicon-32.png',
  '/favicon-16.png',
  '/logo.png',
  '/manifest.json',
  '/sw.js'
]);
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path === '/') {
    return res.sendFile('index.html', { root: __dirname });
  }
  if (ALLOWED_STATIC_FILES.has(req.path)) {
    const relName = req.path.slice(1);
    if (fs.existsSync(path.join(__dirname, relName))) {
      return res.sendFile(relName, { root: __dirname });
    }
  }
  // Never allow arbitrary file extensions (.js, .json, .txt, etc.) to fall through
  if (/\.[a-z0-9]{1,8}$/i.test(req.path)) {
    return res.status(404).json({ success: false, message: 'الملف المطلوب غير موجود' });
  }
  next();
});

// 9. Handle SPA Fallback Middleware
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.originalUrl.startsWith('/api/') && !req.originalUrl.startsWith('/uploads/')) {
    return res.sendFile('index.html', { root: __dirname }, (err) => {
      if (err && !res.headersSent) {
        res.status(404).send('Not Found');
      }
    });
  }
  next();
});


// 10. Global Error Handling Middlewares
app.use(notFoundHandler);
app.use(globalErrorHandler);

// Start Express Production Server
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`===========================================================`);
  console.log(`🚀 MAJARRA CENTER BACKEND SERVER IS RUNNING!`);
  console.log(`📡 URL: http://0.0.0.0:${PORT}`);
  console.log(`💾 Persistent Storage: ${DATA_DIR}`);
  console.log(`🔒 Security Firewall, WAL Mode & Daily Backups Enabled`);
  console.log(`===========================================================`);

  // Initialize Single Source of Truth Settings Store
  initSettingsStore().catch(err => console.error('Settings Store Init Error:', err));

  // Start Verified Daily Backup Scheduler (stores inside DATA_DIR/backups)
  startAutoBackupScheduler();

  // Automatic 24-Hour Reminder Task (Runs every 1 hour)
  const { process24HourReminders } = require('./services/reminderService');
  setTimeout(process24HourReminders, 6000);
  const reminderTimer = setInterval(process24HourReminders, 60 * 60 * 1000);
  if (reminderTimer.unref) reminderTimer.unref();
});

// Graceful Shutdown Handler (Flushes SQLite WAL cleanly on Render redeploy/restart)
const gracefulShutdown = (signal) => {
  console.log(`\n🛑 Received ${signal}. Flushing SQLite WAL and closing server cleanly...`);
  server.close(async () => {
    try {
      await dbRun('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (e) {}
    db.close(() => {
      console.log('✅ SQLite connection closed safely.');
      process.exit(0);
    });
  });
};
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

module.exports = app;
