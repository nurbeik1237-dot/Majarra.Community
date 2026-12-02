/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PC WORKSTATIONS BOOKING CONTROLLER
   - 3 Identical High-End PC Workstations (PC-01, PC-02, PC-03)
   - Weekday-Only Smart Slot Engine (1h, 2h, 3h durations)
   - Real-time Collision Prevention & Live Station Status
   - Mandatory Admin Approval Workflow (Pending -> Accepted)
   - Automatic Synchronization with Community Members CRM
   - Strict Privacy & Phone Validation (05XX XXX XX XX)
   ========================================================================== */

const { dbAll, dbGet, dbRun } = require('../config/database');
const { addPersonToCommunityMembers } = require('./communityMembersController');
const settingsService = require('../services/settingsService');

// 1. Helper: Convert Eastern Arabic numerals to standard Western digits
function normalizeDigits(str) {
  if (!str) return '';
  return String(str)
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .trim();
}

// 2. Helper: Validate & Format 05XXXXXXXXX Phone strictly
function validateAndFormatPhone(raw) {
  const digits = normalizeDigits(raw).replace(/[^0-9]/g, '');
  let phone = digits;
  if (phone.startsWith('905') && phone.length === 12) {
    phone = '0' + phone.substring(2);
  } else if (phone.startsWith('5') && phone.length === 10) {
    phone = '0' + phone;
  }
  if (!/^05\d{9}$/.test(phone)) {
    return { valid: false, error: 'يجب أن يبدأ رقم الواتساب بـ 05 ويتكون من 11 رقماً (مثال: 05XX XXX XX XX)' };
  }
  return { valid: true, phone };
}

// 3. Helper: Time to Minutes & Overlap Check
function timeToMinutes(t) {
  if (!t || !t.includes(':')) return 0;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

function minutesToTime(m) {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function isTimeOverlap(s1, e1, s2, e2) {
  return timeToMinutes(s1) < timeToMinutes(e2) && timeToMinutes(e1) > timeToMinutes(s2);
}

// 4. Helper: Get Current Istanbul Time (HH:MM and YYYY-MM-DD)
function getCurrentIstanbulTime() {
  const now = new Date();
  const trDateStr = now.toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' }); // YYYY-MM-DD
  const trTimeStr = now.toLocaleTimeString('en-GB', { timeZone: 'Europe/Istanbul', hour12: false }); // HH:MM:SS
  const hhmm = trTimeStr.substring(0, 5);
  return { date: trDateStr, time: hhmm, full: now };
}

// 5. Helper: Load PC Workstations Config
async function getPcConfig() {
  const defaultCfg = {
    stations: [
      { id: 'PC-01', name: 'محطة العمل 01', isMaintenance: false },
      { id: 'PC-02', name: 'محطة العمل 02', isMaintenance: false },
      { id: 'PC-03', name: 'محطة العمل 03', isMaintenance: false }
    ],
    workingHours: { start: '11:00', end: '19:00' },
    allowedDays: [1, 2, 3, 4, 5], // Monday=1 to Friday=5
    sharedSpecs: 'المعالج: Intel Core i7 14th Gen\nكرت الشاشة: NVIDIA GeForce RTX 4070 12GB\nالذاكرة العشوائية: 32GB DDR5 5600MHz High-Speed\nسعة التخزين: 1TB NVMe M.2 SSD فائقة السرعة\nالشاشة: 27 بوصة IPS QHD 165Hz احترافية للتصميم والمونتاج\nالاتصال: خط ألياف ضوئية فائق السرعة مخصص للأبحاث والأعمال',
    maxDurationHours: 11,
    questions: []
  };

  try {
    // 1. Fetch master operating hours dynamically from settingsService or DB
    let masterStart = '11:00';
    let masterEnd = '19:00';
    try {
      const allSettings = await settingsService.getAllSettings();
      if (allSettings?.operating_hours) {
        masterStart = allSettings.operating_hours.openTime || masterStart;
        masterEnd = allSettings.operating_hours.closeTime || masterEnd;
      }
    } catch (e) {
      const opRow = await dbGet(`SELECT value FROM settings WHERE key = 'operating_hours'`);
      if (opRow && opRow.value) {
        const parsedOp = JSON.parse(opRow.value);
        if (parsedOp.openTime) masterStart = parsedOp.openTime;
        if (parsedOp.closeTime) masterEnd = parsedOp.closeTime;
      }
    }

    const row = await dbGet(`SELECT value FROM settings WHERE key = 'pc_workstations_config'`);
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      const merged = { ...defaultCfg, ...parsed };
      // Always enforce master center operating hours as workingHours
      merged.workingHours = { start: masterStart, end: masterEnd };
      return merged;
    }
    defaultCfg.workingHours = { start: masterStart, end: masterEnd };
  } catch (e) {}
  return defaultCfg;
}

// 6. Helper: Generate Unique Sequential ID (PC-0001, PC-0002, ...)
async function generateUniquePcBookingId() {
  try {
    const rows = await dbAll(`SELECT id FROM pc_bookings`);
    let maxSeq = 0;
    if (Array.isArray(rows)) {
      rows.forEach(r => {
        const raw = String(r.id || '').trim();
        const m = raw.match(/(\d+)$/);
        if (m) {
          const num = parseInt(m[1], 10);
          if (num > maxSeq && num < 100000) {
            maxSeq = num;
          }
        }
      });
    }
    let nextSeq = maxSeq + 1;
    let nextId = `PC-${String(nextSeq).padStart(4, '0')}`;
    let exists = await dbGet(`SELECT id FROM pc_bookings WHERE id = ?`, [nextId]);
    while (exists) {
      nextSeq++;
      nextId = `PC-${String(nextSeq).padStart(4, '0')}`;
      exists = await dbGet(`SELECT id FROM pc_bookings WHERE id = ?`, [nextId]);
    }
    return nextId;
  } catch (err) {
    console.error('Error generating sequential PC booking ID:', err);
    return `PC-${String(Date.now()).slice(-4)}`;
  }
}


// 7. Write Audit Log Helper
async function logAudit(req, action, target) {
  try {
    const actorEmail = req.user ? req.user.email : 'admin';
    const actorRole = req.user ? req.user.role : 'superadmin';
    await dbRun(`
      INSERT INTO audit_log (actorEmail, actorRole, action, target, ipAddress)
      VALUES (?, ?, ?, ?, ?)
    `, [actorEmail, actorRole, action, target, req.ip || '127.0.0.1']);
  } catch (e) {}
}

// ==========================================================================
// PUBLIC API CONTROLLERS
// ==========================================================================

// GET /api/public/pc-stations/availability
exports.getPublicAvailability = async (req, res, next) => {
  try {
    const config = await getPcConfig();
    const { date: todayDate, time: nowTime } = getCurrentIstanbulTime();
    const queryDate = req.query.date || todayDate;

    // Check validity of date format YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(queryDate)) {
      return res.status(400).json({ success: false, message: 'صيغة التاريخ غير صالحة' });
    }

    // Determine Day of Week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
    // Note: Parsing YYYY-MM-DD with Date UTC
    const [y, m, d] = queryDate.split('-').map(Number);
    const dateObj = new Date(Date.UTC(y, m - 1, d));
    const dayOfWeek = dateObj.getUTCDay();

    const isWeekend = (dayOfWeek === 0 || dayOfWeek === 6);
    const isAllowedDay = (config.allowedDays || [1, 2, 3, 4, 5]).includes(dayOfWeek);

    if (isWeekend || !isAllowedDay) {
      return res.json({
        success: true,
        date: queryDate,
        isClosed: true,
        isWeekend: isWeekend,
        message: 'عطلة نهاية الأسبوع — الحجز مغلق في عطلة نهاية الأسبوع (السبت والأحد)',
        stations: config.stations,
        sharedSpecs: config.sharedSpecs,
        workingHours: config.workingHours,
        questions: config.questions || []
      });
    }

    // Fetch all accepted bookings for this date
    const acceptedBookings = await dbAll(`
      SELECT id, station_id, start_time, end_time, duration_hours, user_name, status
      FROM pc_bookings
      WHERE booking_date = ? AND status = 'accepted'
      ORDER BY start_time ASC
    `, [queryDate]);

    // Build stations status
    const stationsStatus = config.stations.map(st => {
      const stationBookings = acceptedBookings.filter(b => b.station_id === st.id);
      
      // Determine if station is currently busy right now (if queried date is today)
      let isBusyNow = false;
      let busyUntil = null;
      let currentUser = null;

      if (queryDate === todayDate && !st.isMaintenance) {
        const activeNow = stationBookings.find(b => {
          return timeToMinutes(nowTime) >= timeToMinutes(b.start_time) && timeToMinutes(nowTime) < timeToMinutes(b.end_time);
        });
        if (activeNow) {
          isBusyNow = true;
          busyUntil = activeNow.end_time;
          // Hide full user name for privacy (e.g. "أحمد م.")
          const nameParts = (activeNow.user_name || '').trim().split(/\s+/);
          currentUser = nameParts.length > 1 ? `${nameParts[0]} ${nameParts[1][0]}.` : nameParts[0];
        }
      }

      return {
        id: st.id,
        name: st.name,
        isMaintenance: !!st.isMaintenance,
        isBusyNow,
        busyUntil,
        currentUser,
        bookedIntervals: stationBookings.map(b => ({
          start: b.start_time,
          end: b.end_time,
          duration: b.duration_hours
        }))
      };
    });

    // Generate Hourly Time Slots based on working hours
    const startMin = timeToMinutes(config.workingHours.start || '09:00');
    const endMin = timeToMinutes(config.workingHours.end || '20:00');
    const slots = [];

    for (let t = startMin; t < endMin; t += 60) {
      slots.push(minutesToTime(t));
    }

    res.json({
      success: true,
      date: queryDate,
      isClosed: false,
      isWeekend: false,
      stations: stationsStatus,
      timeSlots: slots,
      workingHours: config.workingHours,
      sharedSpecs: config.sharedSpecs,
      maxDurationHours: config.maxDurationHours || 3,
      questions: config.questions || []
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/public/pc-bookings
exports.createPublicBooking = async (req, res, next) => {
  try {
    const {
      user_name,
      whatsapp_number,
      email,
      station_id,
      booking_date,
      start_time,
      duration_hours,
      purpose,
      purpose_details,
      is_community_member,
      custom_fields
    } = req.body;

    // 1. Validate User Name
    const cleanName = (user_name || '').trim();
    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ success: false, message: 'يرجى كتابة الاسم الكامل بشكل صحيح' });
    }

    // 2. Validate WhatsApp Number strictly
    const phoneCheck = validateAndFormatPhone(whatsapp_number);
    if (!phoneCheck.valid) {
      return res.status(400).json({ success: false, message: phoneCheck.error });
    }
    const cleanPhone = phoneCheck.phone;

    // Optional email validation
    const cleanEmail = (email || '').replace(/[\u200B-\u200F\uFEFF\u00A0\s]/g, '').trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'صيغة البريد الإلكتروني غير صحيحة' });
    }

    // 3. Validate Date
    if (!/^\d{4}-\d{2}-\d{2}$/.test(booking_date)) {
      return res.status(400).json({ success: false, message: 'تاريخ الحجز غير صالح' });
    }

    const { date: todayDate, time: nowTime } = getCurrentIstanbulTime();
    if (booking_date < todayDate) {
      return res.status(400).json({ success: false, message: 'لا يمكن حجز موعد في تاريخ سابق' });
    }

    // Check allowed weekday
    const config = await getPcConfig();
    const [y, m, d] = booking_date.split('-').map(Number);
    const dateObj = new Date(Date.UTC(y, m - 1, d));
    const dayOfWeek = dateObj.getUTCDay();
    const isWeekend = (dayOfWeek === 0 || dayOfWeek === 6);
    const isAllowedDay = (config.allowedDays || [1, 2, 3, 4, 5]).includes(dayOfWeek);

    if (isWeekend || !isAllowedDay) {
      return res.status(400).json({ success: false, message: 'الحجز متاح خلال أيام الأسبوع الرسمية فقط (مغلق في السبت والأحد)' });
    }

    // 4. Validate Duration and Times
    const duration = parseInt(duration_hours, 10);
    if (isNaN(duration) || duration < 1 || duration > 12) {
      return res.status(400).json({ success: false, message: 'مدة الحجز يجب أن تكون ساعة واحدة على الأقل وضمن ساعات العمل الرسمية' });
    }

    if (!/^\d{2}:\d{2}$/.test(start_time)) {
      return res.status(400).json({ success: false, message: 'وقت بداية الحجز غير صالح' });
    }

    const startMin = timeToMinutes(start_time);
    const endMin = startMin + (duration * 60);
    const endTime = minutesToTime(endMin);

    const workStartMin = timeToMinutes(config.workingHours.start || '09:00');
    const workEndMin = timeToMinutes(config.workingHours.end || '20:00');

    if (startMin < workStartMin || endMin > workEndMin) {
      return res.status(400).json({
        success: false,
        message: `أوقات الحجز المتاحة ضمن ساعات العمل من ${config.workingHours.start} إلى ${config.workingHours.end}`
      });
    }

    // If booking is for today, cannot book time slot in the past
    if (booking_date === todayDate && startMin < timeToMinutes(nowTime)) {
      return res.status(400).json({ success: false, message: 'الوقت المطلوب قد انقضى اليوم، يرجى اختيار وقت قادم' });
    }

    // 5. Determine Station (Manual or Auto-Assign)
    let assignedStation = null;
    const requestedStation = (station_id || '').trim();

    // Fetch existing accepted bookings for this date
    const existingAccepted = await dbAll(`
      SELECT station_id, start_time, end_time
      FROM pc_bookings
      WHERE booking_date = ? AND status = 'accepted'
    `, [booking_date]);

    if (requestedStation && requestedStation !== 'auto') {
      const stationObj = config.stations.find(s => s.id === requestedStation);
      if (!stationObj) {
        return res.status(400).json({ success: false, message: 'محطة العمل المطلوبة غير موجودة' });
      }
      if (stationObj.isMaintenance) {
        return res.status(400).json({ success: false, message: `محطة العمل ${requestedStation} تحت الصيانة حالياً` });
      }

      // Check collision
      const hasConflict = existingAccepted.some(b => {
        return b.station_id === requestedStation && isTimeOverlap(start_time, endTime, b.start_time, b.end_time);
      });
      if (hasConflict) {
        return res.status(409).json({ success: false, message: `محطة العمل ${requestedStation} محجوزة بالفعل في هذا التوقيت، يرجى اختيار وقت آخر أو اختيار محطة أخرى` });
      }
      assignedStation = requestedStation;
    } else {
      // Auto-assign first available station
      for (const st of config.stations) {
        if (st.isMaintenance) continue;
        const hasConflict = existingAccepted.some(b => {
          return b.station_id === st.id && isTimeOverlap(start_time, endTime, b.start_time, b.end_time);
        });
        if (!hasConflict) {
          assignedStation = st.id;
          break;
        }
      }

      if (!assignedStation) {
        return res.status(409).json({ success: false, message: 'نعتذر، جميع محطات العمل الثلاث محجوزة في هذا التوقيت. يرجى اختيار توقيت آخر.' });
      }
    }

    // 6. Generate ID and Insert into pc_bookings with 'pending' status
    const bookingId = await generateUniquePcBookingId();
    const cleanPurpose = (purpose || '').trim();
    const cleanPurposeDetails = (purpose_details || '').trim();
    const cleanIsMember = (is_community_member && (is_community_member.includes('نعم') || is_community_member === 'yes')) ? 'نعم' : 'لا';
    const customFieldsJson = typeof custom_fields === 'object' ? JSON.stringify(custom_fields) : (custom_fields || '[]');

    await dbRun(`
      INSERT INTO pc_bookings (
        id, station_id, user_name, whatsapp_number, email, booking_date,
        start_time, end_time, duration_hours, purpose, purpose_details,
        is_community_member, custom_fields, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `, [
      bookingId,
      assignedStation,
      cleanName,
      cleanPhone,
      cleanEmail,
      booking_date,
      start_time,
      endTime,
      duration,
      cleanPurpose,
      cleanPurposeDetails,
      cleanIsMember,
      customFieldsJson
    ]);

    const createdBooking = {
      id: bookingId,
      station_id: assignedStation,
      user_name: cleanName,
      whatsapp_number: cleanPhone,
      email: cleanEmail,
      booking_date,
      start_time,
      end_time: endTime,
      duration_hours: duration,
      purpose: cleanPurpose,
      purpose_details: cleanPurposeDetails,
      is_community_member: cleanIsMember,
      status: 'pending',
      created_at: new Date().toISOString()
    };

    // Auto-enrich community member and cascading archives
    try {
      const { enrichOrRegisterMember } = require('./communityMembersController');
      if (typeof enrichOrRegisterMember === 'function') {
        enrichOrRegisterMember({
          name: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          membershipType: 'مستخدم محطة PC',
          notes: `حجز محطة عمل PC (${assignedStation}) بتاريخ ${booking_date} (${start_time} - ${endTime})`,
          source: 'pc_booking'
        }).catch(e => console.warn('PC booking enrich warning:', e.message));
      }
    } catch (e) {}

    res.json({
      success: true,
      message: 'تم إرسال طلب الحجز بنجاح، وهو قيد المراجعة بانتظار موافقة الإدارة',
      booking: createdBooking
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/public/pc-bookings/cancel
exports.cancelPublicBooking = async (req, res, next) => {
  try {
    const { bookingId, phone } = req.body;
    if (!bookingId || !phone) {
      return res.status(400).json({ success: false, message: 'يرجى تزويد كود الحجز ورقم الهاتف المسجل' });
    }

    const cleanPhone = normalizeDigits(phone).replace(/[^0-9]/g, '');
    const booking = await dbGet(`SELECT * FROM pc_bookings WHERE id = ?`, [bookingId]);

    if (!booking) {
      return res.status(404).json({ success: false, message: 'لم يتم العثور على الحجز المطلوب' });
    }

    const bookingPhone = normalizeDigits(booking.whatsapp_number).replace(/[^0-9]/g, '');
    if (!bookingPhone.endsWith(cleanPhone.slice(-9)) && !cleanPhone.endsWith(bookingPhone.slice(-9))) {
      return res.status(403).json({ success: false, message: 'رقم الهاتف المدخل لا يتطابق مع الرقم المسجل في هذا الحجز' });
    }

    if (booking.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'هذا الحجز ملغى مسبقاً' });
    }

    await dbRun(`UPDATE pc_bookings SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [bookingId]);
    res.json({ success: true, message: 'تم إلغاء طلب الحجز بنجاح' });
  } catch (err) {
    next(err);
  }
};

// ==========================================================================
// ADMIN API CONTROLLERS
// ==========================================================================

// GET /api/admin/pc-bookings
exports.getAdminPcBookings = async (req, res, next) => {
  try {
    const { status, station_id, date, search } = req.query;
    let query = `SELECT * FROM pc_bookings WHERE 1=1`;
    const params = [];

    if (status && status !== 'all') {
      query += ` AND status = ?`;
      params.push(status);
    }
    if (station_id && station_id !== 'all') {
      query += ` AND station_id = ?`;
      params.push(station_id);
    }
    if (date) {
      query += ` AND booking_date = ?`;
      params.push(date);
    }
    if (search) {
      const term = `%${search.trim()}%`;
      query += ` AND (id LIKE ? OR user_name LIKE ? OR whatsapp_number LIKE ? OR purpose LIKE ?)`;
      params.push(term, term, term, term);
    }

    query += ` ORDER BY booking_date DESC, start_time DESC`;
    const bookings = await dbAll(query, params);

    // Enrich with Majarra Community Member Code (matched by phone last 10 digits or email)
    try {
      const members = await dbAll(`SELECT member_id, full_name, phone, email, status FROM community_members`);
      const phoneMap = new Map();
      const emailMap = new Map();
      const normPhone10 = (p) => String(p || '').replace(/\D/g, '').slice(-10);

      (members || []).forEach(m => {
        const p10 = normPhone10(m.phone);
        if (p10.length >= 9) phoneMap.set(p10, m);
        const em = String(m.email || '').trim().toLowerCase();
        if (em) emailMap.set(em, m);
      });

      bookings.forEach(b => {
        const p10 = normPhone10(b.whatsapp_number);
        const em = String(b.email || '').trim().toLowerCase();
        const matched = (p10.length >= 9 && phoneMap.get(p10)) || (em && emailMap.get(em)) || null;
        if (matched) {
          b.member_code = matched.member_id || null;
          b.member_status = matched.status || null;
          b.member_full_name = matched.full_name || null;
        } else {
          b.member_code = null;
        }
      });
    } catch (memberErr) {
      console.warn('[PC Bookings] Member lookup skipped:', memberErr.message);
    }

    // Compute Summary Statistics
    const { date: todayDate } = getCurrentIstanbulTime();
    const stats = {
      total: (await dbGet(`SELECT COUNT(*) as c FROM pc_bookings`))?.c || 0,
      pending: (await dbGet(`SELECT COUNT(*) as c FROM pc_bookings WHERE status = 'pending'`))?.c || 0,
      acceptedToday: (await dbGet(`SELECT COUNT(*) as c FROM pc_bookings WHERE status = 'accepted' AND booking_date = ?`, [todayDate]))?.c || 0,
      activeNow: 0
    };

    res.json({
      success: true,
      bookings,
      stats
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/pc-bookings/:id/approve
exports.approvePcBooking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const booking = await dbGet(`SELECT * FROM pc_bookings WHERE id = ?`, [id]);

    if (!booking) {
      return res.status(404).json({ success: false, message: 'طلب الحجز غير موجود' });
    }

    // Check collision with other accepted bookings on the same station and time
    const conflict = await dbGet(`
      SELECT id, user_name, start_time, end_time
      FROM pc_bookings
      WHERE station_id = ? AND booking_date = ? AND status = 'accepted' AND id != ?
      AND (
        (start_time < ? AND end_time > ?)
      )
    `, [booking.station_id, booking.booking_date, id, booking.end_time, booking.start_time]);

    if (conflict) {
      return res.status(409).json({
        success: false,
        message: `تعارض في الموعد: المحطة (${booking.station_id}) محجوزة مسبقاً لـ (${conflict.user_name}) من ${conflict.start_time} إلى ${conflict.end_time}`
      });
    }

    // Update status to accepted
    await dbRun(`
      UPDATE pc_bookings 
      SET status = 'accepted', updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `, [id]);

    // Automatically sync with Community Members CRM
    try {
      const isMember = booking.is_community_member === 'نعم' || (booking.is_community_member && booking.is_community_member.includes('نعم'));
      await addPersonToCommunityMembers({
        name: booking.user_name,
        phone: booking.whatsapp_number,
        email: booking.email || '',
        membershipType: isMember ? 'عضو مجتمع مجرّة' : 'مستفيد',
        notes: isMember 
          ? `عضو مجتمع مجرّة مسجل - حجز محطة العمل ${booking.station_id} (كود الحجز: ${booking.id})`
          : `مستفيد من محطة العمل ${booking.station_id} (كود الحجز: ${booking.id})`
      });
    } catch (crmErr) {
      console.warn('CRM auto-add warning on PC approval:', crmErr.message);
    }

    await logAudit(req, 'APPROVE_PC_BOOKING', `Approved PC booking ${id} for ${booking.user_name} on ${booking.station_id}`);

    const waText = encodeURIComponent(`مرحباً ${booking.user_name}، تم اعتماد وتأكيد طلب حجز محطة العمل (${booking.station_id}) في مركز مجرة المجتمعي بنجاح.\nالتاريخ: ${booking.booking_date}\nالتوقيت: من ${booking.start_time} إلى ${booking.end_time} (${booking.duration_hours} ساعات)\nكود الحجز: ${booking.id}\nيسعدنا حضوركم في الموعد المحدد.`);
    const cleanPhone = (booking.whatsapp_number || '').replace(/[^0-9]/g, '');

    res.json({
      success: true,
      message: `تم اعتماد وقبول حجز ${booking.station_id} للمستفيد (${booking.user_name}) بنجاح`,
      whatsapp_url: `https://wa.me/${cleanPhone}?text=${waText}`
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/pc-bookings/:id/reject
exports.rejectPcBooking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const cleanReason = (reason || 'نعتذر عن عدم إمكانية تأكيد الحجز في هذا التوقيت').trim();

    const booking = await dbGet(`SELECT * FROM pc_bookings WHERE id = ?`, [id]);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'طلب الحجز غير موجود' });
    }

    await dbRun(`
      UPDATE pc_bookings 
      SET status = 'rejected', rejection_reason = ?, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `, [cleanReason, id]);

    await logAudit(req, 'REJECT_PC_BOOKING', `Rejected PC booking ${id} (${cleanReason})`);

    // Generate WhatsApp Apology Message
    const waText = encodeURIComponent(`مرحباً ${booking.user_name}، نعتذر منك لعدم إمكانية قبول طلب حجز محطة العمل (${booking.id}) لتاريخ ${booking.booking_date} بسبب: ${cleanReason}. يسعدنا استقبال حجزكم في أوقات أخرى.`);

    res.json({
      success: true,
      message: 'تم رفض طلب الحجز',
      whatsappNotificationLink: `https://wa.me/${booking.whatsapp_number.replace(/[^0-9]/g, '')}?text=${waText}`
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/pc-bookings/:id/release
exports.releasePcSlot = async (req, res, next) => {
  try {
    const { id } = req.params;
    const booking = await dbGet(`SELECT * FROM pc_bookings WHERE id = ?`, [id]);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'الحجز غير موجود' });
    }

    const { time: nowTime } = getCurrentIstanbulTime();
    await dbRun(`
      UPDATE pc_bookings 
      SET status = 'completed', end_time = ?, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `, [nowTime, id]);

    await logAudit(req, 'RELEASE_PC_SLOT', `Released slot early for booking ${id} on ${booking.station_id}`);

    res.json({
      success: true,
      message: `تم تحرير محطة العمل ${booking.station_id} بنجاح وأصبحت متاحة للزوار فوراً`
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/pc-bookings/direct-book
exports.directBookAdmin = async (req, res, next) => {
  try {
    const {
      user_name,
      whatsapp_number,
      station_id,
      booking_date,
      start_time,
      duration_hours,
      purpose,
      admin_notes
    } = req.body;

    const cleanName = (user_name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ success: false, message: 'يرجى كتابة اسم المستفيد' });
    }

    const phoneCheck = validateAndFormatPhone(whatsapp_number);
    if (!phoneCheck.valid) {
      return res.status(400).json({ success: false, message: phoneCheck.error });
    }
    const cleanPhone = phoneCheck.phone;

    const duration = parseInt(duration_hours, 10) || 1;
    const startMin = timeToMinutes(start_time);
    const endMin = startMin + (duration * 60);
    const endTime = minutesToTime(endMin);

    // Collision check
    const conflict = await dbGet(`
      SELECT id, user_name, start_time, end_time
      FROM pc_bookings
      WHERE station_id = ? AND booking_date = ? AND status = 'accepted'
      AND (
        (start_time < ? AND end_time > ?)
      )
    `, [station_id, booking_date, endTime, start_time]);

    if (conflict) {
      return res.status(409).json({
        success: false,
        message: `المحطة (${station_id}) محجوزة مسبقاً لـ (${conflict.user_name}) من ${conflict.start_time} إلى ${conflict.end_time}`
      });
    }

    const bookingId = await generateUniquePcBookingId();
    await dbRun(`
      INSERT INTO pc_bookings (
        id, station_id, user_name, whatsapp_number, booking_date,
        start_time, end_time, duration_hours, purpose, admin_notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'accepted')
    `, [
      bookingId,
      station_id,
      cleanName,
      cleanPhone,
      booking_date,
      start_time,
      endTime,
      duration,
      purpose || 'حجز مباشر من الاستقبال',
      admin_notes || ''
    ]);

    // Auto add to CRM
    try {
      await addPersonToCommunityMembers({
        name: cleanName,
        phone: cleanPhone,
        membershipType: 'مستفيد',
        notes: `حجز مباشر من الاستقبال لمحطة ${station_id}`
      });
    } catch (e) {}

    await logAudit(req, 'DIRECT_PC_BOOKING', `Admin direct booking ${bookingId} on ${station_id} for ${cleanName}`);

    res.json({
      success: true,
      message: `تم تثبيت الحجز المباشر للمحطة ${station_id} بنجاح (الكود: ${bookingId})`,
      bookingId
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/pc-bookings/:id
exports.deletePcBooking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const booking = await dbGet(`SELECT * FROM pc_bookings WHERE id = ?`, [id]);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'الحجز غير موجود' });
    }

    await dbRun(`DELETE FROM pc_bookings WHERE id = ?`, [id]);
    await logAudit(req, 'DELETE_PC_BOOKING', `Deleted PC booking ${id} (${booking.user_name})`);

    res.json({ success: true, message: 'تم حذف السجل بنجاح' });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/pc-stations/status
exports.getLiveStationsMonitor = async (req, res, next) => {
  try {
    const config = await getPcConfig();
    const { date: todayDate, time: nowTime } = getCurrentIstanbulTime();

    const todaysAccepted = await dbAll(`
      SELECT * FROM pc_bookings
      WHERE booking_date = ? AND status = 'accepted'
      ORDER BY start_time ASC
    `, [todayDate]);

    const liveStations = config.stations.map(st => {
      const stationBookings = todaysAccepted.filter(b => b.station_id === st.id);
      const activeBooking = stationBookings.find(b => {
        return timeToMinutes(nowTime) >= timeToMinutes(b.start_time) && timeToMinutes(nowTime) < timeToMinutes(b.end_time);
      });

      return {
        id: st.id,
        name: st.name,
        isMaintenance: !!st.isMaintenance,
        isOccupied: !!activeBooking,
        currentBooking: activeBooking || null,
        todaysBookingsCount: stationBookings.length,
        nextBooking: stationBookings.find(b => timeToMinutes(b.start_time) > timeToMinutes(nowTime)) || null
      };
    });

    const availableCount = liveStations.filter(s => !s.isOccupied && !s.isMaintenance).length;

    res.json({
      success: true,
      date: todayDate,
      time: nowTime,
      stations: liveStations,
      available_count: availableCount
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/pc-stations/maintenance
exports.toggleMaintenanceMode = async (req, res, next) => {
  try {
    const { station_id, isMaintenance } = req.body;
    const config = await getPcConfig();

    const station = config.stations.find(s => s.id === station_id);
    if (!station) {
      return res.status(404).json({ success: false, message: 'المحطة غير موجودة' });
    }

    station.isMaintenance = typeof isMaintenance === 'boolean' ? isMaintenance : !station.isMaintenance;
    await settingsService.updateSettingGroup('pc_workstations_config', config, req.user?.email || 'admin');

    await logAudit(req, 'TOGGLE_PC_MAINTENANCE', `Set station ${station_id} maintenance to ${station.isMaintenance}`);

    res.json({
      success: true,
      message: `تم ${station.isMaintenance ? 'تفعيل وضع الصيانة لـ' : 'إلغاء وضع الصيانة وإتاحة'} ${station_id}`,
      station
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/pc-settings
exports.getPcSettings = async (req, res, next) => {
  try {
    const config = await getPcConfig();
    res.json({ success: true, settings: config });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/pc-settings
exports.updatePcSettings = async (req, res, next) => {
  try {
    const config = await getPcConfig();
    const { workingHours, allowedDays, sharedSpecs, maxDurationHours, questions, stations, autoAssignmentAllowed, auto_assignment_allowed } = req.body;

    if (workingHours && typeof workingHours === 'object') {
      config.workingHours = {
        start: workingHours.start || config.workingHours.start,
        end: workingHours.end || config.workingHours.end
      };
    }
    if (Array.isArray(allowedDays)) {
      config.allowedDays = allowedDays.map(n => parseInt(n, 10)).filter(n => !isNaN(n) && n >= 0 && n <= 6);
    }
    if (typeof sharedSpecs === 'string') {
      config.sharedSpecs = sharedSpecs.trim();
    } else if (sharedSpecs && typeof sharedSpecs === 'object') {
      config.sharedSpecsObj = sharedSpecs;
      const specsParts = [];
      if (sharedSpecs.processor || sharedSpecs.cpu) specsParts.push(`المعالج: ${sharedSpecs.processor || sharedSpecs.cpu}`);
      if (sharedSpecs.graphics || sharedSpecs.gpu) specsParts.push(`كرت الشاشة: ${sharedSpecs.graphics || sharedSpecs.gpu}`);
      if (sharedSpecs.ram) specsParts.push(`الذاكرة العشوائية: ${sharedSpecs.ram}`);
      if (sharedSpecs.display) specsParts.push(`الشاشة: ${sharedSpecs.display}`);
      if (sharedSpecs.storage) specsParts.push(`التخزين: ${sharedSpecs.storage}`);
      if (sharedSpecs.network) specsParts.push(`الاتصال: ${sharedSpecs.network}`);
      if (specsParts.length > 0) {
        config.sharedSpecs = specsParts.join('\n');
      }
    }
    if (maxDurationHours) {
      config.maxDurationHours = parseInt(maxDurationHours, 10) || 3;
    }
    if (Array.isArray(questions)) {
      config.questions = questions;
    }
    if (Array.isArray(stations)) {
      config.stations = stations;
    }
    if (typeof autoAssignmentAllowed === 'boolean') {
      config.autoAssignmentAllowed = autoAssignmentAllowed;
    } else if (typeof auto_assignment_allowed === 'boolean') {
      config.autoAssignmentAllowed = auto_assignment_allowed;
    }

    await settingsService.updateSettingGroup('pc_workstations_config', config, req.user?.email || 'admin');
    await logAudit(req, 'UPDATE_PC_SETTINGS', 'Updated PC Workstations settings');

    res.json({ success: true, message: 'تم حفظ إعدادات محطات الـ PC بنجاح', settings: config });
  } catch (err) {
    next(err);
  }
};
