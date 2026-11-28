require('dotenv').config();
const puppeteer = require('puppeteer');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const { dbGet, dbAll } = require('../config/database');

const SCREENSHOT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const auditReport = {
  timestamp: new Date().toISOString(),
  pagesTested: [],
  issuesFound: [],
  performanceAndConsole: []
};

function generateOwnerToken(user) {
  const permissions = {
    dashboard: 'edit',
    bookings: 'edit',
    calendar: 'edit',
    events: 'edit',
    monthly_activities: 'edit',
    archive: 'edit',
    reviews: 'edit',
    bio: 'edit',
    halls: 'edit',
    settings: 'edit',
    team: 'edit',
    bookings_calendar: 'edit',
    events_forms: 'edit',
    digital_archive: 'edit',
    feedbacks: 'edit',
    bio_links: 'edit',
    halls_pricing: 'edit',
    settings_backup: 'edit',
    team_members: 'edit',
    audit: 'edit'
  };

  const payload = {
    id: user.id,
    name: 'محمد نور غشيم (Nur Beik)',
    email: user.email,
    role: 'superadmin',
    is_owner: 1,
    permissions
  };

  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
  return { token, user: payload };
}

async function runDeepAudit() {
  console.log('🚀 Starting Deep System Inventory & Human Inspection...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,960']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 960 });

  const consoleErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push({ url: page.url(), text: msg.text() });
    }
  });
  page.on('pageerror', err => {
    consoleErrors.push({ url: page.url(), text: err.toString() });
  });

  // ==========================================
  // 1. INVENTORY ITEM: index.html (Homepage)
  // ==========================================
  console.log('\n🔍 [1/8] Inspecting Homepage (index.html)...');
  await page.goto('http://localhost:3000/index.html', { waitUntil: 'networkidle0' });
  await sleep(1000);

  const indexCheck = await page.evaluate(() => {
    const brokenImages = Array.from(document.querySelectorAll('img')).filter(img => !img.complete || img.naturalWidth === 0).map(img => img.src);
    const hallButtons = document.querySelectorAll('.hall-card-lux button, .hall-card button, .btn-book-hall, [onclick*="openBookingModal"]');
    const faqs = document.querySelectorAll('.faq-item, .accordion-item');
    return {
      title: document.title,
      brokenImages,
      hallButtonsCount: hallButtons.length,
      faqsCount: faqs.length
    };
  });
  console.log('Homepage status:', indexCheck);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_1_homepage_full.png'), fullPage: true });

  // Test opening hall booking modal on index.html
  const modalOpened = await page.evaluate(() => {
    const btn = document.querySelector('button[onclick*="openBookingModal"]') || document.querySelector('.hall-card button');
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  });
  await sleep(800);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_2_homepage_booking_modal.png') });

  // ==========================================
  // 2. INVENTORY ITEM: book.html / booking.html
  // ==========================================
  console.log('\n🔍 [2/8] Inspecting Hall Booking Page (book.html)...');
  await page.goto('http://localhost:3000/book.html', { waitUntil: 'networkidle0' });
  await sleep(1000);

  const bookCheck = await page.evaluate(() => {
    const brokenImages = Array.from(document.querySelectorAll('img')).filter(img => !img.complete || img.naturalWidth === 0).map(img => img.src);
    const hallOptions = document.querySelectorAll('.hall-radio-card, .hall-select-card, input[name="hall"]');
    const submitBtn = document.querySelector('button[type="submit"]');
    return {
      title: document.title,
      brokenImages,
      hallOptionsCount: hallOptions.length,
      hasSubmitBtn: !!submitBtn
    };
  });
  console.log('Book page status:', bookCheck);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_3_book_page.png') });

  // ==========================================
  // 3. INVENTORY ITEM: pc-booking.html
  // ==========================================
  console.log('\n🔍 [3/8] Inspecting PC Booking Page (pc-booking.html)...');
  await page.goto('http://localhost:3000/pc-booking.html', { waitUntil: 'networkidle0' });
  await sleep(1000);

  const pcCheck = await page.evaluate(() => {
    const stations = Array.from(document.querySelectorAll('.station-card-3d')).map(c => ({
      id: c.dataset.stationId,
      disabled: c.classList.contains('is-disabled'),
      statusText: c.innerText.replace(/\s+/g, ' ')
    }));
    const dayChips = document.querySelectorAll('.day-chip');
    const nextBtn = document.getElementById('btn-step-1-next');
    return {
      stations,
      dayChipsCount: dayChips.length,
      nextBtnDisabled: nextBtn ? nextBtn.disabled : null
    };
  });
  console.log('PC Booking page status:', pcCheck);

  // Click available station (PC-01) and proceed to Step 2
  await page.evaluate(() => {
    const card = document.getElementById('card-station-PC-01');
    if (card) card.click();
  });
  await sleep(600);
  await page.evaluate(() => {
    const btn = document.getElementById('btn-step-1-next');
    if (btn && !btn.disabled) btn.click();
  });
  await sleep(800);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_4_pc_booking_steps.png') });

  // ==========================================
  // 4. INVENTORY ITEM: calendar.html
  // ==========================================
  console.log('\n🔍 [4/8] Inspecting Public Calendar (calendar.html)...');
  await page.goto('http://localhost:3000/calendar.html', { waitUntil: 'networkidle0' });
  await sleep(1000);

  const calCheck = await page.evaluate(() => {
    const viewButtons = document.querySelectorAll('.cal-view-btn, .view-mode-btn');
    const events = document.querySelectorAll('.cal-event, .calendar-event-pill, .day-cell');
    return {
      title: document.title,
      viewButtonsCount: viewButtons.length,
      eventsRendered: events.length
    };
  });
  console.log('Public Calendar status:', calCheck);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_5_public_calendar.png') });

  // ==========================================
  // 5. INVENTORY ITEM: bio.html
  // ==========================================
  console.log('\n🔍 [5/8] Inspecting Bio Page (bio.html)...');
  await page.goto('http://localhost:3000/bio.html', { waitUntil: 'networkidle0' });
  await sleep(1000);

  const bioCheck = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll('.bio-link-card, .bio-link-item, a.bio-link')).map(a => a.textContent.trim());
    return {
      title: document.title,
      linksCount: links.length,
      linksSample: links.slice(0, 4)
    };
  });
  console.log('Bio page status:', bioCheck);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_6_bio_page.png') });

  // ==========================================
  // 6. INVENTORY ITEM: builder.html
  // ==========================================
  console.log('\n🔍 [6/8] Inspecting Dynamic Form Builder (builder.html)...');
  await page.goto('http://localhost:3000/builder.html', { waitUntil: 'networkidle0' });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_7_builder_page.png') });

  // ==========================================
  // 7. INVENTORY ITEM: admin.html (Full Human Audit)
  // ==========================================
  console.log('\n🔍 [7/8] Deep Inspection of Admin Dashboard (admin.html)...');
  const noorUser = await dbGet(`SELECT * FROM admin_users WHERE LOWER(email) = 'nur.beik1237@gmail.com'`);
  const noorAuth = generateOwnerToken(noorUser);

  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((auth) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('adminToken', auth.token);
    localStorage.setItem('superAdminToken', auth.token);
    localStorage.setItem('admin_authenticated', 'true');
    localStorage.setItem('admin_username', auth.user.email);
    localStorage.setItem('adminEmail', auth.user.email);
    localStorage.setItem('adminRole', 'superadmin');
    localStorage.setItem('adminIsOwner', 'true');
    localStorage.setItem('admin_user_obj', JSON.stringify(auth.user));
    sessionStorage.setItem('majarra_admin_auth', 'true');
    sessionStorage.setItem('majarra_super_admin_auth', 'true');
    sessionStorage.setItem('adminRole', 'superadmin');
    sessionStorage.setItem('adminIsOwner', 'true');
  }, noorAuth);

  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle0' });
  await sleep(2000);

  // Tab 1: Hub
  console.log('  -> Testing Hub tab...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('hub'); });
  await sleep(1500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_8_admin_hub.png') });

  // Tab 2: Requests (Incoming Bookings)
  console.log('  -> Testing Requests tab...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('requests'); });
  await sleep(1500);
  const requestsCheck = await page.evaluate(() => {
    const rows = document.querySelectorAll('#bookingsTableBody tr');
    return { rowsCount: rows.length };
  });
  console.log('     Requests rows:', requestsCheck);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_9_admin_requests.png') });

  // Tab 3: PC Workstations
  console.log('  -> Testing PC stations tab...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('pc'); });
  await sleep(1500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_10_admin_pc_stations.png') });

  // Tab 4: Calendar
  console.log('  -> Testing Admin Calendar tab...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('calendar'); });
  await sleep(1500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_11_admin_calendar.png') });

  // Tab 5: Dynamic Events & Public Forms
  console.log('  -> Testing Dynamic Events tab...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('dynamicEvents'); });
  await sleep(1500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_12_admin_dynamic_events.png') });

  // Tab 6: Monthly Activities
  console.log('  -> Testing Monthly Activities tab...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('monthlyActivities'); });
  await sleep(1500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_13_admin_monthly_activities.png') });

  // Tab 7: Digital Archive (All 4 Sub-Tabs)
  console.log('  -> Testing Digital Archive tab & subtabs...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('archive'); });
  await sleep(1000);
  // Subtab 1: Bookings Archive
  await page.evaluate(() => { if (typeof switchArchiveSubTab === 'function') switchArchiveSubTab('bookings'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_14_admin_archive_bookings.png') });

  // Subtab 2: Events Archive
  await page.evaluate(() => { if (typeof switchArchiveSubTab === 'function') switchArchiveSubTab('events'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_15_admin_archive_events.png') });

  // Subtab 3: Official Community Members
  await page.evaluate(() => { if (typeof switchArchiveSubTab === 'function') switchArchiveSubTab('members'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_16_admin_archive_members.png') });

  // Subtab 4: Non-Members Archive
  await page.evaluate(() => { if (typeof switchArchiveSubTab === 'function') switchArchiveSubTab('nonmembers'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_17_admin_archive_nonmembers.png') });

  // Tab 8: Feedbacks
  console.log('  -> Testing Feedbacks tab...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('feedbacks'); });
  await sleep(1200);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_18_admin_feedbacks.png') });

  // Tab 9: Bio Links Manager
  console.log('  -> Testing Bio Links Manager tab...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('bio'); });
  await sleep(1200);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_19_admin_bio_manager.png') });

  // Tab 10: Settings (Pricing, Booking Fields, PC, Contact, Policies, Team, Audit)
  console.log('  -> Testing Settings master tabs...');
  await page.evaluate(() => { if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings'); });
  await sleep(1000);

  // Pricing
  await page.evaluate(() => { if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('pricing'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_20_settings_pricing.png') });

  // Booking Questions
  await page.evaluate(() => { if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('booking-fields'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_21_settings_booking_fields.png') });

  // PC Settings
  await page.evaluate(() => { if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('pc-settings'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_22_settings_pc.png') });

  // Official Contact
  await page.evaluate(() => { if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('contact'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_23_settings_contact.png') });

  // Policies
  await page.evaluate(() => { if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('policies'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_24_settings_policies.png') });

  // Team
  await page.evaluate(() => { if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('team'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_25_settings_team.png') });

  // Audit Logs
  await page.evaluate(() => { if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('audit'); });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_26_settings_audit_logs.png') });

  // ==========================================
  // 8. MOBILE VIEWPORT INSPECTION (390x844)
  // ==========================================
  console.log('\n🔍 [8/8] Inspecting Mobile Form Factor (iPhone 12/13/14)...');
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

  // Mobile Homepage
  await page.goto('http://localhost:3000/index.html', { waitUntil: 'networkidle0' });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_27_mobile_homepage.png') });

  // Mobile PC Booking
  await page.goto('http://localhost:3000/pc-booking.html', { waitUntil: 'networkidle0' });
  await sleep(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_28_mobile_pc_booking.png') });

  // Mobile Admin
  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle0' });
  await sleep(1500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_29_mobile_admin_hub.png') });

  // Test opening mobile sidebar drawer
  await page.evaluate(() => {
    const burger = document.getElementById('sidebar-toggle-btn') || document.querySelector('.mobile-burger-btn') || document.querySelector('[onclick*="toggleAdminSidebar"]');
    if (burger) burger.click();
  });
  await sleep(600);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'audit_30_mobile_admin_drawer.png') });

  await browser.close();

  console.log('\n==========================================================');
  console.log('📊 AUDIT SUMMARY:');
  console.log('Console Errors Detected:', consoleErrors.length);
  if (consoleErrors.length > 0) {
    console.log('Errors:', consoleErrors);
  }
  console.log('📸 30 Full Inspection Screenshots Saved in artifacts directory.');
  console.log('==========================================================');
}

runDeepAudit().catch(err => {
  console.error('❌ Deep audit failed:', err);
  process.exit(1);
});
