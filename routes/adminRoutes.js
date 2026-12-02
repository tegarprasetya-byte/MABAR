const express = require('express');
const router = express.Router();
const {
  validateProductModeration, validateKtmVerification, validatePlatformFee, validateReportDecision
} = require('../middleware/adminValidator');
const {
  getDashboard, getModerationProducts, moderateProduct, getKtmList, verifyKtm,
  getPlatformFee, updatePlatformFee, getReports, submitReportDecision
} = require('../controllers/adminController');

router.get('/dashboard', getDashboard);
router.get('/products', getModerationProducts);
router.patch('/products/:id/moderate', validateProductModeration, moderateProduct);
router.get('/ktm', getKtmList);
router.patch('/ktm/:id/verify', validateKtmVerification, verifyKtm);
router.get('/platform-fee', getPlatformFee);
router.put('/platform-fee', validatePlatformFee, updatePlatformFee);
router.get('/reports', getReports);
router.patch('/reports/:id/decision', validateReportDecision, submitReportDecision);

module.exports = router;
