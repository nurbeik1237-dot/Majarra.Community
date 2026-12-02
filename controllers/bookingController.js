/* ==========================================================================
   MAJARRA COMMUNITY CENTER - ADMIN BOOKINGS CONTROLLER
   - Fetch All & Filter Bookings
   - Update Booking Status & Edit Details with Automatic Email Notifications
   - Manual Booking Additions & Deletion
   - Stats & Analytics Dashboard
   ========================================================================== */

const { dbAll, dbGet, dbRun, dbTransaction } = require('../config/database');
const { sendNotificationEmail } = require('../services/emailService');
const { writeAuditLog } = require('./authController');
const { findBookingConflict } = require('../services/bookingConflictService');
const { getNextBookingId } = require('../services/settingsService');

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
      const rawSearch = search.trim();
      const cleanCode = rawSearch.replace(/^[#]/, '').trim();

      // Check if search is a Member ID query (e.g. MEM-0001, MEM-0010)
      if (/^mem[-_]/i.test(cleanCode)) {
        const memDigits = cleanCode.replace(/\D/g, '');
        const padded4 = 'MEM-' + memDigits.padStart(4, '0');
        const padded3 = 'MEM-' + memDigits.padStart(3, '0');
        const member = await dbGet(`SELECT full_name, phone, email FROM community_members WHERE member_id = ? OR member_id = ?`, [padded4, padded3]);
        if (member) {
          const mPhone = member.phone ? `%${member.phone.replace(/\D/g, '')}%` : '';
          sql += ` AND (organizerName = ? OR executorName = ? ${mPhone ? 'OR REPLACE(whatsappNumber, "+", "") LIKE ?' : ''})`;
          params.push(member.full_name, member.full_name, ...(mPhone ? [mPhone] : []));
        } else {
          sql += ` AND 1=0`;
        }
      } else if (/^mjr[-_]/i.test(cleanCode) || /^\d{4}$/.test(cleanCode)) {
        // Specific booking code search - match strictly on ID
        sql += ` AND (LOWER(id) LIKE ? OR LOWER(id) LIKE ?)`;
        params.push(`%${cleanCode.toLowerCase()}%`, `%mjr-${cleanCode.toLowerCase()}%`);
      } else {
        const q = `%${rawSearch.toLowerCase()}%`;
        const digits = rawSearch.replace(/\D/g, '');
        if (digits.length >= 7) {
          sql += ` AND (LOWER(organizerName) LIKE ? OR LOWER(executorName) LIKE ? OR LOWER(eventTitle) LIKE ? OR whatsappNumber LIKE ?)`;
          params.push(q, q, q, `%${digits}%`);
        } else {
          sql += ` AND (LOWER(organizerName) LIKE ? OR LOWER(executorName) LIKE ? OR LOWER(eventTitle) LIKE ? OR LOWER(id) LIKE ?)`;
          params.push(q, q, q, q);
        }
      }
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
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

    if (!['accepted', 'pending', 'rejected', 'cancelled'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'حالة الحجز غير صالحة (مقبول: accepted / قيد المراجعة: pending / مرفوض: rejected / ملغى: cancelled)'
      });
    }

    let currentBooking;
    try {
      await dbTransaction(async ({ dbRun: txRun, dbGet: txGet, dbAll: txAll }) => {
        currentBooking = await txGet(`SELECT * FROM bookings WHERE id = ?`, [id]);
        if (!currentBooking) {
          const notFoundErr = new Error('الحجز غير موجود');
          notFoundErr.statusCode = 404;
          throw notFoundErr;
        }

        if (status === 'accepted' && !req.body.force) {
          const allAccepted = await txAll(`
            SELECT id, organizerName, executorName, entityType, hallName, eventTitle, startDate, endDate, startTime, endTime, status
            FROM bookings
            WHERE status = 'accepted' AND id != ?
          `, [id]);

          const conflict = findBookingConflict(currentBooking, allAccepted, { onlyAccepted: true });
          if (conflict) {
            const conflictErr = new Error(`تنبيه: لا يمكن قبول الحجز لوجود تعارض في الموعد مع حجز آخر مؤكد مسبقاً (#${conflict.id} - ${conflict.hallName}) لنشاط "${conflict.eventTitle}" (${conflict.startTime} - ${conflict.endTime}) للمسؤول ${conflict.organizerName}.`);
            conflictErr.statusCode = 409;
            conflictErr.code = 'BOOKING_CONFLICT';
            conflictErr.conflictingBooking = conflict;
            throw conflictErr;
          }
        }

        await txRun(`UPDATE bookings SET status = ?, adminNotes = COALESCE(?, adminNotes) WHERE id = ?`, [status, adminNotes, id]);
      });
    } catch (txErr) {
      if (txErr.statusCode === 404) {
        return res.status(404).json({ success: false, message: txErr.message });
      }
      if (txErr.statusCode === 409) {
        return res.status(409).json({
          success: false,
          code: 'BOOKING_CONFLICT',
          message: txErr.message,
          conflictingBooking: txErr.conflictingBooking
        });
      }
      throw txErr;
    }

    // Record Audit Log
    const actionType = status === 'accepted' ? 'BOOKING_ACCEPTED' : (status === 'rejected' ? 'BOOKING_REJECTED' : 'BOOKING_STATUS_CHANGED');
    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: actionType,
      targetEmail: currentBooking.email || id,
      details: {
        bookingId: id,
        eventTitle: currentBooking.eventTitle,
        hallName: currentBooking.hallName,
        organizerName: currentBooking.organizerName,
        previousStatus: currentBooking.status,
        newStatus: status
      },
      ip
    });

    // Send email notification to client if status changed
    if (status !== currentBooking.status && currentBooking.email) {
      const isAccepted = status === 'accepted';
      const statusText = isAccepted ? 'تم قبول وتأكيد حجزك رسمياً ✅' : 'نعتذر، لم يتم قبول طلب الحجز ❌';
      
      const emailHtml = `
        <div dir="rtl" style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06);">
          <div style="background: linear-gradient(135deg, #8a6fb2, #6859a3); padding: 24px; color: #ffffff; text-align: center;">
            <h2 style="margin: 0; font-size: 1.4rem;">مركز مجرّة المجتمعي</h2>
            <p style="margin: 6px 0 0; font-size: 0.95rem; opacity: 0.9;">إشعار تحديث حالة طلب الحجز</p>
          </div>
          <div style="padding: 24px 20px; color: #1e293b;">
            <p style="font-size: 1.05rem; margin-top: 0;">مرحباً <strong>${currentBooking.organizerName}</strong>،</p>
            <p style="font-size: 0.95rem; line-height: 1.6;">
              نود إعلامك بأنه <strong>${statusText}</strong> لدى مركز مجرّة المجتمعي.
            </p>
            
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 16px 0; font-size: 0.9rem; line-height: 1.8;">
              <div>📌 <strong>رمز الحجز:</strong> #${id}</div>
              <div>🎯 <strong>عنوان الفعالية:</strong> ${currentBooking.eventTitle}</div>
              <div>🏛️ <strong>القاعة المطلوبة:</strong> ${currentBooking.hallName}</div>
              <div>📅 <strong>تاريخ الفعالية:</strong> ${currentBooking.startDate} ${currentBooking.endDate && currentBooking.endDate !== currentBooking.startDate ? `إلى ${currentBooking.endDate}` : ''}</div>
              <div>⏰ <strong>التوقيت اليومي:</strong> من ${currentBooking.startTime} إلى ${currentBooking.endTime}</div>
              <div>💰 <strong>الرسوم المعتمدة:</strong> <span style="color: #8a6fb2; font-weight: 800;">${currentBooking.feeAmount || 'حسب اللائحة المعتمدة'}</span></div>
            </div>

            ${adminNotes ? `<div style="background: #fef3c7; border: 1px solid #fde68a; border-radius: 10px; padding: 12px; margin-bottom: 16px; font-size: 0.88rem; color: #92400e;"><strong>ملاحظات الإدارة:</strong> ${adminNotes}</div>` : ''}

            <div style="text-align: center; margin-top: 24px;">
              <a href="#" style="display: inline-block; background: #25d366; color: #ffffff; text-decoration: none; padding: 10px 24px; border-radius: 8px; font-weight: 700; font-size: 0.9rem;">
                التواصل المباشر مع إدارة المركز
              </a>
            </div>
          </div>
          <div style="background: #f1f5f9; padding: 12px 20px; font-size: 0.78rem; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0;">
            مركز مجرّة المجتمعي ✨ 2026
          </div>
        </div>
      `;

      sendNotificationEmail(
        currentBooking.email,
        `تحديث بشأن طلب الحجز #${id} | مركز مجرة`,
        emailHtml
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
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

    const currentBooking = await dbGet(`SELECT * FROM bookings WHERE id = ?`, [id]);
    if (!currentBooking) {
      return res.status(404).json({ success: false, message: 'الحجز غير موجود' });
    }

    if (b.status && !['accepted', 'pending', 'rejected', 'cancelled'].includes(b.status)) {
      return res.status(400).json({
        success: false,
        message: 'حالة الحجز غير صالحة (accepted, pending, rejected, cancelled)'
      });
    }

    const nextStatus = b.status || currentBooking.status;
    const nextHall = b.hallName || currentBooking.hallName;
    const nextStart = b.startDate || currentBooking.startDate;
    const nextEnd = b.endDate || b.startDate || currentBooking.endDate || currentBooking.startDate;
    const nextStartTime = b.startTime || currentBooking.startTime;
    const nextEndTime = b.endTime || currentBooking.endTime;

    // Check conflict if target status is accepted
    if (nextStatus === 'accepted' && !req.body.force) {
      const allAccepted = await dbAll(`
        SELECT id, organizerName, executorName, entityType, hallName, eventTitle, startDate, endDate, startTime, endTime, status
        FROM bookings
        WHERE status = 'accepted' AND id != ?
      `, [id]);

      const candidate = {
        id,
        hallName: nextHall,
        startDate: nextStart,
        endDate: nextEnd,
        startTime: nextStartTime,
        endTime: nextEndTime,
        eventTitle: b.eventTitle || currentBooking.eventTitle
      };

      const conflict = findBookingConflict(candidate, allAccepted, { onlyAccepted: true });
      if (conflict) {
        return res.status(409).json({
          success: false,
          code: 'BOOKING_CONFLICT',
          message: `القاعة محجوزة بالفعل في هذا التوقيت لنشاط "${conflict.eventTitle}" (${conflict.hallName}) من ${conflict.startTime} إلى ${conflict.endTime}.`,
          conflictingBooking: conflict
        });
      }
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
          adminNotes = COALESCE(?, adminNotes),
          coordinatorContacted = COALESCE(?, coordinatorContacted)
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
      b.coordinatorContacted !== undefined ? (b.coordinatorContacted ? 1 : 0) : undefined,
      id
    ];

    await dbRun(sql, params);

    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'BOOKING_UPDATED',
      targetEmail: currentBooking.email || id,
      details: {
        bookingId: id,
        eventTitle: b.eventTitle || currentBooking.eventTitle,
        hallName: b.hallName || currentBooking.hallName,
        startDate: b.startDate || currentBooking.startDate,
        status: b.status || currentBooking.status
      },
      ip
    });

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

// PUT /api/admin/bookings/:id/coordinator-contact - Toggle coordinator contact status
exports.toggleCoordinatorContact = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { coordinatorContacted } = req.body;
    const current = await dbGet('SELECT coordinatorContacted FROM bookings WHERE id = ?', [id]);
    if (!current) return res.status(404).json({ success: false, message: 'الحجز غير موجود' });
    const newVal = coordinatorContacted !== undefined ? (coordinatorContacted ? 1 : 0) : (current.coordinatorContacted ? 0 : 1);
    await dbRun('UPDATE bookings SET coordinatorContacted = ? WHERE id = ?', [newVal, id]);
    res.json({ success: true, coordinatorContacted: newVal });
  } catch (err) {
    next(err);
  }
};

exports.createManualBooking = async (req, res, next) => {
  try {
    const b = req.body;
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';
    const isValidFormat = b.id && /^MJR-(\d{4}-)?\d{3,5}$/i.test(b.id);
    const bookingId = isValidFormat ? b.id : (await getNextBookingId());
    const targetStartDate = b.startDate || new Date().toISOString().split('T')[0];
    const targetStatus = b.status || 'accepted';

    try {
      await dbTransaction(async ({ dbRun: txRun, dbAll: txAll }) => {
        if (targetStatus === 'accepted' && !b.force) {
          const allAccepted = await txAll(`
            SELECT id, organizerName, executorName, entityType, hallName, eventTitle, startDate, endDate, startTime, endTime, status
            FROM bookings
            WHERE status = 'accepted' AND id != ?
          `, [bookingId]);

          const conflict = findBookingConflict({
            ...b,
            id: bookingId,
            startDate: targetStartDate,
            endDate: b.endDate || targetStartDate,
            startTime: b.startTime || '11:00',
            endTime: b.endTime || '13:00',
            hallName: b.hallName || 'قاعة أفــُـق'
          }, allAccepted, { onlyAccepted: true });

          if (conflict) {
            const conflictErr = new Error(`تنبيه: لا يمكن حفظ الحجز لوجود تعارض في الموعد مع حجز آخر مؤكد مسبقاً (#${conflict.id} - ${conflict.hallName}) لنشاط "${conflict.eventTitle}" (${conflict.startTime} - ${conflict.endTime}).`);
            conflictErr.statusCode = 409;
            conflictErr.code = 'BOOKING_CONFLICT';
            conflictErr.conflictingBooking = conflict;
            throw conflictErr;
          }
        }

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
          b.whatsappNumber || '+90 501 647 72 28',
          b.email || 'info@majarra.org',
          b.entityType || 'منظمة غير ربحية',
          b.executorName || 'إدارة المركز',
          b.eventType || 'نشاط رسمي',
          b.hallName || 'قاعة أفــُـق (سعة القاعة 20)',
          b.eventTitle || 'حجز مباشر',
          b.eventDescription || 'حجز يدوي مباشر مضاف عن طريق لوحة التحكم.',
          parseInt(b.attendeesCount, 10) || 10,
          targetStartDate,
          b.endDate || targetStartDate,
          b.startTime || '11:00',
          b.endTime || '13:00',
          JSON.stringify(b.equipment || ['شامل التجهيزات']),
          b.extraEquipmentNeeds || '',
          b.isSponsored || 'نعم',
          b.isPaidEvent || 'لا',
          b.packageType || 'كفو',
          b.additionalService || 'بدون خدمات إضافية',
          b.feeAmount || '0 TL (نشاط مجاني)',
          targetStatus
        ];

        await txRun(sql, params);
      });
    } catch (txErr) {
      if (txErr.statusCode === 409) {
        return res.status(409).json({
          success: false,
          code: 'BOOKING_CONFLICT',
          message: txErr.message,
          conflictingBooking: txErr.conflictingBooking
        });
      }
      throw txErr;
    }

    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'BOOKING_CREATED_MANUAL',
      targetEmail: b.email || bookingId,
      details: {
        bookingId,
        eventTitle: b.eventTitle || 'حجز مباشر',
        hallName: b.hallName,
        startDate: b.startDate
      },
      ip
    });

    // Auto-enrich community members and digital archives
    try {
      const { enrichOrRegisterMember } = require('./communityMembersController');
      if (typeof enrichOrRegisterMember === 'function') {
        enrichOrRegisterMember({
          name: b.organizerName || b.executorName,
          phone: b.whatsappNumber,
          email: b.email,
          membershipType: 'حاجز قاعة',
          notes: `حجز إداري مباشر: ${b.eventTitle || b.hallName}`,
          source: 'admin_manual_booking'
        }).catch(() => {});
      }
    } catch (e) {}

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
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';
    const existing = await dbGet(`SELECT * FROM bookings WHERE id = ?`, [id]);
    const result = await dbRun(`DELETE FROM bookings WHERE id = ?`, [id]);

    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: 'الحجز غير موجود' });
    }

    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'BOOKING_DELETED',
      targetEmail: existing ? existing.email : id,
      details: {
        bookingId: id,
        eventTitle: existing ? existing.eventTitle : id,
        hallName: existing ? existing.hallName : '',
        organizerName: existing ? existing.organizerName : ''
      },
      ip
    });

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

/* ==========================================================================
   DYNAMIC EVENT REGISTRATION ENGINE (ADMIN CONTROLLERS)
   ========================================================================== */

exports.getAllEventsAdmin = async (req, res, next) => {
  try {
    const events = await dbAll(`
      SELECT e.*, (
        SELECT COUNT(*) FROM event_registrations r 
        WHERE r.event_id = e.id OR r.eventId = e.id OR r.eventId = e.slug OR r.event_title = e.title
      ) as registeredCount FROM events e ORDER BY e.createdAt DESC
    `);
    const forms = await dbAll(`
      SELECT f.*, (
        (SELECT COUNT(*) FROM responses r WHERE r.form_id = f.id) +
        (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = f.id OR r.eventId = f.id OR r.eventId = f.slug OR r.event_title = f.title)
      ) as registeredCount FROM forms f ORDER BY f.id DESC
    `);
    
    const combined = [...events];
    forms.forEach(f => {
      if (!combined.some(e => e.slug === f.slug)) {
        combined.push({
          id: f.id,
          slug: f.slug,
          title: f.title,
          description: f.description || '',
          banner_url: '',
          max_capacity: f.max_responses || 0,
          is_active: f.is_active,
          custom_fields: f.questions_json,
          registration_deadline: f.deadline || null,
          createdAt: f.created_at || new Date().toISOString(),
          registeredCount: f.registeredCount || 0
        });
      }
    });

    res.json({
      success: true,
      events: combined
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/events/:id - Get single event details
exports.getEventByIdAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    let event = await dbGet(`
      SELECT e.*, 
        (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = e.id OR r.eventId = e.id OR r.eventId = e.slug) as registeredCount 
      FROM events e 
      WHERE e.id = ? OR e.slug = ?
    `, [id, id]);

    if (!event) {
      const form = await dbGet(`
        SELECT f.*, 
          (SELECT COUNT(*) FROM responses r WHERE r.form_id = f.id) as registeredCount 
        FROM forms f 
        WHERE f.id = ? OR f.slug = ?
      `, [id, id]);

      if (form) {
        event = {
          id: form.id,
          title: form.title,
          slug: form.slug,
          description: form.description || '',
          banner_url: '',
          max_capacity: form.max_responses || 0,
          is_active: form.is_active,
          custom_fields: form.questions_json,
          registration_deadline: form.deadline || null,
          badge_text: form.badge_text || '',
          registeredCount: form.registeredCount || 0
        };
      }
    }

    if (!event && (id === 'rawya-club' || id === 'roeya-club' || id === 'ruya-club')) {
      const form = await dbGet(`SELECT f.*, (SELECT COUNT(*) FROM responses r WHERE r.form_id = f.id) as registeredCount FROM forms f WHERE f.slug IN ('roeya-club', 'rawya-club', 'ruya-club')`);
      if (form) {
        event = {
          id: form.id,
          title: form.title,
          slug: form.slug,
          description: form.description || '',
          banner_url: '',
          max_capacity: form.max_responses || 0,
          is_active: form.is_active,
          custom_fields: form.questions_json,
          registration_deadline: form.deadline || null,
          badge_text: form.badge_text || '',
          registeredCount: form.registeredCount || 0
        };
      }
    }

    if (!event) {
      return res.status(404).json({ success: false, message: 'الاستمارة أو الفعالية غير موجودة.' });
    }

    // Also get attendees/responses for this event so builder's responses tab can display them
    let attendees = [];
    try {
      const evRegs = await dbAll(`
        SELECT id, COALESCE(name, fullName, 'مشارك') as name, phone, email, 
               COALESCE(answers_json, customAnswers, '{}') as custom_answers,
               COALESCE(status, 'pending') as status,
               COALESCE(created_at, createdAt, CURRENT_TIMESTAMP) as created_at
        FROM event_registrations 
        WHERE event_id = ? OR eventId = ? OR eventId = ? OR event_title = ?
        ORDER BY id DESC
      `, [event.id, event.id, event.slug, event.title]);
      
      const formResp = await dbAll(`
        SELECT id, answers_json, submitted_at as created_at
        FROM responses 
        WHERE form_id = ?
        ORDER BY id DESC
      `, [event.id]);

      attendees = [...evRegs];
      formResp.forEach(fr => {
        let answersObj = {};
        try { answersObj = typeof fr.answers_json === 'string' ? JSON.parse(fr.answers_json) : fr.answers_json; } catch(e){}
        let extractedName = '';
        let extractedPhone = '';
        for (const [k, v] of Object.entries(answersObj)) {
          if (!extractedName && (k.includes('اسم') || k.includes('الاسم'))) extractedName = v;
          if (!extractedPhone && (k.includes('هاتف') || k.includes('واتساب'))) extractedPhone = v;
        }
        attendees.push({
          id: 'resp-' + fr.id,
          name: extractedName || 'مشارك جديد',
          phone: extractedPhone || '-',
          custom_answers: answersObj,
          status: 'pending',
          created_at: fr.created_at
        });
      });
    } catch(e) {}

    res.json({ success: true, event, attendees });
  } catch (err) {
    next(err);
  }
};

// GET /api/public/events/:id - Get public event/form definition (without private registrations)
exports.getEventByIdPublic = async (req, res, next) => {
  try {
    const { id } = req.params;
    let event = await dbGet(`SELECT * FROM events WHERE id = ? OR slug = ?`, [id, id]);

    if (!event) {
      const form = await dbGet(`SELECT * FROM forms WHERE id = ? OR slug = ?`, [id, id]);
      if (form) {
        event = {
          id: form.id,
          title: form.title,
          slug: form.slug,
          description: form.description || '',
          banner_url: '',
          max_capacity: form.max_responses || 0,
          is_active: form.is_active,
          custom_fields: form.questions_json,
          registration_deadline: form.deadline || null,
          badge_text: form.badge_text || ''
        };
      }
    }

    if (!event && (id === 'rawya-club' || id === 'roeya-club' || id === 'ruya-club')) {
      const form = await dbGet(`SELECT * FROM forms WHERE slug IN ('roeya-club', 'rawya-club', 'ruya-club')`);
      if (form) {
        event = {
          id: form.id,
          title: form.title,
          slug: form.slug,
          description: form.description || '',
          banner_url: '',
          max_capacity: form.max_responses || 0,
          is_active: form.is_active,
          custom_fields: form.questions_json,
          registration_deadline: form.deadline || null,
          badge_text: form.badge_text || ''
        };
      }
    }

    if (!event) {
      return res.status(404).json({ success: false, message: 'الاستمارة غير موجودة' });
    }

    res.json({
      success: true,
      event: {
        id: event.id,
        title: event.title,
        slug: event.slug,
        description: event.description || '',
        banner_url: event.banner_url || '',
        max_capacity: event.max_capacity || 0,
        is_active: event.is_active !== undefined ? event.is_active : 1,
        custom_fields: event.custom_fields || event.customFields || event.questions_json || '[]',
        registration_deadline: event.registration_deadline || event.deadline || null,
        badge_text: event.badge_text || 'فعالية مجتمعية'
      }
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/events - Create new dynamic event
exports.createEventAdmin = async (req, res, next) => {
  try {
    const { slug, title, description, banner_url, max_capacity, is_active, custom_fields, registration_deadline, badge_text } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, message: 'عنوان الفعالية مطلوب.' });
    }

    let finalSlug = (slug || '').trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
    if (!finalSlug) {
      finalSlug = 'event-' + Date.now().toString(36);
    }

    const existing = await dbGet(`SELECT id FROM events WHERE slug = ? UNION SELECT id FROM forms WHERE slug = ?`, [finalSlug, finalSlug]);
    if (existing) {
      finalSlug = `${finalSlug}-${Math.floor(Math.random() * 1000)}`;
    }

    const customFieldsJson = custom_fields ? (typeof custom_fields === 'string' ? custom_fields : JSON.stringify(custom_fields)) : '[]';
    const finalDeadline = registration_deadline ? String(registration_deadline).trim() : null;

    const result = await dbRun(`
      INSERT INTO events (slug, title, description, banner_url, max_capacity, is_active, custom_fields, registration_deadline)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      finalSlug,
      title,
      description || '',
      banner_url || '',
      parseInt(max_capacity) || 0,
      is_active !== undefined ? (is_active ? 1 : 0) : 1,
      customFieldsJson,
      finalDeadline
    ]);

    // Mirror to forms table so it's accessible everywhere
    try {
      await dbRun(`
        INSERT OR REPLACE INTO forms (id, slug, title, description, badge_text, questions_json, max_responses, is_active, deadline)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        result.id,
        finalSlug,
        title,
        description || '',
        badge_text || 'فعالية مجتمعية',
        customFieldsJson,
        parseInt(max_capacity) || 0,
        is_active !== undefined ? (is_active ? 1 : 0) : 1,
        finalDeadline
      ]);
    } catch(e) {}

    const createdEvent = await dbGet(`SELECT e.*, 0 as registeredCount FROM events e WHERE e.id = ?`, [result.id]);

    res.status(201).json({
      success: true,
      message: 'تم إنشاء الفعالية ورابط التسجيل بنجاح',
      id: result.id,
      slug: finalSlug,
      event: createdEvent
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/events/:id - Update dynamic event or form
exports.updateEventAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { slug, title, description, banner_url, max_capacity, is_active, custom_fields, registration_deadline, badge_text } = req.body;

    let existingEvent = await dbGet(`SELECT * FROM events WHERE id = ? OR slug = ?`, [id, id]);
    let existingForm = await dbGet(`SELECT * FROM forms WHERE id = ? OR slug = ?`, [id, id]);

    let finalSlug = (slug || '').trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
    if (!finalSlug) {
      finalSlug = (existingEvent && existingEvent.slug) || (existingForm && existingForm.slug) || ('event-' + Date.now().toString(36));
    }

    const customFieldsJson = custom_fields !== undefined 
      ? (typeof custom_fields === 'string' ? custom_fields : JSON.stringify(custom_fields)) 
      : (existingEvent ? existingEvent.custom_fields : (existingForm ? existingForm.questions_json : '[]'));
    
    const finalDeadline = registration_deadline !== undefined 
      ? (registration_deadline ? String(registration_deadline).trim() : null) 
      : (existingEvent ? existingEvent.registration_deadline : (existingForm ? existingForm.deadline : null));

    const finalTitle = title || (existingEvent ? existingEvent.title : (existingForm ? existingForm.title : 'استمارة فعالية'));
    const finalDesc = description !== undefined ? description : (existingEvent ? existingEvent.description : (existingForm ? existingForm.description : ''));
    const finalBanner = banner_url !== undefined ? banner_url : (existingEvent ? existingEvent.banner_url : '');
    const finalCapacity = max_capacity !== undefined ? parseInt(max_capacity) : (existingEvent ? existingEvent.max_capacity : (existingForm ? existingForm.max_responses : 0));
    const finalActive = is_active !== undefined ? (is_active ? 1 : 0) : (existingEvent ? existingEvent.is_active : (existingForm ? existingForm.is_active : 1));

    if (existingEvent) {
      await dbRun(`
        UPDATE events SET
          slug = ?,
          title = ?,
          description = ?,
          banner_url = ?,
          max_capacity = ?,
          is_active = ?,
          custom_fields = ?,
          registration_deadline = ?
        WHERE id = ? OR slug = ?
      `, [
        finalSlug,
        finalTitle,
        finalDesc,
        finalBanner,
        finalCapacity,
        finalActive,
        customFieldsJson,
        finalDeadline,
        existingEvent.id,
        existingEvent.slug
      ]);
    }

    if (existingForm) {
      await dbRun(`
        UPDATE forms SET
          slug = ?,
          title = ?,
          description = ?,
          questions_json = ?,
          max_responses = ?,
          is_active = ?,
          deadline = ?
        WHERE id = ? OR slug = ?
      `, [
        finalSlug,
        finalTitle,
        finalDesc,
        customFieldsJson,
        finalCapacity,
        finalActive,
        finalDeadline,
        existingForm.id,
        existingForm.slug
      ]);
    }

    // If it only existed in forms, insert or sync into events so both tables stay unified!
    if (!existingEvent && existingForm) {
      await dbRun(`
        INSERT OR REPLACE INTO events (id, slug, title, description, banner_url, max_capacity, is_active, custom_fields, registration_deadline)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        existingForm.id,
        finalSlug,
        finalTitle,
        finalDesc,
        finalBanner,
        finalCapacity,
        finalActive,
        customFieldsJson,
        finalDeadline
      ]);
    }

    // If it only existed in events, mirror into forms
    if (existingEvent && !existingForm) {
      try {
        await dbRun(`
          INSERT OR REPLACE INTO forms (id, slug, title, description, badge_text, questions_json, max_responses, is_active, deadline)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          existingEvent.id,
          finalSlug,
          finalTitle,
          finalDesc,
          badge_text || 'فعالية مجتمعية',
          customFieldsJson,
          finalCapacity,
          finalActive,
          finalDeadline
        ]);
      } catch(e) {}
    }

    // If existed in neither, create new!
    if (!existingEvent && !existingForm) {
      return exports.createEventAdmin(req, res, next);
    }

    const updated = await dbGet(`SELECT e.*, (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = e.id) as registeredCount FROM events e WHERE e.slug = ? OR e.id = ?`, [finalSlug, id]);

    res.json({
      success: true,
      message: 'تم حفظ وتحديث بيانات الاستمارة بنجاح ✨',
      slug: finalSlug,
      event: updated
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/events/:id - Delete dynamic event or form
exports.deleteEventAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const numId = parseInt(id, 10);
    const targetId = isNaN(numId) ? id : numId;

    // Find all matching slugs or IDs in events and forms
    const matchedEvents = await dbAll(`SELECT id, slug, title FROM events WHERE id = ? OR id = ? OR slug = ?`, [id, targetId, id]);
    const matchedForms = await dbAll(`SELECT id, slug, title FROM forms WHERE id = ? OR id = ? OR slug = ?`, [id, targetId, id]);

    const items = new Set([String(id), String(targetId)]);
    const slugs = new Set();
    matchedEvents.forEach(e => { if (e.id) items.add(String(e.id)); if (e.slug) slugs.add(String(e.slug)); });
    matchedForms.forEach(f => { if (f.id) items.add(String(f.id)); if (f.slug) slugs.add(String(f.slug)); });

    for (const slug of slugs) {
      items.add(slug);
      const moreForms = await dbAll(`SELECT id FROM forms WHERE slug = ?`, [slug]);
      moreForms.forEach(f => { if (f.id) items.add(String(f.id)); });
      const moreEvents = await dbAll(`SELECT id FROM events WHERE slug = ?`, [slug]);
      moreEvents.forEach(e => { if (e.id) items.add(String(e.id)); });
    }

    for (const key of items) {
      await dbRun(`DELETE FROM event_registrations WHERE event_id = ? OR eventId = ?`, [key, key]);
      await dbRun(`DELETE FROM events WHERE id = ? OR slug = ?`, [key, key]);
      await dbRun(`DELETE FROM responses WHERE form_id = ?`, [key]);
      await dbRun(`DELETE FROM forms WHERE id = ? OR slug = ?`, [key, key]);
      await dbRun(`DELETE FROM bio_links WHERE url LIKE ? OR url LIKE ?`, [`%${key}%`, `%/e/${key}`]);
    }

    res.json({
      success: true,
      message: 'تم حذف الاستمارة/الفعالية بنجاح 🗑️'
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/events/:id/registrations - Get registrations list for event or form
exports.getEventRegistrationsAdmin = async (req, res, next) => {
  try {
    const id = req.params?.id || req.query?.id;
    
    if (!id || id === 'all') {
      const allEvRegs = await dbAll(`
        SELECT r.id, 
               COALESCE(r.name, r.fullName, 'مشارك') as name, 
               r.phone, 
               r.email, 
               COALESCE(r.answers_json, r.customAnswers, '{}') as answers_json,
               COALESCE(r.status, 'pending') as status,
               COALESCE(r.attended, 0) as attended,
               COALESCE(r.attendance_status, CASE WHEN r.attended = 1 THEN 'attended' ELSE 'pending' END) as attendance_status,
               r.attended_at,
               COALESCE(REPLACE(r.checkin_code, 'MJR-ATT-', 'ATT-'), 'ATT-' || r.id) as checkin_code,
               r.checkin_method,
               COALESCE(r.created_at, r.createdAt, CURRENT_TIMESTAMP) as created_at,
               COALESCE(e.title, f.title, r.event_title, 'فعالية مجتمعية') as event_title, 
               COALESCE(e.slug, f.slug, r.eventId, 'event') as event_slug,
               COALESCE(r.event_id, e.id, f.id, r.eventId) as event_id,
               COALESCE(r.eventId, e.id, f.id, r.event_id) as eventId
        FROM event_registrations r
        LEFT JOIN events e ON r.event_id = e.id OR r.eventId = e.id OR r.eventId = e.slug
        LEFT JOIN forms f ON r.event_id = f.id OR r.eventId = f.id OR r.eventId = f.slug
        ORDER BY r.id DESC
      `);

      const allResponses = await dbAll(`
        SELECT r.*, f.title as event_title, f.slug as event_slug
        FROM responses r
        LEFT JOIN forms f ON r.form_id = f.id
        ORDER BY r.id DESC
      `);

      const combined = [...allEvRegs];
      allResponses.forEach(r => {
        let answersObj = {};
        try {
          answersObj = typeof r.answers_json === 'string' ? JSON.parse(r.answers_json) : (r.answers_json || {});
        } catch (e) {}

        let extractedName = '';
        let extractedPhone = '';
        let extractedEmail = '';

        for (const [k, v] of Object.entries(answersObj)) {
          const key = k.trim();
          const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
          if (!valStr || valStr === '-') continue;

          if (!extractedName && (key.includes('الاسم') || key.includes('اسم') || key.toLowerCase().includes('name'))) {
            extractedName = valStr;
          }
          if (!extractedPhone && (key.includes('هاتف') || key.includes('واتساب') || key.includes('موبايل') || key.toLowerCase().includes('phone') || key.toLowerCase().includes('mobile') || key.toLowerCase().includes('tel'))) {
            extractedPhone = valStr;
          }
          if (!extractedEmail && (key.includes('بريد') || key.toLowerCase().includes('email') || key.toLowerCase().includes('mail'))) {
            extractedEmail = valStr;
          }
        }

        const isAtt = r.attended !== undefined ? r.attended : (answersObj._attended ? 1 : 0);
        combined.push({
          id: 'resp-' + r.id,
          event_id: r.form_id,
          event_title: r.event_title || 'استمارة فعالية',
          event_slug: r.event_slug || 'form',
          name: extractedName || 'مشارك جديد',
          phone: extractedPhone || '-',
          email: extractedEmail || '-',
          status: r.status || answersObj._status || 'pending',
          attended: isAtt,
          attendance_status: answersObj._attendance_status || (isAtt ? 'attended' : 'pending'),
          attended_at: r.attended_at || answersObj._attended_at || null,
          checkin_code: r.checkin_code ? r.checkin_code.replace('MJR-ATT-', 'ATT-') : ('ATT-' + r.id),
          checkin_method: r.checkin_method || answersObj._checkin_method || null,
          notes: answersObj._notes || r.notes || '',
          answers: answersObj,
          answers_json: typeof r.answers_json === 'string' ? r.answers_json : JSON.stringify(answersObj),
          created_at: r.submitted_at || r.created_at || new Date().toISOString()
        });
      });

      return res.json({
        success: true,
        count: combined.length,
        registrations: combined
      });
    }

    let event = await dbGet(`SELECT * FROM events WHERE id = ? OR slug = ?`, [id, id]);
    let form = null;
    let registrations = [];

    if (!event) {
      form = await dbGet(`SELECT * FROM forms WHERE id = ? OR slug = ?`, [id, id]);
      if (form) {
        event = {
          id: form.id,
          title: form.title,
          slug: form.slug,
          description: form.description,
          max_capacity: form.max_responses,
          is_active: form.is_active
        };
      }
    } else {
      form = await dbGet(`SELECT * FROM forms WHERE id = ? OR slug = ?`, [event.id, event.slug]);
    }

    if (!event && !form) {
      return res.status(404).json({ success: false, message: 'الفعالية غير موجودة' });
    }

    if (event && event.id) {
      const evRegs = await dbAll(
        `SELECT * FROM event_registrations 
         WHERE event_id = ? OR eventId = ? OR eventId = ? OR event_title = ? 
         ORDER BY id DESC`, 
        [event.id, event.id, event.slug || '', event.title || '']
      );
      evRegs.forEach(r => {
        if (!r.checkin_code && r.id) {
          r.checkin_code = 'ATT-' + r.id;
        } else if (r.checkin_code) {
          r.checkin_code = r.checkin_code.replace('MJR-ATT-', 'ATT-');
        }
        r.attendance_status = r.attendance_status || (r.attended === 1 ? 'attended' : 'pending');
        r.notes = r.notes || '';
      });
      registrations.push(...evRegs);
    }

    if (form && form.id) {
      const formResponses = await dbAll(`SELECT * FROM responses WHERE form_id = ? ORDER BY id DESC`, [form.id]);
      formResponses.forEach(r => {
        let answersObj = {};
        try {
          answersObj = typeof r.answers_json === 'string' ? JSON.parse(r.answers_json) : (r.answers_json || {});
        } catch (e) {}

        let extractedName = '';
        let extractedPhone = '';
        let extractedEmail = '';

        for (const [k, v] of Object.entries(answersObj)) {
          const key = k.trim();
          const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
          if (!valStr || valStr === '-') continue;

          if (!extractedName && (key.includes('الاسم') || key.includes('اسم') || key.toLowerCase().includes('name'))) {
            extractedName = valStr;
          }
          if (!extractedPhone && (key.includes('هاتف') || key.includes('واتساب') || key.includes('موبايل') || key.toLowerCase().includes('phone') || key.toLowerCase().includes('mobile') || key.toLowerCase().includes('tel'))) {
            extractedPhone = valStr;
          }
          if (!extractedEmail && (key.includes('بريد') || key.toLowerCase().includes('email') || key.toLowerCase().includes('mail'))) {
            extractedEmail = valStr;
          }
        }

        const isAtt = r.attended !== undefined ? r.attended : (answersObj._attended ? 1 : 0);
        registrations.push({
          id: 'resp-' + r.id,
          event_id: form.id,
          name: extractedName || 'مشارك جديد',
          phone: extractedPhone || '-',
          email: extractedEmail || '-',
          status: r.status || answersObj._status || 'pending',
          attended: isAtt,
          attendance_status: answersObj._attendance_status || (isAtt ? 'attended' : 'pending'),
          notes: answersObj._notes || r.notes || '',
          attended_at: r.attended_at || answersObj._attended_at || null,
          checkin_code: r.checkin_code ? r.checkin_code.replace('MJR-ATT-', 'ATT-') : ('ATT-' + r.id),
          checkin_method: r.checkin_method || answersObj._checkin_method || null,
          answers: answersObj,
          answers_json: typeof r.answers_json === 'string' ? r.answers_json : JSON.stringify(answersObj),
          created_at: r.submitted_at || r.created_at || new Date().toISOString()
        });
      });
    }

    res.json({
      success: true,
      event: event || form,
      count: registrations.length,
      registrations
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/events/:id/export - Export event registrations as CSV
exports.exportEventRegistrationsCSV = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!id) {
      const allRegs = await dbAll(`SELECT * FROM event_registrations ORDER BY id DESC`);
      return res.json({
        success: true,
        count: allRegs.length,
        registrations: allRegs
      });
    }

    let event = await dbGet(`SELECT * FROM events WHERE id = ? OR slug = ?`, [id, id]);
    let form = null;
    let registrations = [];
    let customQuestions = [];

    if (event) {
      registrations = await dbAll(`SELECT * FROM event_registrations WHERE event_id = ? ORDER BY id ASC`, [event.id]);
      try {
        if (event.custom_fields) {
          customQuestions = typeof event.custom_fields === 'string' ? JSON.parse(event.custom_fields) : event.custom_fields;
        }
      } catch (e) {}
    } else {
      form = await dbGet(`SELECT * FROM forms WHERE id = ? OR slug = ?`, [id, id]);
      if (form) {
        event = { id: form.id, title: form.title, slug: form.slug };
        try {
          if (form.questions_json) {
            customQuestions = typeof form.questions_json === 'string' ? JSON.parse(form.questions_json) : form.questions_json;
          }
        } catch (e) {}
        const responses = await dbAll(`SELECT * FROM responses WHERE form_id = ? ORDER BY id ASC`, [form.id]);
        registrations = responses.map(r => {
          let ans = {};
          try { ans = typeof r.answers_json === 'string' ? JSON.parse(r.answers_json) : (r.answers_json || {}); } catch(e) {}
          return {
            name: ans['q_full_name'] || ans['الاسم الكامل'] || ans['الاسم'] || 'مشارك',
            phone: ans['q_phone'] || ans['رقم الواتساب'] || ans['الهاتف'] || '-',
            email: ans['q_email'] || ans['البريد الإلكتروني'] || '-',
            answers_json: JSON.stringify(ans),
            created_at: r.submitted_at || r.created_at || ''
          };
        });
      }
    }

    if (!event) {
      return res.status(404).send('الفعالية غير موجودة');
    }

    let csvContent = '\uFEFF'; // UTF-8 BOM for Arabic Excel compatibility

    // Construct headers
    const headers = ['م', 'الاسم الكامل', 'رقم الواتساب', 'البريد الإلكتروني'];
    if (Array.isArray(customQuestions) && customQuestions.length > 0) {
      customQuestions.forEach(q => headers.push(q.label || q.title || 'سؤال مخصص'));
    } else {
      headers.push('الإجابات المخصصة');
    }
    headers.push('تاريخ التسجيل', 'حالة الحضور', 'وقت وتاريخ التفقد', 'طريقة التفقد', 'كود الحضور');

    csvContent += headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(',') + '\n';

    registrations.forEach((r, idx) => {
      let answersObj = {};
      try {
        if (r.answers_json) answersObj = JSON.parse(r.answers_json);
      } catch (e) {}

      const row = [
        idx + 1,
        `"${String(r.name || '').replace(/"/g, '""')}"`,
        `"${String(r.phone || '').replace(/"/g, '""')}"`,
        `"${String(r.email || '').replace(/"/g, '""')}"`
      ];

      if (Array.isArray(customQuestions) && customQuestions.length > 0) {
        customQuestions.forEach(q => {
          let val = answersObj[q.label || q.title || q.id] || '';
          if (Array.isArray(val)) val = val.join(' - ');
          row.push(`"${String(val).replace(/"/g, '""')}"`);
        });
      } else {
        const answersText = Object.entries(answersObj).map(([k, v]) => `${k}: ${v}`).join(' | ');
        row.push(`"${String(answersText).replace(/"/g, '""')}"`);
      }

      const attStatus = (r.attended === 1 || r.attended === '1') ? 'حاضر 🟢' : 'لم يحضر ⚪';
      const attTime = r.attended_at ? String(r.attended_at).replace('T', ' ').slice(0, 19) : '-';
      const attMethod = r.checkin_method || '-';
      const attCode = r.checkin_code ? r.checkin_code.replace('MJR-ATT-', 'ATT-') : ('ATT-' + (r.id || idx + 1));

      row.push(`"${String(r.created_at || '').replace(/"/g, '""')}"`);
      row.push(`"${attStatus}"`);
      row.push(`"${attTime}"`);
      row.push(`"${attMethod}"`);
      row.push(`"${attCode}"`);

      csvContent += row.join(',') + '\n';
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="attendees_${event.slug}.csv"`);
    res.send(csvContent);
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/bookings/events/registrations/:id/status - Update attendee registration status
exports.updateEventRegistrationStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !['approved', 'pending', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'حالة غير صالحة' });
    }

    const strId = String(id || '');
    if (strId.startsWith('resp-')) {
      const respId = parseInt(strId.replace('resp-', ''), 10);
      const row = await dbGet(`SELECT * FROM responses WHERE id = ?`, [respId]);
      if (row) {
        let ans = {};
        try {
          ans = typeof row.answers_json === 'string' ? JSON.parse(row.answers_json || '{}') : (row.answers_json || {});
        } catch (e) {}
        ans._status = status;
        await dbRun(`UPDATE responses SET answers_json = ? WHERE id = ?`, [JSON.stringify(ans), respId]);

        if (status === 'approved') {
          try {
            const { addPersonToCommunityMembers } = require('./communityMembersController');
            let name = '';
            let nameTr = '';
            let phone = '';
            let email = '';
            let memType = 'عضو عادي';
            for (const [k, v] of Object.entries(ans)) {
              const key = k.trim().toLowerCase();
              const val = String(v || '').trim();
              if (!val || val === '-') continue;
              if (key.includes('تركي') || key.includes('turkish') || key.includes('لاتيني') || key.includes('english')) {
                nameTr = val;
              } else if (!name && (key.includes('اسم') || key.includes('name') || key.includes('كامل'))) {
                name = val;
              }
              if (!phone && (key.includes('هاتف') || key.includes('واتس') || key.includes('phone') || key.includes('tel') || key.includes('جوال'))) {
                phone = val;
              }
              if (!email && (key.includes('بريد') || key.includes('email') || val.includes('@'))) {
                email = val;
              }
              if (key.includes('عضوية') || key.includes('بصفتي') || key.includes('نوع')) {
                if (val.includes('أساسي') || val.includes('اساسي')) memType = 'عضو أساسي';
                else if (val.includes('تطوع') || val.includes('متطوع')) memType = 'متطوع';
                else if (val.includes('مرشد') || val.includes('مدرب')) memType = 'مرشد';
                else if (val) memType = val;
              }
            }
            if (name || phone || email) {
              await addPersonToCommunityMembers({
                name: name || 'عضو مجتمع',
                nameTr,
                phone,
                email,
                membershipType: memType,
                notes: 'تمت الإضافة التلقائية بعد قبول طلب الانتساب'
              });
            }
          } catch (autoErr) {
            console.error('Error auto-enrolling response to members:', autoErr);
          }
        }
      }
    } else {
      await dbRun(`UPDATE event_registrations SET status = ? WHERE id = ?`, [status, id]);
      if (status === 'approved') {
        try {
          const { addPersonToCommunityMembers } = require('./communityMembersController');
          const row = await dbGet(`SELECT * FROM event_registrations WHERE id = ?`, [id]);
          if (row) {
            let ans = {};
            try {
              ans = typeof row.answers_json === 'string' ? JSON.parse(row.answers_json || '{}') : (typeof row.customAnswers === 'string' ? JSON.parse(row.customAnswers || '{}') : (row.answers_json || row.customAnswers || {}));
            } catch (e) {}
            let nameTr = '';
            let memType = 'عضو عادي';
            for (const [k, v] of Object.entries(ans)) {
              const key = k.trim().toLowerCase();
              const val = String(v || '').trim();
              if (!val || val === '-') continue;
              if (key.includes('تركي') || key.includes('turkish') || key.includes('لاتيني') || key.includes('english')) {
                nameTr = val;
              }
              if (key.includes('عضوية') || key.includes('بصفتي') || key.includes('نوع')) {
                if (val.includes('أساسي') || val.includes('اساسي')) memType = 'عضو أساسي';
                else if (val.includes('تطوع') || val.includes('متطوع')) memType = 'متطوع';
                else if (val.includes('مرشد') || val.includes('مدرب')) memType = 'مرشد';
                else if (val) memType = val;
              }
            }
            const finalName = row.fullName || row.name;
            const finalPhone = row.phone;
            const finalEmail = row.email;
            if (finalName || finalPhone || finalEmail) {
              await addPersonToCommunityMembers({
                name: finalName || 'عضو مجتمع',
                nameTr,
                phone: finalPhone,
                email: finalEmail,
                membershipType: memType,
                notes: 'تمت الإضافة التلقائية بعد قبول تسجيل الفعالية'
              });
            }
          }
        } catch (autoErr) {
          console.error('Error auto-enrolling event registration to members:', autoErr);
        }
      }
    }

    res.json({ success: true, message: 'تم تحديث حالة التسجيل بنجاح' });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/bookings/events/registrations/:id - Delete attendee registration
exports.deleteEventRegistration = async (req, res, next) => {
  try {
    const { id } = req.params;
    const numId = parseInt(id, 10);
    const targetId = isNaN(numId) ? id : numId;
    const cleanId = String(id).replace('resp-', '');
    const cleanNum = parseInt(cleanId, 10);
    const targetClean = isNaN(cleanNum) ? cleanId : cleanNum;

    await dbRun(`DELETE FROM event_registrations WHERE id = ? OR id = ? OR id = ? OR id = ?`, [id, targetId, cleanId, targetClean]);
    await dbRun(`DELETE FROM responses WHERE id = ? OR id = ? OR id = ? OR id = ?`, [id, targetId, cleanId, targetClean]);
    res.json({ success: true, message: 'تم حذف التسجيل بنجاح' });
  } catch (err) {
    next(err);
  }
};

// Helper: Auto-sync attendance checkin to community_attendance_log
async function syncToCommunityAttendanceLog(attendee) {
  try {
    if (!attendee) return;
    const name = (attendee.name || attendee.fullName || 'مشارك').trim();
    const phone = attendee.phone ? String(attendee.phone).trim() : '';
    const eventTitle = (attendee.event_title || 'فعالية مجتمعية').trim();
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const monthNum = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const attendanceDate = `${day}-${monthNum}-${year}`;
    const arabicMonths = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const monthLabel = `${arabicMonths[now.getMonth()]} ${year}`;

    // Normalize phone
    const digits = phone.replace(/[^0-9]/g, '');
    let cleanPhone = digits;
    if (digits.startsWith('90') && digits.length >= 12) cleanPhone = '+' + digits;
    else if (digits.startsWith('05') && digits.length === 11) cleanPhone = '+9' + digits;
    else if (digits.startsWith('5') && digits.length === 10) cleanPhone = '+90' + digits;
    else if (digits.length > 7) cleanPhone = '+' + digits;

    const mem = await dbGet(`SELECT id FROM community_members WHERE (phone = ? OR phone = ?) OR full_name = ?`, [cleanPhone, phone, name]);
    const regStatus = mem ? 'مسجل' : '⚠️ غير مسجل';

    const statusMap = {
      'attended': 'حاضر',
      'late': 'متأخر',
      'excused': 'معتذر',
      'absent': 'غائب',
      'pending': 'قيد المراجعة'
    };
    const finalArabicStatus = statusMap[attendee.attendance_status] || attendee.attendance_status || (attendee.attended ? 'حاضر' : 'قيد المراجعة');

    const existing = await dbGet(`SELECT id FROM community_attendance_log WHERE member_name = ? AND attendance_date = ? AND event_title = ?`, [name, attendanceDate, eventTitle]);
    if (existing) {
      await dbRun(`UPDATE community_attendance_log SET attendance_status = ?, notes = COALESCE(NULLIF(?, ''), notes) WHERE id = ?`, [finalArabicStatus, attendee.notes || '', existing.id]);
    } else {
      let recordId = attendee.checkin_code || attendee.ticketCode || null;
      if (!recordId) {
        const lastRow = await dbGet(`SELECT record_id FROM community_attendance_log WHERE record_id LIKE 'ATT-%' ORDER BY id DESC LIMIT 1`);
        let nextNum = 144;
        if (lastRow && lastRow.record_id) {
          const m = lastRow.record_id.match(/ATT-(\d+)/);
          if (m && m[1]) nextNum = parseInt(m[1], 10) + 1;
        }
        recordId = `ATT-${nextNum}`;
      }
      await dbRun(
        `INSERT INTO community_attendance_log (record_id, attendance_date, month_label, member_name, phone, registration_status, attendance_status, event_title, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [recordId, attendanceDate, monthLabel, name, phone, regStatus, finalArabicStatus, eventTitle, attendee.notes || '']
      );
    }
  } catch (err) {
    console.warn('syncToCommunityAttendanceLog error:', err);
  }
}

// PUT /api/admin/events/registrations/:id/attendance - Set attendance status (pending, attended, absent, excused, late)
exports.updateEventAttendance = async (req, res, next) => {
  try {
    const { id } = req.params;
    let { attended, status, method } = req.body;

    let attendanceStatus = status;
    let isAttended = 0;

    if (attendanceStatus) {
      if (attendanceStatus === 'attended' || attendanceStatus === 'late') {
        isAttended = 1;
      } else {
        isAttended = 0;
      }
    } else {
      isAttended = (attended === 1 || attended === true || attended === '1') ? 1 : 0;
      attendanceStatus = isAttended ? 'attended' : 'pending';
    }

    const checkinMethod = method || (isAttended ? 'manual_status' : null);
    const attendedAt = isAttended ? new Date().toISOString() : null;

    const cleanId = String(id || '').replace('resp-', '');
    const numId = parseInt(cleanId, 10);
    const targetId = isNaN(numId) ? cleanId : numId;

    await dbRun(
      `UPDATE event_registrations 
       SET attended = ?, attended_at = ?, checkin_method = ?, attendance_status = ? 
       WHERE id = ? OR id = ?`,
      [isAttended, attendedAt, checkinMethod, attendanceStatus, id, targetId]
    );

    const updated = await dbGet(
      `SELECT r.id, 
              COALESCE(r.name, r.fullName, 'مشارك') as name, 
              r.phone, 
              COALESCE(e.title, r.event_title, 'فعالية مجتمعية') as event_title, 
              r.attended, 
              COALESCE(r.attendance_status, ?) as attendance_status,
              r.attended_at, 
              COALESCE(r.notes, '') as notes,
              COALESCE(REPLACE(r.checkin_code, 'MJR-ATT-', 'ATT-'), 'ATT-' || r.id) as checkin_code, 
              r.checkin_method 
       FROM event_registrations r
       LEFT JOIN events e ON r.event_id = e.id OR r.eventId = e.id
       WHERE r.id = ? OR r.id = ?`,
      [attendanceStatus, id, targetId]
    );

    let attendeeResult = updated;
    if (!attendeeResult) {
      const respRow = await dbGet(`SELECT * FROM responses WHERE id = ?`, [targetId]);
      if (respRow) {
        let ansObj = {};
        try { ansObj = typeof respRow.answers_json === 'string' ? JSON.parse(respRow.answers_json) : (respRow.answers_json || {}); } catch(e) {}
        ansObj._attended = isAttended;
        ansObj._attended_at = attendedAt;
        ansObj._checkin_method = checkinMethod;
        ansObj._attendance_status = attendanceStatus;
        await dbRun(`UPDATE responses SET answers_json = ? WHERE id = ?`, [JSON.stringify(ansObj), respRow.id]);
        attendeeResult = {
          id: 'resp-' + respRow.id,
          name: ansObj['الاسم الكامل'] || ansObj['الاسم'] || 'مشارك',
          phone: ansObj['رقم الواتساب'] || ansObj['الهاتف'] || '-',
          attended: isAttended,
          attendance_status: attendanceStatus,
          notes: ansObj._notes || '',
          attended_at: attendedAt,
          checkin_code: 'ATT-R' + respRow.id,
          checkin_method: checkinMethod
        };
      }
    }

    if (attendeeResult) {
      syncToCommunityAttendanceLog(attendeeResult);
    }

    const statusLabels = {
      'pending': 'تم تعيين الحالة: قيد المراجعة ⏳',
      'attended': 'تم تسجيل حضور المشارك بنجاح 🟢',
      'absent': 'تم تسجيل المشارك كـ لم يحضر 🔴',
      'excused': 'تم تسجيل المشارك كـ معتذر 🟡',
      'late': 'تم تسجيل المشارك كـ متأخر ⏱️'
    };

    res.json({
      success: true,
      attended: isAttended,
      attendance_status: attendanceStatus,
      attended_at: attendedAt,
      checkin_method: checkinMethod,
      attendee: attendeeResult,
      message: statusLabels[attendanceStatus] || (isAttended ? 'تم تسجيل حضور المشارك بنجاح 🟢' : 'تم تحديث الحالة بنجاح')
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/events/registrations/:id/notes - Update attendee inline notes
exports.updateEventRegistrationNotes = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;
    const noteVal = typeof notes === 'string' ? notes : (notes || '');

    const cleanId = String(id || '').replace('resp-', '');
    const numId = parseInt(cleanId, 10);
    const targetId = isNaN(numId) ? cleanId : numId;

    await dbRun(
      `UPDATE event_registrations 
       SET notes = ? 
       WHERE id = ? OR id = ?`,
      [noteVal, id, targetId]
    );

    const respRow = await dbGet(`SELECT * FROM responses WHERE id = ?`, [targetId]);
    if (respRow) {
      let ansObj = {};
      try { ansObj = typeof respRow.answers_json === 'string' ? JSON.parse(respRow.answers_json) : (respRow.answers_json || {}); } catch(e) {}
      ansObj._notes = noteVal;
      await dbRun(`UPDATE responses SET answers_json = ? WHERE id = ?`, [JSON.stringify(ansObj), respRow.id]);
    }

    res.json({
      success: true,
      notes: noteVal,
      message: 'تم حفظ الملاحظة بنجاح ✍️'
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/events/registrations/checkin-code - Check-in via scanned QR code or phone
exports.checkinByCode = async (req, res, next) => {
  try {
    let { code, eventId, method } = req.body;
    if (!code) {
      return res.status(400).json({ success: false, message: 'يرجى تقديم رمز الحضور أو الباركود أو رقم الهاتف' });
    }

    code = String(code).trim();
    const cleanDigits = code.replace(/[^0-9]/g, '');

    let query = `
      SELECT r.*, COALESCE(e.title, r.event_title, 'فعالية مجتمعية') as event_title
      FROM event_registrations r
      LEFT JOIN events e ON r.event_id = e.id OR r.eventId = e.id
      WHERE UPPER(r.checkin_code) = UPPER(?) 
         OR UPPER(r.checkin_code) = UPPER(?)
         OR r.id = ?
    `;
    let params = [code, code.replace(/^.*ref=/, ''), code.replace(/[^0-9]/g, '') || -1];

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
        message: `لم يتم العثور على أي تسجيل مطابق للرمز أو الرقم (${code})`
      });
    }

    const alreadyAttended = (match.attended === 1 || match.attended === '1');
    const attendedAt = new Date().toISOString();
    const checkinMethod = method || 'qr_camera_scanner';

    await dbRun(
      `UPDATE event_registrations 
       SET attended = 1, attended_at = COALESCE(attended_at, ?), checkin_method = ? 
       WHERE id = ?`,
      [attendedAt, checkinMethod, match.id]
    );

    const attendeeObj = {
      id: match.id,
      name: match.name || match.fullName || 'مشارك',
      phone: match.phone,
      event_title: match.event_title,
      checkin_code: match.checkin_code ? match.checkin_code.replace('MJR-ATT-', 'ATT-') : ('ATT-' + match.id),
      attended: 1,
      attended_at: match.attended_at || attendedAt,
      checkin_method: checkinMethod
    };

    syncToCommunityAttendanceLog(attendeeObj);

    res.json({
      success: true,
      alreadyAttended,
      attendee: attendeeObj,
      message: alreadyAttended
        ? `المشارك (${match.name || match.fullName}) مسجل حضوره مسبقاً ⚡`
        : `تم تسجيل حضور (${match.name || match.fullName}) بنجاح! 🟢`
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/events/registrations/manual - Add participant manually to an event
exports.createManualEventRegistration = async (req, res, next) => {
  try {
    const { event_id, eventId, name, phone, email, status, attended, notes } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال اسم المشارك' });
    }
    const cleanPhone = (phone && phone.trim()) ? phone.trim() : '-';

    const cleanEvId = event_id || eventId || req.params.id;
    let targetEvent = null;
    if (cleanEvId && cleanEvId !== 'all') {
      targetEvent = await dbGet(`SELECT * FROM events WHERE id = ? OR slug = ?`, [cleanEvId, cleanEvId]);
      if (!targetEvent) {
        targetEvent = await dbGet(`SELECT * FROM forms WHERE id = ? OR slug = ?`, [cleanEvId, cleanEvId]);
      }
    }

    // Default to first active event if none found or if 'all'
    if (!targetEvent) {
      targetEvent = await dbGet(`SELECT * FROM events ORDER BY id ASC LIMIT 1`);
    }

    const finalEventId = targetEvent ? targetEvent.id : 101;
    const finalEventSlug = targetEvent ? (targetEvent.slug || String(targetEvent.id)) : 'rawya-club';
    const finalEventTitle = targetEvent ? targetEvent.title : 'فعالية مجتمعية';

    const isAttended = (attended === 1 || attended === true || attended === '1') ? 1 : 0;
    const finalStatus = status || 'approved';
    const attendedAt = isAttended ? new Date().toISOString() : null;
    const checkinMethod = isAttended ? 'manual_admin' : null;

    const answersObj = {
      'الاسم الكامل': name.trim(),
      'رقم الواتساب': cleanPhone,
      'البريد الإلكتروني': (email || '').trim() || '-',
      'ملاحظات الإدارة': (notes || '').trim() || 'تسجيل يدوي بواسطة الإدارة'
    };
    const answersJson = JSON.stringify(answersObj);

    const result = await dbRun(
      `INSERT INTO event_registrations (
        event_id, eventId, name, fullName, phone, email,
        answers_json, customAnswers, event_title,
        status, attended, attended_at, checkin_code, checkin_method,
        created_at, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        finalEventId,
        finalEventSlug,
        name.trim(),
        name.trim(),
        cleanPhone,
        (email || '').trim(),
        answersJson,
        answersJson,
        finalEventTitle,
        finalStatus,
        isAttended,
        attendedAt,
        'ATT-TEMP',
        checkinMethod
      ]
    );

    const newId = result ? (result.id || result.lastID) : Date.now();
    const checkinCode = 'ATT-' + newId;
    await dbRun(`UPDATE event_registrations SET checkin_code = ? WHERE id = ?`, [checkinCode, newId]);

    // Auto-enrich community member and cascading archives
    try {
      const { enrichOrRegisterMember } = require('./communityMembersController');
      if (typeof enrichOrRegisterMember === 'function') {
        enrichOrRegisterMember({
          name: name.trim(),
          phone: cleanPhone,
          email: (email || '').trim(),
          notes: (notes || '').trim() || `تسجيل يدوي: ${finalEventTitle}`,
          membershipType: 'مستفيد فعاليات',
          source: 'admin_manual_registration'
        }, { incrementAttendance: isAttended }).catch(() => {});
      }
    } catch (e) {}

    const newRecord = {
      id: newId,
      event_id: finalEventId,
      eventId: finalEventSlug,
      event_slug: finalEventSlug,
      event_title: finalEventTitle,
      name: name.trim(),
      fullName: name.trim(),
      phone: cleanPhone,
      email: (email || '').trim(),
      status: finalStatus,
      attended: isAttended,
      attended_at: attendedAt,
      checkin_code: checkinCode,
      checkin_method: checkinMethod,
      answers: answersObj,
      answers_json: answersJson,
      created_at: new Date().toISOString()
    };

    res.json({
      success: true,
      message: 'تم إضافة وتسجيل المشارك بنجاح 🟢',
      registration: newRecord
    });
  } catch (err) {
    next(err);
  }
};

