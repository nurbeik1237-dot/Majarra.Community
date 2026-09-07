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
const { bookingSubmitLimiter } = require('../middleware/rateLimiter');

// Configure Multer storage
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, 'majarra-doc-' + uniqueSuffix + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB Limit
});

router.get('/calendar-events', publicController.getPublicCalendarEvents);
router.get('/all-bookings-sync', publicController.getAllBookingsSync);
router.get('/halls', publicController.getPublicHalls);
router.get('/settings', publicController.getPublicSettings);
router.get('/bio', publicController.getPublicBioData);
router.get('/check-availability', publicController.checkAvailability);
router.post('/check-availability', publicController.checkAvailability);
router.get('/track/:id', publicController.trackBooking);

// Public Booking Submission (with optional attachment file)
router.post('/', bookingSubmitLimiter, upload.single('attachment'), publicController.submitBooking);
router.post('/bookings', bookingSubmitLimiter, upload.single('attachment'), publicController.submitBooking);

module.exports = router;
