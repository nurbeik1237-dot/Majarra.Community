const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

function takeScreenshot(page, filename) {
  return page.screenshot({
    path: path.join(SCREENSHOTS_DIR, filename),
    fullPage: false
  });
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runPublicPagesJourney() {
  console.log('🚀 Starting Journey 5 & 6: Public Calendar, Bio Hub & Form Builder Tests');
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const consoleErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  try {
    // ══════════════════════════════════════════════════
    // PART 1: PUBLIC CALENDAR (calendar.html)
    // ══════════════════════════════════════════════════
    console.log('1️⃣ Navigating to http://localhost:3000/calendar.html ...');
    await page.goto('http://localhost:3000/calendar.html', { waitUntil: 'networkidle2' });
    await takeScreenshot(page, '05_cal_01_initial_desktop.png');

    // Check title and current month
    const monthTitle = await page.$eval('#month-title-display', el => el.textContent.trim());
    console.log(`   Public calendar month title: "${monthTitle}"`);

    // Verify days grid rendered
    const daysCount = await page.$$eval('#calendar-days-matrix .day-cell', els => els.length);
    console.log(`   Days rendered in calendar matrix: ${daysCount}`);

    // Test Month Navigation (Next month)
    console.log('   Testing Month Navigation: next month...');
    await page.click('.month-nav-group button[title="الشهر التالي"]');
    await delay(600);
    const nextMonthTitle = await page.$eval('#month-title-display', el => el.textContent.trim());
    console.log(`   After clicking next month: "${nextMonthTitle}"`);
    await takeScreenshot(page, '05_cal_02_next_month.png');

    // Click "اليوم" (Today)
    console.log('   Testing Jump to Today button...');
    await page.click('.nav-today-btn');
    await delay(600);
    const todayMonthTitle = await page.$eval('#month-title-display', el => el.textContent.trim());
    console.log(`   After clicking Today: "${todayMonthTitle}"`);

    // Click on a day cell to test modal
    console.log('   Clicking on a day cell to inspect day modal...');
    const dayClicked = await page.evaluate(() => {
      const todayCell = document.querySelector('.day-cell.today') || document.querySelectorAll('.day-cell')[15];
      if (todayCell) {
        todayCell.click();
        return true;
      }
      return false;
    });

    if (dayClicked) {
      await delay(600);
      await takeScreenshot(page, '05_cal_03_day_modal_open.png');
      const isModalOpen = await page.evaluate(() => {
        const backdrop = document.getElementById('day-modal-backdrop');
        return backdrop && (backdrop.classList.contains('open') || window.getComputedStyle(backdrop).display !== 'none');
      });
      console.log(`   Day details modal opened: ${isModalOpen ? '✅ YES' : '❌ NO'}`);

      // Zero PII Leak Inspection
      const modalText = await page.$eval('#modal-day-body', el => el.innerText);
      const hasPhoneLeak = /05\d{8,9}|\+90\d{10}/.test(modalText);
      const hasEmailLeak = /[\w.-]+@[\w.-]+\.\w+/.test(modalText);
      console.log(`   Zero PII check in public calendar modal: phone leak=${hasPhoneLeak ? '❌ LEAK' : '✅ CLEAN'}, email leak=${hasEmailLeak ? '❌ LEAK' : '✅ CLEAN'}`);

      // Close modal
      await page.click('.modal-close-btn');
      await delay(500);
      await takeScreenshot(page, '05_cal_04_modal_closed.png');
    }

    // ══════════════════════════════════════════════════
    // PART 2: BIO HUB (bio.html)
    // ══════════════════════════════════════════════════
    console.log('\n2️⃣ Navigating to http://localhost:3000/bio.html ...');
    await page.goto('http://localhost:3000/bio.html', { waitUntil: 'networkidle2' });
    await takeScreenshot(page, '05_bio_01_initial_desktop.png');

    // Verify bio title and subtitle
    const profileTitle = await page.$eval('#txt-profile-title', el => el.textContent.trim());
    const profileSubtitle = await page.$eval('#txt-profile-subtitle', el => el.textContent.trim());
    console.log(`   Bio profile title: "${profileTitle}" | subtitle: "${profileSubtitle}"`);

    // Test Language Switcher: Turkish
    console.log('   Testing Language Switcher: Türkçe (tr)...');
    await page.click('#btn-lang-tr');
    await delay(500);
    const isTrActive = await page.$eval('#btn-lang-tr', el => el.classList.contains('active'));
    console.log(`   Turkish pill active: ${isTrActive ? '✅ YES' : '❌ NO'}`);
    await takeScreenshot(page, '05_bio_02_turkish_lang.png');

    // Test Language Switcher: English
    console.log('   Testing Language Switcher: English (en)...');
    await page.click('#btn-lang-en');
    await delay(500);
    const isEnActive = await page.$eval('#btn-lang-en', el => el.classList.contains('active'));
    console.log(`   English pill active: ${isEnActive ? '✅ YES' : '❌ NO'}`);
    await takeScreenshot(page, '05_bio_03_english_lang.png');

    // Return to Arabic
    await page.click('#btn-lang-ar');
    await delay(500);

    // Verify Social links
    const socialLinks = await page.evaluate(() => {
      return {
        whatsapp: document.getElementById('bio-social-wa')?.href,
        email: document.getElementById('bio-social-email')?.href,
        instagram: document.getElementById('bio-social-insta')?.href,
        map: document.getElementById('bio-social-map')?.href
      };
    });
    console.log('   Bio social links verified:', JSON.stringify(socialLinks, null, 2));

    // ══════════════════════════════════════════════════
    // PART 3: FORM BUILDER (builder.html)
    // ══════════════════════════════════════════════════
    console.log('\n3️⃣ Navigating to http://localhost:3000/builder.html ...');
    await page.goto('http://localhost:3000/builder.html', { waitUntil: 'networkidle2' });
    await delay(1000);
    await takeScreenshot(page, '06_builder_01_initial_desktop.png');

    const builderPageTitle = await page.title();
    console.log(`   Builder page title: "${builderPageTitle}"`);

    console.log(`\n🎉 Journey 5 & 6 Completed Successfully! Total console errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.log('Errors:', consoleErrors);
    }
  } catch (error) {
    console.error('❌ Journey 5 & 6 Error:', error);
    await takeScreenshot(page, '05_public_error.png');
    throw error;
  } finally {
    await browser.close();
  }
}

runPublicPagesJourney();
