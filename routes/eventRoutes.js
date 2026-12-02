/* ==========================================================================
   MAJARRA COMMUNITY CENTER - ADMIN DYNAMIC EVENTS (FORM BUILDER) ROUTES v2.0
   - RBAC protected: read/export = archiver+, write/delete = superadmin
   ========================================================================== */

const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { authenticateToken, requireSuperAdmin, requireArchiver, requireAnyAuth, requireModulePermission } = require('../middleware/authMiddleware');

router.use(authenticateToken);

// Event READ routes
router.get(['/', '/list', '/events', '/events/list'], requireModulePermission('events', 'view'), bookingController.getAllEventsAdmin);
router.get(['/registrations', '/events/registrations'], requireModulePermission('archive', 'view'), bookingController.getEventRegistrationsAdmin);

// Registration status & attendance WRITE routes (archive 'edit' required)
router.put(['/registrations/:id/status', '/events/registrations/:id/status'], requireModulePermission('archive', 'edit'), bookingController.updateEventRegistrationStatus);
router.post(['/registrations/:id/status', '/events/registrations/:id/status'], requireModulePermission('archive', 'edit'), bookingController.updateEventRegistrationStatus);
router.put(['/registrations/:id/attendance', '/events/registrations/:id/attendance'], requireModulePermission('archive', 'edit'), bookingController.updateEventAttendance);
router.put(['/registrations/:id/notes', '/events/registrations/:id/notes'], requireModulePermission('archive', 'edit'), bookingController.updateEventRegistrationNotes);
router.post(['/registrations/checkin-code', '/events/registrations/checkin-code', '/checkin-code'], requireModulePermission('archive', 'edit'), bookingController.checkinByCode);
router.post(['/registrations/manual', '/events/registrations/manual', '/:id/registrations/manual'], requireModulePermission('archive', 'edit'), bookingController.createManualEventRegistration);
router.delete(['/registrations/:id', '/events/registrations/:id'], requireModulePermission('archive', 'edit'), bookingController.deleteEventRegistration);

// Event ID specific routes
router.get(['/:id/registrations', '/events/:id/registrations'], requireModulePermission('archive', 'view'), bookingController.getEventRegistrationsAdmin);
router.get(['/:id/details', '/events/:id/details'], requireModulePermission('events', 'view'), bookingController.getEventByIdAdmin);
router.get(['/:id/export', '/events/:id/export', '/:id/export-csv', '/events/:id/export-csv'], requireModulePermission('archive', 'view'), bookingController.exportEventRegistrationsCSV);

// Event Management CRUD (events 'edit' required)
router.post(['/', '/create', '/events', '/events/create'], requireModulePermission('events', 'edit'), bookingController.createEventAdmin);
router.put(['/:id', '/events/:id'], requireModulePermission('events', 'edit'), bookingController.updateEventAdmin);
router.delete(['/:id', '/events/:id'], requireModulePermission(['events', 'archive'], 'edit'), bookingController.deleteEventAdmin);

module.exports = router;
