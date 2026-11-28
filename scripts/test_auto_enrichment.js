/**
 * Test Suite: Automatic Member Identity Enrichment & Profile Completion
 * Majarra Center Booking & Digital Archive
 */

const { dbAll, dbGet, dbRun } = require('../config/database');
const { enrichOrRegisterMember, autoEnrichCommunityMembers } = require('../controllers/communityMembersController');

async function runTests() {
  console.log('🚀 Starting Comprehensive Automatic Member Enrichment Test Suite...\n');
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
    // Clean up test data if any
    await dbRun(`DELETE FROM community_members WHERE member_id LIKE 'TEST-MEM-%'`);
    await dbRun(`DELETE FROM event_registrations WHERE phone LIKE '053999999%' OR phone LIKE '053888888%'`);
    await dbRun(`DELETE FROM bookings WHERE whatsappNumber LIKE '053999999%' OR whatsappNumber LIKE '053888888%'`);

    // =========================================================================
    // TEST 1: Existing member missing email registers for event with email
    // =========================================================================
    console.log('--- TEST 1: Existing member missing email registers for event ---');
    const testPhone1 = '+905399999901';
    const testRawPhone1 = '05399999901';
    
    // Create pre-existing member with NO email
    await dbRun(`
      INSERT INTO community_members (member_id, full_name, full_name_tr, phone, email, membership_type, status, attendance_count)
      VALUES ('TEST-MEM-0001', 'أحمد التجريبي', '', ?, NULL, 'عضو مجتمع', 'active', 0)
    `, [testPhone1]);

    // Create a previous booking and registration for this member with dummy/missing email
    await dbRun(`
      INSERT INTO bookings (id, organizerName, executorName, entityType, eventType, hallName, eventTitle, attendeesCount, startDate, startTime, endTime, status, whatsappNumber, email)
      VALUES ('MJR-TEST-001', 'أحمد التجريبي', 'أحمد التجريبي', 'فرد مستقل', 'نشاط عام', 'قاعة أفق', 'حجز قديم', 15, '2026-10-01', '10:00', '12:00', 'accepted', ?, 'info@majarra.org')
    `, [testRawPhone1]);

    await dbRun(`
      INSERT INTO event_registrations (id, event_id, name, fullName, phone, email, event_title, status)
      VALUES (99901, 1, 'أحمد التجريبي', 'أحمد التجريبي', ?, '', 'فعالية قديمة', 'registered')
    `, [testRawPhone1]);

    // Now simulate registering for a new event where Ahmed provides his email:
    const newEmail = 'ahmed.tajreebi@majarra-test.com';
    await enrichOrRegisterMember({
      name: 'أحمد التجريبي',
      phone: testRawPhone1,
      email: newEmail,
      membershipType: 'مستفيد فعاليات',
      notes: 'تسجيل في: ورشة المونتاج المتقدم',
      source: 'event_registration'
    });

    const member1 = await dbGet(`SELECT * FROM community_members WHERE member_id = 'TEST-MEM-0001'`);
    assert(member1 && member1.email === newEmail, 'Member email in community_members was automatically backfilled with newEmail');
    assert(member1 && member1.full_name === 'أحمد التجريبي', 'Existing member full_name was preserved');

    // Verify cascade to previous booking and event registration
    const booking1 = await dbGet(`SELECT * FROM bookings WHERE id = 'MJR-TEST-001'`);
    assert(booking1 && booking1.email === newEmail, 'Past booking email was cascaded and updated from info@majarra.org to member email');

    const reg1 = await dbGet(`SELECT * FROM event_registrations WHERE id = 99901`);
    assert(reg1 && reg1.email === newEmail, 'Past event registration email was cascaded and updated to member email');

    // =========================================================================
    // TEST 2: Existing member missing phone books a hall with a new phone
    // =========================================================================
    console.log('\n--- TEST 2: Existing member missing phone books hall with new phone ---');
    const testEmail2 = 'nour.creator@majarra-test.com';
    const newPhone2 = '05388888802';
    const normalizedPhone2 = '+905388888802';

    // Create member with email but dummy/empty phone
    await dbRun(`
      INSERT INTO community_members (member_id, full_name, full_name_tr, phone, email, membership_type, status, attendance_count)
      VALUES ('TEST-MEM-0002', 'نور المبدع', '', '', ?, 'عضو مجتمع', 'active', 0)
    `, [testEmail2]);

    // Create past registration with dummy phone
    await dbRun(`
      INSERT INTO event_registrations (id, event_id, name, fullName, phone, email, event_title, status)
      VALUES (99902, 1, 'نور المبدع', 'نور المبدع', '', ?, 'معرض فني', 'registered')
    `, [testEmail2]);

    // Simulate booking submission
    await enrichOrRegisterMember({
      name: 'نور المبدع',
      phone: newPhone2,
      email: testEmail2,
      membershipType: 'حاجز قاعة',
      notes: 'حجز قاعة: استوديو الإبداع',
      source: 'hall_booking'
    });

    const member2 = await dbGet(`SELECT * FROM community_members WHERE member_id = 'TEST-MEM-0002'`);
    assert(member2 && member2.phone === normalizedPhone2, 'Member phone in community_members was automatically backfilled');
    assert(member2 && member2.email === testEmail2, 'Member email remained intact');

    const reg2 = await dbGet(`SELECT * FROM event_registrations WHERE id = 99902`);
    assert(reg2 && (reg2.phone === normalizedPhone2 || reg2.phone === newPhone2), 'Past event registration phone was cascaded and updated');

    // =========================================================================
    // TEST 3: Backfilling Turkish/Latin name from form questions
    // =========================================================================
    console.log('\n--- TEST 3: Backfilling Turkish/Latin name ---');
    const testPhone3 = '05399999903';
    await dbRun(`
      INSERT INTO community_members (member_id, full_name, full_name_tr, phone, email, membership_type, status)
      VALUES ('TEST-MEM-0003', 'سارة معمار', '', '+905399999903', 'sara@majarra-test.com', 'عضو مجتمع', 'active')
    `);

    await enrichOrRegisterMember({
      name: 'سارة معمار',
      nameTr: 'Sara Mimar',
      phone: testPhone3,
      email: 'sara@majarra-test.com',
      source: 'event_registration'
    });

    const member3 = await dbGet(`SELECT * FROM community_members WHERE member_id = 'TEST-MEM-0003'`);
    assert(member3 && member3.full_name_tr === 'Sara Mimar', 'Member full_name_tr was backfilled with Turkish name');

    // =========================================================================
    // TEST 4: Preservation Rule - Good data is NEVER overwritten by blank
    // =========================================================================
    console.log('\n--- TEST 4: Good data is NEVER overwritten by blank/null ---');
    await enrichOrRegisterMember({
      name: 'سارة معمار',
      phone: testPhone3,
      email: '', // Blank email
      nameTr: '', // Blank nameTr
      source: 'self_checkin'
    });

    const member4 = await dbGet(`SELECT * FROM community_members WHERE member_id = 'TEST-MEM-0003'`);
    assert(member4 && member4.email === 'sara@majarra-test.com', 'Existing email was NOT erased by blank submission');
    assert(member4 && member4.full_name_tr === 'Sara Mimar', 'Existing full_name_tr was NOT erased by blank submission');
    assert(member4 && member4.phone === '+905399999903', 'Existing phone was NOT erased');

    // =========================================================================
    // TEST 5: Automatic New Member Creation with Next Sequential ID
    // =========================================================================
    console.log('\n--- TEST 5: New Member Creation with Next Sequential ID ---');
    const brandNewPhone = '05388888805';
    const brandNewEmail = 'brand.new@majarra-test.com';

    const newMem = await enrichOrRegisterMember({
      name: 'طارق الزائر الجديد',
      nameTr: 'Tarik New Guest',
      phone: brandNewPhone,
      email: brandNewEmail,
      membershipType: 'مستفيد فعاليات',
      notes: 'تسجيل في فعالية التصوير',
      source: 'event_registration'
    });

    assert(newMem && newMem.member_id && newMem.member_id.startsWith('MEM-'), `New member created with ID: ${newMem?.member_id}`);
    assert(newMem && newMem.full_name === 'طارق الزائر الجديد', 'New member name matches');
    assert(newMem && newMem.email === brandNewEmail, 'New member email matches');
    assert(newMem && newMem.status === 'active', 'New member status is active');

    // Clean up created test records
    await dbRun(`DELETE FROM community_members WHERE member_id LIKE 'TEST-MEM-%' OR member_id = ?`, [newMem?.member_id]);
    await dbRun(`DELETE FROM event_registrations WHERE id IN (99901, 99902)`);
    await dbRun(`DELETE FROM bookings WHERE id = 'MJR-TEST-001'`);

    console.log('\n======================================================');
    console.log(`Results: ${passed} Passed, ${failed} Failed`);
    console.log('======================================================\n');

    if (failed > 0) {
      process.exit(1);
    } else {
      console.log('🎉 ALL AUTOMATIC IDENTITY ENRICHMENT TESTS PASSED PERFECTLY!');
      process.exit(0);
    }
  } catch (err) {
    console.error('Fatal error during test run:', err);
    process.exit(1);
  }
}

runTests();
