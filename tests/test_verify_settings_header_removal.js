const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/settings_header_removal');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

const delay = ms => new Promise(res => setTimeout(res, ms));

async function run() {
  console.log('🚀 Verifying settings header banner removal...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'domcontentloaded' });
    await delay(1000);

    // Login as Owner
    await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
    await page.type('#admin-password-input', 'Admin@2026');
    await page.click('#adminLoginForm button[type="submit"]');

    await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
    console.log('✅ Logged in successfully');

    // 1. Open Settings (Site Identity tab)
    await page.evaluate(() => {
      switchAdminSubTab('settings');
      switchSettingsMasterTab('site');
    });
    await delay(1200);

    // Verify header card does NOT exist in DOM or is not visible
    const headerCard = await page.$('.settings-suite-header-card');
    if (headerCard !== null) {
      throw new Error('FAILED: .settings-suite-header-card is still present in DOM!');
    }
    console.log('✅ Confirmed: .settings-suite-header-card is completely removed from DOM');

    const shotSite = path.join(SCREENSHOTS_DIR, '01_settings_site_without_header.png');
    await page.screenshot({ path: shotSite, fullPage: false });
    console.log('📸 Screenshot saved:', shotSite);

    // 2. Open Settings -> Pricing
    await page.evaluate(() => switchSettingsMasterTab('pricing'));
    await delay(800);
    const shotPricing = path.join(SCREENSHOTS_DIR, '02_settings_pricing_without_header.png');
    await page.screenshot({ path: shotPricing, fullPage: false });
    console.log('📸 Screenshot saved:', shotPricing);

    // 3. Open Settings -> Team
    await page.evaluate(() => switchSettingsMasterTab('team'));
    await delay(800);
    const shotTeam = path.join(SCREENSHOTS_DIR, '03_settings_team_without_header.png');
    await page.screenshot({ path: shotTeam, fullPage: false });
    console.log('📸 Screenshot saved:', shotTeam);

    console.log('\n🎉 ALL CHECKS PASSED: Top header banner is completely gone and Settings looks much cleaner!');
  } finally {
    await browser.close();
  }
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
