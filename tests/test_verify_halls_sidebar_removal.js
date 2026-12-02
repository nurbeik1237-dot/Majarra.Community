const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/halls_sidebar_removal');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

const delay = ms => new Promise(res => setTimeout(res, ms));

async function run() {
  console.log('🚀 Verifying Halls & Pricing removal from sidebar...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'domcontentloaded' });
    await delay(1000);

    // Login as Owner
    await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
    await page.type('#admin-password-input', 'Admin@2026');
    await page.click('#adminLoginForm button[type="submit"]');

    try {
      await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
      console.log('✅ Logged in successfully');
    } catch (e) {
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'login_failure_debug.png') });
      throw e;
    }

    // 1. Check sidebar items
    const hallsInSidebar = await page.$('#subTabHalls');
    if (hallsInSidebar !== null) {
      throw new Error('FAILED: #subTabHalls is still in sidebar!');
    }
    console.log('✅ Confirmed: #subTabHalls is completely removed from sidebar');

    // Screenshot sidebar in normal hub view
    const shotSidebar = path.join(SCREENSHOTS_DIR, '01_sidebar_without_halls.png');
    await page.screenshot({ path: shotSidebar, fullPage: false });
    console.log('📸 Screenshot saved:', shotSidebar);

    // 2. Navigate to Settings -> Halls & Pricing subtab
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
      if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('pricing');
    });
    await delay(1200);

    // Verify Halls panel in Settings is visible and active
    const pricingPanelVisible = await page.$eval('#subtab-panel-halls', el => {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });

    if (!pricingPanelVisible) {
      throw new Error('FAILED: Pricing & Halls panel inside Settings is not visible!');
    }
    console.log('✅ Confirmed: Halls & Pricing subtab is open and working inside Settings');

    const shotSettings = path.join(SCREENSHOTS_DIR, '02_settings_halls_pricing_tab.png');
    await page.screenshot({ path: shotSettings, fullPage: false });
    console.log('📸 Screenshot saved:', shotSettings);

    console.log('\n🎉 ALL CHECKS PASSED: Halls is removed from sidebar and functioning inside Settings!');
  } finally {
    await browser.close();
  }
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
