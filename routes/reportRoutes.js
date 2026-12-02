const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const { validateReport } = require('../middleware/communityValidator');
const { createReport } = require('../controllers/reportController');

router.post('/', upload.array('bukti', 5), validateReport, createReport);

module.exports = router;
