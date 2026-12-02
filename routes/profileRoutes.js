const express = require('express');
const router = express.Router();
const { validateProfileUpdate } = require('../middleware/communityValidator');
const { getProfileAndTransactions, updateProfile } = require('../controllers/profileController');

router.get('/', getProfileAndTransactions);
router.put('/', validateProfileUpdate, updateProfile);

module.exports = router;
