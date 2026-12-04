const express = require('express');
const router = express.Router();
const {
  validateProductModeration, validateKtmVerification, validateReportDecision
} = require('../middleware/adminValidator');
const {
  getDashboard, getModerationProducts, moderateProduct, getKtmList, verifyKtm,
  getReports, submitReportDecision
} = require('../controllers/adminController');

router.get('/dashboard', getDashboard);
router.get('/products', getModerationProducts);
router.patch('/products/:id/moderate', validateProductModeration, moderateProduct);
router.get('/ktm', getKtmList);
router.patch('/ktm/:id/verify', validateKtmVerification, verifyKtm);
router.get('/reports', getReports);
router.patch('/reports/:id/decision', validateReportDecision, submitReportDecision);

module.exports = router;
