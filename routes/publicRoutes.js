/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PUBLIC ROUTES
   ========================================================================== */

const express = require('express');
const router = express.Router();
const publicController = require('../controllers/publicController');
const { bookingSubmitLimiter } = require('../middleware/rateLimiter');

router.get('/calendar-events', publicController.getPublicCalendarEvents);
router.get('/halls', publicController.getPublicHalls);
router.post('/check-availability', publicController.checkAvailability);
router.post('/bookings', bookingSubmitLimiter, publicController.submitBooking);

module.exports = router;
