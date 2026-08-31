/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PUBLIC API CONTROLLER
   ========================================================================== */

const { dbAll, dbGet, dbRun } = require('../config/database');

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
      hallsConfig = JSON.parse(row.value);
    }
    res.json({
      success: true,
      halls: hallsConfig
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/public/check-availability - Live capacity & time slot collision check
exports.checkAvailability = async (req, res, next) => {
  try {
    const { hallName, startDate, startTime, endTime, attendeesCount } = req.body;

    if (!hallName || !startDate || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: 'يرجى تقديم كافة البيانات المطلوبة لفحص التوفر (القاعة، التاريخ، الوقت)'
      });
    }

    // Check existing accepted bookings for time collisions
    const collisions = await dbAll(`
      SELECT id, eventTitle, startTime, endTime 
      FROM bookings 
      WHERE status = 'accepted' AND hallName = ? AND startDate = ?
      AND (startTime < ? AND endTime > ?)
    `, [hallName, startDate, endTime, startTime]);

    const isAvailable = collisions.length === 0;

    res.json({
      success: true,
      isAvailable,
      collisionsCount: collisions.length,
      collisions: collisions.map(c => ({ id: c.id, title: c.eventTitle, time: `${c.startTime} - ${c.endTime}` }))
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/bookings - Public Booking Submission
exports.submitBooking = async (req, res, next) => {
  try {
    const b = req.body;

    if (!b.organizerName || !b.whatsappNumber || !b.eventTitle || !b.hallName || !b.startDate || !b.startTime || !b.endTime) {
      return res.status(400).json({
        success: false,
        message: 'يرجى تعبئة كافة الحقول المطلوبة بالشكل الصحيح'
      });
    }

    const bookingId = 'MJR-' + Math.floor(1000 + Math.random() * 9000);
    const isPaid = b.isPaidEvent === 'نعم' || b.isPaidEvent === true;
    const feeText = isPaid ? (b.feeAmount || 'تحدد لاحقاً بالليرة التركية (TL)') : '0 TL (نشاط مجاني)';

    const sql = `
      INSERT INTO bookings (
        id, organizerName, whatsappNumber, email, entityType, executorName,
        eventType, hallName, eventTitle, eventDescription, attendeesCount,
        startDate, endDate, startTime, endTime, equipment, extraEquipmentNeeds,
        isSponsored, isPaidEvent, packageType, additionalService, feeAmount, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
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
      JSON.stringify(b.equipment || []),
      b.extraEquipmentNeeds || '',
      b.isSponsored || 'لا',
      isPaid ? 'نعم' : 'لا',
      b.packageType || 'كفو',
      b.additionalService || 'بدون خدمات إضافية',
      feeText
    ];

    await dbRun(sql, params);

    const createdBooking = {
      ...b,
      id: bookingId,
      feeAmount: feeText,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    res.status(201).json({
      success: true,
      message: 'تم استلام طلب الحجز بنجاح وهو قيد التدقيق والمراجعة الإدارية',
      bookingId,
      bookingData: createdBooking
    });
  } catch (err) {
    next(err);
  }
};
