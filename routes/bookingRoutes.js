/* ==========================================================================
   MAJARRA COMMUNITY CENTER - ADMIN BOOKINGS ROUTES
   ========================================================================== */

const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { authenticateToken } = require('../middleware/authMiddleware');

router.use(authenticateToken); // Protect all routes below with JWT

router.get('/', bookingController.getAllBookings);
router.get('/stats', bookingController.getStats);
router.get('/:id', bookingController.getBookingById);
router.post('/manual', bookingController.createManualBooking);
router.put('/:id/status', bookingController.updateBookingStatus);
router.put('/:id', bookingController.updateBookingDetails);
router.delete('/:id', bookingController.deleteBooking);

module.exports = router;
