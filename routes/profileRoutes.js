const express = require('express');
const router = express.Router();
const { validateProfileUpdate } = require('../middleware/communityValidator');
const { getProfileAndTransactions, updateProfile } = require('../controllers/profileController');

router.get('/', getProfileAndTransactions);
const upload = require('../middleware/uploadMiddleware');
router.put('/', upload.single('fotoProfil'), validateProfileUpdate, updateProfile);

module.exports = router;
