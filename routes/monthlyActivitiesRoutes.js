/* ==========================================================================
   MAJARRA COMMUNITY CENTER - MONTHLY ACTIVITIES & PREP CHECKLIST ROUTES
   - Respects existing RBAC permission system (owner, superadmin/admin, or events_forms/bookings_calendar permissions)
   ========================================================================== */

const express = require('express');
const router = express.Router();
const monthlyActivitiesController = require('../controllers/monthlyActivitiesController');
const { authenticateToken, requireModulePermission } = require('../middleware/authMiddleware');

router.use(authenticateToken);

// Activities CRUD
router.get('/', requireModulePermission('monthly_activities', 'view'), monthlyActivitiesController.getMonthlyActivities);
router.get('/:id', requireModulePermission('monthly_activities', 'view'), monthlyActivitiesController.getMonthlyActivityById);
router.post('/', requireModulePermission('monthly_activities', 'edit'), monthlyActivitiesController.createMonthlyActivity);
router.put('/:id', requireModulePermission('monthly_activities', 'edit'), monthlyActivitiesController.updateMonthlyActivity);
router.delete('/:id', requireModulePermission('monthly_activities', 'edit'), monthlyActivitiesController.deleteMonthlyActivity);

// Checklist Items CRUD
router.post('/:id/items', requireModulePermission('monthly_activities', 'edit'), monthlyActivitiesController.addChecklistItem);
router.put('/:id/items/:itemId', requireModulePermission('monthly_activities', 'edit'), monthlyActivitiesController.updateChecklistItem);
router.delete('/:id/items/:itemId', requireModulePermission('monthly_activities', 'edit'), monthlyActivitiesController.deleteChecklistItem);

module.exports = router;
