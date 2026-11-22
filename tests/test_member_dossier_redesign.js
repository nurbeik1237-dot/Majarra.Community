/**
 * tests/test_member_dossier_redesign.js
 * Automated verification of the Executive Dossier (Split Layout) Member Profile Redesign.
 */

const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');

(async () => {
  const screenshotsDir = path.resolve(__dirname, '..', '..', '..', '..', 'brain', 'f5b59c32-41d2-4b2b-b8ab-cee5b44431db', 'screenshots');
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  let browser;
  try {
    console.log('🚀 Starting Automated Verification for Member Profile Executive Dossier Redesign...');
    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,960']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 960 });

    // Superadmin Auth Token
    const token = jwt.sign(
      { id: 1, email: 'nur.beik1237@gmail.com', role: 'superadmin' },
      'majarra_super_secret_jwt_key_2026',
      { expiresIn: '2h' }
    );

    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle0' });
    await page.evaluate((tok) => {
      localStorage.setItem('adminToken', tok);
      localStorage.setItem('superAdminToken', tok);
      localStorage.setItem('adminUser', JSON.stringify({ id: 1, email: 'nur.beik1237@gmail.com', role: 'superadmin' }));
    }, token);

    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle0' });

    console.log('Opening member profile for MEM-0032 (محمد غشيم)...');
    await page.evaluate(async () => {
      await openMemberProfilePage('MEM-0032');
    });
    await new Promise(r => setTimeout(r, 1000));

    // 1. Verify Top Breadcrumb Bar
    const backBtnText = await page.evaluate(() => document.querySelector('#admin-member-profile-view .majarra-back-btn span')?.innerText);
    const waHref = await page.evaluate(() => document.getElementById('prof-page-whatsapp-btn')?.href);
    console.log('Top bar back button text:', backBtnText);
    console.log('WhatsApp button link:', waHref);

    if (!backBtnText.includes('العودة لسجل المجتمع')) {
      throw new Error(`FAILED: Back button text expected 'العودة لسجل المجتمع', got '${backBtnText}'`);
    }

    // 2. Verify Right Column: Identity Card
    const cardData = await page.evaluate(() => {
      return {
        avatar: document.getElementById('prof-page-avatar')?.innerText.trim(),
        name: document.getElementById('prof-page-name')?.innerText.trim(),
        idBadge: document.getElementById('prof-page-id-badge')?.innerText.trim(),
        typeBadge: document.getElementById('prof-page-type-badge')?.innerText.trim(),
        phone: document.getElementById('prof-page-phone')?.innerText.trim(),
        email: document.getElementById('prof-page-email')?.innerText.trim(),
        joinDate: document.getElementById('prof-page-joindate')?.innerText.trim(),
        kpiRegistered: document.getElementById('prof-page-kpi-registered')?.innerText.trim(),
        kpiRatio: document.getElementById('prof-page-kpi-ratio')?.innerText.trim(),
        kpiPc: document.getElementById('prof-page-kpi-pc')?.innerText.trim(),
        kpiHalls: document.getElementById('prof-page-kpi-halls')?.innerText.trim(),
        statusVal: document.getElementById('prof-page-status-select')?.value,
        typeVal: document.getElementById('prof-page-type-select')?.value
      };
    });

    console.log('Member Identity Card data:', cardData);

    if (!cardData.name.includes('محمد غشيم')) {
      throw new Error(`FAILED: Member name mismatch: ${cardData.name}`);
    }
    if (cardData.idBadge !== 'MEM-0032') {
      throw new Error(`FAILED: Member ID mismatch: ${cardData.idBadge}`);
    }
    if (!cardData.avatar) {
      throw new Error('FAILED: Avatar initials missing!');
    }
    if (parseInt(cardData.kpiPc, 10) !== 10) {
      throw new Error(`FAILED: Expected 10 PC sessions, got ${cardData.kpiPc}`);
    }
    if (parseInt(cardData.kpiHalls, 10) !== 9) {
      throw new Error(`FAILED: Expected 9 hall bookings, got ${cardData.kpiHalls}`);
    }

    // 3. Verify Left Column: Unified Activity Timeline
    const filterCounts = await page.evaluate(() => {
      return {
        all: document.getElementById('timeline-count-all')?.innerText.trim(),
        events: document.getElementById('timeline-count-events')?.innerText.trim(),
        pc: document.getElementById('timeline-count-pc')?.innerText.trim(),
        halls: document.getElementById('timeline-count-halls')?.innerText.trim(),
      };
    });
    console.log('Timeline filter pill counts:', filterCounts);

    const initialCardsCount = await page.evaluate(() => {
      return document.querySelectorAll('#prof-timeline-list .prof-timeline-card').length;
    });
    console.log('Initial total timeline cards count (All):', initialCardsCount);

    if (initialCardsCount !== 22) {
      throw new Error(`FAILED: Expected 22 total timeline cards, found ${initialCardsCount}`);
    }

    // Capture Overview Screenshot
    await page.screenshot({
      path: path.join(screenshotsDir, '37_admin_member_profile_dossier_overview.png'),
      fullPage: false
    });
    console.log('✅ Captured screenshot: 37_admin_member_profile_dossier_overview.png');

    // 4. Test Filtering by PC Workstations
    console.log('Filtering timeline by PC Workstations...');
    await page.click('#prof-filter-pc');
    await new Promise(r => setTimeout(r, 400));

    const pcCardsCount = await page.evaluate(() => {
      return document.querySelectorAll('#prof-timeline-list .prof-timeline-card').length;
    });
    console.log('PC filtered cards count:', pcCardsCount);
    if (pcCardsCount !== 10) {
      throw new Error(`FAILED: Expected 10 PC cards after filter, got ${pcCardsCount}`);
    }

    // Capture Filtered PC Screenshot
    await page.screenshot({
      path: path.join(screenshotsDir, '38_admin_member_profile_dossier_filtered_pc.png'),
      fullPage: false
    });
    console.log('✅ Captured screenshot: 38_admin_member_profile_dossier_filtered_pc.png');

    // 5. Test Filtering by Halls
    console.log('Filtering timeline by Hall Bookings...');
    await page.click('#prof-filter-halls');
    await new Promise(r => setTimeout(r, 400));

    const hallCardsCount = await page.evaluate(() => {
      return document.querySelectorAll('#prof-timeline-list .prof-timeline-card').length;
    });
    console.log('Halls filtered cards count:', hallCardsCount);
    if (hallCardsCount !== 9) {
      throw new Error(`FAILED: Expected 9 hall cards after filter, got ${hallCardsCount}`);
    }

    // 6. Test Filtering by Events & Attendance
    console.log('Filtering timeline by Events & Attendance...');
    await page.click('#prof-filter-events');
    await new Promise(r => setTimeout(r, 400));

    const eventCardsCount = await page.evaluate(() => {
      return document.querySelectorAll('#prof-timeline-list .prof-timeline-card').length;
    });
    console.log('Events filtered cards count:', eventCardsCount);
    if (eventCardsCount !== 3) {
      throw new Error(`FAILED: Expected 3 event/attendance cards after filter, got ${eventCardsCount}`);
    }

    console.log('\n🎉 ALL TESTS PASSED WITH 100% SUCCESS!');

  } catch (err) {
    console.error('❌ Test failed with error:', err);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
  }
})();
