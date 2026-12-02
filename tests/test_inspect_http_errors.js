const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();

  page.on('response', res => {
    if (res.status() >= 400) {
      console.log(`[HTTP ${res.status()}] ${res.request().method()} ${res.url()}`);
    }
  });

  console.log('\n--- Navigating to index.html ---');
  await page.goto('http://127.0.0.1:3000/index.html', { waitUntil: 'networkidle2' });

  console.log('\n--- Navigating to admin.html (Unauthenticated) ---');
  await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle2' });

  // Now authenticate
  const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
  });
  const loginData = await loginRes.json();
  console.log('Login token:', loginData.token ? 'YES' : 'NO');

  await page.evaluate((tok, u) => {
    localStorage.setItem('adminToken', tok);
    localStorage.setItem('superAdminToken', tok);
    localStorage.setItem('admin_authenticated', 'true');
    localStorage.setItem('admin_user_obj', JSON.stringify(u));
  }, loginData.token, loginData.user);

  console.log('\n--- Reloading admin.html (Authenticated) ---');
  await page.reload({ waitUntil: 'networkidle2' });

  await browser.close();
})();
