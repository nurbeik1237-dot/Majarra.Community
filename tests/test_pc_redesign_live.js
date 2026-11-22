const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const ARTIFACTS_DIR = path.join(__dirname, '..', 'screenshots');
if (!fs.existsSync(ARTIFACTS_DIR)) fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting PC Redesign Live E2E Verification...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-web-security']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log(' [Browser Console Error]:', msg.text());
    }
  });
  page.on('pageerror', err => {
    console.error(' [Page Error]:', err.message);
    errors.push(err.message);
  });
  page.on('dialog', async dialog => {
    console.log(' [Page Alert Dialog]:', dialog.message());
    await dialog.dismiss();
  });

  try {
    // -------------------------------------------------------------
    // 1. DESKTOP FLOW: Step 1 (Workstation Selection & 3D Isometric)
    // -------------------------------------------------------------
    console.log('\n--- 1. Desktop Flow: Step 1 Workstation Selection ---');
    await page.goto('http://localhost:3000/book-pc.html', { waitUntil: 'networkidle2' });

    // Verify Step 1 is active
    const isStep1Active = await page.evaluate(() => {
      const p1 = document.getElementById('step-panel-1');
      return p1 && p1.classList.contains('is-active');
    });
    console.log('Step 1 active:', isStep1Active);
    if (!isStep1Active) throw new Error('Expected Step 1 to be active on load');

    // Verify Next button in Step 1 is disabled initially
    const isNextDisabledInitial = await page.evaluate(() => {
      const btn = document.getElementById('btn-step-1-next');
      return btn && btn.disabled;
    });
    console.log('Step 1 Next button disabled initially:', isNextDisabledInitial);
    if (!isNextDisabledInitial) throw new Error('Expected Next button to be disabled before selecting station');

    // Verify tech specs boxes are removed completely
    const hasOldSpecs = await page.evaluate(() => {
      return !!document.getElementById('specs-grid-display');
    });
    console.log('Old specs boxes removed:', !hasOldSpecs);
    if (hasOldSpecs) throw new Error('Old specs boxes should be completely removed');

    // Wait for availability and stations to render
    await new Promise(r => setTimeout(r, 600));

    // Select PC-02
    console.log('Selecting station PC-02...');
    await page.evaluate(() => {
      const card = document.getElementById('card-station-PC-02');
      if (card) card.click();
    });
    await new Promise(r => setTimeout(r, 300));

    const isNextEnabled = await page.evaluate(() => {
      const btn = document.getElementById('btn-step-1-next');
      return btn && !btn.disabled;
    });
    console.log('Step 1 Next button enabled after selection:', isNextEnabled);
    if (!isNextEnabled) throw new Error('Expected Next button to enable after choosing station');

    // Screenshot Step 1
    const s1Path = path.join(ARTIFACTS_DIR, '01_pc_redesign_step1_desktop.png');
    await page.screenshot({ path: s1Path });
    console.log('📸 Step 1 Desktop screenshot saved to:', s1Path);

    // -------------------------------------------------------------
    // 2. DESKTOP FLOW: Step 2 (Date, Duration & Slots)
    // -------------------------------------------------------------
    console.log('\n--- 2. Desktop Flow: Step 2 Date & Time ---');
    await page.evaluate(() => {
      document.getElementById('btn-step-1-next').click();
    });
    await new Promise(r => setTimeout(r, 400));

    const isStep2Active = await page.evaluate(() => {
      const p2 = document.getElementById('step-panel-2');
      return p2 && p2.classList.contains('is-active');
    });
    console.log('Step 2 active:', isStep2Active);
    if (!isStep2Active) throw new Error('Expected Step 2 to be active');

    // Verify Weekdays only (Monday to Friday, no weekends)
    const dayChips = await page.evaluate(() => {
      const chips = document.querySelectorAll('.day-chip');
      return Array.from(chips).map(c => c.innerText.replace(/\n/g, ' '));
    });
    console.log('Weekdays rendered in strip:', dayChips.length, dayChips.slice(0, 4));
    const hasWeekends = dayChips.some(d => d.includes('السبت') || d.includes('الأحد'));
    console.log('Weekends strictly excluded:', !hasWeekends);
    if (hasWeekends) throw new Error('Weekends should not appear in working days strip');

    // Select 2 Hours Duration
    console.log('Selecting duration: 2 hours...');
    await page.evaluate(() => {
      const d2 = document.querySelector('.duration-capsule[data-duration="2"]');
      if (d2) d2.click();
    });
    await new Promise(r => setTimeout(r, 300));

    // Pick an available time slot
    console.log('Picking available time slot...');
    const pickedSlot = await page.evaluate(() => {
      const chips = Array.from(document.querySelectorAll('.slot-chip:not(.is-disabled)'));
      const slot14 = chips.find(c => c.innerText.trim() === '14:00');
      const target = slot14 || chips[0];
      if (target) {
        target.click();
        return target.innerText.trim();
      }
      return null;
    });
    console.log('Picked slot:', pickedSlot);
    if (!pickedSlot) throw new Error('No available slot found to pick');
    await new Promise(r => setTimeout(r, 300));

    // Verify Step 2 Next button enabled
    const isStep2NextEnabled = await page.evaluate(() => {
      const btn = document.getElementById('btn-step-2-next');
      return btn && !btn.disabled;
    });
    console.log('Step 2 Next button enabled:', isStep2NextEnabled);
    if (!isStep2NextEnabled) throw new Error('Expected Step 2 Next button to be enabled after selecting slot');

    // Screenshot Step 2
    const s2Path = path.join(ARTIFACTS_DIR, '02_pc_redesign_step2_desktop.png');
    await page.screenshot({ path: s2Path });
    console.log('📸 Step 2 Desktop screenshot saved to:', s2Path);

    // -------------------------------------------------------------
    // 3. DESKTOP FLOW: Step 3 (Summary & Form Submission)
    // -------------------------------------------------------------
    console.log('\n--- 3. Desktop Flow: Step 3 Confirmation & Submit ---');
    await page.evaluate(() => {
      document.getElementById('btn-step-2-next').click();
    });
    await new Promise(r => setTimeout(r, 400));

    const isStep3Active = await page.evaluate(() => {
      const p3 = document.getElementById('step-panel-3');
      return p3 && p3.classList.contains('is-active');
    });
    console.log('Step 3 active:', isStep3Active);
    if (!isStep3Active) throw new Error('Expected Step 3 to be active');

    // Verify Summary Strip values
    const summaryText = await page.evaluate(() => {
      const st = document.getElementById('summary-station-label')?.innerText || '';
      const dt = document.getElementById('summary-date-label')?.innerText || '';
      const tm = document.getElementById('summary-time-label')?.innerText || '';
      return { station: st, date: dt, time: tm };
    });
    console.log('Summary strip displayed:', summaryText);
    if (!summaryText.station.includes('PC-02')) {
      throw new Error('Expected summary strip to show PC-02');
    }

    // Fill contact details
    console.log('Filling applicant details...');
    await page.evaluate(() => {
      const nameInput = document.getElementById('pc-user-name');
      const waInput = document.getElementById('pc-user-whatsapp');
      nameInput.value = 'م. سامي العمر';
      waInput.value = '05000000007';
      if (typeof formatAndValidatePhone === 'function') {
        formatAndValidatePhone(waInput);
      }
    });

    // Screenshot Step 3
    const s3Path = path.join(ARTIFACTS_DIR, '03_pc_redesign_step3_desktop.png');
    await page.screenshot({ path: s3Path });
    console.log('📸 Step 3 Desktop screenshot saved to:', s3Path);

    // Submit Booking Request
    console.log('Submitting Booking Request on Desktop...');
    await page.evaluate(() => {
      const submitBtn = document.getElementById('btn-submit-pc-booking');
      if (submitBtn) submitBtn.click();
    });

    // Wait for submission response and modal
    await new Promise(r => setTimeout(r, 1500));

    const isPassModalOpen = await page.evaluate(() => {
      const modal = document.getElementById('passModal');
      const code = document.getElementById('pass-code-val')?.innerText || '';
      return {
        open: modal && modal.style.display === 'flex',
        code: code
      };
    });
    console.log('Digital Pass Modal open:', isPassModalOpen);
    if (!isPassModalOpen.open || !isPassModalOpen.code.startsWith('MJR-PC-')) {
      throw new Error('Expected Digital Pass Modal to open with valid MJR-PC-XXXX code');
    }
    console.log('✅ PASS: Booking created successfully! Reference Code:', isPassModalOpen.code);

    const s6Path = path.join(ARTIFACTS_DIR, '06_pc_redesign_pass_modal_desktop.png');
    await page.screenshot({ path: s6Path });
    console.log('📸 Digital Pass Modal screenshot saved to:', s6Path);

    // -------------------------------------------------------------
    // 4. MOBILE VIEWPORT FLOW (375x812 on dedicated page)
    // -------------------------------------------------------------
    console.log('\n--- 4. Mobile Viewport Flow (375x812) ---');
    const mobilePage = await browser.newPage();
    await mobilePage.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });
    await mobilePage.goto('http://localhost:3000/book-pc.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // Capture Step 1 on Mobile
    const s5Path = path.join(ARTIFACTS_DIR, '05_pc_redesign_step1_mobile_375.png');
    await mobilePage.screenshot({ path: s5Path });
    console.log('📸 Step 1 Mobile screenshot saved to:', s5Path);

    // Advance to Step 2 and Step 3 on Mobile
    await mobilePage.evaluate(() => {
      selectStation('PC-01');
      goToStep(2);
      const chips = Array.from(document.querySelectorAll('.slot-chip:not(.is-disabled)'));
      if (chips[0]) chips[0].click();
      goToStep(3);
      document.getElementById('pc-user-name').value = 'د. منى الهاشمي';
      const wa = document.getElementById('pc-user-whatsapp');
      wa.value = '05333333333';
      formatAndValidatePhone(wa);
    });
    await new Promise(r => setTimeout(r, 400));

    // Capture Step 3 on Mobile
    const s4Path = path.join(ARTIFACTS_DIR, '04_pc_redesign_step3_mobile_375.png');
    await mobilePage.screenshot({ path: s4Path });
    console.log('📸 Step 3 Mobile screenshot saved to:', s4Path);

    await mobilePage.close();

    console.log('\n🎉 ALL PC REDESIGN TESTS PASSED WITH 100% SUCCESS!');
  } catch (err) {
    console.error('\n❌ PC Redesign Test Failed:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
