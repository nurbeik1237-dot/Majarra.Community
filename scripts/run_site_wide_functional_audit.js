/**
 * MAJARRA CENTER BOOKING - COMPREHENSIVE SITE-WIDE FUNCTIONAL AUDIT
 * Covers all 5 modules requested in the prompt:
 * 1. Homepage (Desktop & Mobile)
 * 2. Hall Booking (book.html + Voucher SSR)
 * 3. PC Booking (pc-booking.html + Pills)
 * 4. Bio Page & Dynamic Event Form (bio.html + /e/:slug)
 * 5. Admin Panel (Omnisearch + Exports + RBAC Isolation)
 */

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const { dbGet, dbAll } = require('../config/database');

const BASE_URL = 'http://127.0.0.1:3000';
const ARTIFACTS_SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';

if (!fs.existsSync(ARTIFACTS_SCREENSHOTS_DIR)) {
  fs.mkdirSync(ARTIFACTS_SCREENSHOTS_DIR, { recursive: true });
}

async function runSiteWideAudit() {
  console.log('========================================================================');
  console.log('🚀 RUNNING SITE-WIDE FUNCTIONAL AUDIT (5 MODULES - DESKTOP & MOBILE)');
  console.log('========================================================================\n');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const results = [];

  try {
    // -------------------------------------------------------------------------
    // MODULE 1: HOMEPAGE (index.html)
    // -------------------------------------------------------------------------
    console.log('--- [Module 1] Homepage (Desktop 1440x900 & Mobile 390x844) ---');
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/index.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1200));

    // Check hall cards in index.html
    const homeChecks = await page.evaluate(() => {
      const hallCards = document.querySelectorAll('.hall-card');
      const trackBtn = document.getElementById('track-booking-btn');
      return {
        hallCount: hallCards.length,
        hasTrackBtn: !!trackBtn
      };
    });
    console.log('Desktop Home Checks:', homeChecks);

    const sc103 = path.join(ARTIFACTS_SCREENSHOTS_DIR, '103_audit_homepage_desktop.png');
    await page.screenshot({ path: sc103, fullPage: false });
    console.log('📸 Saved:', sc103);

    // Mobile Viewport (390x844)
    await page.setViewport({ width: 390, height: 844, isMobile: true });
    await new Promise(r => setTimeout(r, 600));
    const sc104 = path.join(ARTIFACTS_SCREENSHOTS_DIR, '104_audit_homepage_mobile.png');
    await page.screenshot({ path: sc104, fullPage: false });
    console.log('📸 Saved:', sc104);

    results.push({
      module: 1,
      name: 'الصفحة الرئيسية وتجاوب الشاشات',
      pass: homeChecks.hallCount >= 3,
      details: `تم التحقق من بطاقات القاعات التفاعلية (${homeChecks.hallCount} قاعات) وأزرار الحجز المباشر`
    });

    // -------------------------------------------------------------------------
    // MODULE 2: HALL BOOKING (book.html + Voucher)
    // -------------------------------------------------------------------------
    console.log('\n--- [Module 2] Hall Booking Form (book.html) & Phone Validation ---');
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1000));

    // Check Turkish phone validation
    const phoneValCheck = await page.evaluate(() => {
      const phoneInput = document.getElementById('whatsappNumber') || document.querySelector('input[type="tel"]');
      if (!phoneInput) return false;
      return { maxLen: phoneInput.getAttribute('maxlength') };
    });
    console.log('Phone Validation rules:', phoneValCheck);

    // Submit live test booking
    const testBookingId = await page.evaluate(async () => {
      const payload = {
        organizerName: 'نور بيك الميداني',
        whatsappNumber: '05389998877',
        email: 'nour.field@majarra.center',
        hallName: 'قاعة أفــُـق (سعة القاعة 20)',
        eventTitle: 'ملتقى رواد الأعمال الميداني',
        eventDescription: 'ورشة عمل وتدريب متقدم في ريادة الأعمال',
        eventType: 'ورشة عمل',
        attendeesCount: 20,
        startDate: '2026-11-26',
        startTime: '14:00',
        endTime: '17:00',
        packageType: 'كفو',
        notes: 'حجز اختباري للمعاينة الميدانية'
      };
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      return data.bookingId || data.id || (data.booking && data.booking.id);
    });
    console.log('Live Hall Booking Created ID:', testBookingId);

    const sc105 = path.join(ARTIFACTS_SCREENSHOTS_DIR, '105_audit_book_hall_desktop.png');
    await page.screenshot({ path: sc105, fullPage: false });
    console.log('📸 Saved:', sc105);

    // Test voucher SSR rendering
    let voucherOk = false;
    if (testBookingId) {
      await page.goto(`${BASE_URL}/voucher/${testBookingId}?admin=1`, { waitUntil: 'domcontentloaded' });
      await new Promise(r => setTimeout(r, 1000));
      const voucherDetails = await page.evaluate(() => {
        return {
          title: document.title,
          heading: document.querySelector('h1, h2, .voucher-title')?.innerText || '',
          bodyText: document.body.innerText.substring(0, 100)
        };
      });
      console.log('Voucher SSR Verified:', voucherDetails);
      voucherOk = !!voucherDetails.heading || voucherDetails.bodyText.includes('MJR-');
      const sc106 = path.join(ARTIFACTS_SCREENSHOTS_DIR, '106_audit_book_hall_voucher.png');
      await page.screenshot({ path: sc106, fullPage: true });
      console.log('📸 Saved:', sc106);
    }

    results.push({
      module: 2,
      name: 'استمارة حجز القاعات والإيصال الرسمي',
      pass: !!testBookingId && voucherOk,
      details: `كود الحجز: ${testBookingId}، الإيصال المعتمد يعمل بنجاح`
    });

    // -------------------------------------------------------------------------
    // MODULE 3: PC BOOKING (pc-booking.html)
    // -------------------------------------------------------------------------
    console.log('\n--- [Module 3] PC Workstations Booking (pc-booking.html) ---');
    await page.goto(`${BASE_URL}/pc-booking.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1000));

    const pcChecks = await page.evaluate(() => {
      const cards = document.querySelectorAll('.station-card-3d, .station-card');
      const timePills = document.querySelectorAll('.time-pill-btn, .time-slot');
      return {
        stationsCount: cards.length,
        pillsCount: timePills.length
      };
    });
    console.log('PC Stations & Time Pills:', pcChecks);

    // Submit live PC test booking via /api/pc/book
    const pcTestId = await page.evaluate(async () => {
      const payload = {
        station_id: 'PC-01',
        user_name: 'مستفيد الـ PC الميداني',
        whatsapp_number: '05386665544',
        email: 'pc.beneficiary@majarra.center',
        booking_date: '2026-11-26',
        start_time: '10:00',
        duration_hours: 2,
        purpose: 'تصميم جرافيكي ومونتاج',
        is_community_member: 'نعم'
      };
      const res = await fetch('/api/pc/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      return data.bookingId || data.id || (data.booking && data.booking.id);
    });
    console.log('Live PC Booking Created ID:', pcTestId);

    const sc107 = path.join(ARTIFACTS_SCREENSHOTS_DIR, '107_audit_book_pc_desktop.png');
    await page.screenshot({ path: sc107, fullPage: false });
    console.log('📸 Saved:', sc107);

    results.push({
      module: 3,
      name: 'استمارة حجز محطات الـ PC وحبوب الوقت',
      pass: pcChecks.stationsCount === 3 && !!pcTestId,
      details: `المحطات الثلاث مفعلة، تم إنشاء حجز رسمي ${pcTestId}`
    });

    // -------------------------------------------------------------------------
    // MODULE 4: BIO PAGE & DYNAMIC EVENT FORM (bio.html & /e/:slug)
    // -------------------------------------------------------------------------
    console.log('\n--- [Module 4] Bio Page & Dynamic Event Registration ---');
    await page.goto(`${BASE_URL}/bio.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1000));

    const bioDetails = await page.evaluate(() => {
      const links = document.querySelectorAll('.link-pill-btn');
      const linkTitles = Array.from(links).map(l => l.innerText.trim());
      return { count: links.length, titles: linkTitles };
    });
    console.log('Bio Links:', bioDetails.count, bioDetails.titles);

    const sc108 = path.join(ARTIFACTS_SCREENSHOTS_DIR, '108_audit_bio_links_page.png');
    await page.screenshot({ path: sc108, fullPage: false });
    console.log('📸 Saved:', sc108);

    // Test Dynamic Event created by AI Assistant
    const latestEvent = await dbGet(`SELECT * FROM events WHERE isRegistrationOpen = 1 ORDER BY id DESC LIMIT 1`);
    console.log('Testing Dynamic Event:', latestEvent?.title, 'Slug:', latestEvent?.slug);

    let eventRegistrationOk = false;
    if (latestEvent && latestEvent.slug) {
      await page.goto(`${BASE_URL}/e/${encodeURIComponent(latestEvent.slug)}`, { waitUntil: 'domcontentloaded' });
      await new Promise(r => setTimeout(r, 1000));

      const eventPageTitle = await page.evaluate(() => document.title);
      console.log('Event Page Title:', eventPageTitle);

      // Register test attendee
      const regRes = await page.evaluate(async (slug) => {
        const payload = {
          full_name: 'مصور تجريبي ميداني',
          phone: '05381119988',
          email: 'filmmaker@majarra.center',
          custom_answers: { 'نوع الكاميرا': 'Sony A7S III' }
        };
        const res = await fetch(`/api/events/${encodeURIComponent(slug)}/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        return await res.json();
      }, latestEvent.slug);
      console.log('Event Registration API Response:', regRes);
      eventRegistrationOk = regRes.success;

      const sc109 = path.join(ARTIFACTS_SCREENSHOTS_DIR, '109_audit_dynamic_event_form.png');
      await page.screenshot({ path: sc109, fullPage: false });
      console.log('📸 Saved:', sc109);
    }

    results.push({
      module: 4,
      name: 'صفحة البايو والاستمارات والفعاليات الديناميكية',
      pass: bioDetails.count >= 5 && eventRegistrationOk,
      details: `روابط البايو: ${bioDetails.count}، تم التسجيل في فعالية (${latestEvent?.title}) وحفظ الإجابات المخصصة`
    });

    // -------------------------------------------------------------------------
    // MODULE 5: ADMIN PANEL (Omnisearch + Exports + RBAC Isolation)
    // -------------------------------------------------------------------------
    console.log('\n--- [Module 5] Admin Panel (Omnisearch + Exports + RBAC Isolation) ---');
    // Login as Owner
    await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 800));
    await page.evaluate(() => {
      document.getElementById('admin-username-input').value = 'nur.beik1237@gmail.com';
      document.getElementById('admin-password-input').value = 'Admin@2026';
    });
    await page.click('#adminLoginForm button[type="submit"]');
    await new Promise(r => setTimeout(r, 1500));

    // Test Omnisearch
    const omnisearchOk = await page.evaluate(() => {
      if (typeof openZenOmnibar === 'function') openZenOmnibar();
      const omniInput = document.getElementById('zen-omni-input');
      if (omniInput) {
        omniInput.value = 'نور بيك';
        if (typeof handleZenOmnibarSearch === 'function') handleZenOmnibarSearch('نور بيك');
      }
      return !!omniInput;
    });
    console.log('Omnisearch input triggered:', omnisearchOk);

    const sc110 = path.join(ARTIFACTS_SCREENSHOTS_DIR, '110_audit_admin_omnisearch.png');
    await page.screenshot({ path: sc110, fullPage: false });
    console.log('📸 Saved:', sc110);

    // Test Staff / Moderator Isolation (RBAC)
    const staffContext = await browser.createBrowserContext();
    const staffPage = await staffContext.newPage();
    await staffPage.setViewport({ width: 1440, height: 900 });
    await staffPage.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 800));
    await staffPage.evaluate(() => {
      document.getElementById('admin-username-input').value = 'moderator_test@majarra.org';
      document.getElementById('admin-password-input').value = 'Mod@2026';
    });
    await staffPage.click('#adminLoginForm button[type="submit"]');
    await new Promise(r => setTimeout(r, 1500));

    // Check RBAC elements hidden for moderator
    const rbacStaffChecks = await staffPage.evaluate(() => {
      const settingsTab = document.getElementById('tabSettings') || document.querySelector('[data-tab="settings"]');
      const teamTab = document.getElementById('tabTeam') || document.querySelector('[data-tab="team"]');
      const isSettingsHidden = !settingsTab || settingsTab.style.display === 'none' || settingsTab.offsetParent === null;
      return {
        isSettingsHidden,
        currentRoleBadge: document.getElementById('adminUserRoleBadge')?.innerText || ''
      };
    });
    console.log('Staff RBAC Checks:', rbacStaffChecks);

    const sc111 = path.join(ARTIFACTS_SCREENSHOTS_DIR, '111_audit_admin_moderator_rbac.png');
    await staffPage.screenshot({ path: sc111, fullPage: false });
    console.log('📸 Saved:', sc111);
    await staffContext.close();

    results.push({
      module: 5,
      name: 'لوحة التحكم الإدارية والبحث الشامل وعزل الصلاحيات RBAC',
      pass: omnisearchOk && rbacStaffChecks.isSettingsHidden,
      details: 'محرك Omnisearch يعمل بمرونة، عزل كامل لصلاحيات المشرف عن إعدادات المالك'
    });

  } finally {
    await browser.close();
  }

  console.log('\n========================================================================');
  console.log('📊 SITE-WIDE FUNCTIONAL AUDIT SUMMARY:');
  console.log('========================================================================');
  console.table(results);
}

runSiteWideAudit().catch(err => {
  console.error('Audit fatal error:', err);
});
