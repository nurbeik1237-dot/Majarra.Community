/* ==========================================================================
   MAJARRA COMMUNITY CENTER - AI EXECUTIVE ASSISTANT ROUTES
   - Per-user conversation management & streaming/chat
   - Gemini Function Calling & execution
   - Protected with authenticateToken
   ========================================================================== */

const express = require('express');
const router = express.Router();
const aiAssistantController = require('../controllers/aiAssistantController');
const { authenticateToken } = require('../middleware/authMiddleware');

router.use(authenticateToken);

// 1. Conversation Management (Per User)
router.get('/conversations', aiAssistantController.listConversations);
router.post('/conversations', aiAssistantController.createConversation);
router.get('/conversations/:id', aiAssistantController.getConversation);
router.put('/conversations/:id/title', aiAssistantController.renameConversation);
router.delete('/conversations/:id', aiAssistantController.deleteConversation);

// 2. Chat & Execution
router.post('/chat', aiAssistantController.chat);
router.post('/confirm-action', aiAssistantController.confirmAction);

// 3. High-Quality Natural Female Arabic Voice (TTS)
router.post('/tts', aiAssistantController.synthesizeSpeech);
router.get('/tts', aiAssistantController.synthesizeSpeech);

// 4. Central API Key Settings (Owner Only)
router.get('/settings/key-status', aiAssistantController.getApiKeyStatus);
router.get('/key-status', aiAssistantController.getApiKeyStatus);
router.post('/settings/save-key', aiAssistantController.saveApiKey);
router.post('/save-key', aiAssistantController.saveApiKey);
router.post('/settings/test-key', aiAssistantController.testApiKey);
router.post('/test-key', aiAssistantController.testApiKey);

module.exports = router;
