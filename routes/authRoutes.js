/* ==========================================================================
   MAJARRA COMMUNITY CENTER - AUTH ROUTES
   ========================================================================== */

const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authLimiter } = require('../middleware/rateLimiter');
const { authenticateToken } = require('../middleware/authMiddleware');

router.post('/staff-login', authLimiter, authController.staffLogin);
router.post('/super-login', authLimiter, authController.superLogin);
router.get('/me', authenticateToken, authController.getMe);

module.exports = router;
