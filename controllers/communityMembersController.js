/* ==========================================================================
   MAJARRA COMMUNITY CENTER - COMMUNITY MEMBERS & ATTENDANCE CRM CONTROLLER
   - Real-time synchronization with website event registrations and attendance
   - Full 8-column schema matching official Google Sheets database
   - Automatic Member ID generation (MJ-1001, MJ-1002...)
   ========================================================================== */

const { dbAll, dbGet, dbRun } = require('../config/database');

// Clean and normalize phone number for universal identity matching
function normalizePhone(raw) {
  if (!raw) return '';
  const digits = String(raw).replace(/[^0-9]/g, '');
  if (!digits) return '';
  // Normalize Turkish numbers (+90...)
  if (digits.startsWith('90') && digits.length >= 12) return '+' + digits;
  if (digits.startsWith('05') && digits.length === 11) return '+9' + digits;
  if (digits.startsWith('5') && digits.length === 10) return '+90' + digits;
  return digits.length > 7 ? ('+' + digits) : digits;
}

// Generate next Member ID (e.g. MEM-0070)
async function getNextMemberId() {
  try {
    const rows = await dbAll(`
      SELECT member_id 
      FROM community_members 
      WHERE member_id LIKE 'MEM-%'
    `);
    let maxNum = 69;
    rows.forEach(r => {
      const match = r.member_id.match(/MEM-(\d+)/);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    return `MEM-${String(maxNum + 1).padStart(4, '0')}`;
  } catch (e) {}
  return 'MEM-0070';
}

// Helper: Validate clean email address (filters placeholders and dummy emails)
function isValidEmail(email) {
  if (!email) return false;
  const s = String(email).trim().toLowerCase();
  if (s.length < 5 || !s.includes('@') || !s.includes('.')) return false;
  if (s.endsWith('@example.com') || s.endsWith('@test.com') || s === 'info@majarra.org' || s === '-' || s === 'null' || s === 'undefined') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

// Helper: Extract clean phone digits
function getPhoneDigits(phone) {
  if (!phone) return '';
  return String(phone).replace(/[^0-9]/g, '');
}

// Universal robust helper to lookup a member by any format (id, member_id, padded or unpadded, numeric or code)
async function findCommunityMemberByIdOrCode(id) {
  if (!id && id !== 0) return null;
  const rawId = String(id).trim();
  const rawDigits = rawId.replace(/[^0-9]/g, '');
  const numericId = rawDigits ? parseInt(rawDigits, 10) : 0;

  const padded3 = numericId > 0 ? `MEM-${String(numericId).padStart(3, '0')}` : '';
  const padded4 = numericId > 0 ? `MEM-${String(numericId).padStart(4, '0')}` : '';
  const unpadded = numericId > 0 ? `MEM-${numericId}` : '';

  return await dbGet(`
    SELECT * FROM community_members 
    WHERE id = ? 
       OR member_id = ? 
       OR (LENGTH(?) > 0 AND member_id = ?)
       OR (LENGTH(?) > 0 AND member_id = ?)
       OR (LENGTH(?) > 0 AND member_id = ?)
       OR (? > 0 AND id = ?)
    LIMIT 1
  `, [
    rawId,
    rawId,
    padded3, padded3,
    padded4, padded4,
    unpadded, unpadded,
    numericId, numericId
  ]);
}
exports.findCommunityMemberByIdOrCode = findCommunityMemberByIdOrCode;

/**
 * Universal Auto-Enrichment and Registration Engine for Majarra Center
 * Intelligently links any person's activity across:
 * - Community Members CRM (community_members)
 * - Event Registrations Digital Archive (event_registrations)
 * - Hall Bookings Archive (bookings)
 * - PC Workstations Archive (pc_bookings)
 * - Form Responses (responses)
 * 
 * Rules:
 * 1. Matches by Phone (normalized or last 8 digits), Email, or Exact Name.
 * 2. If member exists:
 *    - Backfills missing/empty/dummy email with newly provided valid email.
 *    - Backfills missing/dummy phone with newly provided valid phone.
 *    - Backfills missing Turkish/English name (full_name_tr).
 *    - Replaces placeholder names ('عضو مجتمع', 'مشارك جديد', etc.) with real full name.
 *    - Upgrades membership type if appropriate.
 *    - Never wipes or overwrites existing good data.
 *    - Cascades the new information back to all past records in bookings, event_registrations, and pc_bookings.
 * 3. If member is new:
 *    - Automatically creates a new member with the next sequential MEM-xxxx ID.
 *    - Populates all provided fields.
 */
async function enrichOrRegisterMember(data = {}, options = {}) {
  try {
    const {
      name,
      nameTr,
      phone,
      email,
      membershipType,
      notes,
      source = 'general'
    } = data;

    const rawPhone = phone || '';
    const cleanPhone = normalizePhone(rawPhone);
    const digits = getPhoneDigits(cleanPhone || rawPhone);
    const suffix8 = digits.length >= 8 ? digits.slice(-8) : digits;

    const rawEmail = email ? String(email).trim().toLowerCase() : '';
    const validEmail = isValidEmail(rawEmail) ? rawEmail : '';

    const cleanName = (name || '').trim();
    const cleanNameTr = (nameTr || '').trim();

    if (!cleanName && !cleanPhone && !validEmail) return null;

    await ensureOfficialPdfMembersSynced();

    // 1. Search for existing member in community_members
    let existing = null;

    // Search by Phone
    if (digits.length >= 7) {
      if (cleanPhone) {
        existing = await dbGet(`SELECT * FROM community_members WHERE phone = ?`, [cleanPhone]);
      }
      if (!existing && suffix8.length >= 8) {
        existing = await dbGet(`SELECT * FROM community_members WHERE LENGTH(phone) >= 8 AND phone LIKE '%' || ?`, [suffix8]);
      }
    }

    // Search by Email
    if (!existing && validEmail) {
      existing = await dbGet(`SELECT * FROM community_members WHERE LOWER(TRIM(email)) = ?`, [validEmail]);
    }

    // Search by Exact Full Name (if name has 2+ words and is not generic placeholder)
    if (!existing && cleanName && cleanName.length >= 4 && !['عضو مجتمع', 'مشارك جديد', 'مستجيب استمارة', 'زائر', 'مشارك', '-'].includes(cleanName)) {
      const parts = cleanName.split(/\s+/);
      if (parts.length >= 2) {
        existing = await dbGet(`SELECT * FROM community_members WHERE LOWER(TRIM(full_name)) = LOWER(TRIM(?))`, [cleanName]);
      }
    }

    let finalMember = null;

    if (existing) {
      // 2. We found an existing member! Let's check which fields are missing and backfill them.
      const updateClauses = [];
      const updateParams = [];

      // A) Check missing email
      const exEmail = existing.email ? String(existing.email).trim().toLowerCase() : '';
      const isExEmailMissing = !exEmail || exEmail === '-' || exEmail === 'null' || exEmail === 'undefined' || exEmail.includes('example.com') || exEmail === 'info@majarra.org';
      if (isExEmailMissing && validEmail) {
        updateClauses.push('email = ?');
        updateParams.push(validEmail);
        existing.email = validEmail;
      }

      // B) Check missing or dummy phone
      const exDigits = getPhoneDigits(existing.phone);
      const isExPhoneMissing = !existing.phone || existing.phone === '-' || existing.phone === 'null' || exDigits.length < 7 || existing.phone === '05000000000' || /^050{7,}$/.test(existing.phone);
      if (isExPhoneMissing && cleanPhone && digits.length >= 7) {
        updateClauses.push('phone = ?');
        updateParams.push(cleanPhone);
        existing.phone = cleanPhone;
      }

      // C) Check missing Turkish / Latin Name
      const exNameTr = existing.full_name_tr ? String(existing.full_name_tr).trim() : '';
      const isExNameTrMissing = !exNameTr || exNameTr === '-' || exNameTr === 'null';
      if (isExNameTrMissing && cleanNameTr) {
        updateClauses.push('full_name_tr = ?');
        updateParams.push(cleanNameTr);
        existing.full_name_tr = cleanNameTr;
      }

      // D) Check generic / placeholder Full Name
      const exName = existing.full_name ? String(existing.full_name).trim() : '';
      const isExNameGeneric = !exName || ['عضو مجتمع', 'مشارك جديد', 'مستجيب استمارة', 'زائر', 'مشارك', '-'].includes(exName);
      if (isExNameGeneric && cleanName && !['عضو مجتمع', 'مشارك جديد', 'مستجيب استمارة', 'زائر', 'مشارك', '-'].includes(cleanName)) {
        updateClauses.push('full_name = ?');
        updateParams.push(cleanName);
        existing.full_name = cleanName;
      }

      // E) Check status
      if (!existing.status || existing.status === 'inactive' || existing.status === 'pending') {
        updateClauses.push("status = 'active'");
        existing.status = 'active';
      }

      // F) Membership type upgrade
      if (membershipType && membershipType !== existing.membership_type) {
        if (!existing.membership_type || existing.membership_type === 'عضو عادي' || existing.membership_type === 'عضو مجتمع' || membershipType === 'عضو مجتمع مجرّة' || membershipType === 'عضو أساسي') {
          updateClauses.push('membership_type = ?');
          updateParams.push(membershipType);
          existing.membership_type = membershipType;
        }
      }

      // G) Notes / Activity
      if (notes && notes.trim()) {
        const cleanNote = notes.trim();
        const currentNotes = existing.notes ? String(existing.notes).trim() : '';
        if (!currentNotes.includes(cleanNote)) {
          const mergedNotes = currentNotes ? `${currentNotes} | ${cleanNote}` : cleanNote;
          updateClauses.push('notes = ?');
          updateParams.push(mergedNotes);
          existing.notes = mergedNotes;
        }
      }

      // H) Attendance Increment
      if (options.incrementAttendance) {
        updateClauses.push('attendance_count = COALESCE(attendance_count, 0) + 1');
        existing.attendance_count = (existing.attendance_count || 0) + 1;
      }

      if (updateClauses.length > 0) {
        updateClauses.push('updated_at = CURRENT_TIMESTAMP');
        updateParams.push(existing.id);
        await dbRun(`UPDATE community_members SET ${updateClauses.join(', ')} WHERE id = ?`, updateParams);
      }

      finalMember = existing;
    } else if (options.createIfNotFound) {
      // 3. Member does NOT exist AND createIfNotFound is explicitly specified (manual addition or admin promotion)
      const nextId = await getNextMemberId();
      const joinDate = new Date().toISOString().split('T')[0];
      const initialAttendance = options.incrementAttendance ? 1 : 0;
      const finalFullName = cleanName || 'عضو مجتمع';
      const finalPhoneVal = cleanPhone || (digits.length >= 7 ? rawPhone : '');
      const finalEmailVal = validEmail || '';

      await dbRun(`
        INSERT INTO community_members (
          member_id, full_name, full_name_tr, phone, email, 
          membership_type, join_date, status, attendance_count, notes, 
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `, [
        nextId,
        finalFullName,
        cleanNameTr,
        finalPhoneVal,
        finalEmailVal,
        membershipType || 'عضو مجتمع',
        joinDate,
        initialAttendance,
        notes || `تمت الإضافة عبر ${source}`
      ]);

      finalMember = await dbGet(`SELECT * FROM community_members WHERE member_id = ?`, [nextId]);
    } else {
      // Non-member attendee / registrant:
      // DO NOT add to community_members table!
      // They are preserved in event_registrations / responses / bookings / pc_bookings
      // and surfaced under "سجل غير الأعضاء" in the Digital Archive.
      finalMember = null;
    }

    // 4. Cross-System Cascading Backfill Across All Archives & Touchpoints:
    // "المعلومات الناقصة تلقائياً بأي شيء، بالأرشيف، بأعضاء المجتمع، بكل شيء"
    try {
      const targetEmail = validEmail || (finalMember && isValidEmail(finalMember.email) ? finalMember.email : '');
      const targetPhone = cleanPhone || (finalMember && finalMember.phone ? finalMember.phone : '');
      const targetDigits = getPhoneDigits(targetPhone);
      const targetSuffix = targetDigits.length >= 8 ? targetDigits.slice(-8) : targetDigits;
      const targetName = cleanName || (finalMember && finalMember.full_name ? finalMember.full_name : '');

      // Cascade Email to other tables if we have a valid email and phone
      if (targetEmail && targetDigits.length >= 7) {
        // Cascade to bookings where phone matches but email was missing / dummy
        await dbRun(`
          UPDATE bookings 
          SET email = ? 
          WHERE (whatsappNumber = ? OR whatsappNumber = ? OR (LENGTH(?) >= 8 AND whatsappNumber LIKE '%' || ?))
            AND (email IS NULL OR email = '' OR email = '-' OR email = 'info@majarra.org' OR email LIKE '%@example.com')
        `, [targetEmail, targetPhone, rawPhone, targetSuffix, targetSuffix]);

        // Cascade to event_registrations (The Digital Archive)
        await dbRun(`
          UPDATE event_registrations 
          SET email = ? 
          WHERE (phone = ? OR phone = ? OR (LENGTH(?) >= 8 AND phone LIKE '%' || ?))
            AND (email IS NULL OR email = '' OR email = '-' OR email = 'null' OR email LIKE '%@example.com')
        `, [targetEmail, targetPhone, rawPhone, targetSuffix, targetSuffix]);

        // Cascade to pc_bookings (PC workstations)
        await dbRun(`
          UPDATE pc_bookings 
          SET email = ? 
          WHERE (whatsapp_number = ? OR whatsapp_number = ? OR (LENGTH(?) >= 8 AND whatsapp_number LIKE '%' || ?))
            AND (email IS NULL OR email = '' OR email = '-' OR email LIKE '%@example.com')
        `, [targetEmail, targetPhone, rawPhone, targetSuffix, targetSuffix]);
      }

      // Cascade Phone to other tables if we have a valid phone and email
      if (targetPhone && targetEmail) {
        await dbRun(`
          UPDATE bookings 
          SET whatsappNumber = ? 
          WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))
            AND (whatsappNumber IS NULL OR whatsappNumber = '' OR whatsappNumber = '-' OR whatsappNumber = '05000000000' OR whatsappNumber LIKE '0500000000%')
        `, [targetPhone, targetEmail]);

        await dbRun(`
          UPDATE event_registrations 
          SET phone = ? 
          WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))
            AND (phone IS NULL OR phone = '' OR phone = '-' OR phone = '05000000000' OR phone LIKE '0500000000%')
        `, [targetPhone, targetEmail]);

        await dbRun(`
          UPDATE pc_bookings 
          SET whatsapp_number = ? 
          WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))
            AND (whatsapp_number IS NULL OR whatsapp_number = '' OR whatsapp_number = '-' OR whatsapp_number = '05000000000' OR whatsapp_number LIKE '0500000000%')
        `, [targetPhone, targetEmail]);
      }

      // Cascade Full Name if previous records had placeholder name
      if (targetName && !['عضو مجتمع', 'مشارك جديد', 'مستجيب استمارة', 'زائر', '-'].includes(targetName) && targetDigits.length >= 7) {
        await dbRun(`
          UPDATE event_registrations 
          SET fullName = ?, name = ? 
          WHERE (phone = ? OR (LENGTH(?) >= 8 AND phone LIKE '%' || ?))
            AND (name IS NULL OR name = '' OR name = 'مشارك جديد' OR name = 'مستجيب استمارة' OR name = 'زائر')
        `, [targetName, targetName, targetPhone, targetSuffix, targetSuffix]);
      }
    } catch (cascadeErr) {
      console.warn('Cross-system cascade enrichment warning:', cascadeErr.message);
    }

    return finalMember;
  } catch (err) {
    console.error('enrichOrRegisterMember error:', err);
    return null;
  }
}
exports.enrichOrRegisterMember = enrichOrRegisterMember;
exports.addPersonToCommunityMembers = enrichOrRegisterMember;
exports.isValidEmail = isValidEmail;

// Helper to extract key identity details from dynamic form answers JSON
function extractDetailsFromAnswers(answersJson) {
  let answersObj = {};
  try {
    answersObj = typeof answersJson === 'string' ? JSON.parse(answersJson) : (answersJson || {});
  } catch (e) {
    answersObj = {};
  }

  let extractedEmail = '';
  let extractedPhone = '';
  let extractedTrName = '';
  let extractedArName = '';
  let extractedMemType = '';

  for (const [k, v] of Object.entries(answersObj)) {
    if (k.startsWith('_')) continue;
    const key = k.trim().toLowerCase();
    const val = String(v || '').trim();
    if (!val || val === '-' || val === 'null' || val === 'undefined') continue;

    // Check Email
    if (!extractedEmail) {
      if (key.includes('بريد') || key.includes('email') || key.includes('mail') || (val.includes('@') && val.includes('.'))) {
        if (val.includes('@') && !val.includes('example.com')) {
          extractedEmail = val.toLowerCase();
        }
      }
    }

    // Check Phone
    if (!extractedPhone) {
      if (key.includes('هاتف') || key.includes('واتس') || key.includes('phone') || key.includes('tel') || key.includes('mobile')) {
        const digits = val.replace(/[^0-9]/g, '');
        if (digits.length >= 7) {
          extractedPhone = val;
        }
      }
    }

    // Check Turkish / English / Latin Name
    if (!extractedTrName) {
      if (key.includes('تركي') || key.includes('turkish') || key.includes('english') || key.includes('انجليزي') || key.includes('لاتيني') || key.includes('name (english)')) {
        extractedTrName = val;
      }
    }

    // Check Arabic Name
    if (!extractedArName) {
      if (key.includes('اسم') && !key.includes('تركي') && !key.includes('turkish') && !key.includes('english') && !key.includes('اسم الدورة') && !key.includes('اسم الفعالية')) {
        extractedArName = val;
      }
    }

    // Check Membership Type
    if (!extractedMemType) {
      if (key.includes('بصفتي') || key.includes('عضوية') || key.includes('نوع')) {
        if (val.includes('أساسي') || val.includes('اساسي')) extractedMemType = 'عضو أساسي';
        else if (val.includes('تطوع') || val.includes('متطوع') || val.includes('فريق')) extractedMemType = 'متطوع';
        else if (val.includes('مرشد') || val.includes('ارشاد') || val.includes('إرشاد')) extractedMemType = 'مرشد';
        else extractedMemType = val;
      }
    }
  }

  return {
    email: extractedEmail,
    phone: extractedPhone,
    nameTr: extractedTrName,
    nameAr: extractedArName,
    membershipType: extractedMemType
  };
}
exports.extractDetailsFromAnswers = extractDetailsFromAnswers;

// Official 69 Community Members Registry from Official PDF (MEM-001 to MEM-069)
const OFFICIAL_PDF_MEMBERS = [
  { member_id: 'MEM-001', full_name: 'غنى حتاحت', phone: '05342313794', join_date: '2026-07-31', attendance_count: 0 },
  { member_id: 'MEM-002', full_name: 'محمد مصطفى نجار', phone: '05369287447', join_date: '2026-07-31', attendance_count: 0 },
  { member_id: 'MEM-003', full_name: 'محمد ديه', phone: '05343531198', join_date: '2026-07-31', attendance_count: 0 },
  { member_id: 'MEM-004', full_name: 'امير الطالب', phone: '00905335942376', join_date: '2026-07-31', attendance_count: 0 },
  { member_id: 'MEM-005', full_name: 'شذى العامر', phone: '05378482532', join_date: '2026-08-01', attendance_count: 0 },
  { member_id: 'MEM-006', full_name: 'رند قطرون', phone: '05368190621', join_date: '2026-08-01', attendance_count: 0 },
  { member_id: 'MEM-007', full_name: 'ميسون غجر', phone: '05387452974', join_date: '2026-08-02', attendance_count: 0 },
  { member_id: 'MEM-008', full_name: 'غالية أورفلي', phone: '05316585330', join_date: '2026-08-02', attendance_count: 0 },
  { member_id: 'MEM-009', full_name: 'بتول الحسن', phone: '05388228416', join_date: '2026-08-02', attendance_count: 0 },
  { member_id: 'MEM-010', full_name: 'محمدنور مصطفى', phone: '+905379917626', join_date: '2026-08-03', attendance_count: 0 },
  { member_id: 'MEM-011', full_name: 'سارة معترماوي', phone: '5308332436', join_date: '2026-08-06', attendance_count: 0 },
  { member_id: 'MEM-012', full_name: 'عبدالوهاب جسري', phone: '05340208140', join_date: '2026-08-06', attendance_count: 0 },
  { member_id: 'MEM-013', full_name: 'سوسن عبد الحق', phone: '05069300680', join_date: '2026-08-06', attendance_count: 0 },
  { member_id: 'MEM-014', full_name: 'ليلى حبوب', phone: '+905313470041', join_date: '2026-08-07', attendance_count: 0 },
  { member_id: 'MEM-015', full_name: 'أحمد قزموز', phone: '05355934631', join_date: '2026-08-07', attendance_count: 0 },
  { member_id: 'MEM-016', full_name: 'رغد الحساني', phone: '05388876241', join_date: '2026-08-07', attendance_count: 0 },
  { member_id: 'MEM-017', full_name: 'غالية أورفلي', phone: '05316585330', join_date: '2026-08-07', attendance_count: 0 },
  { member_id: 'MEM-018', full_name: 'نور حاج صطيفي', phone: '05396172648', join_date: '2026-08-08', attendance_count: 0 },
  { member_id: 'MEM-019', full_name: 'هديل الحمدو', phone: '05340386944', join_date: '2026-08-08', attendance_count: 0 },
  { member_id: 'MEM-020', full_name: 'كريم طه', phone: '05394132933', join_date: '2026-08-08', attendance_count: 0 },
  { member_id: 'MEM-021', full_name: 'قصي المحمد', phone: '05550555251', join_date: '2026-08-10', attendance_count: 0 },
  { member_id: 'MEM-022', full_name: 'ليان حليس', phone: '+905310884384', join_date: '2026-08-10', attendance_count: 1 },
  { member_id: 'MEM-023', full_name: 'شهد العبدالله', phone: '05318730075', join_date: '2026-08-10', attendance_count: 3 },
  { member_id: 'MEM-024', full_name: 'نادر الجراح', phone: '05364457570', join_date: '2026-08-10', attendance_count: 0 },
  { member_id: 'MEM-025', full_name: 'مينا صالح', phone: '05396277713', join_date: '2026-08-10', attendance_count: 1 },
  { member_id: 'MEM-026', full_name: 'عمر ضباع', phone: '05010709073', join_date: '2026-08-10', attendance_count: 4 },
  { member_id: 'MEM-027', full_name: 'ابراهيم الحامد', phone: '05378190498', join_date: '2026-08-10', attendance_count: 1 },
  { member_id: 'MEM-028', full_name: 'علي ضباع', phone: '05010709074', join_date: '2026-08-10', attendance_count: 2 },
  { member_id: 'MEM-029', full_name: 'عائشة خليل', phone: '05343777559', join_date: '2026-08-10', attendance_count: 10 },
  { member_id: 'MEM-030', full_name: 'أمامة الحمادة', phone: '05359483933', join_date: '2026-08-10', attendance_count: 2 },
  { member_id: 'MEM-031', full_name: 'جودي عجاج', phone: '05343257231', join_date: '2026-08-10', attendance_count: 0 },
  { member_id: 'MEM-032', full_name: 'محمد غشيم', phone: '05000000032', join_date: '2026-08-10', attendance_count: 2 },
  { member_id: 'MEM-033', full_name: 'عبد القادر قمند', phone: '05312675595', join_date: '2026-08-10', attendance_count: 0 },
  { member_id: 'MEM-034', full_name: 'نور عتقي', phone: '05550000034', join_date: '2026-08-10', attendance_count: 1 },
  { member_id: 'MEM-035', full_name: 'طارق الجادر', phone: '5387975527', join_date: '2026-08-10', attendance_count: 3 },
  { member_id: 'MEM-036', full_name: 'مسرة موصللي', phone: '05510300963', join_date: '2026-08-10', attendance_count: 0 },
  { member_id: 'MEM-037', full_name: 'معن الجراح', phone: '05383739055', join_date: '2026-08-11', attendance_count: 0 },
  { member_id: 'MEM-038', full_name: 'جودي بوبكي', phone: '05525401711', join_date: '2026-08-11', attendance_count: 9 },
  { member_id: 'MEM-039', full_name: 'يقين الشوا', phone: '05528597002', join_date: '2026-08-11', attendance_count: 9 },
  { member_id: 'MEM-040', full_name: 'لانا برو', phone: '0551 628 5008', join_date: '2026-08-11', attendance_count: 4 },
  { member_id: 'MEM-041', full_name: 'ماريا الاسمر', phone: '05315846409', join_date: '2026-08-11', attendance_count: 2 },
  { member_id: 'MEM-042', full_name: 'أمير صليبي', phone: '05358449399', join_date: '2026-08-12', attendance_count: 0 },
  { member_id: 'MEM-043', full_name: 'مريم الدالي', phone: '05426710154', join_date: '2026-08-18', attendance_count: 0 },
  { member_id: 'MEM-044', full_name: 'نغم اغا', phone: '+905366377124', join_date: '2026-08-18', attendance_count: 0 },
  { member_id: 'MEM-045', full_name: 'شهد سيد', phone: '5510531555', join_date: '2026-08-18', attendance_count: 0 },
  { member_id: 'MEM-046', full_name: 'صبا سواس', phone: '5348711031', join_date: '2026-08-18', attendance_count: 0 },
  { member_id: 'MEM-047', full_name: 'حمزة كتاب', phone: '05422649993', join_date: '2026-08-18', attendance_count: 0 },
  { member_id: 'MEM-048', full_name: 'عبدالرحمن عرب', phone: '05314039700', join_date: '2026-08-19', attendance_count: 0 },
  { member_id: 'MEM-049', full_name: 'أماني شيخ العشرة', phone: '05382071234', join_date: '2026-08-20', attendance_count: 0 },
  { member_id: 'MEM-050', full_name: 'الاء العلي', phone: '05346588270', join_date: '2026-08-22', attendance_count: 0 },
  { member_id: 'MEM-051', full_name: 'لين العلي', phone: '05376768130', join_date: '2026-08-22', attendance_count: 0 },
  { member_id: 'MEM-052', full_name: 'سنا شماع', phone: '05363678332', join_date: '2026-08-22', attendance_count: 0 },
  { member_id: 'MEM-053', full_name: 'لينا صالح', phone: '05317088222', join_date: '2026-08-23', attendance_count: 1 },
  { member_id: 'MEM-054', full_name: 'سنا جبقجي', phone: '05342502033', join_date: '2026-08-23', attendance_count: 0 },
  { member_id: 'MEM-055', full_name: 'محمد رمضان', phone: '05394142223', join_date: '2026-08-23', attendance_count: 0 },
  { member_id: 'MEM-056', full_name: 'زين ضبيط', phone: '05524529402', join_date: '2026-08-25', attendance_count: 0 },
  { member_id: 'MEM-057', full_name: 'سارة نفيسة', phone: '05516900472', join_date: '2026-08-26', attendance_count: 0 },
  { member_id: 'MEM-058', full_name: 'جوري نحاس', phone: '05376136071', join_date: '2026-08-27', attendance_count: 0 },
  { member_id: 'MEM-059', full_name: 'منير جادر', phone: '05380692343', join_date: '2026-09-02', attendance_count: 0 },
  { member_id: 'MEM-060', full_name: 'أيمن', phone: '05384600675', join_date: '2026-09-02', attendance_count: 0 },
  { member_id: 'MEM-061', full_name: 'حنين حتاحت', phone: '+905376282667', join_date: '2026-09-02', attendance_count: 0 },
  { member_id: 'MEM-062', full_name: 'رجاء خلف', phone: '05313195358', join_date: '2026-09-02', attendance_count: 0 },
  { member_id: 'MEM-063', full_name: 'أحمد ملقي', phone: '0 552 225 76 21', join_date: '2026-09-10', attendance_count: 0 },
  { member_id: 'MEM-064', full_name: 'وعد عجوم', phone: '05340358580', join_date: '2026-09-12', attendance_count: 0 },
  { member_id: 'MEM-065', full_name: 'فاطمة سرو', phone: '05363056897', join_date: '2026-09-18', attendance_count: 0 },
  { member_id: 'MEM-066', full_name: 'محمد الجراح', phone: '05379910529', join_date: '2026-09-22', attendance_count: 0 },
  { member_id: 'MEM-067', full_name: 'اسماء حسن كنصر', phone: '05357735837', join_date: '2026-09-23', attendance_count: 0 },
  { member_id: 'MEM-068', full_name: 'رزان الجاسم', phone: '05332364093', join_date: '2026-09-26', attendance_count: 0 },
  { member_id: 'MEM-069', full_name: 'حمزة خلف', phone: '05369553926', join_date: '2026-09-28', attendance_count: 0 }
];

let pdfSeedSynced = false;
async function ensureOfficialPdfMembersSynced() {
  if (pdfSeedSynced) return;
  try {
    await dbRun(`
      CREATE TABLE IF NOT EXISTS community_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        member_id TEXT UNIQUE,
        full_name TEXT NOT NULL,
        full_name_tr TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        email TEXT DEFAULT '',
        membership_type TEXT DEFAULT 'عضو مجتمع',
        join_date TEXT,
        status TEXT DEFAULT 'active',
        attendance_count INTEGER DEFAULT 0,
        notes TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    try { await dbRun(`ALTER TABLE community_members ADD COLUMN attendance_count INTEGER DEFAULT 0`); } catch (e) {}

    const existingRows = await dbAll(`SELECT * FROM community_members ORDER BY id ASC`);
    const byCode = new Map();
    const byPhone = new Map();
    const byName = new Map();

    existingRows.forEach(r => {
      if (r.member_id) byCode.set(String(r.member_id).trim(), r);
      const p = normalizePhone(r.phone);
      if (p) byPhone.set(p, r);
      if (r.full_name) byName.set(String(r.full_name).trim(), r);
    });

    for (const item of OFFICIAL_PDF_MEMBERS) {
      // Skip duplicate MEM-017 if MEM-008 (same person & phone: غالية أورفلي) already exists and MEM-017 is not explicitly in DB
      const cleanItemPhone = normalizePhone(item.phone);
      let existing = byCode.get(item.member_id) || (cleanItemPhone ? byPhone.get(cleanItemPhone) : null) || byName.get(item.full_name);

      if (!existing) {
        await dbRun(`
          INSERT INTO community_members (member_id, full_name, full_name_tr, phone, email, membership_type, join_date, status, attendance_count, notes)
          VALUES (?, ?, '', ?, '', 'عضو مجتمع', ?, 'active', ?, '')
        `, [item.member_id, item.full_name, item.phone, item.join_date, item.attendance_count]);
      } else if (existing.member_id === item.member_id) {
        const curAtt = parseInt(existing.attendance_count, 10) || 0;
        const newAtt = Math.max(curAtt, item.attendance_count);
        const badDate = !existing.join_date || !/^\d{4}-\d{2}-\d{2}$/.test(String(existing.join_date).trim());
        const newDate = badDate ? item.join_date : existing.join_date;
        const newStatus = (!existing.status || existing.status === 'inactive' || existing.status === 'pending') ? 'active' : existing.status;

        if (curAtt !== newAtt || badDate || existing.status !== newStatus) {
          await dbRun(`
            UPDATE community_members
            SET attendance_count = ?, join_date = ?, status = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `, [newAtt, newDate, newStatus, existing.id]);
        }
      }
    }
    pdfSeedSynced = true;
  } catch (err) {
    console.warn('ensureOfficialPdfMembersSynced warning:', err.message);
  }
}

// System-wide Auto-Enrichment & Sync Engine:
// Automatically finds any member with missing details (email, phone, english name)
// and inspects all event registrations, dynamic form responses, hall bookings, and PC bookings to auto-fill them,
// then cascades the enriched values across the entire digital archive and bookings!
async function autoEnrichCommunityMembers(options = {}) {
  try {
    await ensureOfficialPdfMembersSynced();
    const { targetMemberId = null, targetPhone = null } = options;

    // 1. Fetch target members
    let members = [];
    if (targetMemberId) {
      const targetMem = await findCommunityMemberByIdOrCode(targetMemberId);
      members = targetMem ? [targetMem] : [];
    } else if (targetPhone) {
      const cleanTargetPhone = normalizePhone(targetPhone);
      const digits = String(targetPhone).replace(/[^0-9]/g, '');
      const suffix = digits.slice(-8);
      members = await dbAll(`
        SELECT * FROM community_members 
        WHERE phone = ? OR phone = ? OR (LENGTH(?) >= 8 AND phone LIKE '%' || ?)
      `, [cleanTargetPhone, targetPhone, suffix, suffix]);
    } else {
      members = await dbAll(`SELECT * FROM community_members ORDER BY id ASC`);
    }

    if (!members || members.length === 0) return;

    // 2. Fetch event registrations
    const evRegs = await dbAll(`
      SELECT r.id, 
             COALESCE(r.name, r.fullName, '') as name, 
             r.phone, 
             r.email, 
             COALESCE(r.answers_json, r.customAnswers, '{}') as answers_json,
             COALESCE(r.created_at, r.createdAt, CURRENT_TIMESTAMP) as created_at
      FROM event_registrations r
      ORDER BY r.id DESC
    `);

    // 3. Fetch dynamic form responses
    let formResponses = [];
    try {
      formResponses = await dbAll(`
        SELECT resp.id, resp.form_id, resp.respondent_name, resp.respondent_phone, resp.respondent_email, resp.answers_json, resp.submitted_at
        FROM responses resp
        ORDER BY resp.id DESC
      `);
    } catch (fErr) {
      formResponses = [];
    }

    // 4. Fetch all hall bookings
    let allBookings = [];
    try {
      allBookings = await dbAll(`
        SELECT id, organizerName, executorName, whatsappNumber, email, eventTitle, createdAt
        FROM bookings
        WHERE (organizerName IS NOT NULL AND organizerName != '')
           OR (whatsappNumber IS NOT NULL AND whatsappNumber != '')
      `);
    } catch (bErr) {
      allBookings = [];
    }

    // 5. Fetch all PC bookings
    let allPcBookings = [];
    try {
      allPcBookings = await dbAll(`
        SELECT id, user_name, whatsapp_number, email, station_id, booking_date, created_at
        FROM pc_bookings
      `);
    } catch (pErr) {
      allPcBookings = [];
    }

    // Curation Rule: Community Members is an exclusive curated directory.
    // Attendees, general form respondents, and hall/PC bookers who are NOT community members
    // are strictly kept in the non-members archive (سجل غير الأعضاء) and not auto-injected.

    // Process members for missing field auto-enrichment
    for (const m of members) {
      const mCleanPhone = normalizePhone(m.phone);
      const mDigits = getPhoneDigits(m.phone);
      const mSuffix = mDigits.length >= 8 ? mDigits.slice(-8) : mDigits;
      const mEmail = m.email ? String(m.email).trim().toLowerCase() : '';
      const mName = (m.full_name || '').trim().toLowerCase();

      const missingEmail = !isValidEmail(mEmail);
      const missingPhone = !m.phone || m.phone === '-' || mDigits.length < 7 || m.phone === '05000000000' || /^050{7,}$/.test(m.phone);
      const missingNameTr = !m.full_name_tr || m.full_name_tr === '-' || m.full_name_tr.trim() === '';
      const missingStatus = !m.status || m.status === 'pending' || m.status === '';

      if (!missingEmail && !missingPhone && !missingNameTr && !missingStatus) continue;

      let foundEmail = '';
      let foundPhone = '';
      let foundNameTr = '';

      // Check event_registrations
      for (const reg of evRegs) {
        const regDigits = getPhoneDigits(reg.phone);
        const regCleanPhone = normalizePhone(reg.phone);
        const regEmail = isValidEmail(reg.email) ? String(reg.email).trim().toLowerCase() : '';
        const regName = (reg.name || '').trim().toLowerCase();

        const phoneMatched = (mDigits && regDigits && mSuffix && regDigits.includes(mSuffix)) || 
                             (mCleanPhone && regCleanPhone && mCleanPhone === regCleanPhone);
        const emailMatched = (mEmail && regEmail && mEmail === regEmail);
        const nameMatched = (mName && regName && (mName === regName || (mName.length > 5 && regName.includes(mName))));

        if (phoneMatched || emailMatched || (nameMatched && !mDigits)) {
          const details = extractDetailsFromAnswers(reg.answers_json);

          if (missingEmail && !foundEmail) {
            if (regEmail) foundEmail = regEmail;
            else if (isValidEmail(details.email)) foundEmail = details.email.toLowerCase();
          }

          if (missingPhone && !foundPhone) {
            if (regCleanPhone && regDigits.length >= 7) foundPhone = regCleanPhone;
            else if (details.phone && getPhoneDigits(details.phone).length >= 7) foundPhone = normalizePhone(details.phone);
          }

          if (missingNameTr && !foundNameTr && details.nameTr) {
            foundNameTr = details.nameTr;
          }
        }
      }

      // Check form responses if still missing
      if ((missingEmail && !foundEmail) || (missingPhone && !foundPhone) || (missingNameTr && !foundNameTr)) {
        for (const resp of formResponses) {
          const rDigits = getPhoneDigits(resp.respondent_phone);
          const rEmail = isValidEmail(resp.respondent_email) ? String(resp.respondent_email).trim().toLowerCase() : '';
          const rName = (resp.respondent_name || '').trim().toLowerCase();

          const details = extractDetailsFromAnswers(resp.answers_json);
          const ansDigits = getPhoneDigits(details.phone);
          const ansEmail = isValidEmail(details.email) ? details.email.toLowerCase() : '';

          const phoneMatched = (mDigits && mSuffix && (rDigits.includes(mSuffix) || ansDigits.includes(mSuffix)));
          const emailMatched = (mEmail && (rEmail === mEmail || ansEmail === mEmail));
          const nameMatched = (mName && rName && (mName === rName || (mName.length > 5 && rName.includes(mName))));

          if (phoneMatched || emailMatched || (nameMatched && !mDigits)) {
            if (missingEmail && !foundEmail) {
              if (rEmail) foundEmail = rEmail;
              else if (ansEmail) foundEmail = ansEmail;
            }
            if (missingPhone && !foundPhone) {
              if (resp.respondent_phone && rDigits.length >= 7) foundPhone = normalizePhone(resp.respondent_phone);
              else if (details.phone && ansDigits.length >= 7) foundPhone = normalizePhone(details.phone);
            }
            if (missingNameTr && !foundNameTr && details.nameTr) {
              foundNameTr = details.nameTr;
            }
          }
        }
      }

      // Check hall bookings if still missing email or phone
      if ((missingEmail && !foundEmail) || (missingPhone && !foundPhone)) {
        for (const b of allBookings) {
          const bDigits = getPhoneDigits(b.whatsappNumber);
          const bEmail = isValidEmail(b.email) ? String(b.email).trim().toLowerCase() : '';
          const bName = (b.organizerName || b.executorName || '').trim().toLowerCase();

          const phoneMatched = (mDigits && bDigits && mSuffix && bDigits.includes(mSuffix));
          const emailMatched = (mEmail && bEmail && mEmail === bEmail);
          const nameMatched = (mName && bName && (mName === bName || (mName.length > 5 && bName.includes(mName))));

          if (phoneMatched || emailMatched || (nameMatched && !mDigits)) {
            if (missingEmail && !foundEmail && bEmail) {
              foundEmail = bEmail;
            }
            if (missingPhone && !foundPhone && bDigits.length >= 7) {
              foundPhone = normalizePhone(b.whatsappNumber);
            }
          }
        }
      }

      // Check pc_bookings if still missing email or phone
      if ((missingEmail && !foundEmail) || (missingPhone && !foundPhone)) {
        for (const pc of allPcBookings) {
          const pcDigits = getPhoneDigits(pc.whatsapp_number);
          const pcEmail = isValidEmail(pc.email) ? String(pc.email).trim().toLowerCase() : '';
          const pcName = (pc.user_name || '').trim().toLowerCase();

          const phoneMatched = (mDigits && pcDigits && mSuffix && pcDigits.includes(mSuffix));
          const emailMatched = (mEmail && pcEmail && mEmail === pcEmail);
          const nameMatched = (mName && pcName && (mName === pcName || (mName.length > 5 && pcName.includes(mName))));

          if (phoneMatched || emailMatched || (nameMatched && !mDigits)) {
            if (missingEmail && !foundEmail && pcEmail) {
              foundEmail = pcEmail;
            }
            if (missingPhone && !foundPhone && pcDigits.length >= 7 && pc.whatsapp_number !== '05000000000') {
              foundPhone = normalizePhone(pc.whatsapp_number);
            }
          }
        }
      }

      // Update database if any new data was found
      if (foundEmail || foundPhone || foundNameTr || missingStatus) {
        const updateParams = [];
        const updateClauses = [];

        if (foundEmail && missingEmail) {
          updateClauses.push(`email = ?`);
          updateParams.push(foundEmail);
          m.email = foundEmail;
        }
        if (foundPhone && missingPhone) {
          updateClauses.push(`phone = ?`);
          updateParams.push(foundPhone);
          m.phone = foundPhone;
        }
        if (foundNameTr && missingNameTr) {
          updateClauses.push(`full_name_tr = ?`);
          updateParams.push(foundNameTr);
          m.full_name_tr = foundNameTr;
        }
        if (missingStatus) {
          updateClauses.push(`status = 'active'`);
          m.status = 'active';
        }

        if (updateClauses.length > 0) {
          updateClauses.push(`updated_at = CURRENT_TIMESTAMP`);
          updateParams.push(m.id);
          await dbRun(
            `UPDATE community_members SET ${updateClauses.join(', ')} WHERE id = ?`,
            updateParams
          );
        }

        // Cross-System Cascading: If we now have both phone & email, backfill across other tables
        const finalEmail = m.email || foundEmail;
        const finalPhone = m.phone || foundPhone;
        const fDigits = getPhoneDigits(finalPhone);
        const fSuffix = fDigits.length >= 8 ? fDigits.slice(-8) : fDigits;

        if (isValidEmail(finalEmail) && fDigits.length >= 7) {
          try {
            await dbRun(`
              UPDATE bookings 
              SET email = ? 
              WHERE (whatsappNumber = ? OR (LENGTH(?) >= 8 AND whatsappNumber LIKE '%' || ?))
                AND (email IS NULL OR email = '' OR email = '-' OR email = 'info@majarra.org' OR email LIKE '%@example.com')
            `, [finalEmail, finalPhone, fSuffix, fSuffix]);

            await dbRun(`
              UPDATE event_registrations 
              SET email = ? 
              WHERE (phone = ? OR (LENGTH(?) >= 8 AND phone LIKE '%' || ?))
                AND (email IS NULL OR email = '' OR email = '-' OR email = 'null' OR email LIKE '%@example.com')
            `, [finalEmail, finalPhone, fSuffix, fSuffix]);

            await dbRun(`
              UPDATE pc_bookings 
              SET email = ? 
              WHERE (whatsapp_number = ? OR (LENGTH(?) >= 8 AND whatsapp_number LIKE '%' || ?))
                AND (email IS NULL OR email = '' OR email = '-' OR email LIKE '%@example.com')
            `, [finalEmail, finalPhone, fSuffix, fSuffix]);
          } catch (cErr) {}
        }
      }
    }
  } catch (err) {
    console.warn('Auto-enrich community members warning:', err);
  }
}
exports.autoEnrichCommunityMembers = autoEnrichCommunityMembers;

// Run auto-enrichment on server bootstrap
setTimeout(() => {
  autoEnrichCommunityMembers().catch(() => {});
}, 1500);

// GET /api/admin/community-members - Get full members list with real-time attendance counts
exports.getCommunityMembers = async (req, res, next) => {
  try {
    // Automatically enrich any members with missing info before listing
    await autoEnrichCommunityMembers();

    const members = await dbAll(`SELECT * FROM community_members ORDER BY id ASC`);

    // Fetch attendance stats directly from community_attendance_log matching by member_name or phone
    const logStats = await dbAll(`
      SELECT member_name, phone, COUNT(id) as cnt
      FROM community_attendance_log
      WHERE attendance_status = 'حاضر'
      GROUP BY member_name, phone
    `);

    const nameMap = new Map();
    const phoneMap = new Map();

    logStats.forEach(ls => {
      if (ls.member_name) {
        const n = ls.member_name.trim();
        nameMap.set(n, (nameMap.get(n) || 0) + ls.cnt);
      }
      const p = normalizePhone(ls.phone);
      if (p) {
        phoneMap.set(p, (phoneMap.get(p) || 0) + ls.cnt);
      }
    });

    const enrichedMembers = members.map(m => {
      const cleanName = (m.full_name || '').trim();
      const cleanPhone = normalizePhone(m.phone);
      const attByName = cleanName ? (nameMap.get(cleanName) || 0) : 0;
      const attByPhone = cleanPhone ? (phoneMap.get(cleanPhone) || 0) : 0;
      const storedAtt = parseInt(m.attendance_count, 10) || 0;
      const totalAtt = Math.max(storedAtt, attByName, attByPhone);

      // Standardize phone to 11 digits (05XXXXXXXXX)
      let normPhone = m.phone || '';
      const pDigits = String(m.phone || '').replace(/[^0-9]/g, '');
      if (pDigits.startsWith('90') && pDigits.length >= 12) normPhone = '0' + pDigits.slice(2, 12);
      else if (pDigits.startsWith('0') && pDigits.length >= 11) normPhone = pDigits.slice(0, 11);
      else if (pDigits.startsWith('5') && pDigits.length === 10) normPhone = '0' + pDigits;

      const rawNum = String(m.member_id || '').replace(/\D+/g, '');
      const memCode = rawNum ? `MEM-${rawNum.padStart(4, '0')}` : (m.member_id || `MEM-${String(m.id || 0).padStart(4, '0')}`);

      return {
        ...m,
        member_id: memCode,
        status: m.status || 'active',
        phone: normPhone || m.phone,
        attendance_count: totalAtt
      };
    });

    enrichedMembers.sort((a, b) => {
      const numA = parseInt(String(a.member_id || '').replace(/\D+/g, ''), 10) || (a.id || 0);
      const numB = parseInt(String(b.member_id || '').replace(/\D+/g, ''), 10) || (b.id || 0);
      return numA - numB;
    });

    res.json({
      success: true,
      count: enrichedMembers.length,
      members: enrichedMembers
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/community-members - Create a new member manually
exports.createCommunityMember = async (req, res, next) => {
  try {
    const { full_name, full_name_tr, phone, email, membership_type, status, notes, join_date } = req.body;

    if (!full_name || !full_name.trim()) {
      return res.status(400).json({ success: false, message: 'الاسم الكامل مطلوب' });
    }

    const cleanPhone = phone ? normalizePhone(phone) : '';
    if (cleanPhone) {
      const existing = await dbGet(`SELECT id FROM community_members WHERE phone = ?`, [cleanPhone]);
      if (existing) {
        return res.status(400).json({ success: false, message: 'رقم الهاتف مسجل بالفعل لعضو آخر' });
      }
    }

    const memberId = await getNextMemberId();
    const joinDate = join_date ? String(join_date).trim() : new Date().toISOString().split('T')[0];

    const result = await dbRun(`
      INSERT INTO community_members (member_id, full_name, full_name_tr, phone, email, membership_type, join_date, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      memberId,
      full_name.trim(),
      (full_name_tr || '').trim(),
      cleanPhone,
      (email || '').trim().toLowerCase(),
      membership_type || 'عضو مجتمع',
      joinDate,
      status || 'active',
      notes || ''
    ]);

    res.json({
      success: true,
      message: 'تم إضافة العضو بنجاح',
      member_id: memberId,
      id: result.lastID
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/community-members/:id - Update member details
exports.updateCommunityMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { full_name, full_name_tr, phone, email, membership_type, status, notes, join_date } = req.body;

    const member = await findCommunityMemberByIdOrCode(id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'العضو غير موجود' });
    }

    const cleanPhone = phone !== undefined ? (phone ? normalizePhone(phone) : '') : member.phone;
    const finalJoinDate = join_date !== undefined ? (join_date ? String(join_date).trim() : null) : member.join_date;

    await dbRun(`
      UPDATE community_members 
      SET full_name = COALESCE(?, full_name),
          full_name_tr = COALESCE(?, full_name_tr),
          phone = COALESCE(?, phone),
          email = COALESCE(?, email),
          membership_type = COALESCE(?, membership_type),
          status = COALESCE(?, status),
          notes = COALESCE(?, notes),
          join_date = COALESCE(?, join_date),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      full_name ? full_name.trim() : null,
      full_name_tr !== undefined ? full_name_tr.trim() : null,
      cleanPhone,
      email !== undefined ? email.trim().toLowerCase() : null,
      membership_type || null,
      status || null,
      notes !== undefined ? notes : null,
      finalJoinDate,
      member.id
    ]);

    const updated = await dbGet(`SELECT * FROM community_members WHERE id = ?`, [member.id]);
    res.json({ success: true, message: 'تم تحديث بيانات العضو بنجاح', member: updated });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/community-members/:id - Delete member
exports.deleteCommunityMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const member = await findCommunityMemberByIdOrCode(id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'العضو غير موجود' });
    }
    await dbRun(`DELETE FROM community_members WHERE id = ?`, [member.id]);
    res.json({ success: true, message: 'تم حذف العضو بنجاح' });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/community-members/:id/history - Get member registration & attendance history across all events
exports.getMemberHistory = async (req, res, next) => {
  try {
    const { id } = req.params;
    let member = await findCommunityMemberByIdOrCode(id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'العضو غير موجود' });
    }

    // Auto-enrich this member if any detail (email, phone, english name) is missing
    await autoEnrichCommunityMembers({ targetMemberId: member.id });
    member = await dbGet(`SELECT * FROM community_members WHERE id = ?`, [member.id]);
    if (!member) {
      return res.status(404).json({ success: false, message: 'العضو غير موجود' });
    }

    // Standardize member_id format for display
    const rawNum = String(member.member_id || '').replace(/\D+/g, '');
    if (rawNum) {
      member.member_id = `MEM-${rawNum.padStart(4, '0')}`;
    } else if (!member.member_id && member.id) {
      member.member_id = `MEM-${String(member.id).padStart(4, '0')}`;
    }

    const cleanPhone = normalizePhone(member.phone);
    const pDigits = String(member.phone || '').replace(/[^0-9]/g, '');
    const pSuffix = pDigits.length >= 8 ? pDigits.slice(-8) : pDigits;
    const cleanEmail = member.email ? String(member.email).trim().toLowerCase() : '';
    const memberName = (member.full_name || '').trim();

    const eventsHistory = await dbAll(`
      SELECT r.id, 
             COALESCE(e.title, r.event_title, 'فعالية مجتمعية') as event_title,
             COALESCE(e.slug, r.eventId, 'event') as event_slug,
             r.attended,
             r.attended_at,
             r.checkin_method,
             r.checkin_code,
             COALESCE(r.created_at, r.createdAt, CURRENT_TIMESTAMP) as registered_at
      FROM event_registrations r
      LEFT JOIN events e ON r.event_id = e.id OR r.eventId = e.id OR r.eventId = e.slug
      WHERE r.phone = ? OR r.phone = ? 
         OR (LENGTH(?) >= 8 AND r.phone LIKE '%' || ?)
         OR (? != '' AND LOWER(r.email) = ?)
         OR (r.name = ? OR r.fullName = ?)
      ORDER BY r.id DESC
    `, [cleanPhone, member.phone, pSuffix, pSuffix, cleanEmail, cleanEmail, memberName, memberName]);

    // Also fetch attendance log entries
    const attendanceLogs = await dbAll(`
      SELECT * FROM community_attendance_log
      WHERE phone = ? OR phone = ? OR (LENGTH(?) >= 8 AND phone LIKE '%' || ?) OR member_name = ?
      ORDER BY id DESC
    `, [cleanPhone, member.phone, pSuffix, pSuffix, member.full_name]);

    // Fetch PC Workstations Bookings (حجوزات محطات العمل)
    const pcBookings = await dbAll(`
      SELECT id, station_id, user_name, whatsapp_number, booking_date, start_time, end_time, 
             duration_hours, purpose, purpose_details, is_community_member, status, admin_notes, created_at
      FROM pc_bookings
      WHERE whatsapp_number = ? OR whatsapp_number = ? 
         OR (LENGTH(?) >= 8 AND whatsapp_number LIKE '%' || ?)
         OR (? != '' AND custom_fields LIKE '%' || ? || '%')
         OR (LOWER(TRIM(user_name)) = LOWER(TRIM(?)))
      ORDER BY booking_date DESC, start_time DESC, id DESC
    `, [cleanPhone, member.phone, pSuffix, pSuffix, cleanEmail, cleanEmail, memberName]);

    // Fetch Hall Bookings (حجوزات القاعات)
    const hallBookings = await dbAll(`
      SELECT id, eventTitle, organizerName, executorName, whatsappNumber, email, hallName, 
             startDate, startTime, endTime, status, feeAmount, createdAt as created_at
      FROM bookings
      WHERE whatsappNumber = ? OR whatsappNumber = ? 
         OR (LENGTH(?) >= 8 AND whatsappNumber LIKE '%' || ?)
         OR (? != '' AND LOWER(email) = ?)
         OR (LOWER(TRIM(organizerName)) = LOWER(TRIM(?)))
         OR (LOWER(TRIM(executorName)) = LOWER(TRIM(?)))
      ORDER BY startDate DESC, startTime DESC, id DESC
    `, [cleanPhone, member.phone, pSuffix, pSuffix, cleanEmail, cleanEmail, memberName, memberName]);

    res.json({
      success: true,
      member,
      history: eventsHistory,
      attendance_logs: attendanceLogs,
      pc_bookings: pcBookings,
      hall_bookings: hallBookings
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/community-members/export - Export CSV matching exact Google Sheets 8 columns
exports.exportCommunityMembersCSV = async (req, res, next) => {
  try {
    await autoEnrichCommunityMembers();
    const members = await dbAll(`SELECT * FROM community_members ORDER BY id ASC`);
    const attendanceStats = await dbAll(`
      SELECT phone, 
             SUM(CASE WHEN attended = 1 OR attended = '1' THEN 1 ELSE 0 END) as total_attended
      FROM event_registrations
      GROUP BY phone
    `);

    const logStats = await dbAll(`
      SELECT phone, member_name, COUNT(id) as log_count
      FROM community_attendance_log
      WHERE attendance_status = 'حاضر'
      GROUP BY phone, member_name
    `);

    const statsMap = new Map();
    attendanceStats.forEach(st => {
      const p = normalizePhone(st.phone);
      if (p) statsMap.set(p, parseInt(st.total_attended, 10) || 0);
    });

    const logPhoneMap = new Map();
    const logNameMap = new Map();
    logStats.forEach(ls => {
      const p = normalizePhone(ls.phone);
      if (p) logPhoneMap.set(p, (logPhoneMap.get(p) || 0) + ls.log_count);
      if (ls.member_name) logNameMap.set(ls.member_name.trim(), (logNameMap.get(ls.member_name.trim()) || 0) + ls.log_count);
    });

    let csv = '\uFEFF'; // UTF-8 BOM for Arabic Excel & Google Sheets

    // EXACT 8 Headers matching the user's Google Sheet
    const headers = [
      'معرف العضو',
      'نوع العضوية',
      'الاسم الكامل',
      'الاسم الكامل بالتركي',
      'معلومات الاتصال',
      'تاريخ الانضمام',
      'الحالة',
      'عدد مرات الحضور'
    ];

    csv += headers.map(h => `"${h.replace(/"/g, '""')}"`).join(',') + '\n';

    members.forEach(m => {
      const cleanPhone = normalizePhone(m.phone);
      const attFromReg = statsMap.get(cleanPhone) || 0;
      const attFromLog = logPhoneMap.get(cleanPhone) || (m.full_name ? logNameMap.get(m.full_name.trim()) : 0) || 0;
      const storedAtt = parseInt(m.attendance_count, 10) || 0;
      const attCount = Math.max(storedAtt, attFromReg, attFromLog);
      const contactInfo = [m.phone, m.email].filter(Boolean).join(' | ');

      let statusLabel = 'نشط';
      if (m.status === 'pending') statusLabel = 'معلق';
      else if (m.status === 'inactive') statusLabel = 'غير نشط';

      const row = [
        m.member_id || '',
        m.membership_type || 'عضو مجتمع',
        m.full_name || '',
        m.full_name_tr || '',
        contactInfo,
        m.join_date || '',
        statusLabel,
        attCount
      ];

      csv += row.map(val => `"${String(val !== null && val !== undefined ? val : '').replace(/"/g, '""')}"`).join(',') + '\n';
    });

    const filename = `قاعدة_بيانات_أعضاء_مجتمع_مجرة_${new Date().toISOString().split('T')[0]}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/community-members/attendance-log - List detailed attendance records
exports.getAttendanceLogs = async (req, res, next) => {
  try {
    const { month, status, search } = req.query || {};

    let sql = `SELECT * FROM community_attendance_log WHERE 1=1`;
    const params = [];

    if (month && month !== 'all') {
      sql += ` AND month_label = ?`;
      params.push(month);
    }

    if (status && status !== 'all') {
      if (status === 'registered') {
        sql += ` AND registration_status NOT LIKE '%غير مسجل%'`;
      } else if (status === 'unregistered') {
        sql += ` AND registration_status LIKE '%غير مسجل%'`;
      }
    }

    if (search) {
      const q = `%${search.trim().toLowerCase()}%`;
      sql += ` AND (LOWER(member_name) LIKE ? OR LOWER(phone) LIKE ? OR LOWER(record_id) LIKE ? OR LOWER(COALESCE(notes, '')) LIKE ?)`;
      params.push(q, q, q, q);
    }

    sql += ` ORDER BY id DESC`;

    const rows = await dbAll(sql, params);

    res.json({
      success: true,
      count: rows.length,
      logs: rows
    });
  } catch (err) {
    next(err);
  }
};

// Helper: Arabic month label from date
function getArabicMonthLabel(dateStr) {
  if (!dateStr) {
    const d = new Date();
    const arabicMonths = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return `${arabicMonths[d.getMonth()]} ${d.getFullYear()}`;
  }
  const s = String(dateStr).trim();
  let mIndex = 1, year = 2026;
  if (s.includes('-')) {
    const parts = s.split('-');
    if (parts[0].length === 4) {
      year = parseInt(parts[0], 10);
      mIndex = parseInt(parts[1], 10) - 1;
    } else {
      mIndex = parseInt(parts[1], 10) - 1;
      year = parseInt(parts[2], 10);
    }
  }
  const arabicMonths = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  return `${arabicMonths[mIndex % 12] || 'فبراير'} ${year || 2026}`;
}

// POST /api/admin/community-members/attendance-log - Manual Attendance Entry
exports.createAttendanceLogEntry = async (req, res, next) => {
  try {
    const { attendance_date, month_label, member_name, phone, registration_status, attendance_status, event_title, notes } = req.body;

    if (!member_name) {
      return res.status(400).json({ success: false, message: 'اسم العضو مطلوب' });
    }

    // Auto next record ID (e.g. MJR-ATT-144)
    const lastRow = await dbGet(`SELECT record_id FROM community_attendance_log WHERE record_id LIKE '%ATT-%' ORDER BY id DESC LIMIT 1`);
    let nextNum = 144;
    if (lastRow && lastRow.record_id) {
      const match = lastRow.record_id.match(/ATT-(\d+)/);
      if (match && match[1]) nextNum = parseInt(match[1], 10) + 1;
    }
    const record_id = `MJR-ATT-${nextNum}`;

    const dateVal = attendance_date || new Date().toISOString().split('T')[0];
    const monthVal = month_label || getArabicMonthLabel(dateVal);

    // Verify registration status automatically if not explicitly given
    let regStatus = registration_status;
    if (!regStatus) {
      const cleanPhone = phone ? normalizePhone(phone) : '';
      const mem = await dbGet(`SELECT id FROM community_members WHERE (phone = ? AND phone != '') OR full_name = ?`, [cleanPhone, member_name.trim()]);
      regStatus = mem ? 'مسجل' : '⚠️ غير مسجل';
    }

    const attStatus = attendance_status || 'قيد المراجعة';

    const result = await dbRun(`
      INSERT INTO community_attendance_log (record_id, attendance_date, month_label, member_name, phone, registration_status, attendance_status, event_title, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      record_id,
      dateVal,
      monthVal,
      member_name.trim(),
      phone ? String(phone).trim() : '',
      regStatus,
      attStatus,
      event_title ? event_title.trim() : null,
      notes ? notes.trim() : ''
    ]);

    res.json({
      success: true,
      message: 'تم إضافة سجل الحضور بنجاح',
      record_id,
      id: result.lastID
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/community-members/attendance-log/:id - Update attendance record
exports.updateAttendanceLogEntry = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { attendance_status, registration_status, notes, event_title } = req.body;
    
    const updates = [];
    const params = [];

    if (attendance_status !== undefined) {
      updates.push(`attendance_status = ?`);
      params.push(attendance_status);
    }
    if (registration_status !== undefined) {
      updates.push(`registration_status = ?`);
      params.push(registration_status);
    }
    if (notes !== undefined) {
      updates.push(`notes = ?`);
      params.push(notes);
    }
    if (event_title !== undefined) {
      updates.push(`event_title = ?`);
      params.push(event_title);
    }

    if (updates.length > 0) {
      params.push(id, id);
      await dbRun(
        `UPDATE community_attendance_log SET ${updates.join(', ')} WHERE id = ? OR record_id = ?`,
        params
      );
    }
    res.json({ success: true, message: 'تم تحديث سجل الحضور بنجاح' });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/community-members/attendance-log/:id - Delete an attendance record
exports.deleteAttendanceLogEntry = async (req, res, next) => {
  try {
    const { id } = req.params;
    await dbRun(`DELETE FROM community_attendance_log WHERE id = ? OR record_id = ?`, [id, id]);
    res.json({ success: true, message: 'تم حذف سجل الحضور بنجاح' });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/community-members/monthly-dashboard - Executive KPIs and Monthly Breakdown (Matches Sheet 3)
exports.getMonthlyDashboard = async (req, res, next) => {
  try {
    const totalMembersRow = await dbGet(`SELECT COUNT(*) as cnt FROM community_members`);
    const activeMembersRow = await dbGet(`SELECT COUNT(*) as cnt FROM community_members WHERE status = 'active'`);
    const totalAttendanceRow = await dbGet(`SELECT COUNT(*) as cnt FROM community_attendance_log`);

    const totalMembers = totalMembersRow ? totalMembersRow.cnt : 0;
    const activeMembers = activeMembersRow ? activeMembersRow.cnt : 0;
    const totalAttendance = totalAttendanceRow ? totalAttendanceRow.cnt : 0;

    // Fetch monthly aggregated numbers from community_attendance_log
    const monthlyStats = await dbAll(`
      SELECT month_label,
             COUNT(id) as total_attendees,
             SUM(CASE WHEN registration_status NOT LIKE '%غير مسجل%' THEN 1 ELSE 0 END) as registered_attendees,
             SUM(CASE WHEN registration_status LIKE '%غير مسجل%' THEN 1 ELSE 0 END) as unregistered_guests
      FROM community_attendance_log
      GROUP BY month_label
    `);

    const statsByMonth = new Map();
    monthlyStats.forEach(st => {
      if (st.month_label) statsByMonth.set(st.month_label.trim(), st);
    });

    const canonicalMonths = [
      'يناير 2026', 'فبراير 2026', 'مارس 2026', 'أبريل 2026',
      'مايو 2026', 'يونيو 2026', 'يوليو 2026', 'أغسطس 2026',
      'سبتمبر 2026', 'أكتوبر 2026', 'نوفمبر 2026', 'ديسمبر 2026'
    ];

    let grandTotal = 0;
    let grandRegistered = 0;
    let grandGuests = 0;

    const breakdown = canonicalMonths.map(month => {
      const st = statsByMonth.get(month);
      const total = st ? (parseInt(st.total_attendees, 10) || 0) : 0;
      const reg = st ? (parseInt(st.registered_attendees, 10) || 0) : 0;
      const guests = st ? (parseInt(st.unregistered_guests, 10) || 0) : 0;

      grandTotal += total;
      grandRegistered += reg;
      grandGuests += guests;

      return {
        month,
        total_attendees: total,
        registered_attendees: reg,
        unregistered_guests: guests
      };
    });

    // Also include any months from DB outside canonical list
    monthlyStats.forEach(st => {
      if (st.month_label && !canonicalMonths.includes(st.month_label.trim())) {
        const total = parseInt(st.total_attendees, 10) || 0;
        const reg = parseInt(st.registered_attendees, 10) || 0;
        const guests = parseInt(st.unregistered_guests, 10) || 0;
        grandTotal += total;
        grandRegistered += reg;
        grandGuests += guests;
        breakdown.push({
          month: st.month_label.trim(),
          total_attendees: total,
          registered_attendees: reg,
          unregistered_guests: guests
        });
      }
    });

    res.json({
      success: true,
      kpis: {
        total_members: totalMembers,
        active_members: activeMembers,
        total_attendance: totalAttendance,
        registered_ratio: grandTotal > 0 ? Math.round((grandRegistered / grandTotal) * 100) : 0
      },
      breakdown,
      summary: {
        month: 'الإجمالي',
        total_attendees: grandTotal,
        registered_attendees: grandRegistered,
        unregistered_guests: grandGuests
      }
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/community-members/attendance-log/export - Export Attendance Log to CSV (Matching Sheet 2)
exports.exportAttendanceLogsCSV = async (req, res, next) => {
  try {
    const logs = await dbAll(`SELECT * FROM community_attendance_log ORDER BY id ASC`);

    let csv = '\uFEFF'; // UTF-8 BOM
    const headers = [
      'معرف السجل',
      'التاريخ',
      'الشهر',
      'اسم العضو',
      'التحقق من التسجيل',
      'حالة الحضور',
      'ملاحظات',
      'رقم الهاتف'
    ];

    csv += headers.map(h => `"${h.replace(/"/g, '""')}"`).join(',') + '\n';

    logs.forEach(l => {
      const row = [
        l.record_id || '',
        l.attendance_date || '',
        l.month_label || '',
        l.member_name || '',
        l.registration_status || 'مسجل',
        l.attendance_status || 'حاضر',
        l.notes || '',
        l.phone || ''
      ];
      csv += row.map(val => `"${String(val !== null && val !== undefined ? val : '').replace(/"/g, '""')}"`).join(',') + '\n';
    });

    const filename = `سجل_الحضور_والتفقد_مجرة_${new Date().toISOString().split('T')[0]}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/community-members/non-members
// Unified Digital Archive of non-member attendees, event registrants, form responders, and hall/PC bookers
exports.getNonMembersArchive = async (req, res, next) => {
  try {
    await ensureOfficialPdfMembersSynced();

    // 1. Fetch all official community member phones, emails, and names for fast set matching
    const members = await dbAll(`SELECT full_name, phone, email FROM community_members`);
    const memberPhones = new Set();
    const memberEmails = new Set();
    const memberNames = new Set();

    members.forEach(m => {
      const p = normalizePhone(m.phone);
      if (p) memberPhones.add(p);
      const digits = getPhoneDigits(m.phone);
      if (digits.length >= 8) memberPhones.add(digits.slice(-8));
      if (m.email && isValidEmail(m.email)) memberEmails.add(String(m.email).trim().toLowerCase());
      if (m.full_name && m.full_name.trim()) memberNames.add(m.full_name.trim().toLowerCase());
    });

    const isMember = (name, phone, email) => {
      const cleanP = normalizePhone(phone);
      if (cleanP && memberPhones.has(cleanP)) return true;
      const digits = getPhoneDigits(phone);
      if (digits.length >= 8 && memberPhones.has(digits.slice(-8))) return true;
      if (email && isValidEmail(email) && memberEmails.has(String(email).trim().toLowerCase())) return true;
      if (name && name.trim() && memberNames.has(name.trim().toLowerCase())) return true;
      return false;
    };

    // 2. Aggregate from event_registrations
    const regRows = await dbAll(`
      SELECT id, COALESCE(fullName, name) as fullName, phone, email, COALESCE(event_title, eventId, 'تسجيل فعالية') as eventTitle, event_id, status, attended, COALESCE(created_at, createdAt) as created_at 
      FROM event_registrations 
      ORDER BY id DESC
    `);

    // 3. Aggregate from form responses
    let respRows = [];
    try {
      respRows = await dbAll(`SELECT id, formId, formTitle, answers, created_at FROM responses ORDER BY id DESC`);
    } catch (e) {
      respRows = [];
    }

    // 4. Aggregate from bookings (Hall Bookings)
    let bookRows = [];
    try {
      bookRows = await dbAll(`
        SELECT id, organizerName, executorName, whatsappNumber, email, eventTitle, startDate, createdAt 
        FROM bookings 
        ORDER BY id DESC
      `);
    } catch (e) {
      bookRows = [];
    }

    // 5. Aggregate from pc_bookings (PC Workstations)
    let pcRows = [];
    try {
      pcRows = await dbAll(`
        SELECT id, user_name, whatsapp_number, email, station_id, booking_date, created_at 
        FROM pc_bookings 
        ORDER BY id DESC
      `);
    } catch (e) {
      pcRows = [];
    }

    // Map to group non-members by normalized phone (or email or name)
    const nonMembersMap = new Map();

    const getGroupingKey = (name, phone, email) => {
      const p = normalizePhone(phone);
      if (p) return `phone:${p}`;
      const digits = getPhoneDigits(phone);
      if (digits.length >= 8) return `phone_suffix:${digits.slice(-8)}`;
      if (email && isValidEmail(email)) return `email:${String(email).trim().toLowerCase()}`;
      if (name && name.trim()) return `name:${name.trim().toLowerCase()}`;
      return null;
    };

    // Helper to add or merge registrant
    const addRegistrant = ({ name, phone, email, activityType, activityTitle, date, status, details }) => {
      const cleanName = (name || '').trim();
      const cleanPhone = (phone || '').trim();
      const cleanEmail = (email || '').trim().toLowerCase();

      if (!cleanName && !cleanPhone && !cleanEmail) return;
      if (['-', 'null', 'undefined', 'test', 'تجربة'].includes(cleanName.toLowerCase()) && !cleanPhone) return;

      if (isMember(cleanName, cleanPhone, cleanEmail)) return; // Exclude official community members!

      const key = getGroupingKey(cleanName, cleanPhone, cleanEmail);
      if (!key) return;

      if (!nonMembersMap.has(key)) {
        nonMembersMap.set(key, {
          id: `NM-${nonMembersMap.size + 1}`,
          fullName: cleanName || 'زائر / مستجيب',
          phone: cleanPhone,
          email: isValidEmail(cleanEmail) ? cleanEmail : '',
          activities: [],
          totalActivities: 0,
          firstSeen: date || '',
          lastActive: date || '',
          notes: ''
        });
      }

      const record = nonMembersMap.get(key);
      if (!record.fullName || record.fullName === 'زائر / مستجيب') {
        if (cleanName && cleanName !== 'زائر / مستجيب') record.fullName = cleanName;
      }
      if (!record.phone && cleanPhone) record.phone = cleanPhone;
      if (!record.email && isValidEmail(cleanEmail)) record.email = cleanEmail;

      // Deduplicate activities
      const isDuplicate = record.activities.some(a => 
        a.type === activityType && 
        (a.title || '').trim().toLowerCase() === (activityTitle || '').trim().toLowerCase() && 
        (a.date || '') === (date || '')
      );
      if (!isDuplicate) {
        record.activities.push({
          type: activityType,
          title: activityTitle,
          date: date || '',
          status: status || 'مسجل',
          details: details || ''
        });
      }
      record.totalActivities = record.activities.length;
      if (date && (!record.lastActive || date > record.lastActive)) {
        record.lastActive = date;
      }
      if (date && (!record.firstSeen || date < record.firstSeen)) {
        record.firstSeen = date;
      }
    };

    // A) Process event registrations
    regRows.forEach(r => {
      addRegistrant({
        name: r.fullName,
        phone: r.phone,
        email: r.email,
        activityType: 'فعالية',
        activityTitle: r.eventTitle || 'تسجيل فعالية',
        date: (r.created_at || '').split('T')[0] || (r.created_at || '').split(' ')[0],
        status: r.attended ? 'حضر' : (r.status || 'مسجل')
      });
    });

    // B) Process dynamic form responses
    respRows.forEach(r => {
      let answersObj = {};
      try { answersObj = JSON.parse(r.answers || '{}'); } catch (e) {}
      const name = answersObj.name || answersObj.fullName || answersObj.full_name || answersObj['الاسم'] || answersObj['الاسم الكامل'] || '';
      const phone = answersObj.phone || answersObj.whatsapp || answersObj.whatsappNumber || answersObj['رقم الهاتف'] || answersObj['رقم الواتساب'] || '';
      const email = answersObj.email || answersObj['البريد'] || answersObj['البريد الإلكتروني'] || '';
      addRegistrant({
        name,
        phone,
        email,
        activityType: 'استمارة',
        activityTitle: r.formTitle || 'مشاركة استمارة',
        date: (r.created_at || '').split('T')[0] || (r.created_at || '').split(' ')[0],
        status: 'مشارك'
      });
    });

    // C) Process hall bookings
    bookRows.forEach(b => {
      addRegistrant({
        name: b.organizerName || b.executorName,
        phone: b.whatsappNumber,
        email: b.email,
        activityType: 'حجز قاعة',
        activityTitle: b.eventTitle || 'حجز قاعة',
        date: b.startDate || (b.createdAt || '').split('T')[0],
        status: 'حاجز قاعة'
      });
    });

    // D) Process PC bookings
    pcRows.forEach(p => {
      addRegistrant({
        name: p.user_name,
        phone: p.whatsapp_number,
        email: p.email,
        activityType: 'محطة PC',
        activityTitle: `حجز ${p.station_id || 'محطة العمل'}`,
        date: p.booking_date || (p.created_at || '').split('T')[0],
        status: 'مستفيد PC'
      });
    });

    const nonMembers = Array.from(nonMembersMap.values()).sort((a, b) => {
      return (b.lastActive || '').localeCompare(a.lastActive || '');
    });

    res.json({
      success: true,
      count: nonMembers.length,
      nonMembers
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/community-members/promote
// Explicitly promote a non-member registrant to an official Community Member
exports.promoteToCommunityMember = async (req, res, next) => {
  try {
    const { name, nameTr, phone, email, notes, membershipType } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'اسم العضو مطلوب للترقية' });
    }

    const cleanName = name.trim();
    const cleanPhone = normalizePhone(phone);
    const validEmail = isValidEmail(email) ? email.trim().toLowerCase() : '';

    // Check if already in community_members
    let exists = null;
    if (cleanPhone) exists = await dbGet(`SELECT * FROM community_members WHERE phone = ?`, [cleanPhone]);
    if (!exists && validEmail) exists = await dbGet(`SELECT * FROM community_members WHERE LOWER(TRIM(email)) = ?`, [validEmail]);
    if (!exists && cleanName.length >= 4) exists = await dbGet(`SELECT * FROM community_members WHERE LOWER(TRIM(full_name)) = LOWER(TRIM(?))`, [cleanName]);

    if (exists) {
      return res.status(400).json({
        success: false,
        message: `هذا الشخص مسجل مسبقاً في أعضاء المجتمع بالمعرف: ${exists.member_id} باسم (${exists.full_name})`
      });
    }

    const promotedMember = await enrichOrRegisterMember({
      name: cleanName,
      nameTr: nameTr || '',
      phone: cleanPhone || phone || '',
      email: validEmail,
      membershipType: membershipType || 'عضو مجتمع مجرّة',
      notes: notes ? `ترقية من الأرشيف: ${notes}` : 'تمت الترقية والإضافة من سجل غير الأعضاء بالأرشيف',
      source: 'admin_archive_promotion'
    }, {
      createIfNotFound: true,
      incrementAttendance: false
    });

    res.json({
      success: true,
      message: `تمت ترقية (${cleanName}) وإضافته رسمياً إلى أعضاء المجتمع بالمعرف: ${promotedMember?.member_id}`,
      member: promotedMember
    });
  } catch (err) {
    next(err);
  }
};

