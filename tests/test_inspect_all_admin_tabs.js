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
  await new Promise(r => setTimeout(r, 600));

  const views = [
    'hub', 'requests', 'pc', 'calendar', 'dynamicEvents', 
    'monthlyActivities', 'archive', 'feedbacks', 'bio', 'settings'
  ];

  const report = {};

  for (const v of views) {
    await page.evaluate(viewKey => switchAdminSubTab(viewKey), v);
    await new Promise(r => setTimeout(r, 600));

    report[v] = await page.evaluate((vKey) => {
      const docW = document.documentElement.scrollWidth;
      const winW = window.innerWidth;
      const bodyW = document.body.scrollWidth;
      
      const allDivs = Array.from(document.querySelectorAll('.admin-main-container > div'));
      const activeView = allDivs.find(d => d.style.display !== 'none' && d.id.includes('view'));
      
      const overflowingCards = [];
      if (activeView) {
        const cards = activeView.querySelectorAll('.card, .table-card, .table-responsive, table, .toolbar-card, .stats-grid, form');
        cards.forEach(c => {
          if (c.scrollWidth > c.clientWidth + 2) {
            overflowingCards.push({
              tag: c.tagName,
              id: c.id,
              className: (c.className || '').slice(0, 40),
              clientWidth: c.clientWidth,
              scrollWidth: c.scrollWidth,
              diff: c.scrollWidth - c.clientWidth
            });
          }
        });
      }

      return {
        docW,
        winW,
        bodyW,
        docOverflow: Math.max(0, docW - winW, bodyW - winW),
        activeViewId: activeView ? activeView.id : null,
        overflowingCards
      };
    }, v);
  }

  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})();
