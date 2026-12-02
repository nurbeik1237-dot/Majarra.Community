/* ==========================================================================
   MAJARRA COMMUNITY CENTER - GLOBAL DEEP OMNISEARCH CONTROLLER v3.0
   - Multi-table full-database indexing & deep search (< 15ms response)
   - Scope: Bookings, PC Workstations, Registrations & Forms, Community Members,
            Events & Forms metadata, Team & Admin Users, Nested JSON answers
   - Tolerant matching: Arabic diacritics & letter normalization, Phone normalization
   - Categorized, ranked, and structured output for Command Palette
   ========================================================================== */

const { dbAll } = require('../config/database');

/**
 * Normalizes Arabic text by removing tashkeel and harmonizing letter shapes
 */
function normalizeArabic(text) {
  if (!text) return '';
  return String(text)
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove tashkeel/harakat
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[يى]/g, 'ي')
    .replace(/[ؤئ]/g, 'ء')
    .toLowerCase()
    .trim();
}

/**
 * Converts Eastern Arabic numerals (٠-٩) to standard digits and strips non-numeric characters
 */
function normalizePhone(phone) {
  if (!phone) return '';
  const easternDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let s = String(phone);
  easternDigits.forEach((d, i) => {
    s = s.split(d).join(String(i));
  });
  return s.replace(/\D/g, '');
}

/**
 * Generates SQL LIKE search patterns including Arabic single-character wildcards and phone variations
 */
function buildSqlPatterns(query) {
  const patterns = new Set();
  const q = String(query || '').trim();
  if (!q) return [];

  patterns.add('%' + q + '%');

  // Single-character wildcard for interchangeable Arabic letters in SQLite LIKE
  const arabicTolerant = q
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱا]/g, '_')
    .replace(/[ةه]/g, '_')
    .replace(/[يى]/g, '_');
  if (arabicTolerant !== q) {
    patterns.add('%' + arabicTolerant + '%');
  }

  const isCodeQuery = /^(mjr|pc|att|mem|admin)[-_]/i.test(q) || /^mjr[-_]?pc[-_]?/i.test(q) || /^#?[a-z0-9]+-[a-z0-9-]+$/i.test(q);

  // Normalized phone digits variations (e.g., 0538, 538, 90538) - only if not an explicit code prefix
  if (!isCodeQuery) {
    const digitsOnly = normalizePhone(q);
    if (digitsOnly.length >= 4) {
      patterns.add('%' + digitsOnly + '%');
      if (digitsOnly.startsWith('90') && digitsOnly.length > 9) {
        patterns.add('%' + digitsOnly.slice(2) + '%');
        patterns.add('%0' + digitsOnly.slice(2) + '%');
      } else if (digitsOnly.startsWith('0')) {
        patterns.add('%' + digitsOnly.slice(1) + '%');
      } else {
        patterns.add('%0' + digitsOnly.slice(1) + '%');
      }
    }
  }

  // Handle Hall booking variations (MJR-YYYY-XXXX, MJR-XXXX)
  if (/^mjr[-_]20\d{2}[-_]\d+/i.test(q) || /^mjr[-_]\d+/i.test(q)) {
    patterns.add('%' + q.replace(/^#/, '') + '%');
  } else if (/^mjr[-_]?pc[-_]?/i.test(q) || /^pc[-_]?/i.test(q)) {
    // Handle PC booking variations (PC-XXXX, bare 'pc')
    const digits = q.replace(/\D/g, '');
    if (digits) {
      patterns.add('%PC-' + digits.padStart(4, '0') + '%');
      patterns.add('%PC-' + digits + '%');
    } else {
      patterns.add('%PC-%');
    }
  } else if (/^mem[-_]/i.test(q)) {
    // Handle Member ID variations (MEM-XXXX <-> MEM-XXX)
    const digits = q.replace(/\D/g, '');
    if (digits) {
      patterns.add('%MEM-' + digits.padStart(4, '0') + '%');
      patterns.add('%MEM-' + digits.padStart(3, '0') + '%');
    }
  } else if (/^(mjr[-_]?att|att)[-_]/i.test(q)) {
    // Handle Attendee Code variations (MJR-ATT-XXXX <-> ATT-XXXX)
    const digits = q.replace(/\D/g, '');
    if (digits) {
      patterns.add('%MJR-ATT-' + digits.padStart(4, '0') + '%');
      patterns.add('%ATT-' + digits.padStart(4, '0') + '%');
      patterns.add('%ATT-' + digits + '%');
    }
  } else {
    // If user searches 1 to 4 digits alone, add sequential patterns for each domain
    const digitsOnly = q.replace(/\D/g, '');
    if (digitsOnly && digitsOnly.length <= 4 && !q.includes('@') && !q.includes(' ') && !q.includes('+')) {
      patterns.add('%MJR-' + digitsOnly.padStart(4, '0') + '%');
      patterns.add('%MJR-2026-' + digitsOnly.padStart(4, '0') + '%');
      patterns.add('%PC-' + digitsOnly.padStart(4, '0') + '%');
      patterns.add('%MEM-' + digitsOnly.padStart(4, '0') + '%');
      patterns.add('%MEM-' + digitsOnly.padStart(3, '0') + '%');
    }
  }

  return Array.from(patterns);
}

/**
 * Safe JSON parser helper
 */
function safeParseJson(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return {};
  }
}

/**
 * Helper to extract matched key-value snippet from dynamic custom JSON answers
 */
function extractMatchingAnswerSnippet(answersObj, query, normQuery) {
  if (!answersObj || typeof answersObj !== 'object') return null;
  const qLower = query.toLowerCase();
  const qNorm = normQuery;
  const qPhone = normalizePhone(query);

  for (const [key, val] of Object.entries(answersObj)) {
    if (!val) continue;
    const valStr = Array.isArray(val) ? val.join(', ') : String(val);
    const valLower = valStr.toLowerCase();
    const valNorm = normalizeArabic(valStr);
    const valPhone = normalizePhone(valStr);

    if (
      (qLower && valLower.includes(qLower)) ||
      (qNorm && valNorm.includes(qNorm)) ||
      (qPhone.length >= 4 && valPhone.includes(qPhone))
    ) {
      // Don't repeat obvious standard fields in snippet if they are already displayed
      const kLower = key.toLowerCase();
      if (kLower.includes('email') || kLower.includes('بريد') || kLower.includes('هاتف') || kLower.includes('phone')) {
        continue;
      }
      return `${key}: ${valStr.slice(0, 45)}`;
    }
  }
  return null;
}

/**
 * Omnisearch Main Handler
 */
exports.search = async (req, res) => {
  try {
    const rawQuery = String(req.query.q || req.query.query || '').trim();
    if (!rawQuery) {
      return res.json({ success: true, count: 0, query: '', results: [] });
    }

    const query = rawQuery;
    const queryLower = query.toLowerCase();
    const normArabic = normalizeArabic(query);
    const normDigits = normalizePhone(query);
    const sqlPatterns = buildSqlPatterns(query);

    if (sqlPatterns.length === 0) {
      return res.json({ success: true, count: 0, query: rawQuery, results: [] });
    }

    // Helper to generate "col LIKE ? OR col LIKE ?" clause
    const makeLikeClause = (columns) => {
      const parts = [];
      const params = [];
      columns.forEach(col => {
        sqlPatterns.forEach(pattern => {
          parts.push(`${col} LIKE ?`);
          params.push(pattern);
        });
      });
      return { clause: parts.join(' OR '), params };
    };

    const cleanQ = query.trim().replace(/^[#]/, '');
    const isExplicitHallBooking = /^mjr[-_](20\d{2}[-_]\d+|\d+)/i.test(cleanQ);
    const isExplicitPcBooking = /^(mjr[-_]?pc[-_]?\d+|pc[-_]\d+)/i.test(cleanQ);
    const isExplicitMember = /^mem[-_]\d+/i.test(cleanQ);
    const isExplicitAttendee = /^(mjr[-_]?att[-_]?\d+|att[-_]\d+)/i.test(cleanQ);

    // Run parallel queries across all database domains
    const [
      bookingsResult,
      pcBookingsResult,
      registrationsResult,
      responsesResult,
      membersResult,
      eventsResult,
      formsResult,
      adminsResult
    ] = await Promise.all([
      // 1. Hall Bookings (حجوزات القاعات)
      (async () => {
        try {
          if (isExplicitPcBooking || isExplicitAttendee) return [];
          if (isExplicitHallBooking) {
            return await dbAll(
              `SELECT id, organizerName, executorName, email, whatsappNumber, hallName, 
                      eventTitle, eventDescription, startDate, startTime, endTime, status, 
                      feeAmount, customFields, adminNotes 
               FROM bookings 
               WHERE id LIKE ? OR id = ? 
               ORDER BY id DESC LIMIT 25`,
              [`%${cleanQ}%`, cleanQ]
            );
          }
          if (isExplicitMember) {
            const memDigits = cleanQ.replace(/\D/g, '');
            const padded = 'MEM-' + memDigits.padStart(4, '0');
            const unpadded = 'MEM-' + String(parseInt(memDigits, 10) || 0);
            const member = await dbGet(`SELECT full_name, phone FROM community_members WHERE member_id = ? OR member_id = ?`, [padded, unpadded]);
            if (!member) return [];
            return await dbAll(
              `SELECT id, organizerName, executorName, email, whatsappNumber, hallName, 
                      eventTitle, eventDescription, startDate, startTime, endTime, status, 
                      feeAmount, customFields, adminNotes 
               FROM bookings 
               WHERE organizerName = ? OR executorName = ? 
               ORDER BY id DESC LIMIT 25`,
              [member.full_name, member.full_name]
            );
          }
          const cols = ['id', 'organizerName', 'executorName', 'email', 'whatsappNumber', 'eventTitle', 'hallName', 'customFields', 'adminNotes'];
          const { clause, params } = makeLikeClause(cols);
          return await dbAll(
            `SELECT id, organizerName, executorName, email, whatsappNumber, hallName, 
                    eventTitle, eventDescription, startDate, startTime, endTime, status, 
                    feeAmount, customFields, adminNotes 
             FROM bookings 
             WHERE ${clause} 
             ORDER BY id DESC 
             LIMIT 25`,
            params
          );
        } catch (e) {
          console.error('[Omnisearch] Bookings query error:', e.message);
          return [];
        }
      })(),

      // 2. PC Workstations (محطات العمل)
      (async () => {
        try {
          if (isExplicitHallBooking || isExplicitMember || isExplicitAttendee) return [];
          if (isExplicitPcBooking) {
            const digits = cleanQ.replace(/\D/g, '');
            const pcCode = 'PC-' + digits.padStart(4, '0');
            return await dbAll(
              `SELECT id, station_id, user_name, whatsapp_number, booking_date, 
                      start_time, end_time, duration_hours, purpose, custom_fields, status 
               FROM pc_bookings 
               WHERE id = ? OR id LIKE ? 
               ORDER BY id DESC LIMIT 25`,
              [pcCode, `%${cleanQ}%`]
            );
          }
          const cols = ['id', 'station_id', 'user_name', 'whatsapp_number', 'purpose', 'custom_fields', 'admin_notes'];
          const { clause, params } = makeLikeClause(cols);
          return await dbAll(
            `SELECT id, station_id, user_name, whatsapp_number, booking_date, 
                    start_time, end_time, duration_hours, purpose, custom_fields, status 
             FROM pc_bookings 
             WHERE ${clause} 
             ORDER BY id DESC 
             LIMIT 25`,
            params
          );
        } catch (e) {
          console.error('[Omnisearch] PC Bookings query error:', e.message);
          return [];
        }
      })(),

      // 3. Event & Form Registrations (المسجلون في الفعاليات والاستمارات)
      (async () => {
        try {
          if (isExplicitHallBooking || isExplicitPcBooking || isExplicitMember) return [];
          if (isExplicitAttendee) {
            return await dbAll(
              `SELECT er.id, er.eventId, er.event_id, er.fullName, er.name, er.phone, er.email, 
                      er.event_title, er.checkin_code, er.customAnswers, er.answers_json, 
                      er.status, er.attended, er.createdAt, er.created_at,
                      e.title as eventName, e.slug as eventSlug
               FROM event_registrations er
               LEFT JOIN events e ON (e.id = er.eventId OR e.id = er.event_id OR ('form-' || e.id) = er.eventId)
               WHERE er.checkin_code LIKE ?
               ORDER BY er.id DESC LIMIT 35`,
              [`%${cleanQ}%`]
            );
          }
          const cols = [
            'er.id', 'er.fullName', 'er.name', 'er.email', 'er.phone', 
            'er.checkin_code', 'er.event_title', 'er.customAnswers', 'er.answers_json'
          ];
          const { clause, params } = makeLikeClause(cols);
          return await dbAll(
            `SELECT er.id, er.eventId, er.event_id, er.fullName, er.name, er.phone, er.email, 
                    er.event_title, er.checkin_code, er.customAnswers, er.answers_json, 
                    er.status, er.attended, er.createdAt, er.created_at,
                    e.title as eventName, e.slug as eventSlug
             FROM event_registrations er
             LEFT JOIN events e ON (e.id = er.eventId OR e.id = er.event_id OR ('form-' || e.id) = er.eventId)
             WHERE ${clause}
             ORDER BY er.id DESC
             LIMIT 35`,
            params
          );
        } catch (e) {
          console.error('[Omnisearch] Registrations query error:', e.message);
          return [];
        }
      })(),

      // 4. Form Responses (إجابات الاستمارات العامة)
      (async () => {
        try {
          if (isExplicitHallBooking || isExplicitPcBooking || isExplicitMember || isExplicitAttendee) return [];
          const cols = ['r.id', 'r.answers_json'];
          const { clause, params } = makeLikeClause(cols);
          return await dbAll(
            `SELECT r.id, r.form_id, r.answers_json, r.submitted_at, 
                    f.title as formTitle, f.slug as formSlug
             FROM responses r
             LEFT JOIN forms f ON f.id = r.form_id
             WHERE ${clause}
             ORDER BY r.id DESC
             LIMIT 20`,
            params
          );
        } catch (e) {
          console.error('[Omnisearch] Form responses query error:', e.message);
          return [];
        }
      })(),

      // 5. Community Members (أعضاء المجتمع)
      (async () => {
        try {
          if (isExplicitHallBooking || isExplicitPcBooking || isExplicitAttendee) return [];
          if (isExplicitMember) {
            const memDigits = cleanQ.replace(/\D/g, '');
            const padded = 'MEM-' + memDigits.padStart(4, '0');
            const unpadded = 'MEM-' + String(parseInt(memDigits, 10) || 0);
            return await dbAll(
              `SELECT id, member_id, full_name, full_name_tr, phone, email, 
                      membership_type, join_date, status, notes
               FROM community_members
               WHERE member_id = ? OR member_id = ? OR member_id LIKE ?
               ORDER BY id DESC LIMIT 25`,
              [padded, unpadded, `%${cleanQ}%`]
            );
          }
          const cols = ['member_id', 'full_name', 'full_name_tr', 'phone', 'email'];
          const { clause, params } = makeLikeClause(cols);
          return await dbAll(
            `SELECT id, member_id, full_name, full_name_tr, phone, email, 
                    membership_type, join_date, status, notes
             FROM community_members
             WHERE ${clause}
             ORDER BY id DESC
             LIMIT 25`,
            params
          );
        } catch (e) {
          console.error('[Omnisearch] Community members query error:', e.message);
          return [];
        }
      })(),

      // 6. Dynamic Events (الفعاليات)
      (async () => {
        try {
          const cols = ['title', 'slug', 'description'];
          const { clause, params } = makeLikeClause(cols);
          return await dbAll(
            `SELECT id, slug, title, description, 'event' as source 
             FROM events 
             WHERE ${clause} 
             LIMIT 10`,
            params
          );
        } catch (e) {
          console.error('[Omnisearch] Events query error:', e.message);
          return [];
        }
      })(),

      // 7. Dynamic Forms (الاستمارات)
      (async () => {
        try {
          const cols = ['title', 'slug', 'description'];
          const { clause, params } = makeLikeClause(cols);
          return await dbAll(
            `SELECT id, slug, title, description, 'form' as source 
             FROM forms 
             WHERE ${clause} 
             LIMIT 10`,
            params
          );
        } catch (e) {
          console.error('[Omnisearch] Forms query error:', e.message);
          return [];
        }
      })(),

      // 8. Admin & Team Users (فريق العمل والمشرفين)
      (async () => {
        try {
          const cols = ['name', 'email', 'role'];
          const { clause, params } = makeLikeClause(cols);
          return await dbAll(
            `SELECT id, name, email, role, is_active, permissions 
             FROM admin_users 
             WHERE ${clause} 
             LIMIT 10`,
            params
          );
        } catch (e) {
          console.error('[Omnisearch] Admin users query error:', e.message);
          return [];
        }
      })()
    ]);

    const formattedResults = [];

    // Format Registrations
    registrationsResult.forEach(reg => {
      const answersObj = {
        ...safeParseJson(reg.customAnswers),
        ...safeParseJson(reg.answers_json)
      };

      const fullName = (reg.fullName || reg.name || answersObj['الاسم الكامل'] || answersObj['الاسم والكنية (بالعربي)'] || answersObj['الاسم'] || 'مشارك').trim();
      const email = (reg.email || answersObj['عنوان البريد الالكتروني'] || answersObj['البريد الإلكتروني'] || answersObj['البريد الالكتروني'] || '').trim();
      const phone = (reg.phone || answersObj['رقم الهاتف'] || answersObj['الهاتف'] || answersObj['رقم الواتساب'] || '').trim();
      const evTitle = (reg.event_title || reg.eventName || '').trim();
      const code = (reg.checkin_code ? String(reg.checkin_code).replace('MJR-ATT-', 'ATT-') : ('ATT-' + reg.id)).trim();

      const snippet = extractMatchingAnswerSnippet(answersObj, query, normArabic);

      const sublineParts = [];
      if (evTitle) sublineParts.push(evTitle);
      if (email) sublineParts.push(email);
      if (phone) sublineParts.push(phone);
      if (snippet) sublineParts.push(snippet);

      formattedResults.push({
        id: reg.id,
        code,
        type: 'event_registration',
        category: 'registrations',
        badge: evTitle ? `استمارة: ${evTitle}` : 'مسجل في استمارة',
        badgeClass: 'zen-badge-attendee',
        icon: 'fa-solid fa-user-check',
        title: fullName,
        subline: sublineParts.join(' • '),
        email,
        phone,
        eventTitle: evTitle,
        eventId: reg.eventId || reg.event_id || '',
        raw: {
          ...reg,
          fullName,
          email,
          phone,
          event_title: evTitle,
          checkin_code: code
        }
      });
    });

    // Format Hall Bookings
    bookingsResult.forEach(b => {
      const rawId = String(b.id || '').trim();
      const cleanNum = rawId.replace(/^(#|MJR-)+/i, '');
      const code = `MJR-${cleanNum}`;
      const orgName = (b.organizerName || '').trim();
      const execName = (b.executorName || '').trim();
      const evTitle = (b.eventTitle || '').trim();
      const mainTitle = evTitle ? `${evTitle} - ${orgName || execName}` : (orgName || execName || 'حجز قاعة');

      const customObj = safeParseJson(b.customFields);
      const snippet = extractMatchingAnswerSnippet(customObj, query, normArabic);

      const sublineParts = [];
      if (orgName && orgName !== evTitle) sublineParts.push(orgName);
      if (execName && execName !== orgName) sublineParts.push(`الجهة: ${execName}`);
      if (b.email) sublineParts.push(b.email);
      if (b.whatsappNumber) sublineParts.push(b.whatsappNumber);
      if (b.hallName) sublineParts.push(`قاعة: ${b.hallName}`);
      if (b.startDate) sublineParts.push(`بتاريخ: ${b.startDate}`);
      if (snippet) sublineParts.push(snippet);

      formattedResults.push({
        id: b.id,
        code,
        type: 'hall_booking',
        category: 'bookings',
        badge: 'حجز قاعة',
        badgeClass: 'zen-badge-booking',
        icon: 'fa-regular fa-calendar-check',
        title: mainTitle,
        subline: sublineParts.join(' • '),
        email: b.email || '',
        phone: b.whatsappNumber || '',
        hallName: b.hallName || '',
        date: b.startDate || '',
        status: b.status || '',
        raw: b
      });
    });

    // Format PC Bookings
    pcBookingsResult.forEach(pc => {
      const rawId = String(pc.id || '').trim();
      const cleanNum = rawId.replace(/^(#|MJR[-_]?|PC[-_]?)+/gi, '').trim();
      const code = cleanNum ? `PC-${cleanNum.padStart(4, '0')}` : rawId.replace(/^MJR-/i, '');
      const customObj = safeParseJson(pc.custom_fields);
      const pcEmail = (customObj.email || '').trim();

      const sublineParts = [];
      if (pc.station_id) sublineParts.push(`محطة: ${pc.station_id}`);
      if (pcEmail) sublineParts.push(pcEmail);
      if (pc.whatsapp_number) sublineParts.push(pc.whatsapp_number);
      if (pc.purpose) sublineParts.push(`الهدف: ${pc.purpose}`);
      if (pc.booking_date) sublineParts.push(`${pc.booking_date} (${pc.start_time || ''}-${pc.end_time || ''})`);

      formattedResults.push({
        id: pc.id,
        code,
        type: 'pc_booking',
        category: 'pc',
        badge: `حجز PC (${pc.station_id || 'محطة عمل'})`,
        badgeClass: 'zen-badge-pc',
        icon: 'fa-solid fa-desktop',
        title: pc.user_name || 'حجز PC',
        subline: sublineParts.join(' • '),
        email: pcEmail,
        phone: pc.whatsapp_number || '',
        stationId: pc.station_id || '',
        date: pc.booking_date || '',
        status: pc.status || '',
        raw: pc
      });
    });

    // Format Form Responses (only if not already duplicated by registrations)
    const existingRegIds = new Set(registrationsResult.map(r => String(r.id)));
    responsesResult.forEach(resp => {
      if (existingRegIds.has(String(resp.id))) return;

      const answersObj = safeParseJson(resp.answers_json);
      const name = (answersObj['الاسم الكامل'] || answersObj['الاسم والكنية (بالعربي)'] || answersObj['الاسم'] || '').trim();
      const email = (answersObj['عنوان البريد الالكتروني'] || answersObj['البريد الإلكتروني'] || answersObj['البريد الالكتروني'] || '').trim();
      const phone = (answersObj['رقم الهاتف'] || answersObj['الهاتف'] || answersObj['رقم الواتساب'] || '').trim();
      const formTitle = (resp.formTitle || 'استمارة عامة').trim();

      const snippet = extractMatchingAnswerSnippet(answersObj, query, normArabic);

      const sublineParts = [];
      if (formTitle) sublineParts.push(formTitle);
      if (email) sublineParts.push(email);
      if (phone) sublineParts.push(phone);
      if (resp.submitted_at) sublineParts.push(`تاريخ الإرسال: ${resp.submitted_at.slice(0, 10)}`);
      if (snippet) sublineParts.push(snippet);

      formattedResults.push({
        id: resp.id,
        code: `RSP-${resp.id}`,
        type: 'form_response',
        category: 'responses',
        badge: `استمارة: ${formTitle}`,
        badgeClass: 'zen-badge-attendee',
        icon: 'fa-solid fa-file-lines',
        title: name || `إجابة استمارة #${resp.id}`,
        subline: sublineParts.join(' • '),
        email,
        phone,
        formTitle,
        formId: resp.form_id || '',
        raw: resp
      });
    });

    // Format Community Members
    membersResult.forEach(m => {
      const code = (m.member_id || ('MEM-' + String(m.id).padStart(3, '0'))).trim();
      const sublineParts = [];
      if (m.full_name_tr) sublineParts.push(`Tr: ${m.full_name_tr}`);
      if (m.email) sublineParts.push(m.email);
      if (m.phone) sublineParts.push(m.phone);
      if (m.notes) sublineParts.push(`ملاحظات: ${m.notes.slice(0, 35)}`);

      formattedResults.push({
        id: m.id,
        code,
        type: 'community_member',
        category: 'members',
        badge: 'عضو مجتمع' + (m.membership_type ? ` (${m.membership_type})` : ''),
        badgeClass: 'zen-badge-member',
        icon: 'fa-solid fa-id-card',
        title: m.full_name || m.name || 'عضو مجتمع',
        subline: sublineParts.join(' • '),
        email: m.email || '',
        phone: m.phone || '',
        membershipType: m.membership_type || '',
        raw: m
      });
    });

    // Format Dynamic Events
    eventsResult.forEach(ev => {
      formattedResults.push({
        id: ev.id,
        code: ev.slug ? `/${ev.slug}` : `EVT-${ev.id}`,
        type: 'event_form',
        category: 'events',
        badge: 'فعالية مجتمعية',
        badgeClass: 'zen-badge-event',
        icon: 'fa-solid fa-shapes',
        title: ev.title || 'فعالية',
        subline: [ev.slug ? `الرابط: /${ev.slug}` : null, ev.description ? ev.description.slice(0, 60) : null].filter(Boolean).join(' • '),
        slug: ev.slug || '',
        raw: ev
      });
    });

    // Format Dynamic Forms
    formsResult.forEach(f => {
      formattedResults.push({
        id: f.id,
        code: f.slug ? `/${f.slug}` : `FRM-${f.id}`,
        type: 'event_form',
        category: 'events',
        badge: 'استمارة عامة',
        badgeClass: 'zen-badge-event',
        icon: 'fa-solid fa-file-pen',
        title: f.title || 'استمارة',
        subline: [f.slug ? `الرابط: /${f.slug}` : null, f.description ? f.description.slice(0, 60) : null].filter(Boolean).join(' • '),
        slug: f.slug || '',
        raw: f
      });
    });

    // Format Admin & Team Users
    adminsResult.forEach(u => {
      formattedResults.push({
        id: u.id,
        code: `ADMIN-${u.id}`,
        type: 'admin_user',
        category: 'team',
        badge: `فريق العمل (${u.role || 'مشرف'})`,
        badgeClass: 'zen-badge-admin',
        icon: 'fa-solid fa-user-shield',
        title: u.name || u.email || 'عضو فريق',
        subline: [u.email || null, `الدور: ${u.role || 'مشرف'}`].filter(Boolean).join(' • '),
        email: u.email || '',
        role: u.role || '',
        raw: u
      });
    });

    // Relevance scoring
    const isMemberPrefix = /^mem/i.test(query);
    const isPcPrefix = /^(mjr[-_]?pc|pc)/i.test(query);
    const isAttendeePrefix = /^(mjr[-_]?att|att)/i.test(query);
    const isBookingPrefix = !isAttendeePrefix && !isPcPrefix && /^(mjr|#mjr)/i.test(query);

    formattedResults.forEach(item => {
      let score = 0;
      const titleLower = (item.title || '').toLowerCase();
      const titleNorm = normalizeArabic(item.title || '');
      const codeUpper = (item.code || '').toUpperCase();
      const emailLower = (item.email || '').toLowerCase();
      const phoneDigits = normalizePhone(item.phone || '');

      // Exact email match
      if (emailLower === queryLower) score += 120;
      else if (emailLower && (emailLower.includes(queryLower) || queryLower.includes(emailLower))) score += 80;

      // Exact code match (supports PC-1627 matching MJR-PC-1627 and vice versa)
      const queryDigits = query.replace(/\D/g, '');
      const itemDigits = (item.code || '').replace(/\D/g, '');
      if (codeUpper === query.toUpperCase()) score += 120;
      else if (queryDigits && queryDigits.length >= 4 && queryDigits === itemDigits) score += 115;
      else if (codeUpper.includes(query.toUpperCase())) score += 70;

      // Phone match
      if (normDigits.length >= 4 && phoneDigits.includes(normDigits)) score += 95;

      // Name / title match
      if (titleLower === queryLower || titleNorm === normArabic) score += 100;
      else if (titleLower.startsWith(queryLower) || titleNorm.startsWith(normArabic)) score += 75;
      else if (titleLower.includes(queryLower) || titleNorm.includes(normArabic)) score += 55;

      // Prefix-based domain boost
      if (isMemberPrefix && item.type === 'community_member') score += 100;
      if (isPcPrefix && item.type === 'pc_booking') score += 100;
      if (isAttendeePrefix && item.type === 'event_registration') score += 100;
      if (isBookingPrefix && item.type === 'hall_booking') score += 100;

      item._score = score;
    });

    // Sort by relevance score descending
    formattedResults.sort((a, b) => b._score - a._score);

    // If query is an explicit booking code (e.g. PC-XXXX, MJR-XXXX, or 4 digits),
    // strictly exclude community members so ONLY the booking appears!
    const isExplicitBookingCode = /^(#)?(pc[-_]?\d+|mjr[-_]?pc[-_]?\d+|mjr[-_]?\d+|\d{4}$)/i.test(query.trim());
    let finalItems = formattedResults;
    if (isExplicitBookingCode) {
      finalItems = formattedResults.filter(item => item.type !== 'community_member' || /^mem/i.test(query));
    }

    // Limit to top 35 results
    const finalResults = finalItems.slice(0, 35);

    return res.json({
      success: true,
      count: finalResults.length,
      query: rawQuery,
      results: finalResults
    });
  } catch (error) {
    console.error('❌ [Omnisearch Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'حدث خطأ أثناء إجراء البحث العام',
      error: error.message
    });
  }
};
