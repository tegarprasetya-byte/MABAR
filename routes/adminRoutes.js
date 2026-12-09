const express = require('express');
const router = express.Router();
const {
  validateProductModeration, validateKtmVerification, validateReportDecision
} = require('../middleware/adminValidator');
const {
  getDashboard, getModerationProducts, moderateProduct, getKtmList, verifyKtm,
  getReports, getReport, getUsers, getUser, getModerationProduct, submitReportDecision
} = require('../controllers/adminController');

router.get('/dashboard', getDashboard);
router.get('/products', getModerationProducts);
router.get('/products/:id', getModerationProduct);
router.patch('/products/:id/moderate', validateProductModeration, moderateProduct);
router.get('/ktm', getKtmList);
router.patch('/ktm/:id/verify', validateKtmVerification, verifyKtm);
router.get('/reports', getReports);
router.get('/reports/:id', getReport);
router.get('/users', getUsers);
router.get('/users/:id', getUser);
router.patch('/reports/:id/decision', validateReportDecision, submitReportDecision);

module.exports = router;
