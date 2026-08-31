/* ==========================================================================
   MAJARRA COMMUNITY CENTER - SUPER ADMIN SETTINGS ROUTES
   ========================================================================== */

const express = require('express');
const router = express.Router();
const settingsController = require('../controllers/settingsController');
const { authenticateToken, requireSuperAdmin } = require('../middleware/authMiddleware');

router.use(authenticateToken);
router.use(requireSuperAdmin); // Require Super Admin Role for all settings routes

router.get('/', settingsController.getSettings);
router.put('/halls', settingsController.updateHallsConfig);
router.put('/pins', settingsController.updatePins);
router.put('/phone', settingsController.updatePhone);
router.put('/email', settingsController.updateEmail);
router.put('/instagram', settingsController.updateInstagram);

module.exports = router;
