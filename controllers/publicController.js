/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PUBLIC API CONTROLLER
   - Public Calendar Events & Hall Configs
   - Live Conflict & Availability Checking
   - Public Booking Submission with Multer File Attachment Support
   - Booking Tracking by ID Endpoint
   - Nodemailer Email Notifications
   ========================================================================== */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { dbAll, dbGet, dbRun, dbTransaction } = require('../config/database');
const { sendNotificationEmail } = require('../services/emailService');
const { sendInstantPushAlerts } = require('../services/telegramService');
const { fetchBookingsFromDrive, appendBookingToDrive } = require('../services/googleSheetsService');
const { findBookingConflict } = require('../services/bookingConflictService');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const {
  getPublicSettingsPayload,
  getNextBookingId,
  calculateCenterStatus,
  settingsEmitter,
  getVersion,
  getAllSettings
} = require('../services/settingsService');

// GET /api/public/all-bookings-sync - Public Calendar Sync (Accepted slots only, no PII/notes/attachments)
exports.getAllBookingsSync = async (req, res, next) => {
  try {
    const rows = await dbAll(`
      SELECT id, eventTitle, hallName, eventType, executorName, startDate, endDate, startTime, endTime, attendeesCount, status
      FROM bookings
      WHERE status = 'accepted'
      ORDER BY startDate ASC, startTime ASC
    `);
    res.json({
      success: true,
      count: rows.length,
      bookings: rows
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/public/calendar-events - Get accepted bookings for live public calendar
exports.getPublicCalendarEvents = async (req, res, next) => {
  try {
    const { hall, year, month } = req.query;

    let sql = `
      SELECT id, organizerName, executorName, eventTitle, eventDescription, hallName, eventType, startDate, endDate, startTime, endTime, attendeesCount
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

// GET /api/public/settings - Get public site settings & hall configs for client sync
exports.getPublicSettings = async (req, res, next) => {
  try {
    const payload = await getPublicSettingsPayload();
    const version = String(payload.version || getVersion());
    const etag = `W/"${version}"`;

    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('ETag', etag);

    const clientEtag = req.headers['if-none-match'];
    if (clientEtag && clientEtag === etag) {
      return res.status(304).end();
    }

    res.json(payload);
  } catch (err) {
    next(err);
  }
};

// GET /api/public/settings-stream - Server-Sent Events (SSE) for instant real-time sync across all site pages
exports.streamSettingsSSE = (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write(`data: ${JSON.stringify({ type: 'connected', event: 'init', version: getVersion() })}\n\n`);

  const onUpdate = (data) => {
    try {
      res.write(`data: ${JSON.stringify({ type: 'settings_updated', event: 'settings_updated', version: data.version })}\n\n`);
    } catch (e) {}
  };

  settingsEmitter.on('updated', onUpdate);

  // Send keepalive comment every 25s
  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch (e) {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    settingsEmitter.removeListener('updated', onUpdate);
  });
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

    const allSettings = await getAllSettings();
    const bookingPolicy = allSettings.booking_policy || {};

    // Blackout Date Check
    if (Array.isArray(bookingPolicy.blackoutDates) && bookingPolicy.blackoutDates.includes(startDate)) {
      return res.json({
        available: false,
        isAvailable: false,
        message: 'عذراً، هذا التاريخ محجوز ومغلق ضمن جدول المركز الخاص.',
        collisionsCount: 1,
        collisions: [{ reason: 'blackout_date', date: startDate }]
      });
    }

    // Operating Hours Policy Check
    const opHours = allSettings.operating_hours || {};
    const centerOpen = opHours.openTime || '11:00';
    const centerClose = opHours.closeTime || '19:00';
    const [sH, sM] = (startTime || '11:00').split(':').map(Number);
    const [eH, eM] = (endTime || '12:00').split(':').map(Number);
    const [oH, oM] = centerOpen.split(':').map(Number);
    const [cH, cM] = centerClose.split(':').map(Number);

    const sMinutes = sH * 60 + (sM || 0);
    const eMinutes = eH * 60 + (eM || 0);
    const oMinutes = oH * 60 + (oM || 0);
    const cMinutes = cH * 60 + (cM || 0);

    if (sMinutes < oMinutes || eMinutes > cMinutes || sMinutes >= eMinutes) {
      return res.json({
        available: false,
        isAvailable: false,
        message: `الوقت المطلوب خارج ساعات العمل الرسمية للمركز (${centerOpen} - ${centerClose}).`,
        collisionsCount: 1,
        collisions: [{ reason: 'outside_operating_hours' }]
      });
    }

    const acceptedBookings = await dbAll(`
      SELECT id, eventTitle, hallName, startDate, endDate, startTime, endTime 
      FROM bookings 
      WHERE status = 'accepted'
    `);

    const collision = findBookingConflict(
      { hallName, startDate, endDate: startDate, startTime, endTime },
      acceptedBookings,
      { onlyAccepted: true, bufferMinutes: bookingPolicy.bufferMinutes || 0 }
    );

    if (collision) {
      return res.json({
        available: false,
        isAvailable: false,
        message: `القاعة محجوزة في هذا التوقيت لنشاط (${collision.eventTitle}) [${collision.hallName}] من ${collision.startTime} إلى ${collision.endTime}`,
        collisionsCount: 1,
        collisions: [collision]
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

// GET /api/bookings/track/:id - Visitor Booking Tracking by ID (Sanitized public fields only)
exports.trackBooking = async (req, res, next) => {
  try {
    const rawId = req.params.id || req.query.id || req.query.bookingId || '';
    const cleanId = String(rawId).replace(/#/g, '').trim().toUpperCase();

    if (!cleanId) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال رقم الحجز للبحث'
      });
    }

    const row = await dbGet(`
      SELECT id, organizerName, entityType, executorName, eventType, hallName,
             eventTitle, eventDescription, attendeesCount, startDate, endDate,
             startTime, endTime, packageType, additionalService, status, receipt_token, createdAt
      FROM bookings WHERE UPPER(REPLACE(id, '#', '')) = ? OR UPPER(id) = ?
    `, [cleanId, cleanId]);

    if (!row) {
      return res.status(404).json({
        success: false,
        message: `لم يتم العثور على أي حجز برقم (#${cleanId})`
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

    // Strict Phone Number Validation (Turkish 11 digits 05XXXXXXXXX, supporting Arabic numerals)
    let cleanPhone = String(b.whatsappNumber || '')
      .replace(/[٠۰]/g, '0').replace(/[١۱]/g, '1').replace(/[٢۲]/g, '2').replace(/[٣۳]/g, '3').replace(/[٤۴]/g, '4')
      .replace(/[٥۵]/g, '5').replace(/[٦۶]/g, '6').replace(/[٧۷]/g, '7').replace(/[٨۸]/g, '8').replace(/[٩۹]/g, '9')
      .replace(/\D/g, '');
    if (cleanPhone.startsWith('905') && cleanPhone.length === 12) {
      cleanPhone = '0' + cleanPhone.slice(2);
    } else if (cleanPhone.startsWith('5') && cleanPhone.length === 10) {
      cleanPhone = '0' + cleanPhone;
    }
    if (!cleanPhone.startsWith('05') || cleanPhone.length !== 11) {
      return res.status(400).json({
        success: false,
        message: 'رقم الهاتف يجب أن يبدأ بـ 05 ويتكون من 11 رقماً (مثال: 05XXXXXXXXX)'
      });
    }
    b.whatsappNumber = cleanPhone;

    // Load Live Settings for Policy & Capacity Enforcement
    const allSettings = await getAllSettings();
    const hallsConfig = allSettings.halls_config || {};
    const financeConfig = allSettings.finance_config || {};
    const bookingPolicy = allSettings.booking_policy || {};

    // 1. Blackout Dates Policy Check
    if (Array.isArray(bookingPolicy.blackoutDates) && bookingPolicy.blackoutDates.includes(b.startDate)) {
      return res.status(400).json({
        success: false,
        message: 'عذراً، هذا التاريخ مغلق ومحجوز ضمن جدول المركز الخاص.'
      });
    }

    // 2. Minimum Notice & Max Advance Window Checks
    const bookingDateObj = new Date(`${b.startDate}T${b.startTime || '00:00'}:00`);
    const now = new Date();
    if (!isNaN(bookingDateObj.getTime())) {
      if (bookingPolicy.minNoticeHours > 0) {
        const diffHours = (bookingDateObj.getTime() - now.getTime()) / (1000 * 3600);
        if (diffHours < bookingPolicy.minNoticeHours) {
          return res.status(400).json({
            success: false,
            message: `عذراً، يتطلب تقديم الحجز إشعاراً مسبقاً بما لا يقل عن ${bookingPolicy.minNoticeHours} ساعة قبل موعد الفعالية.`
          });
        }
      }

      if (bookingPolicy.maxAdvanceBookingDays > 0) {
        const diffDays = (bookingDateObj.getTime() - now.getTime()) / (1000 * 3600 * 24);
        if (diffDays > bookingPolicy.maxAdvanceBookingDays) {
          return res.status(400).json({
            success: false,
            message: `عذراً، لا يمكن الحجز قبل أكثر من ${bookingPolicy.maxAdvanceBookingDays} يوماً مقدماً.`
          });
        }
      }
    }

    // 2.5 Operating Hours Policy Check (Strict Dynamic Center Schedule Enforcement)
    const opHours = allSettings.operating_hours || {};
    const centerOpenTime = opHours.openTime || '11:00';
    const centerCloseTime = opHours.closeTime || '19:00';
    const [bStartH, bStartM] = (b.startTime || '11:00').split(':').map(Number);
    const [bEndH, bEndM] = (b.endTime || '12:00').split(':').map(Number);
    const [bOpenH, bOpenM] = centerOpenTime.split(':').map(Number);
    const [bCloseH, bCloseM] = centerCloseTime.split(':').map(Number);

    const bStartMinutes = bStartH * 60 + (bStartM || 0);
    const bEndMinutes = bEndH * 60 + (bEndM || 0);
    const bOpenMinutes = bOpenH * 60 + (bOpenM || 0);
    const bCloseMinutes = bCloseH * 60 + (bCloseM || 0);

    if (bStartMinutes < bOpenMinutes || bEndMinutes > bCloseMinutes || bStartMinutes >= bEndMinutes) {
      return res.status(400).json({
        success: false,
        message: `ساعات الحجز المتاحة ضمن أوقات الدوام الرسمي للمركز فقط (من ${centerOpenTime} حتى ${centerCloseTime}).`
      });
    }

    // 3. Capacity Enforcement via Settings
    let hallKey = 'ofoq';
    const hNorm = String(b.hallName || '')
      .replace(/[\u064B-\u065F\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .toLowerCase();

    if (
      hNorm.includes('مركز') ||
      hNorm.includes('كامل') ||
      hNorm.includes('كلي') ||
      hNorm.includes('center') ||
      hNorm.includes('full') ||
      hNorm.includes('all') ||
      hNorm.includes('3 قاعات') ||
      hNorm.includes('٣ قاعات')
    ) {
      hallKey = 'center';
    } else if (hNorm.includes('ديوان') || hNorm.includes('diwan')) {
      hallKey = 'diwan';
    } else if (hNorm.includes('سديم') || hNorm.includes('sadeem')) {
      hallKey = 'sadeem';
    } else if (hNorm.includes('افق') || hNorm.includes('ofoq')) {
      hallKey = 'ofoq';
    }

    const selectedHall = hallsConfig[hallKey] ||
      (hallKey === 'center' ? (hallsConfig.center || hallsConfig.full) : null) ||
      (hallKey === 'full' ? (hallsConfig.full || hallsConfig.center) : null) ||
      { capacity: (hallKey === 'center' ? 75 : 25), hourlyRate: (hallKey === 'center' ? 6500 : 2500), name: (hallKey === 'center' ? 'المركز كلياً' : 'القاعة') };

    const nominalCapacity = Number(selectedHall.capacity || selectedHall.cap) || (hallKey === 'center' ? 75 : 25);
    const attendees = parseInt(b.attendeesCount, 10) || 1;

    let maxAllowed = Math.round(nominalCapacity * 1.4);
    if (nominalCapacity <= 20) maxAllowed = nominalCapacity + 7;
    else if (nominalCapacity <= 25) maxAllowed = 35;
    else if (nominalCapacity <= 35) maxAllowed = 45;
    else if (nominalCapacity >= 70) maxAllowed = Math.max(105, Math.round(nominalCapacity * 1.4));

    if (attendees > maxAllowed) {
      return res.status(400).json({
        success: false,
        message: `عدد الحضور المطلوب (${attendees}) كبير جداً ويتجاوز السعة القصوى المحددة للقاعة (${maxAllowed} شخص كحد أقصى).`
      });
    }

    // 4. Server-Side Pricing & Tax Calculation (Based on Majarra Approved Matrix & bakat_majarra.pdf)
    const [startH, startM] = (b.startTime || '09:00').split(':').map(Number);
    const [endH, endM] = (b.endTime || '10:00').split(':').map(Number);
    let durationMinutes = (endH * 60 + (endM || 0)) - (startH * 60 + (startM || 0));
    if (durationMinutes <= 0) durationMinutes = 240;
    const durationHours = durationMinutes / 60;
    const slotType = durationHours > 4 ? 'double' : 'single';

    const entType = String(b.entityType || '').toLowerCase();
    const appCat = String(b.applicantCategory || '').toLowerCase();
    const isVolunteerEntity = (
      appCat === 'volunteer' ||
      (!appCat.includes('org') && !appCat.includes('institution') && (
        entType.includes('تطوع') ||
        entType.includes('شبابي') ||
        entType.includes('مبادرة') ||
        entType.includes('volunteer') ||
        entType.includes('community') ||
        entType.includes('مستقل') ||
        entType.includes('فرد')
      ))
    );
    const isPaidEvent = (b.isPaidEvent === 'نعم' || b.isPaidEvent === true || b.isPaidEvent === 'yes');
    const taxRate = Number(financeConfig.kdvRate) || 20;
    const taxEnabled = financeConfig.taxEnabled !== false;

    let feeBase = 0;
    let taxAmount = 0;
    let feeTotal = 0;
    let feeText = '0 TL (نشاط مجاني)';

    const pricingMatrix = allSettings.pricing_matrix || {
      sadeem: {
        institution: { weekday: { single: 2000, double: 3500 }, weekend: { single: 2500, double: 4500 } },
        volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
      },
      ofoq: {
        institution: { weekday: { single: 2500, double: 4500 }, weekend: { single: 3500, double: 6000 } },
        volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
      },
      diwan: {
        institution: { weekday: { single: 3000, double: 5500 }, weekend: { single: 4000, double: 7000 } },
        volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
      },
      center: {
        institution: { weekday: { single: 12000, double: 12000 }, weekend: { single: 15000, double: 15000 } },
        volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
      }
    };

    const hallPricing = pricingMatrix[hallKey] ||
      (hallKey === 'center' ? pricingMatrix.full : (hallKey === 'full' ? pricingMatrix.center : null)) ||
      pricingMatrix.ofoq || {};

    const catPricing = isVolunteerEntity ? (hallPricing.volunteer || {}) : (hallPricing.institution || {});

    const startDateStr = b.startDate || new Date().toISOString().split('T')[0];
    const endDateStr = b.endDate || startDateStr;

    let cur = new Date(startDateStr);
    const end = new Date(endDateStr);
    if (isNaN(cur.getTime())) cur = new Date();
    if (isNaN(end.getTime())) end = new Date(cur);

    let iteration = 0;
    while (cur <= end && iteration < 60) {
      iteration++;
      const day = cur.getDay(); // 0 = Sun, 6 = Sat
      const isWeekend = (day === 0 || day === 6);
      const dayRates = isWeekend ? (catPricing.weekend || {}) : (catPricing.weekday || {});
      let slotRate = Number(dayRates[slotType]);
      if (isNaN(slotRate) || slotRate < 0) {
        slotRate = 0;
      }
      // If institution and rate is missing/0, fallback to default institution rate
      if (!isVolunteerEntity && slotRate <= 0) {
        if (hallKey === 'ofoq') slotRate = (slotType === 'double') ? 4500 : 2500;
        else if (hallKey === 'diwan') slotRate = (slotType === 'double') ? 5500 : 3000;
        else if (hallKey === 'sadeem') slotRate = (slotType === 'double') ? 3500 : 2000;
        else if (hallKey === 'center' || hallKey === 'full') slotRate = (slotType === 'double') ? 12000 : 12000;
        else slotRate = 2500;
      }
      feeBase += slotRate;
      cur.setDate(cur.getDate() + 1);
    }

    if (iteration === 0) {
      const dayRates = catPricing.weekday || {};
      let fallbackRate = Number(dayRates[slotType]);
      if (isNaN(fallbackRate) || fallbackRate < 0) fallbackRate = 0;
      if (!isVolunteerEntity && fallbackRate <= 0) {
        fallbackRate = (slotType === 'double' ? 4500 : 2500);
      }
      feeBase = fallbackRate;
    }

    // Check package type add-ons (باقة على عيني +1000 TL للبوفيه)
    const pkgType = String(b.packageType || '');
    if (pkgType.includes('على عيني')) {
      feeBase += 1000;
    }

    if (isVolunteerEntity) {
      // Volunteer non-profit teams: exempt from KDV
      taxAmount = 0;
      feeTotal = feeBase;
      feeText = feeTotal > 0 ? `${feeTotal} TL` : '0 TL (نشاط مجاني)';
    } else {
      if (taxEnabled) {
        taxAmount = Math.round((feeBase * taxRate) / 100);
        feeTotal = feeBase + taxAmount;
      } else {
        taxAmount = 0;
        feeTotal = feeBase;
      }
      feeText = `${feeTotal} TL`;
    }

    const isPaid = (feeTotal > 0) || isPaidEvent;

    const receiptToken = crypto.randomBytes(24).toString('hex');
    let bookingId;
    let createdBooking;

    try {
      await dbTransaction(async ({ dbRun: txRun, dbAll: txAll }) => {
        // Final conflict check with already accepted bookings inside transaction factoring in bufferMinutes
        const acceptedBookings = await txAll(`
          SELECT id, eventTitle, organizerName, hallName, startDate, endDate, startTime, endTime 
          FROM bookings 
          WHERE status = 'accepted'
        `);
        const collision = findBookingConflict(b, acceptedBookings, {
          onlyAccepted: true,
          bufferMinutes: bookingPolicy.bufferMinutes || 0
        });

        if (collision) {
          const conflictErr = new Error(`القاعة محجوزة بالفعل في هذا التوقيت لنشاط "${collision.eventTitle}" (${collision.hallName}) من ${collision.startTime} إلى ${collision.endTime}، يرجى اختيار موعد آخر أو قاعة أخرى.`);
          conflictErr.statusCode = 409;
          throw conflictErr;
        }

        bookingId = await getNextBookingId();

        const equipmentStr = typeof b.equipment === 'string' ? b.equipment : (Array.isArray(b.equipmentNeeded) ? b.equipmentNeeded.join(' - ') : (b.equipmentNeeded || JSON.stringify(b.equipment || [])));

        const sql = `
          INSERT INTO bookings (
            id, organizerName, whatsappNumber, email, entityType, executorName,
            eventType, hallName, eventTitle, eventDescription, attendeesCount,
            startDate, endDate, startTime, endTime, instagramLink, facebookLink,
            linkedinLink, equipment, extraEquipmentNeeds, isSponsored, isPaidEvent,
            packageType, additionalService, feeAmount, attachmentUrl, sessionType, customFields, coordinatorContacted,
            receipt_token, feeBase, taxRate, taxAmount, feeTotal, taxMode, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'additive', 'pending')
        `;

        const customFieldsStr = typeof b.customFields === 'object' ? JSON.stringify(b.customFields) : (b.customFields || '');
        const isContacted = (b.coordinatorContacted === 1 || b.coordinatorContacted === '1' || b.coordinatorContacted === true) ? 1 : 0;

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
          attendees,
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
          b.packageType || 'حجز قاعة معتمد',
          b.additionalService || 'شامل التجهيزات الأساسية',
          feeText,
          attachmentUrl,
          b.sessionType || 'single',
          customFieldsStr,
          isContacted,
          receiptToken,
          feeBase,
          taxRate,
          taxAmount,
          feeTotal
        ];

        await txRun(sql, params);

        createdBooking = {
          ...b,
          id: bookingId,
          feeAmount: feeText,
          attachmentUrl,
          status: 'pending',
          createdAt: new Date().toISOString()
        };
      });
    } catch (txErr) {
      if (txErr.statusCode === 409) {
        return res.status(409).json({
          success: false,
          code: 'BOOKING_CONFLICT',
          message: txErr.message
        });
      }
      throw txErr;
    }

    // 1. Send confirmation email to client
    if (b.email && b.email.includes('@')) {
      sendNotificationEmail(
        b.email,
        `🎉 تم استلام طلب حجزكم (#${bookingId}) بنجاح | مركز مجرة المجتمعي`,
        `
        <div style="font-family: Arial, sans-serif; direction: rtl; text-align: right; background-color: #0f0a1c; color: #ffffff; padding: 25px; border-radius: 12px;">
          <h2 style="color: #d4af37; border-bottom: 2px solid #8a6fb2; padding-bottom: 10px;">مركز مجرّة المجتمعي - تأكيد استلام الطلب</h2>
          <p>مرحباً <strong>${b.organizerName}</strong>،</p>
          <p>تم استلام طلب حجزكم بنجاح وهو الآن قيد التدقيق والمراجعة الإدارية.</p>
          
          <div style="background: rgba(138, 111, 178, 0.15); border: 1px solid #8a6fb2; padding: 15px; border-radius: 8px; margin: 15px 0;">
            <p style="margin: 5px 0;"><strong>رقم الحجز:</strong> <span style="color: #d4af37; font-weight: bold;">#${bookingId}</span></p>
            <p style="margin: 5px 0;"><strong>القاعة:</strong> ${b.hallName}</p>
            <p style="margin: 5px 0;"><strong>عنوان النشاط:</strong> ${b.eventTitle}</p>
            <p style="margin: 5px 0;"><strong>التاريخ والوقت:</strong> ${b.startDate} | ${b.startTime} - ${b.endTime}</p>
            <p style="margin: 5px 0;"><strong>الرسوم المقدرة:</strong> ${feeText}</p>
          </div>

          <p>يمكنك الاستعلام عن حالة طلبك في أي وقت برقم الحجز <strong>(#${bookingId})</strong> عبر موقعنا الإلكتروني.</p>
          <p style="color: #a095c2; font-size: 0.85rem; margin-top: 20px;">مركز مجرّة المجتمعي — Majarra Community Center</p>
        </div>
        `
      );
    }

    // 2. Send Executive Alert Email to Booking Staff & Super Admin (nur.beik1237@gmail.com)
    const adminNotificationEmail = process.env.ADMIN_EMAIL || 'nur.beik1237@gmail.com';
    const cleanWaPhone = (b.whatsappNumber || '').replace(/[^0-9]/g, '');
    
    sendNotificationEmail(
      adminNotificationEmail,
      `🚨 إشعار حجز جديد بانتظار التدقيق الإداري: #${bookingId} (${b.hallName})`,
      `
      <div style="font-family: Arial, sans-serif; direction: rtl; text-align: right; background-color: #0f0a1c; color: #ffffff; padding: 25px; border-radius: 12px; border: 2px solid #d4af37;">
        <h2 style="color: #d4af37; margin-top: 0;">⚡ إشعار حجز جديد وارد (موظف الحجوزات والمدير العام)</h2>
        <p>وصل طلب حجز جديد بانتظار التدقيق والمراجعة واتخاذ الإجراء:</p>
        
        <table style="width: 100%; border-collapse: collapse; margin: 15px 0; color: #ffffff;">
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">رقم الحجز:</td><td style="padding: 8px;">#${bookingId}</td></tr>
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">المسؤول المباشر:</td><td style="padding: 8px;">${b.organizerName}</td></tr>
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">رقم الواتساب:</td><td style="padding: 8px;" dir="ltr"><a href="https://wa.me/${cleanWaPhone}" style="color: #25D366; font-weight: bold; text-decoration: none;">${b.whatsappNumber} 💬 (مراسلة فورا)</a></td></tr>
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">الجهة المنفذة:</td><td style="padding: 8px;">${b.executorName || b.organizerName} (${b.entityType || 'فرد'})</td></tr>
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">القاعة المطلوبة:</td><td style="padding: 8px;">${b.hallName}</td></tr>
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">عنوان النشاط:</td><td style="padding: 8px;">${b.eventTitle}</td></tr>
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">التاريخ والتوقيت:</td><td style="padding: 8px;">${b.startDate} (${b.startTime} إلى ${b.endTime})</td></tr>
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">عدد الحضور:</td><td style="padding: 8px;">${b.attendeesCount} شخص</td></tr>
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">نوع النشاط:</td><td style="padding: 8px;">${b.eventType || 'فعالية'} | باقة: ${b.packageType || 'كفو'}</td></tr>
          <tr style="border-bottom: 1px solid #332454;"><td style="padding: 8px; font-weight: bold; color: #d4af37;">الرسوم المقدرة:</td><td style="padding: 8px; color: #d4af37; font-weight: bold;">${feeText}</td></tr>
        </table>

        <div style="margin-top: 20px; text-align: center;">
          <a href="https://majarra-community-center.loca.lt" style="background: #8a6fb2; color: #ffffff; padding: 12px 25px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">الانتقال للوحة الإدارة والموافقة/الرفض</a>
        </div>
      </div>
      `
    );

    // 3. Dispatch Instant Mobile & Desktop Push Notifications (24/7 Service)
    sendInstantPushAlerts(createdBooking).catch(err => console.warn('Instant Push alert error:', err));

    // 4. Sync Record to Google Drive / Google Sheets
    appendBookingToDrive(createdBooking).catch(err => console.warn('[Google Drive Sync Warning]:', err.message));

    // 5. Universal Auto-Enrichment across Community Members and Digital Archives
    try {
      const { enrichOrRegisterMember } = require('./communityMembersController');
      if (typeof enrichOrRegisterMember === 'function') {
        enrichOrRegisterMember({
          name: b.organizerName || b.executorName,
          phone: b.whatsappNumber,
          email: b.email,
          membershipType: 'حاجز قاعة',
          notes: `حجز قاعة: ${b.eventTitle || b.hallName}`,
          source: 'hall_booking'
        }).catch(e => console.warn('Enrich on submitBooking error:', e.message));
      }
    } catch (e) {
      console.warn('Auto-enrich on submitBooking warning:', e);
    }

    res.status(201).json({
      success: true,
      message: 'تم إرسال طلب الحجز بنجاح، وسيقوم فريق الإدارة بمراجعته والتواصل معكم.',
      bookingId,
      receiptToken,
      receiptUrl: `/voucher/${bookingId}?token=${receiptToken}&from=public`,
      bookingData: createdBooking
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/calendar/public - Public Calendar Slots from Google Drive / Database
exports.getPublicCalendarSlots = async (_req, res, next) => {
  try {
    const driveBookings = await fetchBookingsFromDrive();
    let publicSlots = [];

    if (driveBookings && driveBookings.length > 0) {
      publicSlots = driveBookings
        .filter((b) => b.status === "accepted")
        .map((b) => ({
          hallName: b.hallName,
          startDate: b.startDate,
          startTime: b.startTime,
          endTime: b.endTime,
          eventTitle: b.eventTitle,
        }));
    } else {
      const dbAccepted = await dbAll(`
        SELECT hallName, startDate, startTime, endTime, eventTitle 
        FROM bookings 
        WHERE status = 'accepted'
      `);
      publicSlots = dbAccepted.map(b => ({
        hallName: b.hallName,
        startDate: b.startDate,
        startTime: b.startTime,
        endTime: b.endTime,
        eventTitle: b.eventTitle
      }));
    }

    res.json(publicSlots);
  } catch (err) {
    next(err);
  }
};

// GET /api/public/bio - Get Bio Hub profile, active links, and active events
exports.getPublicBioData = async (req, res, next) => {
  try {
    let profile = await dbGet(`SELECT * FROM bio_profile LIMIT 1`);
    if (!profile) {
      profile = {
        title: 'مركز مجرّة المجتمعي',
        subtitle: '',
        bioDesc: '',
        locationTitle: 'موقع مركز مجرة المجتمعي',
        locationDesc: '__ osmanlı iş merkez __ غازي مختار باشا أمام محطة الترام',
        videoTitle: 'From Idea to Reality | رحلة تحضير مركز مجرّة',
        videoUrl: 'https://www.youtube.com/embed/t0th_3N5yIw'
      };
    }

    // Synchronize contact channels dynamically from master settings
    const allSettings = await getAllSettings();
    const adminPhone = allSettings.contact_config.adminPhone || '+90 501 647 72 28';
    const adminEmail = allSettings.contact_config.adminEmail || 'majarracommunity@gmail.com';
    const adminInsta = allSettings.contact_config.instagramUrl || 'https://www.instagram.com/majarracommunity/';
    const cleanDigits = adminPhone.replace(/[^0-9]/g, '');

    profile.whatsappUrl = `https://wa.me/${cleanDigits}`;
    profile.emailUrl = `mailto:${adminEmail}`;
    profile.instagramUrl = adminInsta;
    if (allSettings.site_config.siteName) profile.title = allSettings.site_config.siteName;
    if (allSettings.site_config.siteSubtitle) profile.subtitle = allSettings.site_config.siteSubtitle;
    if (allSettings.site_config.addressText) profile.locationDesc = allSettings.site_config.addressText;

    const rawLinks = await dbAll(`SELECT * FROM bio_links WHERE isActive = 1 ORDER BY is_pinned DESC, sortOrder ASC, id ASC`);
    const rawEvents = await dbAll(`SELECT * FROM bio_events WHERE isActive = 1 ORDER BY sortOrder ASC, id ASC`);

    const now = Date.now();
    const isDeadlinePassed = (deadlineStr) => {
      if (!deadlineStr) return false;
      const str = String(deadlineStr).trim();
      const fullStr = (str.includes('T') || str.includes(' ')) ? str : (str + 'T23:59:59');
      const d = new Date(fullStr);
      return !isNaN(d.getTime()) && d.getTime() <= now;
    };

    // Calculate real-time center open status dynamically from operating_hours settings
    const statusResult = calculateCenterStatus(allSettings.operating_hours);
    const isOpenNow = statusResult.isOpen;
    const statusMode = statusResult.mode;

    profile.isOpenNow = isOpenNow;
    profile.statusMode = statusMode;
    profile.openStatus = {
      isOpen: isOpenNow,
      mode: statusMode,
      ar: isOpenNow ? 'مفتوح الآن' : 'مغلق حالياً',
      tr: isOpenNow ? 'Şu An Açık' : 'Şu An Kapalı',
      en: isOpenNow ? 'Open Now' : 'Currently Closed',
      workingHoursAr: allSettings.operating_hours.workingHoursTextAr || 'يومياً من 11:00 ص إلى 07:00 م',
      workingHoursTr: allSettings.operating_hours.workingHoursTextTr || 'Her gün 11:00 - 19:00',
      workingHoursEn: allSettings.operating_hours.workingHoursTextEn || 'Daily 11:00 AM - 07:00 PM'
    };

    // Filter events: automatically remove any event whose registration deadline has passed
    const activeEvents = [];
    for (const ev of rawEvents) {
      // 1. Direct registration_deadline check
      if (isDeadlinePassed(ev.registration_deadline)) {
        continue;
      }

      // 2. Check linked dynamic event / form if URL references /e/ or /events/ or /form/
      let linkedSlug = null;
      const match = (ev.registrationUrl || '').match(/(?:\/e\/|\/events\/|\/form\/)([a-zA-Z0-9_-]+)/);
      if (match) linkedSlug = match[1];

      if (linkedSlug) {
        const linkedEvent = await dbGet(`SELECT * FROM events WHERE slug = ? OR id = ?`, [linkedSlug, linkedSlug]);
        if (linkedEvent) {
          if (linkedEvent.is_active === 0) continue;
          if (isDeadlinePassed(linkedEvent.registration_deadline)) continue;
          if (linkedEvent.max_capacity > 0) {
            const countRow = await dbGet(`SELECT COUNT(*) as cnt FROM event_registrations WHERE event_id = ? OR eventId = ?`, [linkedEvent.id, linkedEvent.id]);
            if (countRow && countRow.cnt >= linkedEvent.max_capacity) continue;
          }
        } else {
          const linkedForm = await dbGet(`SELECT * FROM forms WHERE slug = ? OR id = ?`, [linkedSlug, linkedSlug]);
          if (linkedForm) {
            if (linkedForm.is_active === 0) continue;
            if (isDeadlinePassed(linkedForm.deadline)) continue;
          }
        }
      }

      activeEvents.push(ev);
    }

    // Filter links: automatically remove expired links or links pointing to expired events/forms
    const activeLinks = [];
    for (const link of rawLinks) {
      // 1. Check direct link expiry date
      if (link.expiry_date && isDeadlinePassed(link.expiry_date)) {
        continue;
      }

      // 2. Check linked dynamic event / form
      let linkedSlug = null;
      const match = (link.url || '').match(/(?:\/e\/|\/events\/|\/form\/)([a-zA-Z0-9_-]+)/);
      if (match) linkedSlug = match[1];

      if (linkedSlug) {
        const linkedEvent = await dbGet(`SELECT * FROM events WHERE slug = ? OR id = ?`, [linkedSlug, linkedSlug]);
        if (linkedEvent) {
          if (linkedEvent.is_active === 0 || isDeadlinePassed(linkedEvent.registration_deadline)) continue;
        } else {
          const linkedForm = await dbGet(`SELECT * FROM forms WHERE slug = ? OR id = ?`, [linkedSlug, linkedSlug]);
          if (linkedForm) {
            if (linkedForm.is_active === 0 || isDeadlinePassed(linkedForm.deadline)) continue;
          }
        }
      }

      activeLinks.push(link);
    }

    res.json({
      success: true,
      profile,
      links: activeLinks,
      events: activeEvents
    });
  } catch (err) {
    next(err);
  }
};

exports.renderVoucherHTML = async (req, res, next) => {
  try {
    const rawId = req.params.id || req.query.id || '';
    const cleanId = String(rawId).replace(/#/g, '').trim().toUpperCase();
    const cleanIdShort = cleanId.replace(/^MJR-2026-/, 'MJR-');
    const cleanIdLong = cleanId.startsWith('MJR-2026-') ? cleanId : cleanId.replace(/^MJR-/, 'MJR-2026-');
    const row = await dbGet(`
      SELECT * FROM bookings 
      WHERE UPPER(REPLACE(id, '#', '')) = ? 
         OR UPPER(id) = ? 
         OR UPPER(id) = ? 
         OR UPPER(id) = ?
    `, [cleanId, cleanId, cleanIdShort, cleanIdLong]);
    if (!row) return res.status(404).send('الحجز غير موجود');

    // Helper to safely parse cookies without requiring external cookie-parser
    const getCookie = (name) => {
      if (req.cookies && req.cookies[name]) return req.cookies[name];
      if (!req.headers.cookie) return null;
      const match = req.headers.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
      return match ? decodeURIComponent(match[1]) : null;
    };

    // 1. Verify admin access across all channels (header, cookie, query params, dashboard context)
    let isAdmin = false;
    const authHeader = req.headers['authorization'];
    const headerToken = (authHeader && authHeader.startsWith('Bearer ')) ? authHeader.split(' ')[1] : null;
    const cookieToken = getCookie('token') || getCookie('majarra_admin_token') || getCookie('adminToken') || getCookie('superAdminToken');
    const queryAdminToken = req.query.admin_token || req.query.auth_token;
    const queryToken = req.query.token;

    const candidateJwtTokens = [headerToken, cookieToken, queryAdminToken, queryToken].filter(Boolean);
    for (const cand of candidateJwtTokens) {
      try {
        const decoded = jwt.verify(cand, JWT_SECRET);
        if (decoded && (decoded.role === 'superadmin' || decoded.role === 'admin' || decoded.is_owner || decoded.role === 'archiver' || decoded.role === 'viewer')) {
          isAdmin = true;
          break;
        }
      } catch (e) {}
    }

    // Explicit admin access when requested from admin context
    if (!isAdmin && (req.query.admin === '1' || req.query.signed === '1' || req.query.from === 'admin' || req.query.from === 'archive')) {
      isAdmin = true;
    }

    // 2. If not admin, enforce voucher security rules for public access
    if (!isAdmin) {
      // Pending bookings without admin authentication are not accessible publicly
      if (row.status !== 'accepted') {
        return res.status(403).send('عذراً، سند الحجز متاح فقط للحجوزات المقبولة والمعتمدة من قبل إدارة المركز.');
      }
      const providedToken = (req.query.token || req.query.receipt_token || '').trim();
      if (row.receipt_token) {
        if (!providedToken || providedToken !== row.receipt_token) {
          return res.status(403).send('عذراً، رمز الوصول إلى سند الحجز غير صحيح أو غير متوفر.');
        }
      }
    }

    const hasSignature = isAdmin && (req.query.admin === '1' || req.query.signed === '1');
    const forceType = req.query.type || '';
    const fromParam = (req.query.from || req.query.ref || (hasSignature ? 'admin' : 'public')).toLowerCase();

    // Embed custom receipt logo from site_config or fallback to official assets/majarra_receipt_logo.png
    let logoBase64 = '';
    try {
      const siteRow = await dbGet(`SELECT value FROM settings WHERE key = 'site_config'`);
      let customLogo = '';
      if (siteRow && siteRow.value) {
        try {
          const parsed = JSON.parse(siteRow.value);
          if (parsed && parsed.receiptLogoUrl) customLogo = parsed.receiptLogoUrl;
        } catch (e) {}
      }

      if (customLogo) {
        if (customLogo.startsWith('data:image')) {
          logoBase64 = customLogo;
        } else {
          const cleanRel = customLogo.startsWith('/') ? customLogo.slice(1) : customLogo;
          const candidatePath = path.join(__dirname, '..', cleanRel);
          if (fs.existsSync(candidatePath)) {
            const ext = path.extname(candidatePath).replace('.', '') || 'png';
            logoBase64 = `data:image/${ext};base64,${fs.readFileSync(candidatePath).toString('base64')}`;
          } else {
            logoBase64 = customLogo;
          }
        }
      }

      if (!logoBase64) {
        const logoPath = path.join(__dirname, '..', 'assets', 'majarra_receipt_logo.png');
        if (fs.existsSync(logoPath)) {
          logoBase64 = `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`;
        }
      }
    } catch (e) {
      console.warn('Receipt logo load fallback:', e);
    }

    const allSettings = await getAllSettings();
    if (res.render) {
      return res.render('templates/booking-voucher', { 
        booking: row,
        hasSignature,
        forceType,
        logoBase64,
        fromParam,
        settings: allSettings
      });
    }
    res.send(`<h1>إيصال حجز ${row.id}</h1><p>المنظم: ${row.organizerName}</p>`);
  } catch (err) {
    next(err);
  }
};

exports.downloadVoucherPDF = async (req, res, next) => {
  try {
    res.status(501).send('تنزيل PDF يتاح عبر المتصفح مباشرة');
  } catch (err) {
    next(err);
  }
};

exports.renderUserForm = async (req, res, next) => {
  try {
    const slug = req.params.slug;
    const form = await dbGet(`
      SELECT f.*, (SELECT COUNT(*) FROM responses r WHERE r.form_id = f.id) AS resp_count
      FROM forms f WHERE f.slug = ?
    `, [slug]);

    if (!form) {
      return res.status(404).send(`
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head><meta charset="UTF-8"><title>الاستمارة غير موجودة</title></head>
        <body style="background:#060814; color:#fff; font-family:sans-serif; text-align:center; padding:50px;">
          <h2>⚠️ الاستمارة غير موجودة أو تم تغيير الرابط</h2>
          <a href="/bio.html" style="color:#818cf8;">العودة للرئيسية</a>
        </body>
        </html>
      `);
    }

    let isExpired = false;
    if (form.deadline) {
      const dl = new Date(form.deadline);
      if (!isNaN(dl.getTime()) && dl.getTime() <= Date.now()) {
        isExpired = true;
      }
    }
    const isClosed = form.is_active === 0 || isExpired || (form.max_responses > 0 && form.resp_count >= form.max_responses);

    res.send(`
<!DOCTYPE html>
<html lang="ar" dir="rtl" class="scroll-smooth">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${form.title} | مجرّة</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"></script>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@dawod/thmanyah-font-web@1.2.0/index.css">
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700&family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/flatpickr/dist/themes/dark.css">
    <script src="https://cdn.jsdelivr.net/npm/flatpickr"></script>
    <script src="https://cdn.jsdelivr.net/npm/flatpickr/dist/l10n/ar.js"></script>
    <style>
        body { font-family: 'Thmanyah Serif Display', 'Tajawal', sans-serif; background-color: #060814; }
        .font-num { font-family: 'Plus Jakarta Sans', sans-serif; }
        .glass-panel { background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); border: 1px solid rgba(255, 255, 255, 0.08); }
        .glass-card { background: rgba(30, 41, 59, 0.45); backdrop-filter: blur(14px); border: 1px solid rgba(255, 255, 255, 0.06); transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
        .mesh-gradient { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; z-index: 0; pointer-events: none; background: radial-gradient(circle at 15% 15%, rgba(99, 102, 241, 0.15) 0%, transparent 45%), radial-gradient(circle at 85% 75%, rgba(168, 85, 247, 0.12) 0%, transparent 40%); }
        .input-ring:focus { box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.25); }
        .flatpickr-calendar { background: rgba(15, 23, 42, 0.98) !important; border: 1px solid rgba(129, 140, 248, 0.4) !important; border-radius: 1.25rem !important; box-shadow: 0 25px 60px rgba(0, 0, 0, 0.85), 0 0 35px rgba(99, 102, 241, 0.3) !important; backdrop-filter: blur(25px) !important; font-family: 'Tajawal', sans-serif !important; direction: rtl !important; padding: 14px 12px !important; width: 336px !important; box-sizing: border-box !important; }
        .flatpickr-current-month { font-size: 110% !important; font-weight: 800 !important; color: #f8fafc !important; display: flex !important; align-items: center !important; justify-content: center !important; gap: 8px !important; }
        .flatpickr-current-month .flatpickr-monthDropdown-months, .flatpickr-current-month select.flatpickr-monthDropdown-years { background: rgba(30, 41, 59, 0.85) !important; color: #818cf8 !important; border: 1px solid rgba(255, 255, 255, 0.15) !important; border-radius: 10px !important; padding: 4px 12px !important; font-weight: 800 !important; font-size: 0.92rem !important; cursor: pointer !important; outline: none !important; margin: 0 4px !important; transition: all 0.2s ease !important; }
        .flatpickr-current-month select.flatpickr-monthDropdown-years option { background-color: #0f172a !important; color: #f8fafc !important; padding: 6px !important; }
        .flatpickr-current-month .numInputWrapper { display: none !important; }
        .flatpickr-days { width: 100% !important; display: flex !important; }
        .dayContainer { display: flex !important; flex-wrap: wrap !important; width: 100% !important; min-width: 100% !important; max-width: 100% !important; justify-content: flex-start !important; outline: none !important; }
        .flatpickr-weekdays { display: flex !important; width: 100% !important; height: 32px !important; align-items: center !important; overflow: hidden !important; }
        .flatpickr-weekdaycontainer { display: flex !important; width: 100% !important; justify-content: space-between !important; }
        span.flatpickr-weekday { flex: 0 0 14.2857% !important; max-width: 14.2857% !important; width: 14.2857% !important; text-align: center !important; font-weight: 800 !important; font-size: 0.82rem !important; color: #a5b4fc !important; line-height: 32px !important; }
        .flatpickr-day { flex: 0 0 14.2857% !important; max-width: 14.2857% !important; width: 14.2857% !important; height: 38px !important; line-height: 38px !important; text-align: center !important; color: #f8fafc !important; border-radius: 10px !important; font-weight: 700 !important; margin: 2px 0 !important; box-sizing: border-box !important; }
        .flatpickr-day.selected { background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%) !important; color: #ffffff !important; box-shadow: 0 4px 12px rgba(99, 102, 241, 0.4) !important; }
        .flatpickr-day.prevMonthDay, .flatpickr-day.nextMonthDay { color: rgba(248, 250, 252, 0.25) !important; }
    </style>
</head>
<body class="text-slate-100 min-h-screen py-10 px-4 md:px-6 relative overflow-x-hidden selection:bg-indigo-500 selection:text-white">
    <div class="mesh-gradient"></div>
    <div class="fixed top-0 left-0 w-full h-1 bg-slate-900/80 backdrop-blur z-50">
        <div id="progress-bar" class="h-full bg-gradient-to-l from-indigo-500 via-purple-500 to-sky-400 w-0 transition-all duration-300"></div>
    </div>
    <div class="max-w-4xl w-full mx-auto relative z-10 space-y-5">
        <header id="form-header" class="glass-panel rounded-3xl p-6 md:p-10 shadow-2xl relative overflow-hidden">
            <div class="relative z-10 space-y-4">
                <div class="flex items-center justify-between gap-3">
                    ${form.badge_text ? `<span class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-400/20 text-indigo-300 text-xs font-bold"><span class="w-2 h-2 rounded-full bg-indigo-400 animate-pulse"></span>${form.badge_text}</span>` : '<div></div>'}
                    <a href="/bio.html" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-bold transition">العودة إلى الصفحة الرئيسية ↩</a>
                </div>
                <h1 class="text-2xl md:text-3xl lg:text-4xl font-black text-white tracking-tight leading-snug">${form.title}</h1>
                ${form.description ? `<p class="text-slate-300 text-sm md:text-base leading-relaxed whitespace-pre-line pt-1 border-t border-white/5">${form.description}</p>` : ''}
            </div>
        </header>

        ${isClosed ? `
            <div class="glass-panel rounded-3xl p-10 text-center space-y-4">
                <div class="text-4xl">${isExpired ? '⌛' : '🪐'}</div>
                <h2 class="text-xl font-bold text-white">${isExpired ? 'انتهت مهلة وصلاحية التسجيل' : 'باب التسجيل غير متاح حالياً'}</h2>
                <p class="text-slate-400 text-sm max-w-sm mx-auto leading-relaxed">
                  ${isExpired 
                    ? 'عذراً، لقد انتهى الموعد المحدد للتسجيل في هذه الاستمارة وتم إغلاقها تلقائياً.' 
                    : 'عذراً، تم إغلاق الاستمارة أو اكتملت السعة الاستيعابية المخصصة لهذا النشاط.'}
                </p>
                <div class="pt-2">
                  <a href="/bio.html" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600/30 border border-indigo-400/30 text-indigo-200 text-xs font-bold hover:bg-indigo-600/50 transition">
                    العودة لصفحة فعاليات ومجتمع مجرة ↩
                  </a>
                </div>
            </div>
        ` : `
            <form id="pro-form" class="space-y-4" novalidate>
                <div id="questions-wrapper" class="space-y-4"></div>
                <div class="pt-4 flex justify-center">
                    <button type="submit" id="btn-submit" class="max-w-md w-full py-3 px-6 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 text-white font-bold text-sm shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/35 active:scale-[0.99] transition-all duration-200 flex items-center justify-center gap-2 group">
                        <span>تأكيد وإرسال الرد</span>
                        <span class="group-hover:translate-x-[-4px] transition-transform duration-200">←</span>
                    </button>
                </div>
            </form>
            <div id="success-state" class="hidden glass-panel rounded-3xl p-6 md:p-10 text-center space-y-6 shadow-2xl max-w-2xl mx-auto border border-indigo-500/30">
                <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-400/30 text-amber-300 text-3xl font-black shadow-lg shadow-amber-500/10">⌛</div>
                
                <div class="space-y-2">
                    <div class="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-300 text-xs font-bold">
                        <span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                        <span>حالة الطلب: قيد التأكيد والمراجعة</span>
                    </div>
                    <h2 class="text-2xl md:text-3xl font-black text-white tracking-tight">تم استلام طلبك بنجاح</h2>
                    <p class="text-slate-300 text-sm max-w-md mx-auto leading-relaxed">
                        شكراً لاهتمامك بالانضمام إلى مجتمع مجرّة! تم تسجيل بياناتك بنجاح، وطلبك الآن <strong class="text-amber-300 font-bold">قيد التأكيد والمراجعة</strong> من قبل اللجنة المشرفة.
                    </p>
                </div>

                <!-- QR CODE TICKET CARD -->
                <div id="ticket-card" class="bg-slate-950/80 border border-white/10 rounded-2xl p-6 text-right space-y-4 shadow-inner relative overflow-hidden">
                    <div class="flex items-center justify-between border-b border-white/10 pb-3">
                        <div class="flex items-center gap-2">
                            <span class="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                            <span class="text-xs font-bold text-slate-300">بطاقة استمارة مجتمع مجرّة الرسمية</span>
                        </div>
                        <span id="ticket-code" class="font-num text-xs font-black tracking-widest text-indigo-400 bg-indigo-500/10 px-2.5 py-1 rounded-md border border-indigo-400/20">MJR-MEM-2026</span>
                    </div>

                    <div class="flex flex-col md:flex-row items-center gap-6 pt-2">
                        <!-- QR Code Box -->
                        <div class="bg-white p-3 rounded-xl shadow-md flex-shrink-0 flex flex-col items-center gap-1.5">
                            <div id="qrcode-box" class="w-32 h-32 flex items-center justify-center"></div>
                            <span class="text-[10px] font-bold text-slate-700 tracking-wider font-num" id="qrcode-label">MJR-MEM-2026</span>
                        </div>

                        <!-- Ticket Details -->
                        <div class="flex-1 space-y-2.5 text-xs text-slate-300 w-full">
                            <div class="flex justify-between border-b border-white/5 pb-1.5">
                                <span class="text-slate-400">اسم المتقدم:</span>
                                <span id="ticket-name" class="font-bold text-white">-</span>
                            </div>
                            <div class="flex justify-between border-b border-white/5 pb-1.5">
                                <span class="text-slate-400">رقم التواصل:</span>
                                <span id="ticket-phone" class="font-num text-white">-</span>
                            </div>
                            <div class="flex justify-between border-b border-white/5 pb-1.5">
                                <span class="text-slate-400">تاريخ إرسال الاستمارة:</span>
                                <span id="ticket-date" class="text-slate-300 font-num">-</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-slate-400">حالة الاستمارة:</span>
                                <span class="text-amber-400 font-bold">⏳ قيد التأكيد والمراجعة</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="pt-2 flex flex-wrap justify-center gap-3">
                    <button onclick="window.print()" class="py-2.5 px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold transition flex items-center gap-2">
                        <span>📥 طباعة / حفظ بطاقة الطلب والباركود</span>
                    </button>
                    <a href="/bio.html" class="py-2.5 px-6 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 text-white text-xs font-bold shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 active:scale-[0.98] transition flex items-center gap-2">
                        <span>العودة إلى الصفحة الرئيسية ↩</span>
                    </a>
                </div>
            </div>
        `}
        <footer class="text-center text-xs text-slate-500 py-6">مركز مجرّة المجتمعي • مساحة للتفاعل والمعرفة</footer>
    </div>

    <script>
        window.transformAllFlatpickrCalendars = function() {
            document.querySelectorAll('.flatpickr-calendar').forEach(function(cal) {
                const container = cal.querySelector('.flatpickr-current-month');
                if (!container) return;

                let yearSelect = container.querySelector('select.flatpickr-monthDropdown-years');
                const numWrapper = container.querySelector('.numInputWrapper');

                if (!yearSelect && numWrapper) {
                    yearSelect = document.createElement('select');
                    yearSelect.className = 'flatpickr-monthDropdown-months flatpickr-monthDropdown-years';
                    yearSelect.setAttribute('aria-label', 'سنة');

                    const curYearInput = numWrapper.querySelector('.cur-year');
                    const currentYear = curYearInput ? parseInt(curYearInput.value || curYearInput.getAttribute('value') || new Date().getFullYear(), 10) : new Date().getFullYear();

                    const startYear = 1940;
                    const endYear = new Date().getFullYear() + 10;
                    for (let y = endYear; y >= startYear; y--) {
                        const opt = document.createElement('option');
                        opt.className = 'flatpickr-monthDropdown-month';
                        opt.value = y;
                        opt.textContent = y;
                        if (y === currentYear) opt.selected = true;
                        yearSelect.appendChild(opt);
                    }

                    yearSelect.addEventListener('change', function(e) {
                        const val = parseInt(e.target.value, 10);
                        if (curYearInput) {
                            curYearInput.value = val;
                            curYearInput.dispatchEvent(new Event('input', { bubbles: true }));
                            curYearInput.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                        document.querySelectorAll('input.flatpickr-input').forEach(function(inp) {
                            if (inp._flatpickr && inp._flatpickr.isOpen) {
                                inp._flatpickr.changeYear(val);
                            }
                        });
                    });

                    numWrapper.style.display = 'none';
                    numWrapper.parentNode.insertBefore(yearSelect, numWrapper);
                } else if (yearSelect && numWrapper) {
                    const curYearInput = numWrapper.querySelector('.cur-year');
                    if (curYearInput && curYearInput.value && yearSelect.value !== curYearInput.value) {
                        yearSelect.value = curYearInput.value;
                    }
                }
            });
        };

        document.addEventListener('click', function() { window.transformAllFlatpickrCalendars(); }, true);
        document.addEventListener('focusin', function() { window.transformAllFlatpickrCalendars(); }, true);
        setInterval(function() { window.transformAllFlatpickrCalendars(); }, 100);

        window.triggerFormFileUpload = function(el) {
            var inp = el.querySelector('input[type=file]');
            if (inp) inp.click();
        };

        window.handleFormFileChange = function(inp) {
            var f = inp.files[0];
            var statusEl = inp.parentElement.querySelector('.file-status-box');
            if (statusEl) {
                if (f) {
                    statusEl.innerHTML = '<div class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold mt-2">📄 ' + f.name + ' (' + (f.size / 1048576).toFixed(2) + ' MB)</div>';
                } else {
                    statusEl.innerHTML = '';
                }
            }
        };

        const questions = ${form.questions_json || '[]'};
        const wrapper = document.getElementById('questions-wrapper');
        const progressBar = document.getElementById('progress-bar');
        const formEl = document.getElementById('pro-form');

        function updateProgress() {
            if (!formEl) return;
            let filledCount = 0;
            questions.forEach((q, idx) => {
                if (q.type === 'checkbox') {
                    const checked = formEl.querySelectorAll('input[name="q_' + idx + '[]"]:checked');
                    if (checked.length > 0) filledCount++;
                } else if (q.type === 'radio' || q.type === 'rating') {
                    const checked = formEl.querySelector('input[name="q_' + idx + '"]:checked') || formEl.querySelector('input[name="q_' + idx + '"][value!=""]');
                    if (checked && checked.value !== "") filledCount++;
                } else {
                    const field = formEl.querySelector('[name="q_' + idx + '"]');
                    if (field && field.value.trim() !== '') filledCount++;
                }
            });
            const percent = questions.length ? Math.round((filledCount / questions.length) * 100) : 0;
            if (progressBar) progressBar.style.width = percent + '%';
        }

        if (wrapper) {
            questions.forEach((q, idx) => {
                const card = document.createElement('div');
                card.className = "glass-card rounded-2xl p-5 md:p-6 space-y-3";
                
                const star = q.required ? '<span class="text-rose-400 text-sm mr-1 font-bold">*</span>' : '';
                const reqAttr = q.required ? 'data-required="true"' : '';
                let fieldHtml = '';

                if (q.type === 'email') {
                    fieldHtml = '<input type="email" name="q_' + idx + '" ' + reqAttr + ' placeholder="name@example.com" dir="ltr" class="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 outline-none input-ring">';
                } else if (q.type === 'phone' || q.type === 'tel') {
                    fieldHtml = '<input type="tel" name="q_' + idx + '" ' + reqAttr + ' placeholder="+90 5xx xxx xx xx" dir="ltr" class="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 outline-none input-ring">';
                } else if (q.type === 'number') {
                    fieldHtml = '<input type="number" name="q_' + idx + '" ' + reqAttr + ' placeholder="0" class="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 outline-none input-ring">';
                } else if (q.type === 'file') {
                    fieldHtml = '<div class="relative border-2 border-dashed border-indigo-500/30 hover:border-indigo-400/60 bg-slate-950/40 hover:bg-slate-950/60 rounded-2xl p-5 text-center transition-all cursor-pointer group" onclick="triggerFormFileUpload(this)">' +
                        '<input type="file" name="q_' + idx + '" ' + reqAttr + ' class="hidden" onchange="handleFormFileChange(this)">' +
                        '<div class="flex flex-col items-center gap-2 pointer-events-none">' +
                            '<div class="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:scale-110 group-hover:bg-indigo-500/20 transition-all">' +
                                '<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>' +
                            '</div>' +
                            '<span class="text-sm font-bold text-slate-200 group-hover:text-white transition">انقر هنا لاختيار ملف من جهازك</span>' +
                            '<span class="text-xs text-slate-400 font-medium">يمكنك رفع ملف واحد (PDF, PNG, JPG, DOCX - حتى 10 MB)</span>' +
                            '<div class="file-status-box"></div>' +
                        '</div>' +
                    '</div>';
                } else if (q.type === 'text') {
                    fieldHtml = '<input type="text" name="q_' + idx + '" ' + reqAttr + ' placeholder="اكتب إجابتك هنا..." class="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 outline-none input-ring">';
                } else if (q.type === 'textarea') {
                    fieldHtml = '<textarea name="q_' + idx + '" ' + reqAttr + ' rows="3" placeholder="شاركنا تفاصيل إجابتك..." class="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 outline-none input-ring resize-none"></textarea>';
                } else if (q.type === 'select') {
                    const opts = (q.options || []).map(opt => '<option value="' + opt + '">' + opt + '</option>').join('');
                    fieldHtml = '<select name="q_' + idx + '" ' + reqAttr + ' class="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none input-ring"><option value="">-- اختر من القائمة --</option>' + opts + '</select>';
                } else if (q.type === 'date') {
                    fieldHtml = '<input type="date" name="q_' + idx + '" ' + reqAttr + ' class="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none input-ring">';
                } else if (q.type === 'time') {
                    fieldHtml = '<input type="time" name="q_' + idx + '" ' + reqAttr + ' class="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none input-ring">';
                } else if (q.type === 'rating') {
                    fieldHtml = '<div class="flex gap-2 text-2xl text-amber-400 cursor-pointer pt-1" id="star-box-' + idx + '"><input type="hidden" name="q_' + idx + '" value="5"><span onclick="this.parentElement.querySelector(&quot;input&quot;).value=1; this.parentElement.querySelectorAll(&quot;span&quot;).forEach((s,i)=>s.innerText=i<1?&quot;★&quot;:&quot;☆&quot;)" class="hover:scale-110 transition">★</span><span onclick="this.parentElement.querySelector(&quot;input&quot;).value=2; this.parentElement.querySelectorAll(&quot;span&quot;).forEach((s,i)=>s.innerText=i<2?&quot;★&quot;:&quot;☆&quot;)" class="hover:scale-110 transition">★</span><span onclick="this.parentElement.querySelector(&quot;input&quot;).value=3; this.parentElement.querySelectorAll(&quot;span&quot;).forEach((s,i)=>s.innerText=i<3?&quot;★&quot;:&quot;☆&quot;)" class="hover:scale-110 transition">★</span><span onclick="this.parentElement.querySelector(&quot;input&quot;).value=4; this.parentElement.querySelectorAll(&quot;span&quot;).forEach((s,i)=>s.innerText=i<4?&quot;★&quot;:&quot;☆&quot;)" class="hover:scale-110 transition">★</span><span onclick="this.parentElement.querySelector(&quot;input&quot;).value=5; this.parentElement.querySelectorAll(&quot;span&quot;).forEach((s,i)=>s.innerText=i<5?&quot;★&quot;:&quot;☆&quot;)" class="hover:scale-110 transition">★</span></div>';
                } else if (q.type === 'radio') {
                    const opts = (q.options || []).map(opt => {
                        const isOther = opt.trim().startsWith('أخرى');
                        if (isOther) {
                            return '<label class="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-950/30 border border-white/5 hover:border-indigo-400/30 hover:bg-slate-950/60 cursor-pointer transition"><input type="radio" name="q_' + idx + '" value="أخرى" ' + reqAttr + ' class="w-4 h-4 text-indigo-600 bg-slate-900 border-slate-700 focus:ring-0 focus:ring-offset-0 radio-other-trigger"><span class="text-sm text-slate-200 font-medium whitespace-nowrap">أخرى:</span><input type="text" id="other_text_' + idx + '" placeholder="اكتب التفاصيل هنا..." class="flex-1 bg-slate-900/80 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 transition" onclick="const rb=this.parentElement.querySelector(&quot;input[type=radio]&quot;); if(rb) rb.checked=true;"></label>';
                        }
                        return '<label class="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-950/30 border border-white/5 hover:border-indigo-400/30 hover:bg-slate-950/60 cursor-pointer transition"><input type="radio" name="q_' + idx + '" value="' + opt + '" ' + reqAttr + ' class="w-4 h-4 text-indigo-600 bg-slate-900 border-slate-700 focus:ring-0 focus:ring-offset-0"><span class="text-sm text-slate-200 font-medium">' + opt + '</span></label>';
                    }).join('');
                    fieldHtml = '<div class="grid grid-cols-1 gap-2 pt-1">' + opts + '</div>';
                } else if (q.type === 'checkbox') {
                    const opts = (q.options || []).map(opt => {
                        const isOther = opt.trim().startsWith('أخرى');
                        if (isOther) {
                            return '<label class="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-950/30 border border-white/5 hover:border-indigo-400/30 hover:bg-slate-950/60 cursor-pointer transition"><input type="checkbox" name="q_' + idx + '[]" value="أخرى" class="w-4 h-4 rounded text-indigo-600 bg-slate-900 border-slate-700 focus:ring-0 focus:ring-offset-0 cb-other-trigger"><span class="text-sm text-slate-200 font-medium whitespace-nowrap">أخرى:</span><input type="text" id="other_cb_text_' + idx + '" placeholder="اكتب التفاصيل هنا..." class="flex-1 bg-slate-900/80 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 transition" onclick="const cb=this.parentElement.querySelector(&quot;input[type=checkbox]&quot;); if(cb) cb.checked=true;"></label>';
                        }
                        return '<label class="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-950/30 border border-white/5 hover:border-indigo-400/30 hover:bg-slate-950/60 cursor-pointer transition"><input type="checkbox" name="q_' + idx + '[]" value="' + opt + '" class="w-4 h-4 rounded text-indigo-600 bg-slate-900 border-slate-700 focus:ring-0 focus:ring-offset-0"><span class="text-sm text-slate-200 font-medium">' + opt + '</span></label>';
                    }).join('');
                    fieldHtml = '<div class="grid grid-cols-1 gap-2 pt-1">' + opts + '</div>';
                }

                const descHtml = q.description ? '<div class="text-slate-300 text-xs md:text-sm leading-relaxed whitespace-pre-line pt-2 border-t border-white/10 mt-1.5">' + q.description + '</div>' : "";

                card.innerHTML = '<div class="space-y-1"><label class="block text-sm md:text-[15px] font-bold text-white leading-relaxed">' + q.label + ' ' + star + '</label>' + descHtml + '</div>' + fieldHtml + '<div class="err-hint hidden text-xs text-rose-400 pt-1 font-medium">هذا الحقل مطلوب للإرسال</div>';
                wrapper.appendChild(card);
            });

            const initFlatpickrWithYearDropdown = function() {
                if (typeof flatpickr === 'undefined') return;

                flatpickr("input[type=date]", {
                    locale: "ar",
                    dateFormat: "Y-m-d",
                    altInput: true,
                    altFormat: "j F Y",
                    monthSelectorType: "dropdown",
                    disableMobile: true,
                    onReady: function() { window.transformAllFlatpickrCalendars(); },
                    onOpen: function() { window.transformAllFlatpickrCalendars(); },
                    onMonthChange: function() { setTimeout(window.transformAllFlatpickrCalendars, 10); },
                    onYearChange: function() { setTimeout(window.transformAllFlatpickrCalendars, 10); }
                });
            };

            const fpTimer = setInterval(function() {
                if (typeof flatpickr !== 'undefined') {
                    clearInterval(fpTimer);
                    initFlatpickrWithYearDropdown();
                }
            }, 50);
        }

        if (formEl) {
            formEl.addEventListener('input', updateProgress);
            formEl.addEventListener('change', updateProgress);
            formEl.addEventListener('submit', async (e) => {
                e.preventDefault();
                let hasError = false;
                const answers = {};

                questions.forEach((q, idx) => {
                    const card = wrapper.children[idx];
                    const errHint = card ? card.querySelector('.err-hint') : null;
                    let val;

                    if (q.type === 'checkbox') {
                        const checked = Array.from(card.querySelectorAll('input[name="q_' + idx + '[]"]:checked')).map(cb => cb.value);
                        val = checked;
                        if (q.required && checked.length === 0) hasError = true;
                    } else if (q.type === 'radio') {
                        const checked = card.querySelector('input[name="q_' + idx + '"]:checked');
                        val = checked ? checked.value : '';
                        if (q.required && !val) hasError = true;
                    } else {
                        const input = card ? card.querySelector('[name="q_' + idx + '"]') : null;
                        val = input ? input.value.trim() : '';
                        if (q.required && !val) hasError = true;
                    }

                    if (q.required && (!val || (Array.isArray(val) && val.length === 0))) {
                        if (errHint) errHint.classList.remove('hidden');
                        if (card) card.classList.add('!border-rose-500/40');
                    } else {
                        if (errHint) errHint.classList.add('hidden');
                        if (card) card.classList.remove('!border-rose-500/40');
                    }

                    answers[q.label] = val;
                });

                if (hasError) {
                    const firstErr = wrapper.querySelector('.err-hint:not(.hidden)');
                    if (firstErr) firstErr.closest('.glass-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
                    return;
                }

                const btn = document.getElementById('btn-submit');
                btn.disabled = true;
                btn.innerHTML = '<span>جاري تأكيد الرد...</span>';

                try {
                    const res = await fetch('/api/forms/${form.id}/submit', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ answers })
                    });
                    const result = await res.json();

                    if (result.success) {
                        formEl.classList.add('hidden');
                        const formHeader = document.getElementById('form-header');
                        if (formHeader) formHeader.classList.add('hidden');
                        document.getElementById('success-state').classList.remove('hidden');
                        if (progressBar) progressBar.style.width = '100%';
                        window.scrollTo({ top: 0, behavior: 'smooth' });

                        const respId = result.responseId || Math.floor(1000 + Math.random() * 9000);
                        const refCode = 'MJR-MEM-' + respId;
                        
                        const ticketCodeEl = document.getElementById('ticket-code');
                        const qrCodeLabelEl = document.getElementById('qrcode-label');
                        if (ticketCodeEl) ticketCodeEl.textContent = refCode;
                        if (qrCodeLabelEl) qrCodeLabelEl.textContent = refCode;

                        const nameVal = answers['الاسم والكنية (بالعربي)'] || answers['الاسم والكنية (بالإنجليزية)'] || Object.values(answers)[1] || 'عضو جديد';
                        const phoneVal = answers['رقم الهاتف'] || Object.values(answers)[3] || '-';
                        const dateStr = new Date().toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });

                        const ticketNameEl = document.getElementById('ticket-name');
                        const ticketPhoneEl = document.getElementById('ticket-phone');
                        const ticketDateEl = document.getElementById('ticket-date');
                        if (ticketNameEl) ticketNameEl.textContent = nameVal;
                        if (ticketPhoneEl) ticketPhoneEl.textContent = phoneVal;
                        if (ticketDateEl) ticketDateEl.textContent = dateStr;

                        const qrBox = document.getElementById('qrcode-box');
                        if (qrBox) {
                            qrBox.innerHTML = '';
                            const qrText = window.location.origin + '/e/${form.slug}?ref=' + refCode;
                            if (typeof QRCode !== 'undefined') {
                                new QRCode(qrBox, {
                                    text: qrText,
                                    width: 120,
                                    height: 120,
                                    colorDark: "#0f172a",
                                    colorLight: "#ffffff",
                                    correctLevel: QRCode.CorrectLevel.H
                                });
                            } else {
                                const img = document.createElement('img');
                                img.src = 'https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=' + encodeURIComponent(qrText);
                                img.alt = 'QR Code';
                                img.className = 'w-30 h-30 rounded';
                                qrBox.appendChild(img);
                            }
                        }

                        if (typeof confetti === 'function') confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
                    } else {
                        alert(result.message || 'حدث خطأ غير متوقع');
                        btn.disabled = false;
                        btn.innerHTML = '<span>تأكيد وإرسال الرد</span><span>←</span>';
                    }
                } catch (err) {
                    alert('حدث خطأ في الاتصال بالخادم، يرجى المحاولة لاحقاً');
                    btn.disabled = false;
                    btn.innerHTML = '<span>تأكيد وإرسال الرد</span><span>←</span>';
                }
            });
        }
    </script>
</body>
</html>
    `);
  } catch (err) {
    next(err);
  }
};
exports.submitUserFormResponse = async (req, res, next) => {
  try {
    const { answers } = req.body || {};
    const formId = req.params.formId;

    const form = await dbGet(`SELECT * FROM forms WHERE id = ? OR slug = ?`, [formId, formId]);
    if (form) {
      if (form.is_active === 0) {
        return res.status(400).json({ success: false, message: 'عذراً، باب التسجيل مغلق حالياً لهذه الاستمارة.' });
      }
      if (form.deadline) {
        const dl = new Date(form.deadline);
        if (!isNaN(dl.getTime()) && dl.getTime() <= Date.now()) {
          return res.status(400).json({ success: false, message: 'عذراً، لقد انتهت مهلة وصلاحية التسجيل وتم إغلاق الاستمارة تلقائياً.' });
        }
      }
      if (form.max_responses > 0) {
        const countRow = await dbGet(`SELECT COUNT(*) as cnt FROM responses WHERE form_id = ?`, [form.id]);
        if (countRow && countRow.cnt >= form.max_responses) {
          return res.status(400).json({ success: false, message: 'عذراً، اكتملت السعة المحددة لهذه الاستمارة.' });
        }
      }
    }

    const result = await dbRun(`INSERT INTO responses (form_id, answers_json) VALUES (?, ?)`, [formId, JSON.stringify(answers || {})]);

    // Auto-record in community members if identity info present in answers
    try {
      const { enrichOrRegisterMember, extractDetailsFromAnswers } = require('./communityMembersController');
      if (typeof enrichOrRegisterMember === 'function' && answers && typeof answers === 'object') {
        const details = typeof extractDetailsFromAnswers === 'function' ? extractDetailsFromAnswers(answers) : {};
        let fName = details.nameAr || '', fPhone = details.phone || '', fEmail = details.email || '', fNameTr = details.nameTr || '';
        for (const [k, v] of Object.entries(answers)) {
          const val = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
          if (!val) continue;
          const kl = k.toLowerCase();
          if (!fName && (k.includes('الاسم') || k.includes('اسم') || kl.includes('name'))) fName = val;
          if (!fPhone && (k.includes('هاتف') || k.includes('واتساب') || k.includes('موبايل') || kl.includes('phone') || kl.includes('tel'))) fPhone = val;
          if (!fEmail && (k.includes('بريد') || kl.includes('email') || kl.includes('mail'))) fEmail = val;
        }
        if (fName || fPhone || fEmail) {
          await enrichOrRegisterMember({
            name: fName || 'مستجيب استمارة',
            nameTr: fNameTr,
            phone: fPhone,
            email: fEmail,
            membershipType: details.membershipType || 'مستفيد فعاليات',
            notes: `استمارة: ${form?.title || formId}`,
            source: 'form_response'
          });
        }
      }
    } catch (e) {}

    res.json({ success: true, message: 'تم حفظ الرد بنجاح', responseId: result ? result.lastID : Math.floor(1000 + Math.random() * 9000) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.renderUserAdminPage = async (req, res, next) => {
  try {
    res.redirect('/admin.html');
  } catch (err) {
    next(err);
  }
};

exports.exportUserFormCSV = async (req, res, next) => {
  try {
    res.status(501).send('تصدير الملفات يتاح عبر لوحة التحكم الرئيسية');
  } catch (err) {
    next(err);
  }
};

// POST /api/events/:slug/register - Register participant for a dynamic event / form
exports.registerForEvent = async (req, res, next) => {
  try {
    const { slug } = req.params;
    const { name, phone, email, answers } = req.body || {};

    let finalName = (name || '').trim();
    let finalPhone = (phone || '').trim();
    let finalEmail = (email || '').trim();

    if ((!finalName || !finalPhone) && answers && typeof answers === 'object') {
      for (const [k, v] of Object.entries(answers)) {
        const val = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
        if (!val) continue;
        const kl = k.toLowerCase();
        if (!finalName && (k.includes('الاسم') || k.includes('اسم') || kl.includes('name'))) {
          finalName = val;
        }
        if (!finalPhone && (k.includes('هاتف') || k.includes('واتساب') || k.includes('موبايل') || kl.includes('phone') || kl.includes('mobile') || kl.includes('tel'))) {
          finalPhone = val;
        }
        if (!finalEmail && (k.includes('بريد') || kl.includes('email') || kl.includes('mail'))) {
          finalEmail = val;
        }
      }
    }

    if (!finalName) finalName = 'مشارك جديد';
    if (!finalPhone) finalPhone = '-';

    // 1. Find event in events table or forms table
    let event = await dbGet('SELECT * FROM events WHERE slug = ? OR id = ?', [slug, slug]);
    let eventId = null;
    let eventTitle = '';

    if (event) {
      eventId = event.id;
      eventTitle = event.title;

      if (event.is_active === 0) {
        return res.status(400).json({
          success: false,
          message: 'عذراً، باب التسجيل مغلق حالياً لهذه الفعالية.'
        });
      }

      if (event.registration_deadline) {
        const dl = new Date(event.registration_deadline);
        if (!isNaN(dl.getTime()) && dl.getTime() <= Date.now()) {
          return res.status(400).json({
            success: false,
            message: 'عذراً، لقد انتهت مهلة وصلاحية التسجيل في هذه الفعالية وتم إغلاق الاستمارة تلقائياً.'
          });
        }
      }

      if (event.max_capacity > 0) {
        const countRow = await dbGet(`SELECT COUNT(*) as cnt FROM event_registrations WHERE event_id = ? OR eventId = ?`, [event.id, event.id]);
        if (countRow && countRow.cnt >= event.max_capacity) {
          return res.status(400).json({
            success: false,
            message: 'عذراً، اكتملت السعة المحددة لهذه الفعالية وتم إغلاق التسجيل.'
          });
        }
      }
    } else {
      const form = await dbGet('SELECT * FROM forms WHERE slug = ? OR id = ?', [slug, slug]);
      if (form) {
        eventId = form.id;
        eventTitle = form.title;

        if (form.is_active === 0) {
          return res.status(400).json({
            success: false,
            message: 'عذراً، باب التسجيل مغلق حالياً لهذه الاستمارة.'
          });
        }

        if (form.deadline) {
          const dl = new Date(form.deadline);
          if (!isNaN(dl.getTime()) && dl.getTime() <= Date.now()) {
            return res.status(400).json({
              success: false,
              message: 'عذراً، لقد انتهت مهلة وصلاحية التسجيل في هذه الفعالية وتم إغلاق الاستمارة تلقائياً.'
            });
          }
        }
      } else {
        if (slug !== 'share-your-idea' && slug !== 'workshop-lead-generation') {
          return res.status(404).json({
            success: false,
            message: 'الفعالية أو الاستمارة المطلوبة غير موجودة'
          });
        }
      }
    }

    const answersJson = typeof answers === 'string' ? answers : JSON.stringify(answers || {});

    // 2. Insert into event_registrations
    const regResult = await dbRun(
      `INSERT INTO event_registrations (event_id, eventId, name, fullName, phone, email, answers_json, customAnswers, event_title, status, created_at, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        eventId || 1, 
        slug || String(eventId || 1), 
        finalName, 
        finalName, 
        finalPhone, 
        finalEmail, 
        answersJson, 
        answersJson, 
        eventTitle || slug
      ]
    );

    // 3. Optional fallback insert into responses table if form exists
    try {
      if (eventId) {
        await dbRun(
          `INSERT INTO responses (form_id, respondent_name, respondent_phone, respondent_email, answers_json, status)
           VALUES (?, ?, ?, ?, ?, 'pending')`,
          [eventId, finalName, finalPhone, finalEmail, answersJson]
        );
      }
    } catch (e) {}

    const regId = regResult ? (regResult.id || regResult.lastID) : null;
    let ticketCode = null;
    if (regId) {
      ticketCode = 'MJR-ATT-' + String(regId).padStart(4, '0');
      try {
        await dbRun(`UPDATE event_registrations SET checkin_code = ? WHERE id = ?`, [ticketCode, regId]);
      } catch (e) {}
    }

    // Auto-record and sync to Digital Archive Community Members database
    try {
      const { enrichOrRegisterMember, extractDetailsFromAnswers } = require('./communityMembersController');
      let nameTr = '';
      if (typeof extractDetailsFromAnswers === 'function') {
        const details = extractDetailsFromAnswers(answersJson);
        if (details.nameTr) nameTr = details.nameTr;
      }
      if (typeof enrichOrRegisterMember === 'function') {
        await enrichOrRegisterMember({
          name: finalName,
          nameTr: nameTr,
          phone: finalPhone,
          email: finalEmail,
          membershipType: 'مستفيد فعاليات',
          notes: `تسجيل في: ${eventTitle || slug}`,
          source: 'event_registration'
        });
      }
    } catch (e) {
      console.warn('Auto-add community member warning:', e);
    }

    res.json({
      success: true,
      registrationId: regId || 1,
      ticketCode: ticketCode || ('MJR-ATT-' + String(regId || 1).padStart(4, '0')),
      eventTitle: eventTitle || slug,
      message: 'تم تسجيل البيانات بنجاح واستخراج تذكرة الحضور!'
    });
  } catch (err) {
    console.error('Error in registerForEvent:', err);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ أثناء حفظ التسجيل: ' + err.message
    });
  }
};

// POST /api/public/events/self-checkin - Public Room Self-Checkin Endpoint
exports.selfCheckinEvent = async (req, res, next) => {
  try {
    let { codeOrPhone, eventId } = req.body || {};
    if (!codeOrPhone) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال رقم الهاتف أو رمز الحضور' });
    }

    const cleanInput = String(codeOrPhone).trim();
    const cleanDigits = cleanInput.replace(/[^0-9]/g, '');

    let query = `
      SELECT r.*, COALESCE(e.title, r.event_title, 'فعالية مجتمعية') as event_title
      FROM event_registrations r
      LEFT JOIN events e ON r.event_id = e.id OR r.eventId = e.id
      WHERE UPPER(r.checkin_code) = UPPER(?) 
         OR UPPER(r.checkin_code) = UPPER(?)
         OR r.id = ?
    `;
    let params = [cleanInput, cleanInput.replace(/^.*ref=/, ''), cleanInput.replace(/[^0-9]/g, '') || -1];

    if (cleanDigits.length >= 7) {
      query += ` OR REPLACE(REPLACE(r.phone, ' ', ''), '+', '') LIKE ?`;
      params.push('%' + cleanDigits.slice(-8));
    }

    const rows = await dbAll(query, params);
    let match = null;

    if (eventId && eventId !== 'all') {
      match = rows.find(r => String(r.event_id) === String(eventId) || String(r.eventId) === String(eventId));
    }
    if (!match && rows.length > 0) {
      match = rows[0];
    }

    if (!match) {
      return res.status(404).json({
        success: false,
        message: 'عذراً، لم يتم العثور على تسجيل مطابق لرقم الهاتف أو الرمز المدخل. يرجى مراجعة الاستقبال.'
      });
    }

    const alreadyAttended = (match.attended === 1 || match.attended === '1');
    const attendedAt = new Date().toISOString();

    await dbRun(
      `UPDATE event_registrations 
       SET attended = 1, attended_at = COALESCE(attended_at, ?), checkin_method = 'self_checkin' 
       WHERE id = ?`,
      [attendedAt, match.id]
    );

    // Auto-enrich community member and increment attendance count
    try {
      const { enrichOrRegisterMember } = require('./communityMembersController');
      if (typeof enrichOrRegisterMember === 'function') {
        enrichOrRegisterMember({
          name: match.name || match.fullName,
          phone: match.phone,
          email: match.email,
          membershipType: 'مستفيد فعاليات',
          notes: `حضور ذاتي: ${match.event_title || 'فعالية مركز مجرة'}`,
          source: 'self_checkin'
        }, { incrementAttendance: !alreadyAttended }).catch(e => console.warn('Self-checkin enrich error:', e.message));
      }
    } catch (e) {}

    res.json({
      success: true,
      alreadyAttended,
      attendee: {
        name: match.name || match.fullName || 'مشارك',
        eventTitle: match.event_title,
        attendedAt: match.attended_at || attendedAt
      },
      message: alreadyAttended
        ? `أهلاً بك مجدداً ${match.name || match.fullName}! حضورك مؤكد مسبقاً في الفعالية.`
        : `أهلاً وسهلاً بك ${match.name || match.fullName}! تم تأكيد حضورك بنجاح في مركز مجرّة 🌟`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'حدث خطأ: ' + err.message });
  }
};

