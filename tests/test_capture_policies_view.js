const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/policies_check');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

const delay = ms => new Promise(res => setTimeout(res, ms));

async function run() {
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
    await delay(800);

    // Click subTabSettings
    await page.evaluate(() => {
      switchAdminSubTab('settings');
      switchSettingsMasterTab('policies');
    });
    await delay(1200);

    const shotPath = path.join(SCREENSHOTS_DIR, '01_policies_and_receipts_working.png');
    await page.screenshot({ path: shotPath, fullPage: false });
    console.log('📸 Policies screenshot saved:', shotPath);
  } finally {
    await browser.close();
  }
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
