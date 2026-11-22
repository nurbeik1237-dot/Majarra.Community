const puppeteer = require('puppeteer');
const path = require('path');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
  await page.evaluate(async () => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
    });
    const d = await res.json();
    localStorage.setItem('adminToken', d.token);
    localStorage.setItem('admin_authenticated', 'true');
    localStorage.setItem('adminEmail', 'nur.beik1237@gmail.com');
  });
  await page.reload({ waitUntil: 'networkidle2' });
  await page.evaluate(async () => {
    if (typeof switchMainTab === 'function') switchMainTab('settings');
    else document.getElementById('subTabSettings')?.click();
    await new Promise(r => setTimeout(r, 400));
    if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('booking-fields');
    else document.getElementById('tab-btn-booking-fields')?.click();
  });
  await new Promise(r => setTimeout(r, 600));

  const screenshotPath = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/coordination_privacy_cleaned.png';
  const card = await page.$('#admin-settings-questions-view');
  if (card) {
    await card.screenshot({ path: screenshotPath });
  } else {
    await page.screenshot({ path: screenshotPath });
  }
  console.log('✓ Screenshot saved to:', screenshotPath);
  await browser.close();
})();
