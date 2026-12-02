/* ==========================================================================
   MAJARRA COMMUNITY CENTER - ADMIN BOOKINGS ROUTES v2.0
   - RBAC: viewer/archiver can READ, superadmin can WRITE/DELETE
   ========================================================================== */

const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { authenticateToken, requireSuperAdmin, requireArchiver, requireAnyAuth, requireModulePermission } = require('../middleware/authMiddleware');

router.use(authenticateToken);

// ── READ routes: bookings or calendar view allowed
router.get('/', requireModulePermission(['bookings', 'calendar'], 'view'), bookingController.getAllBookings);
router.get('/stats', requireModulePermission(['bookings', 'calendar'], 'view'), bookingController.getStats);

// ── WRITE routes: requires bookings or calendar 'edit'
router.post('/manual', requireModulePermission(['bookings', 'calendar'], 'edit'), bookingController.createManualBooking);

// ── Event Engine READ: requires events 'view'
router.get('/events', requireModulePermission('events', 'view'), bookingController.getAllEventsAdmin);
router.get('/events/list', requireModulePermission('events', 'view'), bookingController.getAllEventsAdmin);
router.get('/events/registrations', requireModulePermission('archive', 'view'), bookingController.getEventRegistrationsAdmin);
router.get('/events/:id/registrations', requireModulePermission('archive', 'view'), bookingController.getEventRegistrationsAdmin);
router.get('/events/:id/details', requireModulePermission('events', 'view'), bookingController.getEventByIdAdmin);

// ── Event Engine WRITE: requires events 'edit'
router.post('/events', requireModulePermission('events', 'edit'), bookingController.createEventAdmin);
router.post('/events/create', requireModulePermission('events', 'edit'), bookingController.createEventAdmin);
router.put('/events/:id', requireModulePermission('events', 'edit'), bookingController.updateEventAdmin);
router.delete('/events/:id', requireModulePermission(['events', 'archive'], 'edit'), bookingController.deleteEventAdmin);

// ── Archive Registrations (Digital Archive Module):
router.get('/events/:id/export', requireModulePermission('archive', 'view'), bookingController.exportEventRegistrationsCSV);
router.put('/events/registrations/:id/status', requireModulePermission('archive', 'edit'), bookingController.updateEventRegistrationStatus);
router.put('/events/registrations/:id/attendance', requireModulePermission('archive', 'edit'), bookingController.updateEventAttendance);
router.put('/events/registrations/:id/notes', requireModulePermission('archive', 'edit'), bookingController.updateEventRegistrationNotes);
router.post('/events/registrations/checkin-code', requireModulePermission('archive', 'edit'), bookingController.checkinByCode);
router.post('/events/registrations/manual', requireModulePermission('archive', 'edit'), bookingController.createManualEventRegistration);
router.delete('/events/registrations/:id', requireModulePermission('archive', 'edit'), bookingController.deleteEventRegistration);

// ── Booking CRUD: read=bookings/calendar view, write/delete=bookings edit
router.get('/:id', requireModulePermission(['bookings', 'calendar'], 'view'), bookingController.getBookingById);
router.put('/:id/status', requireModulePermission('bookings', 'edit'), bookingController.updateBookingStatus);
router.put('/:id/coordinator-contact', requireModulePermission('bookings', 'edit'), bookingController.toggleCoordinatorContact);
router.put('/:id', requireModulePermission('bookings', 'edit'), bookingController.updateBookingDetails);
router.delete('/:id', requireModulePermission('bookings', 'edit'), bookingController.deleteBooking);

module.exports = router;
