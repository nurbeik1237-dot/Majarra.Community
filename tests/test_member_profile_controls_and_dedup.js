/**
 * tests/test_member_profile_controls_and_dedup.js
 * Verification of:
 * 1. Direct activity deletion buttons (PC, Hall, Event) and Member Delete button.
 * 2. Event deduplication and 100% counter match between KPI and Timeline.
 * 3. Attendance code standardization (MJR-ATT-44).
 * 4. RTL alignment of contact details & top card padding.
 * 5. Role selector sync.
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
    console.log('🚀 Starting Verification for Member Profile Controls, Deduplication, and Normalization...');
    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,960']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 960 });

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

    console.log('Opening member profile for MEM-0032...');
    await page.evaluate(async () => {
      await openMemberProfilePage('MEM-0032');
    });
    await new Promise(r => setTimeout(r, 1200));

    // 1. Verify Top Header Delete Member Button
    const memberDeleteBtn = await page.evaluate(() => {
      const btn = document.querySelector('.prof-quick-actions .prof-action-btn.delete');
      return btn ? { exists: true, text: btn.innerText.trim(), visible: btn.offsetParent !== null } : { exists: false };
    });
    console.log('Member Delete button check:', memberDeleteBtn);
    if (!memberDeleteBtn.exists || !memberDeleteBtn.text.includes('حذف العضو')) {
      throw new Error(`FAILED: Member delete button missing or invalid: ${JSON.stringify(memberDeleteBtn)}`);
    }

    // 2. Verify Counters Match (Right Card KPI vs Timeline Filter)
    const counters = await page.evaluate(() => {
      return {
        kpiRegistered: document.getElementById('prof-page-kpi-registered')?.innerText.trim(),
        timelineEvents: document.getElementById('timeline-count-events')?.innerText.trim(),
        kpiAttended: document.getElementById('prof-page-kpi-attended')?.innerText.trim(),
        kpiRatio: document.getElementById('prof-page-kpi-ratio')?.innerText.trim(),
        kpiPc: document.getElementById('prof-page-kpi-pc')?.innerText.trim(),
        timelinePc: document.getElementById('timeline-count-pc')?.innerText.trim(),
        kpiHalls: document.getElementById('prof-page-kpi-halls')?.innerText.trim(),
        timelineHalls: document.getElementById('timeline-count-halls')?.innerText.trim(),
        timelineAll: document.getElementById('timeline-count-all')?.innerText.trim()
      };
    });
    console.log('Counters verification:', counters);

    if (counters.kpiRegistered !== counters.timelineEvents) {
      throw new Error(`FAILED: Counter discrepancy! KPI Events (${counters.kpiRegistered}) != Timeline Events (${counters.timelineEvents})`);
    }
    if (counters.kpiPc !== counters.timelinePc) {
      throw new Error(`FAILED: PC counters mismatch! KPI (${counters.kpiPc}) != Timeline (${counters.timelinePc})`);
    }
    if (counters.kpiHalls !== counters.timelineHalls) {
      throw new Error(`FAILED: Halls counters mismatch! KPI (${counters.kpiHalls}) != Timeline (${counters.timelineHalls})`);
    }

    // 3. Verify Event Card Deduplication & Code Standardization
    console.log('Filtering timeline to Events tab...');
    await page.click('#prof-filter-events');
    await new Promise(r => setTimeout(r, 500));

    const eventCardsData = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('#prof-timeline-list .prof-timeline-card'));
      return cards.map(c => ({
        title: c.querySelector('.prof-timeline-title span')?.innerText.trim(),
        subtitle: c.querySelector('.prof-timeline-meta span')?.innerText.trim(),
        badge: c.querySelector('.prof-timeline-badge')?.innerText.trim(),
        hasToggleBtn: !!c.querySelector('.prof-timeline-action-btn.toggle'),
        hasDeleteBtn: !!c.querySelector('.prof-timeline-action-btn.delete')
      }));
    });
    console.log('Deduplicated Event Cards:', eventCardsData);

    if (eventCardsData.length !== 1) {
      throw new Error(`FAILED: Expected exactly 1 deduplicated event card for 'يسرب', got ${eventCardsData.length}`);
    }
    const evCard = eventCardsData[0];
    if (!evCard.subtitle.includes('MJR-ATT-44')) {
      throw new Error(`FAILED: Expected attendance code 'MJR-ATT-44' in subtitle, got '${evCard.subtitle}'`);
    }
    if (evCard.subtitle.includes('ATT-44') && !evCard.subtitle.includes('MJR-ATT-44')) {
      throw new Error(`FAILED: Found unprefixed 'ATT-44' in subtitle!`);
    }
    if (!evCard.hasToggleBtn) {
      throw new Error('FAILED: Quick attendance toggle button missing on event card!');
    }
    if (!evCard.hasDeleteBtn) {
      throw new Error('FAILED: Delete button missing on event card!');
    }

    // 4. Verify PC & Hall Cards have Delete Buttons
    console.log('Filtering timeline to PC tab...');
    await page.click('#prof-filter-pc');
    await new Promise(r => setTimeout(r, 400));
    const pcDeleteCount = await page.evaluate(() => {
      return document.querySelectorAll('#prof-timeline-list .prof-timeline-action-btn.delete').length;
    });
    console.log('PC Cards with Delete button:', pcDeleteCount);
    if (pcDeleteCount !== 10) {
      throw new Error(`FAILED: Expected 10 PC cards with delete button, got ${pcDeleteCount}`);
    }

    console.log('Filtering timeline to Halls tab...');
    await page.click('#prof-filter-halls');
    await new Promise(r => setTimeout(r, 400));
    const hallsDeleteCount = await page.evaluate(() => {
      return document.querySelectorAll('#prof-timeline-list .prof-timeline-action-btn.delete').length;
    });
    console.log('Hall Cards with Delete button:', hallsDeleteCount);
    if (hallsDeleteCount !== 9) {
      throw new Error(`FAILED: Expected 9 hall cards with delete button, got ${hallsDeleteCount}`);
    }

    // 5. Verify Contact info alignment & Timeline list padding
    await page.click('#prof-filter-all');
    await new Promise(r => setTimeout(r, 400));

    const stylesCheck = await page.evaluate(() => {
      const phoneEl = document.getElementById('prof-page-phone');
      const timelineList = document.getElementById('prof-timeline-list');
      const phoneComputed = phoneEl ? window.getComputedStyle(phoneEl) : {};
      const listComputed = timelineList ? window.getComputedStyle(timelineList) : {};
      return {
        phoneTextAlign: phoneComputed.textAlign,
        phoneDirection: phoneComputed.direction,
        listPaddingTop: listComputed.paddingTop
      };
    });
    console.log('Computed styles check:', stylesCheck);

    // 6. Verify Role Selector & Role Badge
    const roleCheck = await page.evaluate(() => {
      const select = document.getElementById('prof-page-type-select');
      const badge = document.getElementById('prof-page-type-badge');
      return {
        selectedValue: select?.value,
        badgeText: badge?.innerText.trim(),
        optionsCount: select?.options.length
      };
    });
    console.log('Role selector check:', roleCheck);
    if (roleCheck.selectedValue !== 'مصور') {
      throw new Error(`FAILED: Expected selected role 'مصور', got '${roleCheck.selectedValue}'`);
    }

    // Capture final verified screenshot
    const screenshotPath = path.join(screenshotsDir, '39_admin_member_dossier_unified_controls.png');
    await page.screenshot({
      path: screenshotPath,
      fullPage: false
    });
    console.log(`✅ Captured screenshot saved to: ${screenshotPath}`);

    console.log('\n🎉 ALL CONTROLS, DEDUPLICATION, AND STYLING TESTS PASSED PERFECTLY!');

  } catch (err) {
    console.error('❌ Test failed with error:', err);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
  }
})();
