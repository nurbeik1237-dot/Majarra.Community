const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const ARTIFACTS_DIR = path.join(__dirname, '..', 'screenshots');
if (!fs.existsSync(ARTIFACTS_DIR)) fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting PC Luxury Static Simplification E2E Verification...');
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
    console.log('\n--- 1. Verification: Royal Header & Complete Breadcrumbs Removal ---');
    await page.goto('http://localhost:3000/pc-booking.html', { waitUntil: 'networkidle2' });

    // 1.1 Verify breadcrumbs bar (1-2-3) is completely removed
    const hasBreadcrumbs = await page.evaluate(() => {
      return !!document.querySelector('.pc-steps-bar') || !!document.querySelector('.pc-step-item');
    });
    console.log('Breadcrumbs bar (1-2-3) completely removed:', !hasBreadcrumbs);
    if (hasBreadcrumbs) throw new Error('Breadcrumbs bar (1-2-3) must be completely eliminated');

    // 1.2 Verify Royal Header
    const headerInfo = await page.evaluate(() => {
      const brandName = document.querySelector('.pc-brand-name')?.innerText?.trim();
      const pageTitle = document.querySelector('.pc-page-title')?.innerText?.trim();
      const returnBtn = document.querySelector('.btn-pc-switch')?.innerText?.trim();
      return { brandName, pageTitle, returnBtn };
    });
    console.log('Royal Header Info:', headerInfo);
    if (headerInfo.brandName !== 'مركز مجرّة المجتمعي') {
      throw new Error(`Expected brand name "مركز مجرّة المجتمعي", got "${headerInfo.brandName}"`);
    }
    if (headerInfo.pageTitle !== 'محطات العمل والـ PC') {
      throw new Error(`Expected page title "محطات العمل والـ PC", got "${headerInfo.pageTitle}"`);
    }
    if (!headerInfo.returnBtn.includes('حجز القاعات')) {
      throw new Error(`Expected return button to include "حجز القاعات", got "${headerInfo.returnBtn}"`);
    }

    // -------------------------------------------------------------
    // 2. Zero Motion / Static Luxury: No Tilts, No Hover Scale, Static Selection
    // -------------------------------------------------------------
    console.log('\n--- 2. Verification: Zero Motion / Static Luxury Workstation Cards ---');
    await new Promise(r => setTimeout(r, 600));

    // Check initial transform on PC-01 card
    const initialTransform = await page.evaluate(() => {
      const card = document.getElementById('card-station-PC-01');
      return window.getComputedStyle(card).transform;
    });
    console.log('PC-01 initial transform:', initialTransform);
    if (initialTransform !== 'none') throw new Error(`Expected transform "none", got "${initialTransform}"`);

    // Hover over PC-01 card and check transform remains "none"
    await page.hover('#card-station-PC-01');
    await new Promise(r => setTimeout(r, 200));
    const hoverTransform = await page.evaluate(() => {
      const card = document.getElementById('card-station-PC-01');
      return window.getComputedStyle(card).transform;
    });
    console.log('PC-01 hover transform (Zero Motion):', hoverTransform);
    if (hoverTransform !== 'none') throw new Error(`Expected hover transform "none", got "${hoverTransform}"`);

    // Click PC-01 card
    console.log('Clicking PC-01 card...');
    await page.click('#card-station-PC-01');
    await new Promise(r => setTimeout(r, 200));

    // Check selected style: transform must be none, border color and background match royal purple
    const selectedStyle = await page.evaluate(() => {
      const card = document.getElementById('card-station-PC-01');
      const cs = window.getComputedStyle(card);
      return {
        transform: cs.transform,
        borderColor: cs.borderColor,
        backgroundColor: cs.backgroundColor
      };
    });
    console.log('PC-01 selected style:', selectedStyle);
    if (selectedStyle.transform !== 'none') throw new Error(`Expected selected transform "none", got "${selectedStyle.transform}"`);
    // border color: rgb(163, 103, 220) which is #A367DC
    if (!selectedStyle.borderColor.includes('163') || !selectedStyle.borderColor.includes('103') || !selectedStyle.borderColor.includes('220')) {
      throw new Error(`Expected border-color #A367DC (163, 103, 220), got "${selectedStyle.borderColor}"`);
    }
    // background: rgba(163, 103, 220, 0.08)
    if (!selectedStyle.backgroundColor.includes('163') || !selectedStyle.backgroundColor.includes('103')) {
      throw new Error(`Expected background rgba(163, 103, 220, 0.08), got "${selectedStyle.backgroundColor}"`);
    }

    // Step 1 bottom navigation: check only "التالي ←" exists
    const step1Buttons = await page.evaluate(() => {
      const footer = document.querySelector('#step-panel-1 .step-actions-footer');
      const buttons = Array.from(footer.querySelectorAll('button')).map(b => b.innerText.trim());
      return buttons;
    });
    console.log('Step 1 footer buttons:', step1Buttons);
    if (step1Buttons.length !== 1 || !step1Buttons[0].includes('التالي')) {
      throw new Error(`Expected Step 1 to have only one "التالي ←" button, got ${JSON.stringify(step1Buttons)}`);
    }

    // Screenshot Step 1 Desktop
    const s1Path = path.join(ARTIFACTS_DIR, '01_pc_static_step1_desktop.png');
    await page.screenshot({ path: s1Path });
    console.log('📸 Step 1 Desktop screenshot saved to:', s1Path);

    // -------------------------------------------------------------
    // 3. Step 2: Ultra-Light, 3 Core Elements Only (اليوم، المدة، الساعة)
    // -------------------------------------------------------------
    console.log('\n--- 3. Verification: Step 2 Date, Duration, and Time Slots ---');
    await page.click('#btn-step-1-next');
    await new Promise(r => setTimeout(r, 400));

    const isStep2Active = await page.evaluate(() => {
      return document.getElementById('step-panel-2').classList.contains('is-active');
    });
    console.log('Step 2 active:', isStep2Active);
    if (!isStep2Active) throw new Error('Step 2 should be active');

    // Verify 3 elements labels
    const step2Labels = await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll('#step-panel-2 .step-field-label')).map(l => l.innerText.trim());
      return labels;
    });
    console.log('Step 2 labels:', step2Labels);
    if (!step2Labels.includes('اليوم') || !step2Labels.includes('المدة') || !step2Labels.includes('الساعة')) {
      throw new Error(`Expected Step 2 to have clean labels [اليوم, المدة, الساعة], got ${JSON.stringify(step2Labels)}`);
    }

    // Verify Duration buttons: exactly 3 buttons (ساعة | ساعتان | 3 ساعات)
    const durationTexts = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('.duration-capsule')).map(b => b.innerText.trim());
      return btns;
    });
    console.log('Duration buttons:', durationTexts);
    if (durationTexts.length !== 3 || durationTexts[0] !== 'ساعة' || durationTexts[1] !== 'ساعتان' || durationTexts[2] !== '3 ساعات') {
      throw new Error(`Expected duration buttons ['ساعة', 'ساعتان', '3 ساعات'], got ${JSON.stringify(durationTexts)}`);
    }

    // Verify weekdays strip has no weekends (only Mon-Fri)
    const weekdaysNames = await page.evaluate(() => {
      const names = Array.from(document.querySelectorAll('.day-chip-name')).map(n => n.innerText.trim());
      return names;
    });
    console.log('Weekdays rendered in strip:', weekdaysNames);
    const hasWeekend = weekdaysNames.some(n => n === 'السبت' || n === 'الأحد');
    if (hasWeekend) throw new Error('Weekdays strip should skip weekends (Saturday and Sunday)');

    // Verify bottom navigation: exactly 2 buttons ("السابق" and "التالي ←")
    const step2Nav = await page.evaluate(() => {
      const footer = document.querySelector('#step-panel-2 .step-actions-footer');
      return Array.from(footer.querySelectorAll('button')).map(b => b.innerText.trim());
    });
    console.log('Step 2 footer buttons:', step2Nav);
    if (step2Nav.length !== 2 || !step2Nav[0].includes('السابق') || !step2Nav[1].includes('التالي')) {
      throw new Error(`Expected Step 2 footer to have ['السابق', 'التالي ←'], got ${JSON.stringify(step2Nav)}`);
    }

    // Select 2 Hours duration
    console.log('Selecting 2 hours duration...');
    await page.click('.duration-capsule[data-duration="2"]');
    await new Promise(r => setTimeout(r, 200));

    // Select first available time slot
    console.log('Selecting first available time slot...');
    const selectedSlot = await page.evaluate(() => {
      const slot = document.querySelector('.slot-chip:not(.is-disabled)');
      if (slot) {
        slot.click();
        return slot.innerText.trim();
      }
      return null;
    });
    console.log('Selected slot:', selectedSlot);
    if (!selectedSlot) throw new Error('Expected at least one available slot');
    await new Promise(r => setTimeout(r, 200));

    // Screenshot Step 2 Desktop
    const s2Path = path.join(ARTIFACTS_DIR, '02_pc_static_step2_desktop.png');
    await page.screenshot({ path: s2Path });
    console.log('📸 Step 2 Desktop screenshot saved to:', s2Path);

    // -------------------------------------------------------------
    // 4. Step 3: Confirmation and Submission
    // -------------------------------------------------------------
    console.log('\n--- 4. Verification: Step 3 Confirmation & Digital Pass ---');
    await page.click('#btn-step-2-next');
    await new Promise(r => setTimeout(r, 400));

    const isStep3Active = await page.evaluate(() => {
      return document.getElementById('step-panel-3').classList.contains('is-active');
    });
    console.log('Step 3 active:', isStep3Active);
    if (!isStep3Active) throw new Error('Step 3 should be active');

    // Verify footer buttons in Step 3
    const step3Nav = await page.evaluate(() => {
      const footer = document.querySelector('#step-panel-3 .step-actions-footer');
      return Array.from(footer.querySelectorAll('button')).map(b => b.innerText.trim());
    });
    console.log('Step 3 footer buttons:', step3Nav);
    if (step3Nav.length !== 2 || !step3Nav[0].includes('السابق') || !step3Nav[1].includes('إرسال طلب الحجز')) {
      throw new Error(`Expected Step 3 footer to have ['السابق', 'إرسال طلب الحجز ←'], got ${JSON.stringify(step3Nav)}`);
    }

    // Screenshot Step 3 Desktop
    const s3Path = path.join(ARTIFACTS_DIR, '03_pc_static_step3_desktop.png');
    await page.screenshot({ path: s3Path });
    console.log('📸 Step 3 Desktop screenshot saved to:', s3Path);

    // Fill form and submit
    console.log('Filling booking form...');
    await page.type('#pc-user-name', 'أحمد السعيد المجرّي');
    await page.type('#pc-user-whatsapp', '05559876543');

    console.log('Submitting booking...');
    await page.click('#btn-submit-pc-booking');
    await new Promise(r => setTimeout(r, 1200));

    // Verify Digital Pass Modal appears
    const isPassModalOpen = await page.evaluate(() => {
      const modal = document.getElementById('passModal');
      return modal && window.getComputedStyle(modal).display === 'flex';
    });
    console.log('Digital Pass Modal displayed:', isPassModalOpen);
    if (!isPassModalOpen) throw new Error('Expected digital pass modal to appear after submission');

    const passCode = await page.evaluate(() => {
      return document.getElementById('pass-code-val')?.innerText?.trim();
    });
    console.log('Created Booking Code:', passCode);
    if (!passCode || !passCode.includes('MJR-PC')) throw new Error('Expected valid MJR-PC booking code');

    // Screenshot Pass Modal Desktop
    const s4Path = path.join(ARTIFACTS_DIR, '04_pc_static_pass_modal_desktop.png');
    await page.screenshot({ path: s4Path });
    console.log('📸 Step 4 Pass Modal Desktop screenshot saved to:', s4Path);

    // -------------------------------------------------------------
    // 5. Mobile Responsiveness (375x812)
    // -------------------------------------------------------------
    console.log('\n--- 5. Verification: Mobile Responsiveness (375x812) ---');
    const mobilePage = await browser.newPage();
    await mobilePage.setViewport({ width: 375, height: 812, isMobile: true });
    await mobilePage.goto('http://localhost:3000/pc-booking.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // Select PC-02 on mobile
    await mobilePage.click('#card-station-PC-02');
    await new Promise(r => setTimeout(r, 200));

    const s5Path = path.join(ARTIFACTS_DIR, '05_pc_static_step1_mobile_375.png');
    await mobilePage.screenshot({ path: s5Path });
    console.log('📸 Step 1 Mobile screenshot saved to:', s5Path);

    // Go to step 2 on mobile
    await mobilePage.click('#btn-step-1-next');
    await new Promise(r => setTimeout(r, 400));

    const s6Path = path.join(ARTIFACTS_DIR, '06_pc_static_step2_mobile_375.png');
    await mobilePage.screenshot({ path: s6Path });
    console.log('📸 Step 2 Mobile screenshot saved to:', s6Path);

    await mobilePage.close();

    console.log('\n🎉 ALL PC STATIC LUXURY SIMPLIFICATION CHECKS PASSED 100%!');
  } catch (err) {
    console.error('\n❌ E2E Verification failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
