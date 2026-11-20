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
const { sendInstantPushAlerts } = require('../services/telegramService');

// GET /api/public/all-bookings-sync - Central Sync for Admin & Visitors
exports.getAllBookingsSync = async (req, res, next) => {
  try {
    const rows = await dbAll(`SELECT * FROM bookings ORDER BY createdAt DESC`);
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

// GET /api/public/settings - Get all site settings & hall configs for client sync
exports.getPublicSettings = async (req, res, next) => {
  try {
    const rows = await dbAll(`SELECT key, value FROM settings`);
    const map = {};
    (rows || []).forEach(r => {
      try {
        map[r.key] = JSON.parse(r.value);
      } catch (e) {
        map[r.key] = r.value;
      }
    });

    res.json({
      success: true,
      halls: map.halls_config || {},
      packages: map.packages_config || {},
      site: map.site_config || {},
      policies: map.policies_config || {},
      adminPhone: map.admin_phone || '+90 538 506 29 89',
      adminEmail: map.admin_email || 'nur.beik1237@gmail.com',
      adminInstagram: map.admin_instagram || 'https://www.instagram.com/majarracommunity/',
      adminFacebook: map.admin_facebook || '',
      staffPin: map.staff_pin ? 'configured' : 'default',
      masterPin: map.master_pin ? 'configured' : 'default'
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
    const isPaid = b.isPaidEvent === 'نعم' || b.isPaidEvent === true || b.isPaidEvent === 'نعم_منظمات' || b.isPaidEvent === 'نعم_افراد';
    const feeText = b.feeAmount || (isPaid ? 'تحدد لاحقاً بالليرة التركية (TL)' : '0 TL (نشاط مجاني)');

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

// GET /api/public/bio - Get Bio Hub profile, active links, and active events
exports.getPublicBioData = async (req, res, next) => {
  try {
    let profile = await dbGet(`SELECT * FROM bio_profile LIMIT 1`);
    if (!profile) {
      profile = {
        title: 'مركز مجرّة المجتمعي',
        subtitle: 'Majarra Community Center',
        bioDesc: 'مساحتك الملهِمة في إسطنبول لإقامة ورش العمل، المبادرات الشبابية، الاجتماعات، والفعاليات الثقافية والتعليمية 🚀',
        locationTitle: 'موقع مركز مجرة المجتمعي',
        locationDesc: '__ osmanlı iş merkez __ غازي مختار باشا أمام محطة الترام',
        videoTitle: 'From Idea to Reality | رحلة تحضير مركز مجرّة',
        videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ'
      };
    }

    const links = await dbAll(`SELECT * FROM bio_links WHERE isActive = 1 ORDER BY sortOrder ASC, id ASC`);
    const events = await dbAll(`SELECT * FROM bio_events WHERE isActive = 1 ORDER BY sortOrder ASC, id ASC`);

    res.json({
      success: true,
      profile,
      links,
      events
    });
  } catch (err) {
    next(err);
  }
};

