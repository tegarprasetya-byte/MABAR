const express = require('express');
const router = express.Router();
const { validateBarter, validateBarterAction } = require('../middleware/productValidator');
const { getAllBarters, createBarterOffer, respondBarterOffer, saveBarterCod } = require('../controllers/barterController');

router.get('/', getAllBarters);
router.post('/', validateBarter, createBarterOffer);
router.patch('/:id/respond', validateBarterAction, respondBarterOffer);
router.put('/:id/cod', saveBarterCod);

module.exports = router;
