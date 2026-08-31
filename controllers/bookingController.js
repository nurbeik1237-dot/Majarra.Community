/* ==========================================================================
   MAJARRA COMMUNITY CENTER - ADMIN BOOKINGS CONTROLLER
   - Fetch All & Filter Bookings
   - Update Booking Status & Edit Details with Automatic Email Notifications
   - Manual Booking Additions & Deletion
   - Stats & Analytics Dashboard
   ========================================================================== */

const { dbAll, dbGet, dbRun } = require('../config/database');
const { sendNotificationEmail } = require('../services/emailService');

// Helper to safely parse JSON equipment array
function parseEquipment(eq) {
  if (!eq) return [];
  try {
    return JSON.parse(eq);
  } catch (e) {
    return [String(eq)];
  }
}

// GET /api/admin/bookings - Fetch all bookings with search, status, and hall filtering
exports.getAllBookings = async (req, res, next) => {
  try {
    const { status, hall, search } = req.query;

    let sql = `SELECT * FROM bookings WHERE 1=1`;
    const params = [];

    if (status && status !== 'all') {
      sql += ` AND status = ?`;
      params.push(status);
    }

    if (hall && hall !== 'all') {
      sql += ` AND hallName = ?`;
      params.push(hall);
    }

    if (search) {
      const q = `%${search.toLowerCase()}%`;
      sql += ` AND (LOWER(organizerName) LIKE ? OR LOWER(executorName) LIKE ? OR LOWER(eventTitle) LIKE ? OR LOWER(id) LIKE ?)`;
      params.push(q, q, q, q);
    }

    sql += ` ORDER BY createdAt DESC`;

    const rows = await dbAll(sql, params);

    const formattedBookings = rows.map(r => ({
      ...r,
      equipment: parseEquipment(r.equipment)
    }));

    res.json({
      success: true,
      count: formattedBookings.length,
      data: formattedBookings,
      bookings: formattedBookings
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/bookings/:id - Fetch single booking
exports.getBookingById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const row = await dbGet(`SELECT * FROM bookings WHERE id = ?`, [id]);

    if (!row) {
      return res.status(404).json({
        success: false,
        message: 'الحجز غير موجود بالحافظة'
      });
    }

    res.json({
      success: true,
      booking: {
        ...row,
        equipment: parseEquipment(row.equipment)
      }
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/bookings/:id/status - Approve or Reject booking with email notification
exports.updateBookingStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, adminNotes } = req.body;

    if (!['accepted', 'pending', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'حالة الحجز غير صالحة (مقبول: accepted / قيد المراجعة: pending / مرفوض: rejected)'
      });
    }

    const currentBooking = await dbGet(`SELECT * FROM bookings WHERE id = ?`, [id]);
    if (!currentBooking) {
      return res.status(404).json({ success: false, message: 'الحجز غير موجود' });
    }

    await dbRun(`UPDATE bookings SET status = ?, adminNotes = COALESCE(?, adminNotes) WHERE id = ?`, [status, adminNotes, id]);

    // Send email notification to client if status changed
    if (status !== currentBooking.status && currentBooking.email) {
      const isAccepted = status === 'accepted';
      const statusText = isAccepted ? 'تم قبول وتأكيد حجزك رسمياً ✅' : 'نعتذر، لم يتم قبول طلب الحجز ❌';
      
      sendNotificationEmail(
        currentBooking.email,
        `تحديث بشأن طلب الحجز ${id} | مركز مجرة`,
        `<h3>مرحباً ${currentBooking.organizerName}،</h3>
         <p>نود إعلامك بأنه تم تحديث حالة طلب الحجز الخاص بك (<strong>${id}</strong>) لنشاط <strong>"${currentBooking.eventTitle}"</strong> إلى: <strong>${statusText}</strong>.</p>
         ${adminNotes ? `<p>ملاحظات الإدارة: ${adminNotes}</p>` : ''}`
      );
    }

    res.json({
      success: true,
      message: `تم تحديث حالة الحجز رقم (${id}) بنجاح إلى: ${status}`
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/bookings/:id - Full edit of booking details
exports.updateBookingDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const b = req.body;

    const currentBooking = await dbGet(`SELECT * FROM bookings WHERE id = ?`, [id]);
    if (!currentBooking) {
      return res.status(404).json({ success: false, message: 'الحجز غير موجود' });
    }

    const sql = `
      UPDATE bookings 
      SET status = COALESCE(?, status),
          hallName = COALESCE(?, hallName),
          startDate = COALESCE(?, startDate),
          endDate = COALESCE(?, endDate),
          startTime = COALESCE(?, startTime),
          endTime = COALESCE(?, endTime),
          attendeesCount = COALESCE(?, attendeesCount),
          feeAmount = COALESCE(?, feeAmount),
          eventTitle = COALESCE(?, eventTitle),
          organizerName = COALESCE(?, organizerName),
          executorName = COALESCE(?, executorName),
          adminNotes = COALESCE(?, adminNotes)
      WHERE id = ?
    `;

    const params = [
      b.status,
      b.hallName,
      b.startDate,
      b.endDate || b.startDate,
      b.startTime,
      b.endTime,
      b.attendeesCount ? parseInt(b.attendeesCount, 10) : undefined,
      b.feeAmount,
      b.eventTitle,
      b.organizerName,
      b.executorName,
      b.adminNotes,
      id
    ];

    await dbRun(sql, params);

    // Notify client if status changed via full edit
    if (b.status && b.status !== currentBooking.status && currentBooking.email) {
      const isAccepted = b.status === 'accepted';
      const statusText = isAccepted ? 'تم قبول وتأكيد حجزك رسمياً ✅' : 'نعتذر، لم يتم قبول طلب الحجز ❌';
      
      sendNotificationEmail(
        currentBooking.email,
        `تحديث بشأن طلب الحجز ${id} | مركز مجرة`,
        `<h3>مرحباً ${currentBooking.organizerName}،</h3>
         <p>نود إعلامك بأنه تم تحديث حالة طلب الحجز الخاص بك (<strong>${id}</strong>) إلى: <strong>${statusText}</strong>.</p>
         ${b.adminNotes ? `<p>ملاحظات الإدارة: ${b.adminNotes}</p>` : ''}`
      );
    }

    res.json({
      success: true,
      message: 'تم حفظ كافة تعديلات الحجز بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/manual-booking - Create direct manual booking from Admin Dashboard
exports.createManualBooking = async (req, res, next) => {
  try {
    const b = req.body;
    const bookingId = b.id || ('MJR-' + Math.floor(1000 + Math.random() * 9000));

    const sql = `
      INSERT INTO bookings (
        id, organizerName, whatsappNumber, email, entityType, executorName,
        eventType, hallName, eventTitle, eventDescription, attendeesCount,
        startDate, endDate, startTime, endTime, equipment, extraEquipmentNeeds,
        isSponsored, isPaidEvent, packageType, additionalService, feeAmount, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const params = [
      bookingId,
      b.organizerName || 'إدارة المركز',
      b.whatsappNumber || '+90 538 506 29 89',
      b.email || 'info@majarra.org',
      b.entityType || 'منظمة غير ربحية',
      b.executorName || 'إدارة المركز',
      b.eventType || 'نشاط رسمي',
      b.hallName || 'قاعة أفــُـق (سعة القاعة 20)',
      b.eventTitle || 'حجز مباشر',
      b.eventDescription || 'حجز يدوي مباشر مضاف عن طريق لوحة التحكم.',
      parseInt(b.attendeesCount, 10) || 10,
      b.startDate,
      b.endDate || b.startDate,
      b.startTime || '10:00',
      b.endTime || '12:00',
      JSON.stringify(b.equipment || ['بروجكتر', 'كراسي']),
      b.extraEquipmentNeeds || '',
      b.isSponsored || 'نعم',
      b.isPaidEvent || 'لا',
      b.packageType || 'كفو',
      b.additionalService || 'بدون خدمات إضافية',
      b.feeAmount || '0 TL (نشاط مجاني)',
      b.status || 'accepted'
    ];

    await dbRun(sql, params);

    res.status(201).json({
      success: true,
      message: 'تمت إضافة الحجز اليدوي بنجاح وتثبيته بالتقويم',
      bookingId
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/bookings/:id - Delete booking
exports.deleteBooking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await dbRun(`DELETE FROM bookings WHERE id = ?`, [id]);

    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: 'الحجز غير موجود' });
    }

    res.json({
      success: true,
      message: `تم حذف الحجز رقم (${id}) نهائياً`
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/stats - Dashboard Analytics & Breakdown
exports.getStats = async (req, res, next) => {
  try {
    const totalRow = await dbGet(`SELECT COUNT(*) as total FROM bookings`);
    const pendingRow = await dbGet(`SELECT COUNT(*) as pending FROM bookings WHERE status = 'pending'`);
    const acceptedRow = await dbGet(`SELECT COUNT(*) as accepted FROM bookings WHERE status = 'accepted'`);
    const attendeesRow = await dbGet(`SELECT SUM(attendeesCount) as totalAttendees FROM bookings WHERE status = 'accepted'`);

    res.json({
      success: true,
      stats: {
        total: totalRow.total || 0,
        pending: pendingRow.pending || 0,
        accepted: acceptedRow.accepted || 0,
        totalAttendees: attendeesRow.totalAttendees || 0
      }
    });
  } catch (err) {
    next(err);
  }
};
