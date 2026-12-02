/* ==========================================================================
   MAJARRA COMMUNITY CENTER - SUPER ADMIN SETTINGS ROUTES v2.0
   - RBAC: superadmin-only for writes, archiver/viewer for reads
   ========================================================================== */

const express = require('express');
const router = express.Router();
const settingsController = require('../controllers/settingsController');
const { authenticateToken, requireSuperAdmin, requireArchiver, requireModulePermission, isOwnerEmail } = require('../middleware/authMiddleware');

router.use(authenticateToken);

// ── READ operations: settings view required
router.get('/', requireModulePermission('settings', 'view'), settingsController.getSettings);
router.get('/unified', requireModulePermission('settings', 'view'), settingsController.getUnifiedSettings);
router.get('/site-info', requireModulePermission('settings', 'view'), settingsController.getSettings);
router.get('/policies', requireModulePermission('settings', 'view'), settingsController.getSettings);
router.get('/booking-fields', requireModulePermission(['settings', 'halls'], 'view'), settingsController.getBookingFields);
router.get('/recurring-coordination', requireModulePermission(['settings', 'halls'], 'view'), settingsController.getRecurringCoordination);

// ── READ operations: halls & pricing
router.get('/halls', requireModulePermission('halls', 'view'), settingsController.getHallsConfig);

router.get('/history/:groupKey', requireModulePermission('settings', 'view'), settingsController.getSettingHistoryApi);

// ── WRITE operations: halls & pricing
router.put('/unified', requireModulePermission('settings', 'edit'), settingsController.updateUnifiedSettings);
router.put('/group/:groupKey', requireModulePermission('settings', 'edit'), settingsController.updateSettingGroupApi);
router.post('/rollback', requireModulePermission('settings', 'edit'), settingsController.rollbackSettingApi);
router.put('/halls', requireModulePermission('halls', 'edit'), settingsController.updateHallsConfig);
router.put('/pricing-matrix', requireModulePermission('halls', 'edit'), settingsController.updatePricingMatrix);
router.put('/booking-fields', requireModulePermission(['settings', 'halls'], 'edit'), settingsController.updateBookingFields);
router.put('/recurring-coordination', requireModulePermission(['settings', 'halls'], 'edit'), settingsController.updateRecurringCoordination);
router.put('/packages', requireModulePermission('halls', 'edit'), settingsController.updatePackagesConfig);
router.put('/site-info', requireModulePermission('settings', 'edit'), settingsController.updateSiteConfig);
router.put('/operating-hours', requireModulePermission('settings', 'edit'), settingsController.updateOperatingHours);
router.put('/policies', requireModulePermission('settings', 'edit'), settingsController.updatePoliciesConfig);
router.put('/forms', requireModulePermission('events', 'edit'), settingsController.updateFormsConfig);
router.put('/pins', requireModulePermission('settings', 'edit'), settingsController.updatePins);
router.put('/phone', requireModulePermission('settings', 'edit'), settingsController.updatePhone);
router.put('/email', requireModulePermission('settings', 'edit'), settingsController.updateEmail);
router.put('/instagram', requireModulePermission('settings', 'edit'), settingsController.updateInstagram);

// ── Bio Hub (bio module)
router.get('/bio', requireModulePermission('bio', 'view'), settingsController.getBioAdminData);
router.put('/bio/profile', requireModulePermission('bio', 'edit'), settingsController.updateBioProfile);
router.post('/bio/links', requireModulePermission('bio', 'edit'), settingsController.addBioLink);
router.put('/bio/links/:id', requireModulePermission('bio', 'edit'), settingsController.updateBioLink);
router.delete('/bio/links/:id', requireModulePermission('bio', 'edit'), settingsController.deleteBioLink);
router.get('/bio-events', requireModulePermission('bio', 'view'), settingsController.getBioAdminData);
router.post('/bio-events', requireModulePermission('bio', 'edit'), settingsController.addBioEvent);
router.post('/bio/events', requireModulePermission('bio', 'edit'), settingsController.addBioEvent);
router.put('/bio/events/:id', requireModulePermission('bio', 'edit'), settingsController.updateBioEvent);
router.delete('/bio/events/:id', requireModulePermission('bio', 'edit'), settingsController.deleteBioEvent);
router.delete('/bio-events/:id', requireModulePermission('bio', 'edit'), settingsController.deleteBioEvent);

// ── Backup (settings module)
router.get('/backup/info', requireModulePermission('settings', 'view'), settingsController.getBackupInfo);
router.post('/backup/generate', requireModulePermission('settings', 'edit'), settingsController.generateBackupZip);
router.get('/backup/download', requireModulePermission('settings', 'edit'), settingsController.downloadBackupZip);
router.post('/backup/restore', requireModulePermission('settings', 'edit'), settingsController.restoreBackup);

module.exports = router;
