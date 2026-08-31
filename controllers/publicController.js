/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PUBLIC API CONTROLLER
   - Public Calendar Events & Hall Configs
   - Live Conflict & Availability Checking
   - Public Booking Submission with Multer File Attachment Support
   - Booking Tracking by ID Endpoint
   - Nodemailer Email Notifications
   ========================================================================== */

const { dbAll, dbGet, dbRun } = require('../config/database');
const { sendNotificationEmail } = require('../services/emailService');

// GET /api/public/calendar-events - Get accepted bookings for live public calendar
exports.getPublicCalendarEvents = async (req, res, next) => {
  try {
    const { hall, year, month } = req.query;

    let sql = `
      SELECT id, eventTitle, hallName, eventType, executorName, startDate, endDate, startTime, endTime, attendeesCount
      FROM bookings 
      WHERE status = 'accepted'
    `;
    const params = [];

    if (hall && hall !== 'all') {
      sql += ` AND hallName = ?`;
      params.push(hall);
    }

    if (year && month) {
      const monthStr = String(month).padStart(2, '0');
      const prefix = `${year}-${monthStr}`;
      sql += ` AND startDate LIKE ?`;
      params.push(`${prefix}%`);
    }

    sql += ` ORDER BY startDate ASC, startTime ASC`;

    const events = await dbAll(sql, params);
    res.json({
      success: true,
      count: events.length,
      data: events,
      events
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/public/halls - Get active hall names, capacities & descriptions
exports.getPublicHalls = async (req, res, next) => {
  try {
    const row = await dbGet(`SELECT value FROM settings WHERE key = 'halls_config'`);
    let hallsConfig = {};
    if (row && row.value) {
      try { hallsConfig = JSON.parse(row.value); } catch (e) {}
    }
    res.json({
      success: true,
      halls: hallsConfig
    });
  } catch (err) {
    next(err);
  }
};

// GET or POST /api/public/check-availability - Live capacity & time slot collision check
exports.checkAvailability = async (req, res, next) => {
  try {
    const hallName = req.query.hallName || req.body.hallName;
    const startDate = req.query.startDate || req.body.startDate;
    const startTime = req.query.startTime || req.body.startTime;
    const endTime = req.query.endTime || req.body.endTime;

    if (!hallName || !startDate || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: 'جميع معايير الوقت والقاعة مطلوبة لفحص التوفر'
      });
    }

    const collisions = await dbAll(`
      SELECT id, eventTitle, startTime, endTime 
      FROM bookings 
      WHERE status = 'accepted' AND hallName = ? AND startDate = ?
      AND (
        (startTime < ? AND endTime > ?) OR
        (startTime < ? AND endTime > ?) OR
        (startTime >= ? AND endTime <= ?)
      )
    `, [hallName, startDate, endTime, startTime, startTime, startTime, startTime, endTime]);

    const isAvailable = collisions.length === 0;

    if (!isAvailable) {
      const c = collisions[0];
      return res.json({
        available: false,
        isAvailable: false,
        message: `القاعة محجوزة في هذا التوقيت لنشاط (${c.eventTitle}) من ${c.startTime} إلى ${c.endTime}`,
        collisionsCount: collisions.length,
        collisions
      });
    }

    res.json({
      available: true,
      isAvailable: true,
      message: 'القاعة والتوقيت متاحان للحجز فوراً.',
      collisionsCount: 0,
      collisions: []
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/bookings/track/:id - Visitor Booking Tracking by ID
exports.trackBooking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const row = await dbGet(`
      SELECT id, organizerName, executorName, eventTitle, hallName, startDate, startTime, endTime, status, createdAt
      FROM bookings WHERE id = ?
    `, [id.trim()]);

    if (!row) {
      return res.status(404).json({
        success: false,
        message: 'لم يتم العثور على حجز بهذا الرقم'
      });
    }

    res.json({
      success: true,
      booking: row
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/bookings - Public Booking Submission (Supports Multer Attachment)
exports.submitBooking = async (req, res, next) => {
  try {
    const b = req.body;
    const attachmentUrl = req.file ? `/uploads/${req.file.filename}` : null;

    if (!b.organizerName || !b.whatsappNumber || !b.eventTitle || !b.hallName || !b.startDate || !b.startTime || !b.endTime) {
      return res.status(400).json({
        success: false,
        message: 'يرجى تعبئة كافة الحقول المطلوبة بالشكل الصحيح'
      });
    }

    // Final conflict check
    const collision = await dbGet(`
      SELECT id, eventTitle FROM bookings
      WHERE hallName = ? AND startDate = ? AND status = 'accepted'
      AND (
        (startTime < ? AND endTime > ?) OR
        (startTime < ? AND endTime > ?) OR
        (startTime >= ? AND endTime <= ?)
      )
    `, [b.hallName, b.startDate, b.endTime, b.startTime, b.startTime, b.startTime, b.startTime, b.endTime]);

    if (collision) {
      return res.status(409).json({
        success: false,
        message: `القاعة محجوزة بالفعل في هذا التوقيت لنشاط "${collision.eventTitle}"، يرجى اختيار موعد آخر.`
      });
    }

    const bookingId = 'MJR-' + Math.floor(1000 + Math.random() * 9000);
    const isPaid = b.isPaidEvent === 'نعم' || b.isPaidEvent === true;
    const feeText = isPaid ? (b.feeAmount || 'تحدد لاحقاً بالليرة التركية (TL)') : '0 TL (نشاط مجاني)';

    const equipmentStr = typeof b.equipment === 'string' ? b.equipment : JSON.stringify(b.equipment || []);

    const sql = `
      INSERT INTO bookings (
        id, organizerName, whatsappNumber, email, entityType, executorName,
        eventType, hallName, eventTitle, eventDescription, attendeesCount,
        startDate, endDate, startTime, endTime, instagramLink, facebookLink,
        linkedinLink, equipment, extraEquipmentNeeds, isSponsored, isPaidEvent,
        packageType, additionalService, feeAmount, attachmentUrl, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `;

    const params = [
      bookingId,
      b.organizerName,
      b.whatsappNumber,
      b.email || 'info@majarra.org',
      b.entityType || 'فرد مستقل',
      b.executorName || b.organizerName,
      b.eventType || 'فعالية',
      b.hallName,
      b.eventTitle,
      b.eventDescription || '',
      parseInt(b.attendeesCount, 10) || 1,
      b.startDate,
      b.endDate || b.startDate,
      b.startTime,
      b.endTime,
      b.instagramLink || '',
      b.facebookLink || '',
      b.linkedinLink || '',
      equipmentStr,
      b.extraEquipmentNeeds || '',
      b.isSponsored || 'لا',
      isPaid ? 'نعم' : 'لا',
      b.packageType || 'كفو',
      b.additionalService || 'بدون خدمات إضافية',
      feeText,
      attachmentUrl
    ];

    await dbRun(sql, params);

    const createdBooking = {
      ...b,
      id: bookingId,
      feeAmount: feeText,
      attachmentUrl,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    // Send confirmation email to client
    if (b.email) {
      sendNotificationEmail(
        b.email,
        `تأكيد استلام طلب الحجز: ${bookingId} | مركز مجرة`,
        `<h3>مرحباً ${b.organizerName}،</h3>
         <p>تم استلام طلب حجز <strong>${b.hallName}</strong> لنشاط <strong>"${b.eventTitle}"</strong> بتاريخ <strong>${b.startDate}</strong> بنجاح.</p>
         <p>رقم الحجز الموحد الخاص بك: <strong>${bookingId}</strong></p>
         <p>حالة الطلب الحالية: <strong>قيد المراجعة والتدقيق</strong> من قِبل إدارة المركز.</p>`
      );
    }

    // Send notification email to center admin
    sendNotificationEmail(
      process.env.EMAIL_USER || 'center.majarra@gmail.com',
      `🔔 طلب حجز جديد وارد: ${bookingId}`,
      `<p>وصل طلب حجز جديد من: <strong>${b.organizerName} (${b.executorName})</strong></p>
       <p>القاعة: ${b.hallName} | التاريخ: ${b.startDate} (${b.startTime} - ${b.endTime})</p>`
    );

    res.status(201).json({
      success: true,
      message: 'تم إرسال طلب الحجز بنجاح، وسيقوم فريق الإدارة بمراجعته والتواصل معكم.',
      bookingId,
      bookingData: createdBooking
    });
  } catch (err) {
    next(err);
  }
};
