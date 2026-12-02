const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const SHOT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/final_proof';
if (!fs.existsSync(SHOT_DIR)) fs.mkdirSync(SHOT_DIR, { recursive: true });

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();

  // Login
  const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
  });
  const loginData = await loginRes.json();

  await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((tok, u) => {
    localStorage.setItem('adminToken', tok);
    localStorage.setItem('superAdminToken', tok);
    localStorage.setItem('admin_authenticated', 'true');
    localStorage.setItem('admin_user_obj', JSON.stringify(u));
    localStorage.setItem('adminEmail', u.email);
    localStorage.setItem('admin_username', u.email);
    localStorage.setItem('adminIsOwner', 'true');
    localStorage.setItem('adminRole', 'superadmin');
    document.cookie = 'token=' + tok + '; path=/;';
    document.cookie = 'majarra_admin_token=' + tok + '; path=/;';
  }, loginData.token, loginData.user);

  await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1200));

  // 1. Requests View on 1280px
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluate(() => switchAdminSubTab('requests'));
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SHOT_DIR, '01_admin_requests_1280px.png') });

  // 2. PC View on 1280px
  await page.evaluate(() => switchAdminSubTab('pc'));
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SHOT_DIR, '02_admin_pc_1280px.png') });

  // 3. Archive Bookings on 1280px
  await page.evaluate(() => {
    switchAdminSubTab('archive');
    switchArchiveSubTab('bookings');
  });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SHOT_DIR, '03_admin_archive_bookings_1280px.png') });

  // 4. Archive Members on 1280px
  await page.evaluate(() => switchArchiveSubTab('members'));
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SHOT_DIR, '04_admin_archive_members_1280px.png') });

  // 5. Hub on 1280px
  await page.evaluate(() => switchAdminSubTab('hub'));
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SHOT_DIR, '05_admin_hub_1280px.png') });

  // 6. Mobile Requests on 375px
  await page.setViewport({ width: 375, height: 812 });
  await page.evaluate(() => switchAdminSubTab('requests'));
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SHOT_DIR, '06_admin_requests_375px_mobile.png') });

  // 7. Builder on 375px mobile
  await page.goto('http://127.0.0.1:3000/builder.html', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SHOT_DIR, '07_builder_375px_mobile.png') });

  // 8. Calendar on 375px mobile
  await page.goto('http://127.0.0.1:3000/calendar.html', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SHOT_DIR, '08_calendar_375px_mobile.png') });

  await browser.close();
  console.log('✅ Final proof screenshots captured successfully!');
})();
