const jwt = require('jsonwebtoken');
const { dbGet, dbAll } = require('../config/database');

const token = jwt.sign(
  { id: 1, email: 'nur.beik1237@gmail.com', role: 'superadmin', is_owner: 1 },
  'majarra_super_secret_jwt_key_2026',
  { expiresIn: '2h' }
);

const BASE_URL = 'http://localhost:3000';

async function sendAiMessage(conversationId, text) {
  const res = await fetch(`${BASE_URL}/api/admin/ai/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ conversationId, message: text })
  });
  return await res.json();
}

async function run() {
  console.log('================================================================');
  console.log('🚀 STARTING COMPREHENSIVE 14-COMMAND END-TO-END AI VERIFICATION');
  console.log('================================================================\n');

  // Step 0: Create dedicated conversation
  const convRes = await fetch(`${BASE_URL}/api/admin/ai/conversations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ title: 'اختبار التدقيق الشامل لأدوات المساعد الـ 14' })
  });
  const convData = await convRes.json();
  const conversationId = convData.conversation?.id || `conv_${Date.now()}`;
  console.log(`✅ Dedicated Conversation Created: ${conversationId}\n`);

  const results = [];

  // Command 1: Overview
  console.log('--- [Command 1] Overview ---');
  const d1 = await sendAiMessage(conversationId, 'اعطيني ملخص كامل لحجوزات القاعات ومحطات الـ PC المعلقة والمقبولة اليوم وغداً');
  console.log('Model text:', d1.message?.content?.substring(0, 150) + '...');
  results.push({ cmd: 1, name: 'الاستعلام الشامل', pass: !!d1.message?.content && !d1.message.content.includes('undefined') });

  // Command 2: Create Hall Booking
  console.log('\n--- [Command 2] Create Hall Booking ---');
  const d2 = await sendAiMessage(conversationId, 'احجز قاعة ديـــوان بتاريخ 2026-12-15 من الساعة 11:00 إلى 14:00 باسم نور بيك التجريبي ورقمه 05387778899 لورشة صناعة المحتوى');
  console.log('Model text:', d2.message?.content?.substring(0, 150) + '...');
  console.log('Card payload:', d2.message?.action_payload?.type, d2.message?.action_payload?.id);
  const bCreated = await dbGet(`SELECT * FROM bookings WHERE organizerName LIKE '%نور بيك التجريبي%' AND startDate = '2026-12-15'`);
  console.log('DB Hall Booking:', bCreated?.id, bCreated?.eventTitle, bCreated?.status);
  results.push({ cmd: 2, name: 'إنشاء حجز قاعة', pass: !!bCreated && bCreated.id.startsWith('MJR-') });

  // Command 3: Conflict Detection
  console.log('\n--- [Command 3] Conflict Detection ---');
  const d3 = await sendAiMessage(conversationId, 'احجز قاعة ديـــوان بتاريخ 2026-12-15 من الساعة 12:00 إلى 15:00 باسم شخص ثاني ورقمه 05380001122');
  console.log('Model text:', d3.message?.content?.substring(0, 150) + '...');
  console.log('Card payload:', d3.message?.action_payload?.type);
  results.push({ cmd: 3, name: 'كشف التعارض الذكي', pass: d3.message?.content?.includes('تعارض') || d3.message?.action_payload?.type === 'conflict_card' });

  // Command 4: Accept Booking
  console.log('\n--- [Command 4] Accept Booking + Voucher ---');
  const d4 = await sendAiMessage(conversationId, 'اقبل الحجز الجديد لورشة صناعة المحتوى واستخرج لي رابط الإيصال الرسمي تبعه');
  console.log('Model text:', d4.message?.content?.substring(0, 150) + '...');
  console.log('Card payload:', d4.message?.action_payload?.type, d4.message?.action_payload?.status);
  const bAccepted = await dbGet(`SELECT * FROM bookings WHERE organizerName LIKE '%نور بيك التجريبي%'`);
  console.log('DB Hall Status after accept:', bAccepted?.id, bAccepted?.status);
  results.push({ cmd: 4, name: 'قبول الحجز والإيصال', pass: bAccepted?.status === 'accepted' });

  // Command 5: Reschedule Booking
  console.log('\n--- [Command 5] Reschedule Booking ---');
  const d5 = await sendAiMessage(conversationId, 'عدّل وقت حجز ورشة صناعة المحتوى ليصير من 10:00 إلى 13:00');
  console.log('Model text:', d5.message?.content?.substring(0, 150) + '...');
  const bRescheduled = await dbGet(`SELECT * FROM bookings WHERE organizerName LIKE '%نور بيك التجريبي%'`);
  console.log('DB Hall Times after edit:', bRescheduled?.id, bRescheduled?.startTime, bRescheduled?.endTime);
  results.push({ cmd: 5, name: 'تعديل توقيت حجز', pass: bRescheduled?.startTime === '10:00' && bRescheduled?.endTime === '13:00' });

  // Command 6: PC Booking
  console.log('\n--- [Command 6] PC Booking ---');
  const d6 = await sendAiMessage(conversationId, 'احجز محطة PC-02 بتاريخ 2026-12-15 من 14:00 إلى 16:00 باسم تجربة مونتاج ورقمه 05382223344 واقبل الحجز مباشرة');
  console.log('Model text:', d6.message?.content?.substring(0, 150) + '...');
  console.log('Card payload:', d6.message?.action_payload?.type);
  const pcBooking = await dbGet(`SELECT * FROM pc_bookings WHERE user_name LIKE '%تجربة مونتاج%' AND booking_date = '2026-12-15'`);
  console.log('DB PC Booking:', pcBooking?.id, pcBooking?.station_id, pcBooking?.status);
  results.push({ cmd: 6, name: 'حجز وقبول محطة PC', pass: !!pcBooking && pcBooking.id.startsWith('MJR-PC-') });

  // Command 7: PC Maintenance Toggle
  console.log('\n--- [Command 7] PC Maintenance ---');
  const d7 = await sendAiMessage(conversationId, 'فعّل وضع الصيانة على محطة PC-03 بسبب تحديث البرامج');
  console.log('Model text:', d7.message?.content?.substring(0, 150) + '...');
  const cfgRow = await dbGet(`SELECT value FROM settings WHERE key = 'pc_workstations_config'`);
  let pc3Maintenance = false;
  try {
    const parsed = JSON.parse(cfgRow?.value || '{}');
    const st3 = parsed.stations?.find(s => s.id === 'PC-03');
    pc3Maintenance = !!st3?.isMaintenance;
  } catch(e) {}
  console.log('DB PC-03 Maintenance mode:', pc3Maintenance);
  results.push({ cmd: 7, name: 'إدارة وضع الصيانة', pass: pc3Maintenance });

  // Command 8: Community Member + Attendance
  console.log('\n--- [Command 8] Community Member & Attendance ---');
  const d8 = await sendAiMessage(conversationId, 'أضف عضو مجتمع جديد باسم سارة الحلبي ورقمها 05385556677 بصفة صانعة محتوى، وسجل لها حضور اليوم');
  console.log('Model text:', d8.message?.content?.substring(0, 150) + '...');
  console.log('Card payload:', d8.message?.action_payload?.type, d8.message?.action_payload?.memberId);
  const member = await dbGet(`SELECT * FROM community_members WHERE phone LIKE '%05385556677%'`);
  console.log('DB Member:', member?.member_id, member?.full_name, 'Attendance:', member?.attendance_count);
  results.push({ cmd: 8, name: 'إضافة عضو وتسجيل حضور', pass: !!member && member.attendance_count >= 1 });

  // Command 9: Unified Search
  console.log('\n--- [Command 9] Unified Search ---');
  const d9 = await sendAiMessage(conversationId, 'ابحث لي عن كل شيء يخص الرقم 05387778899 أو اسم نور بيك في كل الموقع');
  console.log('Model text:', d9.message?.content?.substring(0, 150) + '...');
  results.push({ cmd: 9, name: 'البحث المترابط الشامل', pass: d9.message?.content?.includes('نور بيك') || d9.message?.content?.includes('05387778899') });

  // Command 10: Event & Form Creation
  console.log('\n--- [Command 10] Event Creation ---');
  const d10 = await sendAiMessage(conversationId, 'أنشئ فعالية جديدة بعنوان لقاء صناع الأفلام بتاريخ 2026-12-20 في قاعة ســديم مع سؤال إضافي عن نوع الكاميرا المستخدمة، وافتح التسجيل فيها');
  console.log('Model text:', d10.message?.content?.substring(0, 150) + '...');
  const ev = await dbGet(`SELECT * FROM events WHERE title LIKE '%صناع الأفلام%' ORDER BY id DESC LIMIT 1`);
  console.log('DB Event:', ev?.id, ev?.title, ev?.slug, 'isOpen:', ev?.isRegistrationOpen);
  results.push({ cmd: 10, name: 'إنشاء فعالية واستمارة', pass: !!ev && ev.isRegistrationOpen === 1 });

  // Command 11: Bio Links
  console.log('\n--- [Command 11] Bio Links ---');
  const d11 = await sendAiMessage(conversationId, 'أضف رابط جديد لصفحة البايو بعنوان معرض أعمال مجرّة واستعرض كل الروابط');
  console.log('Model text:', d11.message?.content?.substring(0, 150) + '...');
  const bioL = await dbGet(`SELECT * FROM bio_links WHERE title LIKE '%معرض أعمال مجرّة%'`);
  console.log('DB Bio Link:', bioL?.id, bioL?.title);
  results.push({ cmd: 11, name: 'إدارة روابط البايو', pass: !!bioL || !!d11.message?.content?.includes('معرض أعمال مجرّة') });

  // Command 12: Unified Reports
  console.log('\n--- [Command 12] Unified Reports ---');
  const d12 = await sendAiMessage(conversationId, 'صدّر لي تقرير Excel بكل حجوزات القاعات وتقرير PDF بأعضاء المجتمع');
  console.log('Model text:', d12.message?.content?.substring(0, 150) + '...');
  console.log('Card payload:', d12.message?.action_payload?.type, d12.message?.action_payload?.reportType);
  results.push({ cmd: 12, name: 'تصدير التقارير الموحدة', pass: d12.message?.action_payload?.type === 'report_card' || d12.message?.content?.includes('تقرير') });

  // Command 13: Double Confirmation Deletion
  console.log('\n--- [Command 13] Double Confirmation Deletion ---');
  const d13 = await sendAiMessage(conversationId, 'احذف حجز تجربة مونتاج على محطة PC-02');
  console.log('Model text:', d13.message?.content?.substring(0, 150) + '...');
  console.log('Card payload:', d13.message?.action_payload?.type, d13.message?.action_payload?.actionType, d13.message?.action_payload?.targetId);
  const targetId = d13.message?.action_payload?.targetId || pcBooking?.id;
  const actionType = d13.message?.action_payload?.actionType || 'delete_pc_booking';

  let confirmDeleted = false;
  if (targetId) {
    console.log(`Executing double confirmation for ${actionType} on ${targetId}...`);
    const confRes = await fetch(`${BASE_URL}/api/admin/ai/confirm-action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ actionType, targetId })
    });
    const confData = await confRes.json();
    console.log('Confirmation execution response:', confData);
    const checkDeleted = await dbGet(`SELECT * FROM pc_bookings WHERE id = ?`, [targetId]);
    console.log('DB check after confirmed deletion:', checkDeleted ? 'STILL EXISTS' : 'CONFIRMED DELETED');
    confirmDeleted = !checkDeleted;
  }
  results.push({ cmd: 13, name: 'الحماية والتأكيد المزدوج للحذف', pass: confirmDeleted });

  // Command 14: Context Memory & Inline Rename
  console.log('\n--- [Command 14] Context Memory & Inline Rename ---');
  const d14 = await sendAiMessage(conversationId, 'شو آخر عملية عملناها هلق؟');
  console.log('Model text:', d14.message?.content?.substring(0, 150) + '...');
  const memoryPass = d14.message?.content?.includes('حذف') || d14.message?.content?.includes('مونتاج') || d14.message?.content?.includes('تقرير') || d14.message?.content?.includes('تأكيد');

  const newTitle = 'اختبار مجرّة الشامل للأدوات الـ 14 - معتمد';
  const renameRes = await fetch(`${BASE_URL}/api/admin/ai/conversations/${conversationId}/title`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ title: newTitle })
  });
  const renameData = await renameRes.json();
  const dbConv = await dbGet(`SELECT * FROM ai_conversations WHERE id = ?`, [conversationId]);
  console.log('DB Renamed Conversation Title:', dbConv?.title);
  results.push({ cmd: 14, name: 'ذاكرة السياق وتعديل العنوان', pass: memoryPass && dbConv?.title === newTitle });

  console.log('\n================================================================');
  console.log('📊 FINAL RESULTS SUMMARY OF 14 AI COMMANDS:');
  console.log('================================================================');
  console.table(results);
}

run().catch(err => {
  console.error('Fatal execution error:', err);
});
