/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PC WORKSTATIONS API ROUTES
   - Public Booking, Availability, and Cancellation
   - Admin Approval, Live Monitoring, Maintenance, and Settings
   ========================================================================== */

const express = require('express');
const router = express.Router();
const pcBookingController = require('../controllers/pcBookingController');
const { authenticateToken } = require('../middleware/authMiddleware');

// 1. PUBLIC ROUTES
// GET /availability
router.get('/availability', pcBookingController.getPublicAvailability);

// POST /book
router.post('/book', pcBookingController.createPublicBooking);

// POST /cancel
router.post('/cancel', pcBookingController.cancelPublicBooking);

// 2. ADMIN PROTECTED ROUTES
// Live Monitor
router.get('/live-monitor', authenticateToken, pcBookingController.getLiveStationsMonitor);
router.get('/stations/status', authenticateToken, pcBookingController.getLiveStationsMonitor);
router.get('/admin/stations/status', authenticateToken, pcBookingController.getLiveStationsMonitor);

// Bookings List
router.get('/bookings', authenticateToken, pcBookingController.getAdminPcBookings);
router.get('/admin/bookings', authenticateToken, pcBookingController.getAdminPcBookings);

// Approve
router.post('/booking/:id/approve', authenticateToken, pcBookingController.approvePcBooking);
router.post('/bookings/:id/approve', authenticateToken, pcBookingController.approvePcBooking);
router.post('/admin/bookings/:id/approve', authenticateToken, pcBookingController.approvePcBooking);

// Reject
router.post('/booking/:id/reject', authenticateToken, pcBookingController.rejectPcBooking);
router.post('/bookings/:id/reject', authenticateToken, pcBookingController.rejectPcBooking);
router.post('/admin/bookings/:id/reject', authenticateToken, pcBookingController.rejectPcBooking);

// Release Slot
router.post('/booking/:id/release', authenticateToken, pcBookingController.releasePcSlot);
router.post('/bookings/:id/release', authenticateToken, pcBookingController.releasePcSlot);
router.post('/admin/bookings/:id/release', authenticateToken, pcBookingController.releasePcSlot);

// Direct Booking (Reception)
router.post('/direct-booking', authenticateToken, pcBookingController.directBookAdmin);
router.post('/bookings/direct-book', authenticateToken, pcBookingController.directBookAdmin);
router.post('/admin/bookings/direct-book', authenticateToken, pcBookingController.directBookAdmin);

// Delete Booking
router.delete('/booking/:id', authenticateToken, pcBookingController.deletePcBooking);
router.delete('/bookings/:id', authenticateToken, pcBookingController.deletePcBooking);
router.delete('/admin/bookings/:id', authenticateToken, pcBookingController.deletePcBooking);

// Maintenance Mode
router.post('/station/:id/maintenance', authenticateToken, pcBookingController.toggleMaintenanceMode);
router.put('/stations/maintenance', authenticateToken, pcBookingController.toggleMaintenanceMode);
router.put('/admin/stations/maintenance', authenticateToken, pcBookingController.toggleMaintenanceMode);

// Settings
router.get('/settings', authenticateToken, pcBookingController.getPcSettings);
router.post('/settings', authenticateToken, pcBookingController.updatePcSettings);
router.put('/settings', authenticateToken, pcBookingController.updatePcSettings);
router.get('/admin/settings', authenticateToken, pcBookingController.getPcSettings);
router.put('/admin/settings', authenticateToken, pcBookingController.updatePcSettings);

module.exports = router;
