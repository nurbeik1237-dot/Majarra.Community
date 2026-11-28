/**
 * Live HTTP Integration Test for Universal Auto-Enrichment across Majarra Center API
 */

const http = require('http');
const { dbGet, dbRun } = require('../config/database');

function postJson(path, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 3000,
        path: path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data)
        }
      },
      (res) => {
        let body = '';
        res.on('data', chunk => (body += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(body) });
          } catch (e) {
            resolve({ status: res.statusCode, raw: body });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function runLiveHttpTests() {
  console.log('🌐 Starting Live HTTP Auto-Enrichment End-to-End Tests...\n');
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  try {
    // 1. Clean up test records
    await dbRun(`DELETE FROM community_members WHERE phone = '+905391112233' OR phone = '+905391112244'`);
    await dbRun(`DELETE FROM bookings WHERE whatsappNumber = '05391112233' OR whatsappNumber = '05391112244'`);
    await dbRun(`DELETE FROM event_registrations WHERE phone = '05391112233' OR phone = '05391112244'`);

    // =========================================================================
    // SCENARIO 1: Live Event Registration enriches existing member missing email
    // =========================================================================
    console.log('--- SCENARIO 1: POST /api/events/:slug/register enriches missing email ---');
    // Pre-insert member with phone but NO email
    await dbRun(`
      INSERT INTO community_members (member_id, full_name, full_name_tr, phone, email, membership_type, status, attendance_count)
      VALUES ('TEST-HTTP-01', 'ياسمين الشامي', '', '+905391112233', NULL, 'عضو مجتمع', 'active', 0)
    `);

    // Ensure test event exists
    let event = await dbGet(`SELECT * FROM events WHERE slug = 'test-enrich-event'`);
    if (!event) {
      await dbRun(`
        INSERT INTO events (id, slug, title, eventType, description, is_active, max_capacity)
        VALUES ('test-event-01', 'test-enrich-event', 'ورشة التصوير السينمائي', 'workshop', 'ورشة تجريبية', 1, 100)
      `);
    }

    const regRes = await postJson('/api/events/test-enrich-event/register', {
      name: 'ياسمين الشامي',
      phone: '05391112233',
      email: 'yasmeen.shami@majarra.net',
      answers: {
        'الاسم الكامل باللاتيني': 'Yasmeen Alshami'
      }
    });

    assert(regRes.status === 200, `HTTP status 200 returned (${regRes.status})`);
    assert(regRes.data && regRes.data.success, 'Event registration succeeded');

    // Wait 150ms for background async operations
    await new Promise(r => setTimeout(r, 150));

    const enrichedMember1 = await dbGet(`SELECT * FROM community_members WHERE member_id = 'TEST-HTTP-01'`);
    assert(enrichedMember1 && enrichedMember1.email === 'yasmeen.shami@majarra.net', `Email was automatically backfilled to: ${enrichedMember1?.email}`);
    assert(enrichedMember1 && enrichedMember1.full_name_tr === 'Yasmeen Alshami', `Turkish/Latin name was backfilled to: ${enrichedMember1?.full_name_tr}`);

    // =========================================================================
    // SCENARIO 2: Live Hall Booking submission enriches existing member missing phone
    // =========================================================================
    console.log('\n--- SCENARIO 2: POST /api/bookings enriches member missing phone ---');
    await dbRun(`
      INSERT INTO community_members (member_id, full_name, full_name_tr, phone, email, membership_type, status, attendance_count)
      VALUES ('TEST-HTTP-02', 'حسان كاتب', '', '', 'hassan.writer@majarra.net', 'عضو مجتمع', 'active', 0)
    `);

    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const bookingRes = await postJson('/api/bookings', {
      organizerName: 'حسان كاتب',
      whatsappNumber: '05391112244',
      email: 'hassan.writer@majarra.net',
      entityType: 'فرد مستقل',
      hallName: 'قاعة أفــُـق (سعة القاعة 20)',
      eventTitle: 'جلسة قراءة نصوص',
      eventDescription: 'جلسة قراءة نصوص إبداعية وعامة في مركز مجرة',
      startDate: tomorrow,
      startTime: '16:00',
      endTime: '18:00',
      attendeesCount: 12
    });

    assert(bookingRes.status === 201, `HTTP status 201 returned (${bookingRes.status})`);
    assert(bookingRes.data && bookingRes.data.success, 'Hall booking submitted successfully');

    await new Promise(r => setTimeout(r, 150));

    const enrichedMember2 = await dbGet(`SELECT * FROM community_members WHERE member_id = 'TEST-HTTP-02'`);
    assert(enrichedMember2 && enrichedMember2.phone === '+905391112244', `Phone was automatically backfilled to: ${enrichedMember2?.phone}`);
    assert(enrichedMember2 && enrichedMember2.email === 'hassan.writer@majarra.net', 'Email remained intact');

    // =========================================================================
    // SCENARIO 3: Live Self-Checkin enriches and increments attendance
    // =========================================================================
    console.log('\n--- SCENARIO 3: POST /api/public/events/self-checkin increments attendance ---');
    const checkinRes = await postJson('/api/public/events/self-checkin', {
      codeOrPhone: '05391112233'
    });

    assert(checkinRes.status === 200, `HTTP status 200 returned for self-checkin (${checkinRes.status})`);
    assert(checkinRes.data && checkinRes.data.success, 'Self-checkin confirmed attendance');

    await new Promise(r => setTimeout(r, 150));

    const checkedMember = await dbGet(`SELECT * FROM community_members WHERE member_id = 'TEST-HTTP-01'`);
    assert(checkedMember && checkedMember.attendance_count >= 1, `Attendance count incremented (now: ${checkedMember?.attendance_count})`);

    // Clean up
    await dbRun(`DELETE FROM community_members WHERE member_id IN ('TEST-HTTP-01', 'TEST-HTTP-02')`);
    await dbRun(`DELETE FROM bookings WHERE id = ?`, [bookingRes.data?.bookingId]);
    await dbRun(`DELETE FROM event_registrations WHERE id = ?`, [regRes.data?.registrationId]);
    await dbRun(`DELETE FROM events WHERE slug = 'test-enrich-event'`);

    console.log('\n======================================================');
    console.log(`Live HTTP Results: ${passed} Passed, ${failed} Failed`);
    console.log('======================================================\n');

    if (failed > 0) {
      process.exit(1);
    } else {
      console.log('🌟 ALL LIVE HTTP ENDPOINT AUTO-ENRICHMENT TESTS PASSED 100%!');
      process.exit(0);
    }
  } catch (err) {
    console.error('Fatal live HTTP test error:', err);
    process.exit(1);
  }
}

runLiveHttpTests();
