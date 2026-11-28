/* ==========================================================================
   MAJARRA COMMUNITY CENTER - COMMUNITY MEMBERS CRM ROUTES v2.0
   - RBAC protected: digital_archive view & edit permissions
   ========================================================================== */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/communityMembersController');
const { authenticateToken, requireModulePermission } = require('../middleware/authMiddleware');

router.use(authenticateToken);

// List & Export (Archive Module: View)
router.get('/', requireModulePermission('archive', 'view'), controller.getCommunityMembers);
router.get('/export', requireModulePermission('archive', 'view'), controller.exportCommunityMembersCSV);
router.get('/attendance-log/export', requireModulePermission('archive', 'view'), controller.exportAttendanceLogsCSV);
router.get('/attendance-log', requireModulePermission('archive', 'view'), controller.getAttendanceLogs);
router.post('/attendance-log', requireModulePermission('archive', 'edit'), controller.createAttendanceLogEntry);
router.put('/attendance-log/:id', requireModulePermission('archive', 'edit'), controller.updateAttendanceLogEntry);
router.delete('/attendance-log/:id', requireModulePermission('archive', 'edit'), controller.deleteAttendanceLogEntry);
router.get('/monthly-dashboard', requireModulePermission('archive', 'view'), controller.getMonthlyDashboard);
router.get('/:id/history', requireModulePermission('archive', 'view'), controller.getMemberHistory);

// Non-Members Archive & Promotion (Archive Module)
router.get('/non-members', requireModulePermission('archive', 'view'), controller.getNonMembersArchive);
router.post('/promote', requireModulePermission('archive', 'edit'), controller.promoteToCommunityMember);

// Manual or triggerable auto-sync & enrichment (Archive Module: Edit)
router.post('/sync', requireModulePermission('archive', 'edit'), async (req, res, next) => {
  try {
    await controller.autoEnrichCommunityMembers();
    res.json({ success: true, message: 'تمت مزامنة واستكمال بيانات الأعضاء التلقائية بنجاح' });
  } catch (err) {
    next(err);
  }
});

// Create, Update, Delete (Archive Module: Edit)
router.post('/', requireModulePermission('archive', 'edit'), controller.createCommunityMember);
router.put('/:id', requireModulePermission('archive', 'edit'), controller.updateCommunityMember);
router.delete('/:id', requireModulePermission('archive', 'edit'), controller.deleteCommunityMember);

module.exports = router;
