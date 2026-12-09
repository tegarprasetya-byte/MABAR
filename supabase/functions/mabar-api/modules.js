import * as crypto from 'node:crypto';
import { controllers } from './controllers.js';
import { support } from './support.js';
const factories = {...controllers,...support,
"routes/adminRoutes": function(require,module,exports,process) {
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

},
"routes/authRoutes": function(require,module,exports,process) {
const express = require('express');
const router = express.Router();
const uploadKtm = require('../middleware/uploadMiddleware');
const { requireAuth } = require('../middleware/authGuard');
const { validateRegister, validateLogin, validateResetEmail, validateResetPassword } = require('../middleware/authValidator');
const { register, login, me } = require('../controllers/authController');

router.post('/register', uploadKtm.single('ktm'), validateRegister, register);
router.post('/login', validateLogin, login);
const { requestCode, resetPassword } = require('../controllers/passwordResetController');
router.post('/reset-password/request', validateResetEmail, requestCode);
router.post('/reset-password', validateResetEmail, validateResetPassword, resetPassword);
router.get('/me', requireAuth, me);

module.exports = router;

},
"routes/barterRoutes": function(require,module,exports,process) {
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

},
"routes/notificationRoutes": function(require,module,exports,process) {
const express = require('express');
const router = express.Router();
const { getNotifications, tandaiDibaca, tandaiSemuaDibaca } = require('../controllers/notificationController');

router.get('/', getNotifications);
router.patch('/read-all', tandaiSemuaDibaca);
router.patch('/:id/read', tandaiDibaca);

module.exports = router;

},
"routes/chatRoutes": function(require,module,exports,process) {
const express = require('express');
const router = express.Router();
const { validateChatMessage } = require('../middleware/communityValidator');
const { getConversations, startConversation, sendMessage, markAsRead } = require('../controllers/chatController');

router.get('/', getConversations);
router.post('/', startConversation);
router.post('/:id/messages', validateChatMessage, sendMessage);
router.patch('/:id/read', markAsRead);

module.exports = router;

},
"routes/productRoutes": function(require,module,exports,process) {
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

},
"routes/orderRoutes": function(require,module,exports,process) {
const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const { validateOrderCreate, validatePayment, validateCodSchedule } = require('../middleware/orderValidator');
const {
  createOrder, getOrderById, submitPayment, cancelOrder, saveCodSchedule, requestCodChange, completeOrder
} = require('../controllers/orderController');

router.post('/', validateOrderCreate, createOrder);
router.get('/:id', getOrderById);
router.put('/:id/payment', upload.single('buktiBayar'), validatePayment, submitPayment);
router.put('/:id/schedule', validateCodSchedule, saveCodSchedule);
router.patch('/:id/schedule/change-request', requestCodChange);
router.patch('/:id/cancel', cancelOrder);
router.patch('/:id/complete', completeOrder);

module.exports = router;

},
"routes/reportRoutes": function(require,module,exports,process) {
const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const { validateReport } = require('../middleware/communityValidator');
const { createReport } = require('../controllers/reportController');

router.post('/', upload.array('bukti', 5), validateReport, createReport);

module.exports = router;

},
"routes/profileRoutes": function(require,module,exports,process) {
const express = require('express');
const router = express.Router();
const { validateProfileUpdate } = require('../middleware/communityValidator');
const { getProfileAndTransactions, updateProfile } = require('../controllers/profileController');

router.get('/', getProfileAndTransactions);
const upload = require('../middleware/uploadMiddleware');
router.put('/', validateProfileUpdate, upload.single('fotoProfil'), updateProfile);

module.exports = router;

},
};

export function loadModules({db,storage,authSecret,environment}) {
 const cache = Object.create(null);
 const special = {
   'crypto':crypto,
   'config/db':db,
   'config/env':{authSecret},
   'config/storage':storage,
   'middleware/uploadMiddleware':storage.middleware,
   'express':{Router(){const routes=[];const router={routes};for(const method of ['get','post','put','patch','delete'])router[method]=(pattern,...handlers)=>{routes.push({method:method.toUpperCase(),pattern,handlers});return router};return router}}
 };
 const process={env:environment};
 function resolve(from,request){
   if(!request.startsWith('.'))return request;
   const p=from.split('/');p.pop();
   for(const s of request.split('/')){if(s==='..')p.pop();else if(s!=='.')p.push(s)}
   return p.join('/').replace(/\.js$/,'');
 }
 function load(id){
   if(Object.prototype.hasOwnProperty.call(special,id))return special[id];
   if(cache[id])return cache[id].exports;
   if(!factories[id])throw Error('Unknown module '+id);
   const m={exports:{}};cache[id]=m;
   factories[id](request=>load(resolve(id,request)),m,m.exports,process);
   return m.exports;
 }
 return load;
}
export const routeGroups = [
 ['auth','authRoutes'],['products','productRoutes'],['orders','orderRoutes'],['barters','barterRoutes'],['chats','chatRoutes'],['profile','profileRoutes'],['reports','reportRoutes'],['admin','adminRoutes'],['notifications','notificationRoutes']
];
