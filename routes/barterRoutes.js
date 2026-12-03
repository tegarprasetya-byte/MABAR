const express = require('express');
const router = express.Router();
const { validateBarter, validateBarterAction } = require('../middleware/productValidator');
const { getAllBarters, createBarterOffer, respondBarterOffer, saveBarterCod, completeBarter } = require('../controllers/barterController');

router.get('/', getAllBarters);
router.post('/', validateBarter, createBarterOffer);
router.patch('/:id/respond', validateBarterAction, respondBarterOffer);
router.put('/:id/cod', saveBarterCod);
router.patch('/:id/complete', completeBarter);

module.exports = router;
