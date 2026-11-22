require('dotenv').config();
const puppeteer = require('puppeteer');

async function testUI() {
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  
  const pageErrors = [];
  page.on('pageerror', err => pageErrors.push({ page: page.url(), error: err.message, stack: err.stack }));
  page.on('console', msg => {
    if (msg.type() === 'error') {
      pageErrors.push({ page: page.url(), error: msg.text() });
    }
  });

  // --- 1. Test / (Home Page) ---
  console.log('--- 1. Testing Home (/) ---');
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle2' });
  
  // Test clicking buttons
  const homeButtons = await page.$$('button, a.btn');
  console.log(`Found ${homeButtons.length} buttons on Home`);
  for (let i = 0; i < Math.min(homeButtons.length, 5); i++) {
    try {
      const text = await page.evaluate(el => el.innerText || el.textContent, homeButtons[i]);
      console.log(`Clicking home button: "${text.trim().slice(0, 25)}"`);
      await homeButtons[i].click();
      await new Promise(r => setTimeout(r, 200));
    } catch(e) {}
  }

  // --- 2. Test /book.html ---
  console.log('\n--- 2. Testing Booking (/book.html) ---');
  await page.goto('http://localhost:3000/book.html', { waitUntil: 'networkidle2' });
  
  // Test clicking hall options or step buttons
  const bookingButtons = await page.$$('button, .luxury-switch-btn, .hall-card');
  console.log(`Found ${bookingButtons.length} clickable elements on Book`);
  for (let i = 0; i < Math.min(bookingButtons.length, 6); i++) {
    try {
      const text = await page.evaluate(el => el.innerText || el.textContent, bookingButtons[i]);
      console.log(`Clicking book button: "${text.trim().slice(0, 25)}"`);
      await bookingButtons[i].click();
      await new Promise(r => setTimeout(r, 200));
    } catch(e) {}
  }

  // --- 3. Test /admin.html (Login & Dashboard) ---
  console.log('\n--- 3. Testing Admin (/admin.html) ---');
  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
  
  // Test logging in as master owner
  const emailInput = await page.$('input[type="email"], #login-email');
  const passwordInput = await page.$('input[type="password"], #login-password');
  const loginSubmit = await page.$('button[type="submit"].login-btn, #login-form-panel button[type="submit"]');

  if (emailInput && passwordInput && loginSubmit) {
    console.log('Attempting login on /admin.html...');
    await emailInput.type('nur.beik1237@gmail.com');
    // We can also test what happens with a click
    await passwordInput.type('wrongpassword_test');
    await loginSubmit.click();
    await new Promise(r => setTimeout(r, 1000));
    
    const errorBannerText = await page.evaluate(() => {
      const b = document.getElementById('login-error-banner');
      return b ? b.innerText : '';
    });
    console.log('Login error banner after bad pass:', errorBannerText.trim());
  }

  // Now login with proper token by injecting into localStorage to test authenticated dashboard buttons!
  console.log('\nInjecting master token to test authenticated dashboard tabs...');
  const jwt = require('jsonwebtoken');
  const { createUserSession } = require('../services/permissionService');
  const session = await createUserSession({ userId: 1, ipAddress: '127.0.0.1', userAgent: 'Puppeteer Test' });
  const masterToken = jwt.sign(
    { id: 1, email: 'nur.beik1237@gmail.com', role: 'owner', is_owner: 1, is_master_owner: 1, sessionId: session.sessionId, sessionToken: session.sessionToken },
    process.env.JWT_SECRET || 'majarra_super_secret_jwt_key_2026',
    { expiresIn: '2h' }
  );

  await page.evaluate((tok) => {
    localStorage.setItem('adminToken', tok);
    localStorage.setItem('adminEmail', 'nur.beik1237@gmail.com');
    localStorage.setItem('adminRole', 'owner');
    localStorage.setItem('admin_user_obj', JSON.stringify({ id: 1, email: 'nur.beik1237@gmail.com', role: 'owner', is_owner: 1, is_master_owner: 1 }));
    location.reload();
  }, masterToken);

  await page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {});
  await new Promise(r => setTimeout(r, 1500));

  // Check if admin dashboard is visible and test clicking all sidebar navigation tabs!
  const navTabs = await page.$$('.nav-item, .sidebar-nav a, [data-tab]');
  console.log(`Found ${navTabs.length} navigation tabs in dashboard`);
  for (let i = 0; i < navTabs.length; i++) {
    try {
      const text = await page.evaluate(el => el.innerText || el.textContent, navTabs[i]);
      console.log(`Clicking admin tab: "${text.trim().slice(0, 25)}"`);
      await navTabs[i].click();
      await new Promise(r => setTimeout(r, 400));
    } catch(e) {
      console.error('Error clicking tab:', e.message);
    }
  }

  // Check settings sub-tabs (Roles, Delegates, etc.)
  const settingsBtn = await page.$('[data-tab="settings"], #nav-settings, a[onclick*="settings"]');
  if (settingsBtn) {
    await settingsBtn.click();
    await new Promise(r => setTimeout(r, 500));
    const subtabs = await page.$$('.subtab-btn, [id^="tab-btn-"]');
    console.log(`Found ${subtabs.length} settings sub-tabs`);
    for (const st of subtabs) {
      const stText = await page.evaluate(el => el.innerText, st);
      console.log(`Clicking settings subtab: "${stText.trim()}"`);
      await st.click();
      await new Promise(r => setTimeout(r, 300));
    }
  }

  console.log('\n--- VERIFICATION SUMMARY ---');
  console.log('Total Page Errors captured:', pageErrors.length);
  if (pageErrors.length > 0) {
    console.error('Page Errors Details:', JSON.stringify(pageErrors, null, 2));
  } else {
    console.log('🎉 ZERO JAVASCRIPT ERRORS ENCOUNTERED!');
  }

  await browser.close();
}

testUI().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
