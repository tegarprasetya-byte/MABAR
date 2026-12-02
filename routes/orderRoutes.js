const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const { validateOrderCreate, validatePayment, validateCodSchedule } = require('../middleware/orderValidator');
const {
  createOrder, getOrderById, submitPayment, confirmPayment, cancelOrder, saveCodSchedule, completeOrder
} = require('../controllers/orderController');

router.post('/', validateOrderCreate, createOrder);
router.get('/:id', getOrderById);
router.put('/:id/payment', upload.single('buktiBayar'), validatePayment, submitPayment);
router.put('/:id/schedule', validateCodSchedule, saveCodSchedule);
router.patch('/:id/confirm-payment', confirmPayment);
router.patch('/:id/cancel', cancelOrder);
router.patch('/:id/complete', completeOrder);

module.exports = router;
