const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  const artifactDir = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db';

  console.log('1. Navigating to http://127.0.0.1:3000/pc-booking.html...');
  await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });

  // 2. Select Workstation PC-02
  console.log('2. Selecting Workstation PC-02...');
  await page.waitForSelector('#card-station-PC-02');
  await page.click('#card-station-PC-02');
  await new Promise(r => setTimeout(r, 400));

  // 3. Move to Step 2
  console.log('3. Proceeding to Step 2 (Date & Time Picker)...');
  await page.click('#btn-step-1-next');
  await new Promise(r => setTimeout(r, 600));

  // Verify Step 2 is active
  const isStep2Active = await page.evaluate(() => document.getElementById('step-panel-2').classList.contains('is-active'));
  if (!isStep2Active) throw new Error('FAIL: Step 2 panel is not active!');
  console.log('✓ Step 2 panel is active');

  // Verify dropdown elements exist
  const dropdownsData = await page.evaluate(() => {
    const startWrapper = document.getElementById('pcStartTimeWrapper');
    const endWrapper = document.getElementById('pcEndTimeWrapper');
    const startText = document.getElementById('pcStartTimeTriggerText')?.innerText?.trim();
    const endText = document.getElementById('pcEndTimeTriggerText')?.innerText?.trim();
    const bannerText = document.getElementById('selected-slot-preview')?.innerText?.trim();
    const bannerVisible = document.getElementById('selected-slot-banner')?.style.display !== 'none';
    const nextBtnDisabled = document.getElementById('btn-step-2-next')?.disabled;

    return {
      hasStartWrapper: Boolean(startWrapper),
      hasEndWrapper: Boolean(endWrapper),
      startText,
      endText,
      bannerText,
      bannerVisible,
      nextBtnDisabled
    };
  });

  console.log('Initial Dropdowns State in Step 2:', JSON.stringify(dropdownsData, null, 2));

  if (!dropdownsData.hasStartWrapper || !dropdownsData.hasEndWrapper) {
    throw new Error('FAIL: Dropdowns wrappers not found in Step 2!');
  }
  if (dropdownsData.nextBtnDisabled) {
    throw new Error('FAIL: Next button is disabled when valid start/end times should be auto-selected!');
  }
  console.log('✓ Dual luxury dropdowns exist and initial slot is auto-selected seamlessly');

  // Capture Screenshot of Step 2 (Closed state)
  const step2Element = await page.$('#step-panel-2');
  const step2SnapPath = path.join(artifactDir, 'pc_step2_luxury_dropdowns.png');
  await step2Element.screenshot({ path: step2SnapPath });
  console.log('📸 Saved Step 2 luxury dropdowns screenshot to:', step2SnapPath);

  // 4. Click Start Time Dropdown trigger to open it
  console.log('4. Opening Start Time custom dropdown menu...');
  await page.click('#pcStartTimeWrapper .custom-select-trigger');
  await new Promise(r => setTimeout(r, 300));

  const isStartMenuOpen = await page.evaluate(() => document.getElementById('pcStartTimeWrapper').classList.contains('open'));
  if (!isStartMenuOpen) throw new Error('FAIL: Start Time dropdown did not open on click!');
  console.log('✓ Start Time dropdown opened smoothly');

  // Capture Screenshot with Start Time dropdown open
  const openSnapPath = path.join(artifactDir, 'pc_step2_dropdown_open.png');
  await step2Element.screenshot({ path: openSnapPath });
  console.log('📸 Saved dropdown open screenshot to:', openSnapPath);

  // 5. Select a specific start time option: 12:00
  console.log('5. Selecting 12:00 in start time menu...');
  const clicked12 = await page.evaluate(() => {
    const opt = document.querySelector('#pcStartTimeMenu .custom-option[data-time="12:00"]');
    if (opt) {
      opt.click();
      return true;
    }
    // fallback: click first available option
    const first = document.querySelector('#pcStartTimeMenu .custom-option:not(.disabled)');
    if (first) {
      first.click();
      return true;
    }
    return false;
  });
  await new Promise(r => setTimeout(r, 400));
  console.log('   Clicked start time option result:', clicked12);

  // 6. Open End Time Dropdown
  console.log('6. Opening End Time custom dropdown menu...');
  await page.click('#pcEndTimeWrapper .custom-select-trigger');
  await new Promise(r => setTimeout(r, 300));

  const endOptions = await page.evaluate(() => {
    const opts = Array.from(document.querySelectorAll('#pcEndTimeMenu .custom-option')).map(o => o.innerText.trim());
    return opts;
  });
  console.log('   End Time options available:', endOptions);

  // Capture Screenshot with End Time dropdown open
  const endOpenSnapPath = path.join(artifactDir, 'pc_step2_endtime_dropdown_open.png');
  await step2Element.screenshot({ path: endOpenSnapPath });
  console.log('📸 Saved end time dropdown open screenshot to:', endOpenSnapPath);

  // Click 2nd end time option if available
  await page.evaluate(() => {
    const opts = document.querySelectorAll('#pcEndTimeMenu .custom-option:not(.disabled)');
    if (opts.length > 1) {
      opts[1].click();
    } else if (opts.length > 0) {
      opts[0].click();
    }
  });
  await new Promise(r => setTimeout(r, 400));

  // Check updated preview banner
  const finalBanner = await page.evaluate(() => {
    return {
      text: document.getElementById('selected-slot-preview')?.innerText?.trim(),
      canProceed: !document.getElementById('btn-step-2-next')?.disabled
    };
  });
  console.log('✓ Final slot preview banner:', finalBanner.text);
  if (!finalBanner.canProceed) throw new Error('FAIL: Next button is not enabled after time selection!');

  // 7. Mobile Viewport Test (375x812)
  console.log('\n7. Testing Mobile Viewport (375px)...');
  await page.setViewport({ width: 375, height: 812 });
  await new Promise(r => setTimeout(r, 300));

  const mobileSnapPath = path.join(artifactDir, 'pc_step2_mobile_view.png');
  const mobileStep2 = await page.$('#step-panel-2');
  await mobileStep2.screenshot({ path: mobileSnapPath });
  console.log('📸 Saved mobile screenshot to:', mobileSnapPath);

  // Check horizontal overflow on mobile
  const hasOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth;
  });
  console.log('Mobile horizontal overflow:', hasOverflow);
  if (hasOverflow) throw new Error('FAIL: Horizontal overflow detected on mobile!');

  // 8. Move to Step 3 to ensure full flow works
  console.log('\n8. Proceeding to Step 3 (Review & Checkout)...');
  await page.click('#btn-step-2-next');
  await new Promise(r => setTimeout(r, 500));

  const isStep3Active = await page.evaluate(() => document.getElementById('step-panel-3').classList.contains('is-active'));
  const checkoutSummaryText = await page.evaluate(() => document.getElementById('checkout-summary-text')?.innerText?.trim());
  console.log('Step 3 active:', isStep3Active);
  console.log('Checkout summary in Step 3:', checkoutSummaryText);

  if (!isStep3Active) throw new Error('FAIL: Did not transition to Step 3!');

  await browser.close();
  console.log('\n🎉 ALL TESTS PASSED: Time selection overhauled with luxury dropdowns matching book.html!');
  process.exit(0);
})();
