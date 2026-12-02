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
  await page.type('#admin-password-input', 'Admin@2026');
  await page.click('#adminLoginForm button[type="submit"]');

  await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });

  // Navigate to settings -> team
  await page.evaluate(() => {
    switchAdminSubTab('settings');
    switchSettingsMasterTab('team');
  });
  await delay(1500);

  // Take screenshot of the owner executive card specifically
  const ownerCard = await page.$('.team-owner-executive-card');
  if (ownerCard) {
    const ownerCardShot = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/owner_banner_clean.png');
    await ownerCard.screenshot({ path: ownerCardShot });
    console.log('📸 Owner banner screenshot saved to:', ownerCardShot);
  }

  // Also take full container screenshot
  const container = await page.$('#admin-users-cards-container');
  if (container) {
    const containerShot = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/team_page_with_clean_owner.png');
    await container.screenshot({ path: containerShot });
    console.log('📸 Team container screenshot saved to:', containerShot);
  }

  await browser.close();
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
