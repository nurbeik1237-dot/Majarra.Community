/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PUBLIC ROUTES
   - Calendar Events & Halls Configs
   - Live Availability Check & Booking Tracking
   - Booking Submission with Multer File Attachment Support
   ========================================================================== */

const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const publicController = require('../controllers/publicController');
const bookingController = require('../controllers/bookingController');
const { bookingSubmitLimiter, selfCheckinLimiter, eventRegistrationLimiter } = require('../middleware/rateLimiter');
const { validateBookingInput } = require('../middleware/bookingValidation');

const { UPLOADS_DIR } = require('../config/storage');

// Configure Multer storage in persistent DATA_DIR/uploads
const uploadsDir = UPLOADS_DIR;

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.doc', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(rawExt) ? rawExt : '.bin';
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'majarra-doc-' + uniqueSuffix + safeExt);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB Limit
  fileFilter: (req, file, cb) => {
    const cleanName = path.basename(file.originalname || '');
    const ext = path.extname(cleanName).toLowerCase();

    // Reject dangerous executable and script files unconditionally
    const dangerousExts = ['.exe', '.sh', '.php', '.phtml', '.js', '.ts', '.py', '.rb', '.pl', '.cgi', '.html', '.htm', '.svg', '.bat', '.cmd', '.vbs'];
    if (dangerousExts.includes(ext)) {
      return cb(new Error('نوع الملف غير مسموح به لأسباب أمنية.'));
    }

    if (ALLOWED_EXTENSIONS.has(ext) && ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('الملف المرفوع غير مدعوم. الصيغ المسموحة هي: PDF, PNG, JPG, JPEG, WEBP, DOC, DOCX بحجم أقصى 10 ميجابايت.'));
    }
  }
});

const handleUpload = (req, res, next) => {
  upload.single('attachment')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          code: 'FILE_TOO_LARGE',
          message: 'حجم الملف المرفق يتجاوز الحد الأقصى المسموح به (10 ميجابايت).'
        });
      }
      return res.status(400).json({
        success: false,
        code: 'INVALID_FILE',
        message: err.message || 'خطأ في معالجة الملف المرفق.'
      });
    }
    next();
  });
};

router.get('/calendar-events', publicController.getPublicCalendarEvents);
router.get('/calendar/public', publicController.getPublicCalendarSlots);
router.get('/public-calendar', publicController.getPublicCalendarSlots);
router.get('/events', publicController.getPublicCalendarEvents);
router.get('/all-bookings-sync', publicController.getAllBookingsSync);
router.get('/halls', publicController.getPublicHalls);
router.get('/settings', publicController.getPublicSettings);
router.get('/settings-stream', publicController.streamSettingsSSE);
router.get('/site-info', publicController.getPublicSettings);
router.get('/bio', publicController.getPublicBioData);
router.get('/bio-events', publicController.getPublicBioData);
router.get('/check-availability', publicController.checkAvailability);
router.post('/check-availability', publicController.checkAvailability);
router.post('/check-conflict', publicController.checkAvailability);
router.get('/track', publicController.trackBooking);
router.get('/track/:id', publicController.trackBooking);
router.get('/track-booking', publicController.trackBooking);
router.get('/track-booking/:id', publicController.trackBooking);
router.get('/bookings/track', publicController.trackBooking);
router.get('/bookings/track/:id', publicController.trackBooking);

// SSR Voucher HTML and PDF Endpoints
router.get('/:id/voucher', publicController.renderVoucherHTML);
router.get('/:id/voucher/pdf', publicController.downloadVoucherPDF);

// Public Dynamic Form/Event Definition (for Builder preview & fallbacks)
router.get(['/events/:id/details', '/forms/:id/details', '/events/:id', '/forms/:id'], bookingController.getEventByIdPublic);

// Public Booking Submission (with optional attachment file & Zod validation)
router.post('/', bookingSubmitLimiter, handleUpload, validateBookingInput, publicController.submitBooking);
router.post('/bookings', bookingSubmitLimiter, handleUpload, validateBookingInput, publicController.submitBooking);
router.post('/bookings/submit', bookingSubmitLimiter, handleUpload, validateBookingInput, publicController.submitBooking);

// Public Room Self-Checkin Routes
router.post('/events/self-checkin', selfCheckinLimiter, publicController.selfCheckinEvent);
router.post('/checkin', selfCheckinLimiter, publicController.selfCheckinEvent);
router.post('/events/:slug/register', eventRegistrationLimiter, publicController.registerForEvent);

module.exports = router;
