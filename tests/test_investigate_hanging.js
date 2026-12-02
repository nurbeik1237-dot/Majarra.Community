const puppeteer = require('puppeteer');

(async () => {
  console.log('🔍 Starting Deep Investigation for Hanging / Infinite Loading...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const errors = [];
  const consoleLogs = [];
  const failedRequests = [];

  page.on('pageerror', err => {
    errors.push(`[PAGE_ERROR] ${err.message}\n${err.stack}`);
    console.error(`🔴 PAGE ERROR:`, err.message);
  });

  page.on('console', msg => {
    const text = msg.text();
    consoleLogs.push(`[${msg.type()}] ${text}`);
    if (msg.type() === 'error') {
      console.error(`⚠️ CONSOLE ERROR:`, text);
    }
  });

  page.on('requestfailed', req => {
    failedRequests.push(`[FAILED_REQ] ${req.method()} ${req.url()} - ${req.failure()?.errorText}`);
    console.error(`❌ FAILED REQUEST: ${req.method()} ${req.url()} - ${req.failure()?.errorText}`);
  });

  try {
    // 1. INVESTIGATE ADMIN.HTML
    console.log('\n--- Checking admin.html ---');
    // First login via API to get token
    const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
    });
    const loginData = await loginRes.json();

    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle2' });

    if (loginData.token) {
      await page.evaluate((tok, u) => {
        localStorage.setItem('adminToken', tok);
        localStorage.setItem('superAdminToken', tok);
        localStorage.setItem('admin_authenticated', 'true');
        localStorage.setItem('admin_user_obj', JSON.stringify(u));
        document.cookie = `token=${tok}; path=/;`;
        document.cookie = `majarra_admin_token=${tok}; path=/;`;
      }, loginData.token, loginData.user || { role: 'superadmin', is_owner: true });
      await page.reload({ waitUntil: 'networkidle2' });
    }

    await new Promise(r => setTimeout(r, 1500));

    // Test clicking on "الحجوزات" (Requests View)
    console.log('\n▶️ Clicking on "الحجوزات الواردة" sidebar tab...');
    await page.evaluate(() => {
      const link = document.querySelector('a[data-view="admin-requests-view"]') || 
                   document.querySelector('#sidebar-nav-requests') ||
                   Array.from(document.querySelectorAll('.sidebar-nav-item, a')).find(el => el.innerText.includes('الحجوزات'));
      if (link) {
        console.log('Found link:', link.outerHTML.substring(0, 100));
        link.click();
      } else {
        console.log('Link not found');
      }
    });

    await new Promise(r => setTimeout(r, 2000));

    // Test clicking on "البيسيات" (PC View in admin)
    console.log('\n▶️ Clicking on "البيسيات / محطات العمل" sidebar tab in admin...');
    await page.evaluate(() => {
      const link = document.querySelector('a[data-view="admin-pc-view"]') || 
                   Array.from(document.querySelectorAll('.sidebar-nav-item, a')).find(el => el.innerText.includes('PC') || el.innerText.includes('محطات'));
      if (link) {
        console.log('Found link:', link.outerHTML.substring(0, 100));
        link.click();
      } else {
        console.log('Link not found');
      }
    });

    await new Promise(r => setTimeout(r, 2000));

    // 2. INVESTIGATE INDEX.HTML (PUBLIC)
    console.log('\n--- Checking index.html (Homepage & Hall Modals) ---');
    await page.goto('http://127.0.0.1:3000/index.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1000));

    // Check clicking on "قاعة أفق" or booking modal in index.html
    console.log('\n▶️ Looking for "قاعة أفق" in index.html...');
    const ofoqClicked = await page.evaluate(() => {
      const el = Array.from(document.querySelectorAll('*')).find(node => 
        (node.innerText && node.innerText.includes('أفق') && (node.tagName === 'BUTTON' || node.tagName === 'A' || node.classList.contains('hall-card') || node.onclick))
      );
      if (el) {
        console.log('Found ofoq element:', el.tagName, el.className, el.innerText.substring(0, 50));
        el.click();
        return true;
      }
      return false;
    });
    console.log('Ofoq element clicked:', ofoqClicked);

    await new Promise(r => setTimeout(r, 2000));

    // Check clicking on "الحجوزات" / "احجز الآن" in index.html
    console.log('\n▶️ Looking for booking / requests in index.html...');
    await page.evaluate(() => {
      const bookBtn = Array.from(document.querySelectorAll('a, button')).find(node => 
        node.innerText && (node.innerText.includes('احجز') || node.innerText.includes('الحجوزات'))
      );
      if (bookBtn) {
        console.log('Found book button:', bookBtn.tagName, bookBtn.href || '', bookBtn.innerText);
      }
    });

    // 3. INVESTIGATE BOOK.HTML
    console.log('\n--- Checking book.html (Standalone Booking Wizard) ---');
    await page.goto('http://127.0.0.1:3000/book.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1000));

    // 4. INVESTIGATE PC-BOOKING.HTML
    console.log('\n--- Checking pc-booking.html ---');
    await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1000));

    console.log('\n--- SUMMARY OF LOGS & ERRORS ---');
    console.log('Total Page Errors:', errors.length);
    console.log('Total Failed Requests:', failedRequests.length);

  } finally {
    await browser.close();
  }
})();
