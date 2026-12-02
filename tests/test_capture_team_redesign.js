const puppeteer = require('puppeteer');
const path = require('path');

const delay = ms => new Promise(res => setTimeout(res, ms));

async function run() {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'domcontentloaded' });
  await delay(1000);

  // Login as Owner
  await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
  await page.type('#admin-password-input', 'MajarraSecure#2026!Str0ng');
  await page.click('#adminLoginForm button[type="submit"]');

  await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });

  // Navigate to settings -> team
  await page.evaluate(() => {
    switchAdminSubTab('settings');
    switchSettingsMasterTab('team');
  });
  await delay(1500);

  const shotPath = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/password_feature/05_team_page_redesign_clean.png');
  await page.screenshot({ path: shotPath, fullPage: false });
  console.log('📸 Redesign screenshot saved to:', shotPath);

  await browser.close();
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
