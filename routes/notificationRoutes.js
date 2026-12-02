const express = require('express');
const router = express.Router();
const { getNotifications, tandaiDibaca, tandaiSemuaDibaca } = require('../controllers/notificationController');

router.get('/', getNotifications);
router.patch('/read-all', tandaiSemuaDibaca);
router.patch('/:id/read', tandaiDibaca);

module.exports = router;
