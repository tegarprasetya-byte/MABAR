const express = require('express');
const path = require('path');
const fs = require('fs');
const { port } = require('./config/env');
const { requireAuth, requireAdmin } = require('./middleware/authGuard');

const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const barterRoutes = require('./routes/barterRoutes');
const orderRoutes = require('./routes/orderRoutes');
const reportRoutes = require('./routes/reportRoutes');
const chatRoutes = require('./routes/chatRoutes');
const profileRoutes = require('./routes/profileRoutes');
const adminRoutes = require('./routes/adminRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

const app = express();
const preview = process.env.MABAR_PREVIEW_MODE === '1';
if (process.env.NODE_ENV === 'production' && !preview && (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32 || !process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_NAME)) throw new Error('Production requires a strong AUTH_SECRET and configured MySQL database');
app.get('/health', (req,res) => res.json({status:'ok',mode:preview?'preview':'application'}));
app.use((req,res,next) => { if (preview && (req.path.toLowerCase().startsWith('/api/') || req.path.toLowerCase().startsWith('/uploads/'))) return res.status(503).json({success:false,message:'MABAR sedang dalam mode preview. Database dan fitur akun belum diaktifkan.'}); next(); });

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, 'public')));
app.get('/uploads/:filename', require('./controllers/uploadAccessController').accessUpload);

app.get('/', (req, res) => {
  res.redirect('/login.html');
});

// Publik: register, login, reset password
app.use('/api/auth', authRoutes);

// Semua endpoint di bawah ini wajib login
app.use('/api', requireAuth);
app.use('/api/products', productRoutes);
app.use('/api/barters', barterRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', requireAdmin, adminRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan.' });
});

app.use((err, req, res, next) => {
  const isUploadError = err.name === 'MulterError';
  const status = err.status || (isUploadError ? 400 : 500);
  if (status >= 500) console.error(err);

  res.status(status).json({
    success: false,
    message:
      status >= 500
        ? 'Terjadi kesalahan pada server. Coba lagi sebentar.'
        : err.code === 'LIMIT_FILE_SIZE'
          ? 'Ukuran file maksimal 5 MB.'
          : err.message || 'Permintaan tidak valid.'
  });
});

app.listen(port, () => {
  console.log(`Server MABAR berjalan di http://localhost:${port}`);
});
