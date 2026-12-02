const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/modal_refinement';
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting Booking Details Modal Refinement E2E Test...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    // 1. Authenticate via API
    console.log('▶️ Authenticating via API...');
    const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
    });
    const loginData = await loginRes.json();
    assert.ok(loginData.success, 'Login must succeed');
    const token = loginData.token;

    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle2' });
    await page.evaluate((tok, usr) => {
      localStorage.setItem('adminToken', tok);
      localStorage.setItem('superAdminToken', tok);
      localStorage.setItem('admin_username', usr.email);
      localStorage.setItem('admin_role', usr.role);
      localStorage.setItem('adminUser', JSON.stringify(usr));
      localStorage.setItem('admin_user_obj', JSON.stringify(usr));
      window.currentLoggedAdminUser = usr;
      if (typeof showAdminDashboardView === 'function') showAdminDashboardView();
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('requests');
      if (typeof loadAdminBookings === 'function') loadAdminBookings();
    }, token, loginData.user);

    await new Promise(r => setTimeout(r, 2000));

    // Capture 01: Bookings table with entity classification pills
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '01_table_with_entity_pills.png'),
      fullPage: false
    });
    console.log('📸 Captured 01_table_with_entity_pills.png');

    // 2. Open Details Modal for MJR-2026-0001 (Volunteer Team / Youth Initiative)
    console.log('▶️ Opening Details Modal for MJR-2026-0001 (فريق تطوعي)...');
    await page.evaluate(() => {
      if (typeof showBookingDetailsModal === 'function') {
        showBookingDetailsModal('MJR-2026-0001');
      }
    });
    await new Promise(r => setTimeout(r, 600));

    const modalMetrics = await page.evaluate(() => {
      const modal = document.querySelector('#booking-details-modal .modal-box');
      const height = modal ? modal.offsetHeight : 0;
      const width = modal ? modal.offsetWidth : 0;
      const headerBadge = document.getElementById('dtl-header-entity-badge')?.innerText;
      const entityType = document.getElementById('dtl-entity-type')?.innerText;
      const organizer = document.getElementById('dtl-organizer-name')?.innerText;
      const executor = document.getElementById('dtl-executor-name')?.innerText;
      return { height, width, headerBadge, entityType, organizer, executor };
    });

    console.log('📋 Modal 0001 Metrics:', modalMetrics);
    assert.ok(modalMetrics.headerBadge.includes('فريق تطوعي') || modalMetrics.headerBadge.includes('مبادرة'), 'Header must mention volunteer team / initiative');
    assert.ok(modalMetrics.entityType.includes('فريق تطوعي') || modalMetrics.entityType.includes('مبادرة'), 'Entity type in card must mention volunteer team');
    assert.strictEqual(modalMetrics.organizer, 'محمد نور غشيم', 'Organizer name must be Nur');
    assert.ok(modalMetrics.height > 0 && modalMetrics.height <= 750, `Modal height must be <= 750px (was ${modalMetrics.height})`);

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '02_volunteer_compact_modal.png'),
      fullPage: false
    });
    console.log('📸 Captured 02_volunteer_compact_modal.png');

    // 3. Open Details Modal for MJR-2026-0002 (Institution / Organization)
    console.log('▶️ Opening Details Modal for MJR-2026-0002 (مؤسسة / منظمة)...');
    await page.evaluate(() => {
      if (typeof showBookingDetailsModal === 'function') {
        showBookingDetailsModal('MJR-2026-0002');
      }
    });
    await new Promise(r => setTimeout(r, 600));

    const modal2Metrics = await page.evaluate(() => {
      const headerBadge = document.getElementById('dtl-header-entity-badge')?.innerText;
      const entityType = document.getElementById('dtl-entity-type')?.innerText;
      const organizer = document.getElementById('dtl-organizer-name')?.innerText;
      const executor = document.getElementById('dtl-executor-name')?.innerText;
      return { headerBadge, entityType, organizer, executor };
    });

    console.log('📋 Modal 0002 Metrics:', modal2Metrics);
    assert.ok(modal2Metrics.headerBadge.includes('مؤسسة') || modal2Metrics.headerBadge.includes('منظمة'), 'Header must mention institution/org');
    assert.ok(modal2Metrics.entityType.includes('مؤسسة') || modal2Metrics.entityType.includes('منظمة'), 'Entity type must mention institution/org');
    assert.strictEqual(modal2Metrics.organizer, 'طارق الخالد', 'Organizer name must be Tariq');
    assert.strictEqual(modal2Metrics.executor, 'مجتمع تكوين التقني', 'Executor name must be Takween');

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '03_institution_compact_modal.png'),
      fullPage: false
    });
    console.log('📸 Captured 03_institution_compact_modal.png');

    console.log('\n🎉 ALL MODAL REFINEMENT & ENTITY TESTS PASSED WITH 100% SUCCESS!');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
