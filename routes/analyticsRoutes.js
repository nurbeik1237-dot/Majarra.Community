/* ==========================================================================
   MAJARRA COMMUNITY CENTER - ADMIN ANALYTICS ROUTER
   ========================================================================== */

const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');
const { authenticateToken, requireModulePermission } = require('../middleware/authMiddleware');

router.get('/overview', authenticateToken, requireModulePermission(['dashboard', 'bookings', 'calendar'], 'view'), analyticsController.getAnalyticsOverview);

module.exports = router;
