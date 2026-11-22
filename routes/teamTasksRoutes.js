/* ==========================================================================
   MAJARRA COMMUNITY CENTER - TEAM TASKS & COORDINATION HUB ROUTES
   ========================================================================== */

const express = require('express');
const router = express.Router();
const teamTasksController = require('../controllers/teamTasksController');
const { authenticateToken, requireModulePermission } = require('../middleware/authMiddleware');

router.use(authenticateToken);

router.get('/', requireModulePermission('dashboard', 'view'), teamTasksController.getTeamTasksDashboard);
router.put('/center-status', requireModulePermission('dashboard', 'edit'), teamTasksController.updateCenterStatusMode);
router.post('/', requireModulePermission('dashboard', 'edit'), teamTasksController.createTeamTask);
router.put('/:id', requireModulePermission('dashboard', 'edit'), teamTasksController.updateTeamTask);
router.delete('/completed/all', requireModulePermission('dashboard', 'edit'), teamTasksController.clearCompletedTeamTasks);
router.delete('/:id', requireModulePermission('dashboard', 'edit'), teamTasksController.deleteTeamTask);

module.exports = router;
