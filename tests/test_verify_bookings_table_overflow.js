const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const SCREENSHOT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });

  const viewports = [
    { width: 1440, height: 900, name: '1440px_macbook_pro' },
    { width: 1366, height: 768, name: '1366px_standard_laptop' },
    { width: 1280, height: 800, name: '1280px_compact_macbook' }
  ];

  for (const vp of viewports) {
    const page = await browser.newPage();
    await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 2 });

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

    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));
    await page.evaluate(() => document.getElementById('subTabRequests').click());
    await new Promise(r => setTimeout(r, 1200));

    const metrics = await page.evaluate(() => {
      const table = document.querySelector('#admin-requests-view .data-table');
      const tableResp = document.querySelector('#admin-requests-view .table-responsive');
      const card = document.querySelector('#admin-requests-view .table-card');
      const ths = Array.from(table ? table.querySelectorAll('thead th') : []).map(th => ({
        text: th.innerText.trim(),
        width: th.offsetWidth
      }));
      return {
        tableWidth: table ? table.offsetWidth : null,
        tableScrollWidth: table ? table.scrollWidth : null,
        tableRespWidth: tableResp ? tableResp.offsetWidth : null,
        tableRespScrollWidth: tableResp ? tableResp.scrollWidth : null,
        cardWidth: card ? card.offsetWidth : null,
        overflow: (tableResp ? tableResp.scrollWidth : 0) - (tableResp ? tableResp.offsetWidth : 0),
        ths
      };
    });

    console.log(`=== VIEWPORT ${vp.name} (${vp.width}x${vp.height}) ===`);
    console.log(JSON.stringify(metrics, null, 2));

    const cardEl = await page.$('#admin-requests-view .table-card');
    if (cardEl) {
      await cardEl.screenshot({ path: path.join(SCREENSHOT_DIR, `bookings_table_${vp.name}.png`) });
    }
    await page.close();
  }

  await browser.close();
  console.log('ALL SCREENSHOTS CAPTURED SUCCESSFULLY!');
})();
