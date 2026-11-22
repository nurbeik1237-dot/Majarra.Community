const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const ARTIFACTS_DIR = path.join(__dirname, '..', 'screenshots');
if (!fs.existsSync(ARTIFACTS_DIR)) fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

const BRAIN_SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(BRAIN_SCREENSHOTS_DIR)) fs.mkdirSync(BRAIN_SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('📸 Capturing High-Fidelity Visual Tour of Architectural Redesign...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 960, deviceScaleFactor: 2 });

    // 1. Overview of Step 1: Cosmic Background, Studio Header, 3-Bay Workstations, Spec Ribbon, Floating Dock
    console.log('1. Capturing Step 1: Architectural Studio Overview & Workstation Bay...');
    await page.goto('http://localhost:3000/pc-booking.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));

    // Click PC-01 to select it
    await page.click('#card-station-PC-01');
    await new Promise(r => setTimeout(r, 400));

    const snap1 = path.join(ARTIFACTS_DIR, '23_pc_architectural_canvas_overview.png');
    await page.screenshot({ path: snap1, fullPage: true });
    fs.copyFileSync(snap1, path.join(BRAIN_SCREENSHOTS_DIR, '23_pc_architectural_canvas_overview.png'));
    console.log('✓ Captured 23_pc_architectural_canvas_overview.png');

    // 2. Navigate to Step 2: Precision Time Selector
    console.log('2. Capturing Step 2: Precision Time Selector...');
    await page.click('#btn-step-1-next');
    await new Promise(r => setTimeout(r, 600));

    // Click Duration "ساعتان"
    const dur2Btn = await page.$('.dur-chip[data-duration="2"]');
    if (dur2Btn) await dur2Btn.click();
    await new Promise(r => setTimeout(r, 400));

    // Select available start time from luxury select dropdown
    const availVal = await page.evaluate(() => {
      const select = document.getElementById('pc-start-time-select');
      return select && select.options.length > 1 ? select.options[1].value : '';
    });
    if (availVal) {
      await page.select('#pc-start-time-select', availVal);
      await new Promise(r => setTimeout(r, 400));
    }

    const snap2 = path.join(ARTIFACTS_DIR, '24_pc_precision_time_selector.png');
    await page.screenshot({ path: snap2, fullPage: true });
    fs.copyFileSync(snap2, path.join(BRAIN_SCREENSHOTS_DIR, '24_pc_precision_time_selector.png'));
    const snap28 = path.join(ARTIFACTS_DIR, '28_pc_step2_simplified_clean_selector.png');
    await page.screenshot({ path: snap28, fullPage: true });
    fs.copyFileSync(snap28, path.join(BRAIN_SCREENSHOTS_DIR, '28_pc_step2_simplified_clean_selector.png'));
    console.log('✓ Captured 24_pc_precision_time_selector.png & 28_pc_step2_simplified_clean_selector.png');

    // 3. Navigate to Step 3: Centered Luxury Checkout Form
    console.log('3. Capturing Step 3: Centered Luxury Checkout Form...');
    await page.click('#btn-step-2-next');
    await new Promise(r => setTimeout(r, 600));

    // Type full name, phone, select membership, purpose & details
    await page.type('#pc-user-name', 'المهندس ليث مجرّة');
    await page.type('#pc-user-whatsapp', '05385062989');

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
    await page.type('#pc-purpose-details', 'تطوير تطبيق ويب وتجربة النماذج المعمارية الرقمية');
    await new Promise(r => setTimeout(r, 500));

    const snap30 = path.join(ARTIFACTS_DIR, '30_pc_step3_centered_checkout.png');
    await page.screenshot({ path: snap30, fullPage: true });
    fs.copyFileSync(snap30, path.join(BRAIN_SCREENSHOTS_DIR, '30_pc_step3_centered_checkout.png'));
    console.log('✓ Captured 30_pc_step3_centered_checkout.png');

    // 4. Submit and capture Final Digital Pass Modal
    console.log('4. Capturing Final Digital Pass Modal...');
    await page.click('#btn-submit-pc-booking');
    await page.waitForSelector('#passModal', { visible: true, timeout: 6000 });
    await new Promise(r => setTimeout(r, 500));

    const snap31 = path.join(ARTIFACTS_DIR, '31_pc_step3_modal_after_submit.png');
    await page.screenshot({ path: snap31 });
    fs.copyFileSync(snap31, path.join(BRAIN_SCREENSHOTS_DIR, '31_pc_step3_modal_after_submit.png'));
    console.log('✓ Captured 31_pc_step3_modal_after_submit.png');

    // 5. Mobile Responsive View (390x844 - iPhone 14 / modern smartphone)
    console.log('5. Capturing Mobile Responsive View (390px)...');
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
    await page.evaluate(() => resetToNewBooking());
    await new Promise(r => setTimeout(r, 600));

    await page.click('#card-station-PC-01');
    await new Promise(r => setTimeout(r, 300));

    const snap5 = path.join(ARTIFACTS_DIR, '27_pc_mobile_responsive_studio.png');
    await page.screenshot({ path: snap5, fullPage: true });
    fs.copyFileSync(snap5, path.join(BRAIN_SCREENSHOTS_DIR, '27_pc_mobile_responsive_studio.png'));
    console.log('✓ Captured 27_pc_mobile_responsive_studio.png');

    console.log('\n🎉 ALL HIGH-FIDELITY SCREENSHOTS CAPTURED SUCCESSFULLY!');
  } catch (err) {
    console.error('Visual capture error:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
