const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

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

  await page.evaluate(() => switchAdminSubTab('archive'));
  await new Promise(r => setTimeout(r, 600));

  const subTabs = ['bookings', 'events', 'members', 'nonmembers'];
  const res = {};

  for (const st of subTabs) {
    await page.evaluate(k => switchArchiveSubTab(k), st);
    await new Promise(r => setTimeout(r, 600));

    res[st] = await page.evaluate((k) => {
      const docW = document.documentElement.scrollWidth;
      const winW = window.innerWidth;
      const bodyW = document.body.scrollWidth;
      const panel = document.getElementById(`archive-panel-${k}`);
      return {
        docW,
        winW,
        bodyW,
        docOverflow: Math.max(0, docW - winW, bodyW - winW),
        panelVisible: panel ? panel.style.display !== 'none' : false,
        panelScrollWidth: panel ? panel.scrollWidth : 0,
        panelClientWidth: panel ? panel.clientWidth : 0
      };
    }, st);
  }

  console.log(JSON.stringify(res, null, 2));
  await browser.close();
})();
