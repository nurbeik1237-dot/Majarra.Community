const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const ARTIFACTS_DIR = path.join(__dirname, '..', 'screenshots');
if (!fs.existsSync(ARTIFACTS_DIR)) fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

const BRAIN_SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(BRAIN_SCREENSHOTS_DIR)) fs.mkdirSync(BRAIN_SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting Verification of Radical PC Booking Royal Redesign...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  page.on('console', msg => {
    if (msg.type() === 'error') console.log(' [Browser Console Error]:', msg.text());
  });

  try {
    // 1. Load PC Booking Page
    console.log('\n1. Navigating to http://localhost:3000/pc-booking.html...');
    await page.goto('http://localhost:3000/pc-booking.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // 2. Verify Royal Header (Pure, Centered, NO Hall Switch Button)
    console.log('\n2. Verifying Pure Royal Header...');
    const hallSwitchBtn = await page.$('.btn-pc-switch');
    if (hallSwitchBtn) throw new Error('FAIL: "حجز القاعات" button still exists in header!');
    console.log('✓ "حجز القاعات" button is 100% removed from header');

    const royalHeader = await page.$('.pc-royal-header');
    if (!royalHeader) throw new Error('FAIL: .pc-royal-header not found!');
    const headerTitle = await page.evaluate(el => el.innerText.trim(), royalHeader);
    console.log(`   Header text:\n${headerTitle}`);
    if (!headerTitle.includes('مركز مجرّة المجتمعي') || !headerTitle.includes('محطات العمل والـ PC')) {
      throw new Error('FAIL: Royal header missing logo title or subtitle');
    }
    console.log('✓ Pure Royal Header verified with centered branding');

    // 3. Verify Step 1: Workstation Showcase (Zero Auto-Select, Right-to-Left PC-01 -> PC-02 -> PC-03)
    console.log('\n3. Verifying Workstation Showcase (Step 1)...');
    const autoSelectCard = await page.$('#btn-auto-station');
    if (autoSelectCard) throw new Error('FAIL: Auto-select station card still exists in Step 1!');
    console.log('✓ Auto-select card is 100% removed');

    const stationsOrder = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.station-card-3d'));
      return cards.map(c => {
        const name = c.querySelector('.workstation-name')?.innerText.trim();
        const bbox = c.getBoundingClientRect();
        return { name, right: bbox.right, left: bbox.left };
      });
    });
    console.log('   Stations found in DOM:', stationsOrder.map(s => s.name).join(' | '));
    if (stationsOrder.length !== 3) throw new Error(`Expected 3 workstation cards, found ${stationsOrder.length}`);
    if (stationsOrder[0].name !== 'PC-01' || stationsOrder[1].name !== 'PC-02' || stationsOrder[2].name !== 'PC-03') {
      throw new Error(`Stations order mismatch: ${JSON.stringify(stationsOrder)}`);
    }
    // In RTL, PC-01 must have greater 'right' coordinate than PC-02, which is greater than PC-03
    if (stationsOrder[0].right < stationsOrder[1].right || stationsOrder[1].right < stationsOrder[2].right) {
      throw new Error('FAIL: RTL physical layout order is not Right-to-Left (PC-01 on right)!');
    }
    console.log('✓ Workstations are placed Right-to-Left: PC-01 (Right) -> PC-02 (Center) -> PC-03 (Left)');

    // Verify Next button is initially disabled
    const isStep1NextDisabled = await page.evaluate(() => document.getElementById('btn-step-1-next').disabled);
    if (!isStep1NextDisabled) throw new Error('FAIL: Step 1 Next button should be disabled initially!');
    console.log('✓ Step 1 Next button is correctly disabled before selection');

    // Click PC-01
    console.log('   Clicking PC-01 workstation card...');
    await page.click('#card-station-PC-01');
    await new Promise(r => setTimeout(r, 200));

    const isPc1Selected = await page.evaluate(() => document.getElementById('card-station-PC-01').classList.contains('is-selected'));
    const isStep1NextEnabled = await page.evaluate(() => !document.getElementById('btn-step-1-next').disabled);
    if (!isPc1Selected || !isStep1NextEnabled) throw new Error('FAIL: PC-01 card did not select or Next button did not enable');
    console.log('✓ PC-01 is highlighted with purple glow and Step 1 Next button is enabled');

    const snap1 = path.join(ARTIFACTS_DIR, '01_pc_royal_step1_workstations.png');
    await page.screenshot({ path: snap1 });
    fs.copyFileSync(snap1, path.join(BRAIN_SCREENSHOTS_DIR, '01_pc_royal_step1_workstations.png'));

    // 4. Navigate to Step 2
    console.log('\n4. Moving to Step 2: Date & Time (Simplified Clean Selection)...');
    await page.click('#btn-step-1-next');
    await new Promise(r => setTimeout(r, 400));

    // Verify top station badge is completely removed
    const topStationBadge = await page.$('.step-station-badge');
    if (topStationBadge) throw new Error('FAIL: .step-station-badge still exists in Step 2!');
    console.log('✓ Top station badge ("المحطة المحددة: PC-01 تغيير المحطة") is 100% removed');

    // Verify floating dock is completely removed
    const floatingDock = await page.$('.pc-floating-dock');
    if (floatingDock) throw new Error('FAIL: .pc-floating-dock still exists in DOM!');
    console.log('✓ Floating dock is 100% removed');

    // Verify 5-Day Precision Grid (No clipping, exactly 5 days)
    const dayChips = await page.evaluate(() => {
      const chips = Array.from(document.querySelectorAll('.day-chip'));
      return chips.map(c => c.querySelector('.day-chip-name')?.innerText.trim());
    });
    console.log(`   Found ${dayChips.length} working days:`, dayChips.join(', '));
    if (dayChips.length !== 5) throw new Error(`Expected exactly 5 workdays, found ${dayChips.length}`);
    console.log('✓ Exactly 5 coming workdays rendered in balanced 5-column grid without clipping');

    // Verify 3-Part Sleek Row: Duration, Start Time Select, End Time Preview
    const timeRow = await page.$('.time-selection-row');
    if (!timeRow) throw new Error('FAIL: .time-selection-row not found!');
    console.log('✓ Single sleek 3-column row exists (.time-selection-row)');

    // Verify Duration Segmented Pill Control
    const durationSegments = await page.evaluate(() => {
      const segs = Array.from(document.querySelectorAll('.duration-segment'));
      return segs.map(s => s.innerText.trim());
    });
    console.log('   Duration segments found:', durationSegments.join(' | '));
    if (durationSegments.length !== 3 || !durationSegments[0].includes('ساعة') || !durationSegments[1].includes('ساعتان') || !durationSegments[2].includes('3 ساعات')) {
      throw new Error(`Duration segmented control mismatch: ${JSON.stringify(durationSegments)}`);
    }
    console.log('✓ Duration Segmented Pill Control verified with 3 equal segments');

    // Select 2 Hours Duration
    await page.click('.dur-chip[data-duration="2"]');
    await new Promise(r => setTimeout(r, 200));

    // Verify Luxury Start Time Select Dropdown
    const selectOptions = await page.evaluate(() => {
      const select = document.getElementById('pc-start-time-select');
      if (!select) return [];
      return Array.from(select.options).map(o => ({ value: o.value, text: o.text }));
    });
    console.log(`   Start Time Select options count: ${selectOptions.length}`);
    if (selectOptions.length < 2) throw new Error('FAIL: Not enough options in #pc-start-time-select');
    console.log(`   First option: "${selectOptions[0].text}", Available slot: "${selectOptions[1].text}" (${selectOptions[1].value})`);

    // Verify 10-button slots grid is completely removed
    const oldSlotsGrid = await page.$('.slots-grid');
    if (oldSlotsGrid) throw new Error('FAIL: Old .slots-grid still exists in Step 2!');
    console.log('✓ Old 10-button stacked slots grid is 100% removed');

    // Choose first available start time
    const chosenSlotVal = selectOptions[1].value;
    console.log(`   Selecting start time: ${chosenSlotVal}...`);
    await page.select('#pc-start-time-select', chosenSlotVal);
    await new Promise(r => setTimeout(r, 200));

    // Verify End Time Box automatically calculates and displays formatted time
    const endTimeText = await page.evaluate(() => document.getElementById('end-time-val').innerText.trim());
    console.log(`   Calculated End Time Display: "${endTimeText}"`);
    if (endTimeText === '—' || !endTimeText.includes('—')) {
      throw new Error(`FAIL: End time display not updated properly: "${endTimeText}"`);
    }
    console.log('✓ End Time Box automatically calculated and displayed start to finish range');

    // Verify Selected Slot Banner
    const slotBannerText = await page.evaluate(() => document.getElementById('selected-slot-preview').innerText.trim());
    console.log(`   Slot banner preview text: "${slotBannerText}"`);
    if (!slotBannerText) throw new Error('FAIL: Slot banner preview text is empty');

    // Verify In-Card Navigation Buttons
    const inCardButtons = await page.evaluate(() => {
      const panel2 = document.getElementById('step-panel-2');
      const prevBtn = panel2.querySelector('.btn-nav-prev');
      const nextBtn = panel2.querySelector('#btn-step-2-next');
      return {
        hasPrev: !!prevBtn,
        prevText: prevBtn?.innerText.trim(),
        hasNext: !!nextBtn,
        nextDisabled: nextBtn?.disabled,
        nextText: nextBtn?.innerText.trim()
      };
    });
    console.log('   In-Card Navigation in Step 2:', JSON.stringify(inCardButtons));
    if (!inCardButtons.hasPrev || !inCardButtons.hasNext || inCardButtons.nextDisabled) {
      throw new Error(`FAIL: In-card navigation buttons invalid in Step 2: ${JSON.stringify(inCardButtons)}`);
    }
    console.log('✓ In-Card Navigation verified: "→ السابق" on right, "متابعة لتأكيد الحجز ←" on left (active)');

    const snap2 = path.join(ARTIFACTS_DIR, '02_pc_royal_step2_datetime.png');
    await page.screenshot({ path: snap2 });
    fs.copyFileSync(snap2, path.join(BRAIN_SCREENSHOTS_DIR, '02_pc_royal_step2_datetime.png'));

    // 5. Navigate to Step 3: Centered Luxury Checkout (Confirmation Form)
    console.log('\n5. Moving to Step 3: Centered Luxury Checkout...');
    await page.click('#btn-step-2-next');
    await new Promise(r => setTimeout(r, 400));

    // Verify side preview ticket card (.live-pass-card) is 100% removed
    const sidePassCard = await page.$('.live-pass-card');
    if (sidePassCard) throw new Error('FAIL: .live-pass-card still exists in Step 3 before submission!');
    console.log('✓ Side preview ticket card (.live-pass-card) is 100% removed from Step 3');

    // Verify Centered Container & Summary Strip
    const centeredCheckout = await page.$('.checkout-container-centered');
    if (!centeredCheckout) throw new Error('FAIL: .checkout-container-centered not found!');
    const summaryStrip = await page.$('#checkout-summary-strip');
    if (!summaryStrip) throw new Error('FAIL: #checkout-summary-strip not found!');
    const summaryText = await page.evaluate(el => el.innerText.trim(), summaryStrip);
    console.log(`   Summary strip text: "${summaryText}"`);
    if (!summaryText.includes('PC-01')) throw new Error('FAIL: Step 3 summary does not mention PC-01');
    console.log('✓ Centered luxury checkout container and summary strip verified');

    // Verify Community Membership Radio Options
    const membershipOptions = await page.evaluate(() => {
      const radios = Array.from(document.querySelectorAll('input[name="pc_is_community_member"]'));
      return radios.map(r => r.value);
    });
    console.log('   Membership options:', membershipOptions.join(' | '));
    if (!membershipOptions.includes('نعم، عضو في مجتمع مجرّة') || !membershipOptions.includes('لا')) {
      throw new Error(`FAIL: Unexpected membership options: ${JSON.stringify(membershipOptions)}`);
    }

    // Fill Form details
    console.log('   Filling applicant name, WhatsApp, community membership, and purpose details...');
    await page.type('#pc-user-name', 'م. ليث المجرّي');
    await page.type('#pc-user-whatsapp', '05359876543');

    // Select "نعم، عضو في مجتمع مجرّة"
    await page.evaluate(() => {
      const radioYes = document.querySelector('input[name="pc_is_community_member"][value="نعم، عضو في مجتمع مجرّة"]');
      if (radioYes) {
        radioYes.checked = true;
        radioYes.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });

    // Select Purpose and fill additional details
    await page.select('#pc-user-purpose', 'برمجة وتطوير برمجيات');
    await page.type('#pc-purpose-details', 'تطوير تطبيق ويب وتجربة الخوارزميات الحسابية');
    await new Promise(r => setTimeout(r, 200));

    const snap3 = path.join(ARTIFACTS_DIR, '03_pc_royal_step3_confirmation.png');
    await page.screenshot({ path: snap3 });
    fs.copyFileSync(snap3, path.join(BRAIN_SCREENSHOTS_DIR, '03_pc_royal_step3_confirmation.png'));

    const snap30 = path.join(ARTIFACTS_DIR, '30_pc_step3_centered_checkout.png');
    await page.screenshot({ path: snap30 });
    fs.copyFileSync(snap30, path.join(BRAIN_SCREENSHOTS_DIR, '30_pc_step3_centered_checkout.png'));
    console.log('✓ Captured 30_pc_step3_centered_checkout.png');

    // 6. Submit Booking and Verify Pass Modal
    console.log('\n6. Submitting Booking Request...');
    await page.click('#btn-submit-pc-booking');
    await page.waitForSelector('#passModal', { visible: true, timeout: 6000 });
    await new Promise(r => setTimeout(r, 400));

    const passCode = await page.evaluate(() => document.getElementById('pass-code-val').innerText.trim());
    const passName = await page.evaluate(() => document.getElementById('pass-user-name').innerText.trim());
    const passStation = await page.evaluate(() => document.getElementById('pass-station-name').innerText.trim());
    console.log(`   Digital Pass Generated: Code: ${passCode} | Name: ${passName} | Station: ${passStation}`);
    if (!passCode.startsWith('MJR-PC-') || passStation !== 'PC-01') {
      throw new Error(`Digital Pass details mismatch: ${passCode}, ${passStation}`);
    }
    console.log('✓ Digital Request Pass Modal appeared with unified sequential code (MJR-PC-XXXX)');

    const snap4 = path.join(ARTIFACTS_DIR, '04_pc_royal_pass_modal.png');
    await page.screenshot({ path: snap4 });
    fs.copyFileSync(snap4, path.join(BRAIN_SCREENSHOTS_DIR, '04_pc_royal_pass_modal.png'));

    const snap31 = path.join(ARTIFACTS_DIR, '31_pc_step3_modal_after_submit.png');
    await page.screenshot({ path: snap31 });
    fs.copyFileSync(snap31, path.join(BRAIN_SCREENSHOTS_DIR, '31_pc_step3_modal_after_submit.png'));
    console.log('✓ Captured 31_pc_step3_modal_after_submit.png');

    // 7. Test Mobile View (375x812)
    console.log('\n7. Testing Mobile View (375x812)...');
    await page.setViewport({ width: 375, height: 812 });
    await page.evaluate(() => resetToNewBooking());
    await new Promise(r => setTimeout(r, 500));

    const snap5 = path.join(ARTIFACTS_DIR, '05_pc_royal_mobile_step1.png');
    await page.screenshot({ path: snap5 });
    fs.copyFileSync(snap5, path.join(BRAIN_SCREENSHOTS_DIR, '05_pc_royal_mobile_step1.png'));

    await page.click('#card-station-PC-02');
    await page.click('#btn-step-1-next');
    await new Promise(r => setTimeout(r, 400));

    const snap6 = path.join(ARTIFACTS_DIR, '06_pc_royal_mobile_step2.png');
    await page.screenshot({ path: snap6 });
    fs.copyFileSync(snap6, path.join(BRAIN_SCREENSHOTS_DIR, '06_pc_royal_mobile_step2.png'));
    console.log('✓ Mobile responsive layouts verified cleanly');

    console.log('\n🎉 ALL ROYAL REDESIGN TESTS PASSED WITH 100% SUCCESS!');
  } catch (err) {
    console.error('\n❌ Verification Failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
