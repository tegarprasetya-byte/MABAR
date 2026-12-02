const express = require('express');
const router = express.Router();
const { validateChatMessage } = require('../middleware/communityValidator');
const { getConversations, startConversation, sendMessage, markAsRead } = require('../controllers/chatController');

router.get('/', getConversations);
router.post('/', startConversation);
router.post('/:id/messages', validateChatMessage, sendMessage);
router.patch('/:id/read', markAsRead);

module.exports = router;
