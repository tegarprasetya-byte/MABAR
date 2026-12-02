const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const { validateProduct } = require('../middleware/productValidator');
const {
  getAllProducts, getProductById, createProduct, updateProduct, toggleProductStatus, deleteProduct
} = require('../controllers/productController');

router.get('/', getAllProducts);
router.get('/:id', getProductById);
router.post('/', upload.single('foto'), validateProduct, createProduct);
router.put('/:id', upload.single('foto'), validateProduct, updateProduct);
router.patch('/:id/status', toggleProductStatus);
router.delete('/:id', deleteProduct);

module.exports = router;
