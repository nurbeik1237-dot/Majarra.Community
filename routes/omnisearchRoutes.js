/* ==========================================================================
   MAJARRA COMMUNITY CENTER - OMNISEARCH ROUTES v3.0
   ========================================================================== */

const express = require('express');
const router = express.Router();
const omnisearchController = require('../controllers/omnisearchController');
const { authenticateToken } = require('../middleware/authMiddleware');

// Protected: All logged in admins (any role) can use omnisearch
router.get('/', authenticateToken, omnisearchController.search);

module.exports = router;
