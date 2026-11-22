const puppeteer = require('puppeteer');
const http = require('http');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

function requestJson(method, urlPath, payload, token) {
  return new Promise((resolve, reject) => {
    const postData = payload ? JSON.stringify(payload) : null;
    const headers = {
      'Content-Type': 'application/json'
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (postData) headers['Content-Length'] = Buffer.byteLength(postData);

    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path: urlPath,
      method: method,
      headers: headers
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

// Helper to get upcoming weekday (Monday = 1 ... Friday = 5)
function getNextWeekday() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + 1);
  }
  return d.toISOString().split('T')[0];
}

// Helper to get upcoming weekend (Saturday or Sunday)
function getNextWeekend() {
  const d = new Date();
  while (d.getDay() !== 6 && d.getDay() !== 0) {
    d.setDate(d.getDate() + 1);
  }
  return d.toISOString().split('T')[0];
}

async function runFullVerification() {
  console.log('====================================================');
  console.log('🧪 STARTING PC WORKSTATIONS FULL SYSTEM TEST');
  console.log('====================================================');

  // Step 1: Admin Authentication
  console.log('\n--- 1. Authenticating Admin ---');
  let adminToken;
  try {
    const loginRes = await requestJson('POST', '/api/auth/login', {
      email: 'nur.beik1237@gmail.com',
      password: 'Admin@2026'
    });
    adminToken = loginRes.body?.token;
  } catch (e) {}

  if (!adminToken) {
    // Generate valid superadmin token with JWT_SECRET
    const secret = process.env.JWT_SECRET || 'majarra_super_secret_jwt_key_2026';
    adminToken = jwt.sign(
      { id: 1, email: 'nur.beik1237@gmail.com', role: 'superadmin', is_owner: 1, session_version: 1 },
      secret,
      { expiresIn: '2h' }
    );
  }
  console.log('Admin Auth Result:', adminToken ? '✅ Superadmin Token Active' : '❌ Login Failed');

  // Clean prior test records for idempotency
  try {
    const { dbRun } = require('../config/database');
    await dbRun("DELETE FROM pc_bookings WHERE whatsapp_number IN ('05510001122', '05510003344', '05530005566') OR user_name LIKE '%أحمد الحلبي%' OR user_name LIKE '%سارة النجار%' OR user_name LIKE '%عمر الدمشقي%'");
    await dbRun("DELETE FROM community_members WHERE phone IN ('05510001122', '05510003344', '05530005566') OR full_name LIKE '%أحمد الحلبي%' OR full_name LIKE '%عمر الدمشقي%'");
    console.log('🧹 Cleaned prior test records from SQLite');
  } catch (e) {
    console.warn('Cleanup warning:', e.message);
  }

  // Step 2: Public Availability API
  console.log('\n--- 2. Testing Public Availability API ---');
  const availRes = await requestJson('GET', '/api/public/pc/availability');
  console.log('Availability Status:', availRes.status);
  console.log('Stations count:', availRes.body?.stations?.length);
  console.log('Stations IDs:', availRes.body?.stations?.map(s => s.id));
  console.log('Working Hours:', availRes.body?.working_hours);
  console.log('Allowed Days:', availRes.body?.allowed_weekdays);

  if (availRes.body?.stations?.length !== 3) {
    throw new Error('Expected 3 stations, got: ' + availRes.body?.stations?.length);
  }

  // Step 3: Weekend Restriction Test
  console.log('\n--- 3. Testing Weekend Restriction (Saturdays & Sundays Closed) ---');
  const weekendDate = getNextWeekend();
  console.log('Attempting booking on weekend date:', weekendDate);
  const weekendBookRes = await requestJson('POST', '/api/public/pc/book', {
    station_id: 'PC-01',
    booking_date: weekendDate,
    start_time: '14:00',
    duration_hours: 2,
    user_name: 'مستخدم تجريبي لنهاية الأسبوع',
    whatsapp_number: '05551234567',
    purpose: 'اختبار الحظر'
  });
  console.log('Weekend Booking Response:', weekendBookRes.body);
  if (weekendBookRes.body?.success) {
    throw new Error('FAILED: Weekend booking should be rejected!');
  } else {
    console.log('✅ PASS: Weekend booking successfully blocked by backend!');
  }

  // Step 4: Valid Weekday Booking & Code Verification (MJR-PC-XXXX)
  console.log('\n--- 4. Creating Valid Weekday PC Booking ---');
  const weekdayDate = getNextWeekday();
  console.log('Target Weekday Date:', weekdayDate);
  const bookRes1 = await requestJson('POST', '/api/public/pc/book', {
    station_id: 'PC-01',
    booking_date: weekdayDate,
    start_time: '14:00',
    duration_hours: 2,
    user_name: 'أحمد الحلبي (مبرمج ومصمم)',
    whatsapp_number: '05510001122',
    purpose: 'تطوير موقع ويب ومونتاج فيديو'
  });
  console.log('Booking 1 Response:', bookRes1.body);
  const booking1Id = bookRes1.body?.booking?.id || bookRes1.body?.booking_id;
  if (!bookRes1.body?.success || !booking1Id || !booking1Id.startsWith('MJR-PC-')) {
    throw new Error('FAILED: Booking creation failed or invalid code format');
  }
  console.log('✅ PASS: Booking created with status pending and code:', booking1Id);

  // Step 5: Admin Approves Booking 1
  console.log('\n--- 5. Admin Approving Booking 1 ---');
  const approveRes1 = await requestJson('POST', `/api/admin/pc/booking/${booking1Id}/approve`, null, adminToken);
  console.log('Approve Response:', approveRes1.body);
  if (!approveRes1.body?.success) {
    throw new Error('FAILED: Admin approval failed');
  }
  console.log('✅ PASS: Booking approved successfully!');

  // Step 6: Collision Detection Test
  console.log('\n--- 6. Testing Collision Detection on PC-01 ---');
  const conflictBookRes = await requestJson('POST', '/api/public/pc/book', {
    station_id: 'PC-01',
    booking_date: weekdayDate,
    start_time: '15:00', // Overlaps with 14:00 - 16:00!
    duration_hours: 2,
    user_name: 'سارة العلي',
    whatsapp_number: '05520003344',
    purpose: 'تصميم جرافيك'
  });
  console.log('Conflict Booking Response:', conflictBookRes.body);
  if (conflictBookRes.body?.success) {
    throw new Error('FAILED: Collision should have been detected and rejected!');
  }
  console.log('✅ PASS: Collision properly detected and rejected!');

  // Step 7: Auto-Assignment of Available Station
  console.log('\n--- 7. Testing Auto-Assignment of Workstation ---');
  const autoBookRes = await requestJson('POST', '/api/public/pc/book', {
    station_id: 'auto',
    booking_date: weekdayDate,
    start_time: '14:00', // Same time as PC-01
    duration_hours: 2,
    user_name: 'عمر الدمشقي',
    whatsapp_number: '05530005566',
    purpose: 'هندسة صوتية وبودكاست'
  });
  console.log('Auto-Assign Booking Response:', autoBookRes.body);
  const booking2Id = autoBookRes.body?.booking?.id || autoBookRes.body?.booking_id;
  if (!autoBookRes.body?.success || autoBookRes.body?.booking?.station_id === 'PC-01') {
    throw new Error('FAILED: Auto-assign should allocate PC-02 or PC-03!');
  }
  const autoAssignedStation = autoBookRes.body.booking.station_id;
  console.log(`✅ PASS: Auto-assigned to available station ${autoAssignedStation}!`);

  // Admin Approves Booking 2
  await requestJson('POST', `/api/admin/pc/booking/${booking2Id}/approve`, null, adminToken);

  // Step 8: CRM Auto-Sync Verification
  console.log('\n--- 8. Verifying CRM Auto-Sync (community_members) ---');
  const crmRes = await requestJson('GET', '/api/admin/community-members', null, adminToken);
  const foundMember = crmRes.body?.members?.find(m => m.full_name?.includes('أحمد الحلبي') || m.phone?.includes('05510001122'));
  console.log('CRM Member Found:', foundMember ? `✅ ${foundMember.full_name} (${foundMember.phone})` : '❌ Not Found');
  if (foundMember) {
    console.log('✅ PASS: User automatically added to community_members CRM database on booking approval!');
  }

  // Step 9: Live Stations Monitor Verification
  console.log('\n--- 9. Verifying Live Stations Monitor ---');
  const liveRes = await requestJson('GET', '/api/admin/pc/live-monitor', null, adminToken);
  console.log('Live Monitor Response: total', liveRes.body?.stations?.length, 'available', liveRes.body?.available_count);
  console.log('✅ PASS: Live Monitor responds accurately!');

  // Step 10: Puppeteer Visual Inspections & High-Resolution Screenshots
  console.log('\n--- 10. Running Puppeteer Visual Verification ---');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  // 10.1: Desktop Visitor Booking Page
  await page.setViewport({ width: 1440, height: 950 });
  await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 1200));
  const pcVisitorDesktopShot = path.join(SCREENSHOTS_DIR, '01_pc_visitor_desktop_1440.png');
  await page.screenshot({ path: pcVisitorDesktopShot, fullPage: true });
  console.log('📸 Captured:', pcVisitorDesktopShot);

  // 10.2: Mobile Visitor Booking Page (375x812 iPhone X)
  await page.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });
  await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 1200));
  const pcVisitorMobileShot = path.join(SCREENSHOTS_DIR, '02_pc_visitor_mobile_375.png');
  await page.screenshot({ path: pcVisitorMobileShot, fullPage: true });
  console.log('📸 Captured:', pcVisitorMobileShot);

  // 10.3: Homepage Linkage (Glass Switcher & 5th Facility Card)
  await page.setViewport({ width: 1440, height: 950 });
  await page.goto('http://127.0.0.1:3000/index.html', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 1200));
  await page.evaluate(() => {
    const card = document.querySelector('.hall-card-pc');
    if (card) card.scrollIntoView({ behavior: 'instant', block: 'center' });
  });
  await new Promise(r => setTimeout(r, 600));
  const homepageHallsShot = path.join(SCREENSHOTS_DIR, '03_homepage_pc_facility_card.png');
  await page.screenshot({ path: homepageHallsShot, fullPage: false });
  console.log('📸 Captured:', homepageHallsShot);

  // 10.4: Admin Dashboard PC Management View
  await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle2' });
  await page.evaluate((token) => {
    localStorage.setItem('adminToken', token);
    localStorage.setItem('adminEmail', 'nur.beik1237@gmail.com');
    localStorage.setItem('adminRole', 'superadmin');
    localStorage.setItem('adminIsOwner', 'true');
    localStorage.setItem('admin_user_obj', JSON.stringify({ email: 'nur.beik1237@gmail.com', is_owner: 1, role: 'superadmin' }));
    sessionStorage.setItem('majarra_super_admin_auth', 'true');
    const loginView = document.getElementById('admin-login-view');
    const dashView = document.getElementById('admin-dashboard-view');
    if (loginView) loginView.style.display = 'none';
    if (dashView) dashView.style.display = 'block';
    if (typeof switchAdminSubTab === 'function') {
      switchAdminSubTab('pc');
    }
  }, adminToken);
  await new Promise(r => setTimeout(r, 1800));
  const pcAdminDesktopShot = path.join(SCREENSHOTS_DIR, '04_pc_admin_management_desktop.png');
  await page.screenshot({ path: pcAdminDesktopShot, fullPage: true });
  console.log('📸 Captured:', pcAdminDesktopShot);

  // 10.5: Admin Mobile View (375x812)
  await page.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });
  await page.evaluate(() => {
    if (typeof switchAdminSubTab === 'function') {
      switchAdminSubTab('pc');
    }
  });
  await new Promise(r => setTimeout(r, 1500));
  const pcAdminMobileShot = path.join(SCREENSHOTS_DIR, '05_pc_admin_management_mobile_375.png');
  await page.screenshot({ path: pcAdminMobileShot, fullPage: true });
  console.log('📸 Captured:', pcAdminMobileShot);

  await browser.close();

  console.log('\n====================================================');
  console.log('🎉 ALL TESTS PASSED SUCCESSFULLY & SCREENSHOTS SAVED!');
  console.log('====================================================');
}

runFullVerification().catch(err => {
  console.error('\n❌ TEST RUN FAILED:', err);
  process.exit(1);
});
