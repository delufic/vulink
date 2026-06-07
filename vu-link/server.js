const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const session = require('express-session');
const multer = require('multer');
const fs = require('fs');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// اطمینان از وجود پوشه‌های آپلود
const uploadDirs = ['./uploads', './uploads/avatars', './uploads/covers', './uploads/portfolio'];
uploadDirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
});

// تنظیمات موتور قالب (HTML ساده)
app.use(express.static('public'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'vu-link-secret-key',
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 } // 7 روز
}));

// اتصال به دیتابیس
mongoose.connect('mongodb://localhost:27017/vulink', {
    useNewUrlParser: true,
    useUnifiedTopology: true
}).then(() => {
    console.log('✅ Connected to MongoDB');
}).catch(err => {
    console.error('❌ MongoDB connection error:', err);
});

// ================ مدل‌ها ================

// مدل کاربر
const UserSchema = new mongoose.Schema({
    phone: { type: String, required: true, unique: true },
    name: { type: String, default: '' },
    bio: { type: String, default: '' },
    address: { type: String, default: '' },
    cardNumber: { type: String, default: '' },
    avatar: { type: String, default: '/images/default-avatar.png' },
    cover: { type: String, default: '' },
    username: { type: String, required: true, unique: true },
    subscription: { 
        type: String, 
        enum: ['free', 'premium'], 
        default: 'free' 
    },
    subscriptionExpiry: { type: Date, default: null },
    socialLinks: {
        bale: { type: String, default: '' },
        eita: { type: String, default: '' },
        rubika: { type: String, default: '' },
        soroush: { type: String, default: '' },
        aparat: { type: String, default: '' },
        gap: { type: String, default: '' },
        shad: { type: String, default: '' },
        telegram: { type: String, default: '' },
        instagram: { type: String, default: '' }
    },
    createdAt: { type: Date, default: Date.now }
});

// مدل لینک‌های مفید
const LinkSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    url: { type: String, required: true },
    order: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now }
});

// مدل نمونه کار
const PortfolioSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['image', 'video'], required: true },
    filePath: { type: String, required: true },
    title: { type: String, default: '' },
    order: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now }
});

// مدل بوکینگ
const BookingSchema = new mongoose.Schema({
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    customerPhone: { type: String, required: true },
    customerName: { type: String, default: 'مهمان' },
    date: { type: String, required: true }, // YYYY-MM-DD
    time: { type: String, required: true }, // HH:MM
    status: { 
        type: String, 
        enum: ['pending', 'confirmed', 'cancelled', 'completed'], 
        default: 'pending' 
    },
    note: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', UserSchema);
const Link = mongoose.model('Link', LinkSchema);
const Portfolio = mongoose.model('Portfolio', PortfolioSchema);
const Booking = mongoose.model('Booking', BookingSchema);

// ================ تنظیمات آپلود ================
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (file.fieldname === 'avatar') {
            cb(null, './uploads/avatars');
        } else if (file.fieldname === 'cover') {
            cb(null, './uploads/covers');
        } else {
            cb(null, './uploads/portfolio');
        }
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 30 * 1024 * 1024 }, // 30MB max
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif|mp4|mov/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('فقط تصاویر و فیلم‌ها مجاز هستند'));
        }
    }
});

// ================ روت‌ها ================

// صفحه اصلی - ورود
app.get('/', (req, res) => {
    if (req.session.userId) {
        res.redirect('/dashboard');
    } else {
        res.sendFile(path.join(__dirname, 'views', 'login.html'));
    }
});

// ارسال کد تایید (نسخه تستی)
app.post('/send-otp', async (req, res) => {
    const { phone } = req.body;
    req.session.otpPhone = phone;
    req.session.otpCode = '12345'; // کد تستی
    res.json({ success: true, message: 'کد تایید 12345 ارسال شد' });
});

// تایید کد
app.post('/verify-otp', async (req, res) => {
    const { code } = req.body;
    
    if (code === '12345' && req.session.otpPhone) {
        let user = await User.findOne({ phone: req.session.otpPhone });
        
        if (!user) {
            // ساخت یوزر جدید با یوزرنیم خودکار
            const username = 'user_' + Math.random().toString(36).substr(2, 8);
            user = new User({
                phone: req.session.otpPhone,
                username: username
            });
            await user.save();
        }
        
        req.session.userId = user._id;
        req.session.username = user.username;
        res.json({ success: true, redirect: '/dashboard' });
    } else {
        res.json({ success: false, message: 'کد نادرست است' });
    }
});

// خروج
app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

// پنل کاربری
app.get('/dashboard', async (req, res) => {
    if (!req.session.userId) return res.redirect('/');
    
    const user = await User.findById(req.session.userId);
    const links = await Link.find({ userId: req.session.userId }).sort('order');
    const portfolio = await Portfolio.find({ userId: req.session.userId }).sort('order');
    const bookings = await Booking.find({ businessId: req.session.userId }).sort('-createdAt');
    
    const stats = {
        totalLinks: links.length,
        totalPortfolio: portfolio.length,
        totalBookings: bookings.length
    };
    
    res.sendFile(path.join(__dirname, 'views', 'dashboard.html'));
});

// دریافت اطلاعات کاربر برای API
app.get('/api/user', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const user = await User.findById(req.session.userId);
    const links = await Link.find({ userId: req.session.userId }).sort('order');
    const portfolio = await Portfolio.find({ userId: req.session.userId }).sort('order');
    
    res.json({ user, links, portfolio });
});

// بروزرسانی پروفایل
app.post('/api/profile', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const { name, bio, address, cardNumber, socialLinks } = req.body;
    
    await User.findByIdAndUpdate(req.session.userId, {
        name, bio, address, cardNumber,
        socialLinks: socialLinks || {}
    });
    
    res.json({ success: true });
});

// بروزرسانی یوزرنیم
app.post('/api/username', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const { username } = req.body;
    
    const existing = await User.findOne({ username, _id: { $ne: req.session.userId } });
    if (existing) {
        return res.json({ success: false, message: 'این نام کاربری قبلاً ثبت شده است' });
    }
    
    await User.findByIdAndUpdate(req.session.userId, { username });
    req.session.username = username;
    
    res.json({ success: true });
});

// آپلود عکس پروفایل
app.post('/api/upload-avatar', upload.single('avatar'), async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const avatarPath = '/uploads/avatars/' + req.file.filename;
    await User.findByIdAndUpdate(req.session.userId, { avatar: avatarPath });
    
    res.json({ success: true, path: avatarPath });
});

// آپلود کاور (فقط اشتراک)
app.post('/api/upload-cover', upload.single('cover'), async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const user = await User.findById(req.session.userId);
    if (user.subscription !== 'premium') {
        return res.json({ success: false, message: 'این قابلیت فقط برای کاربران ویژه است' });
    }
    
    const coverPath = '/uploads/covers/' + req.file.filename;
    await User.findByIdAndUpdate(req.session.userId, { cover: coverPath });
    
    res.json({ success: true, path: coverPath });
});

// افزودن لینک
app.post('/api/link', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const { title, url } = req.body;
    const existingLinks = await Link.countDocuments({ userId: req.session.userId });
    const user = await User.findById(req.session.userId);
    
    if (existingLinks >= 3 && user.subscription !== 'premium') {
        return res.json({ success: false, message: 'در نسخه رایگان فقط ۳ لینک مجاز است. برای لینک بیشتر اشتراک ویژه تهیه کنید.' });
    }
    
    const link = new Link({
        userId: req.session.userId,
        title,
        url,
        order: existingLinks
    });
    await link.save();
    
    res.json({ success: true });
});

// حذف لینک
app.delete('/api/link/:id', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    await Link.deleteOne({ _id: req.params.id, userId: req.session.userId });
    res.json({ success: true });
});

// آپلود نمونه کار
app.post('/api/portfolio', upload.single('file'), async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const existingCount = await Portfolio.countDocuments({ userId: req.session.userId });
    const user = await User.findById(req.session.userId);
    
    if (existingCount >= 3 && user.subscription !== 'premium') {
        return res.json({ success: false, message: 'در نسخه رایگان فقط ۳ نمونه کار مجاز است. برای بیشتر اشتراک ویژه تهیه کنید.' });
    }
    
    const type = req.file.mimetype.startsWith('video/') ? 'video' : 'image';
    const filePath = '/uploads/portfolio/' + req.file.filename;
    
    const portfolio = new Portfolio({
        userId: req.session.userId,
        type,
        filePath,
        order: existingCount
    });
    await portfolio.save();
    
    res.json({ success: true });
});

// حذف نمونه کار
app.delete('/api/portfolio/:id', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    await Portfolio.deleteOne({ _id: req.params.id, userId: req.session.userId });
    res.json({ success: true });
});

// صفحه عمومی پروفایل
app.get('/@:username', async (req, res) => {
    const user = await User.findOne({ username: req.params.username });
    if (!user) {
        return res.status(404).send('کاربر یافت نشد');
    }
    
    const links = await Link.find({ userId: user._id }).sort('order');
    const portfolio = await Portfolio.find({ userId: user._id }).sort('order');
    
    res.sendFile(path.join(__dirname, 'views', 'public-profile.html'));
});

// API صفحه عمومی
app.get('/api/public/:username', async (req, res) => {
    const user = await User.findOne({ username: req.params.username });
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }
    
    const links = await Link.find({ userId: user._id }).sort('order');
    const portfolio = await Portfolio.find({ userId: user._id }).sort('order');
    
    res.json({ user, links, portfolio });
});

// فرم بوکینگ
app.get('/booking/:username', async (req, res) => {
    const user = await User.findOne({ username: req.params.username });
    if (!user) {
        return res.status(404).send('کاربر یافت نشد');
    }
    res.sendFile(path.join(__dirname, 'views', 'booking-form.html'));
});

// رزرو نوبت
app.post('/api/booking', async (req, res) => {
    const { username, customerName, customerPhone, date, time, note } = req.body;
    
    const business = await User.findOne({ username });
    if (!business) {
        return res.status(404).json({ error: 'Business not found' });
    }
    
    // بررسی تکراری نبودن
    const existing = await Booking.findOne({
        businessId: business._id,
        date,
        time,
        status: { $ne: 'cancelled' }
    });
    
    if (existing) {
        return res.json({ success: false, message: 'این زمان قبلاً رزرو شده است' });
    }
    
    const booking = new Booking({
        businessId: business._id,
        customerName: customerName || 'مهمان',
        customerPhone,
        date,
        time,
        note
    });
    await booking.save();
    
    res.json({ success: true, message: 'درخواست نوبت با موفقیت ثبت شد. منتظر تایید باشید.' });
});

// دریافت درخواست‌های بوکینگ برای بیزینس
app.get('/api/bookings', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const bookings = await Booking.find({ businessId: req.session.userId }).sort('-createdAt');
    res.json(bookings);
});

// تایید/رد بوکینگ
app.post('/api/booking/:id/:action', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const { id, action } = req.params;
    const booking = await Booking.findById(id);
    
    if (!booking || booking.businessId.toString() !== req.session.userId) {
        return res.status(404).json({ error: 'Not found' });
    }
    
    if (action === 'confirm') {
        booking.status = 'confirmed';
    } else if (action === 'cancel') {
        booking.status = 'cancelled';
    } else if (action === 'complete') {
        booking.status = 'completed';
    }
    
    await booking.save();
    res.json({ success: true });
});

// دریافت آمار (فقط اشتراک)
app.get('/api/stats', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
    
    const user = await User.findById(req.session.userId);
    if (user.subscription !== 'premium') {
        return res.json({ success: false, message: 'آمار فقط برای کاربران ویژه است' });
    }
    
    // آمار ساده - می‌شود بعداً تکمیل کرد
    const totalProfileViews = 0; // در نسخه بعدی پیاده‌سازی می‌شود
    const totalLinkClicks = 0;
    
    res.json({ totalProfileViews, totalLinkClicks });
});

// استارت سرور
app.listen(PORT, () => {
    console.log(`🚀 Vu Link running on http://localhost:${PORT}`);
});