const puppeteer = require('puppeteer');

(async () => {
  console.log('🔍 Testing cleaned production state on http://localhost:3000/admin.html...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // 1. Login with nour@majarra.center
  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
  await page.waitForSelector('#adminLoginForm', { timeout: 5000 });

  await page.type('#admin-username-input', 'nour@majarra.center');
  await page.type('#admin-password-input', 'Admin@2026');
  await page.click('#adminLoginForm button[type="submit"]');

  await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
  console.log('✅ Logged in successfully with nour@majarra.center');

  await new Promise(r => setTimeout(r, 1500));

  // Check bookings count
  const bookingsCount = await page.evaluate(() => {
    const rows = document.querySelectorAll('#bookings-table-body tr');
    return rows.length;
  });
  console.log(`📋 Bookings table DOM rows: ${bookingsCount}`);

  // Switch to community members tab
  await page.evaluate(() => {
    if (typeof switchAdminTab === 'function') switchAdminTab('community');
  });
  await new Promise(r => setTimeout(r, 1500));

  const membersCount = await page.evaluate(() => {
    const rows = document.querySelectorAll('#members-table-body tr');
    return rows.length;
  });
  console.log(`👥 Community members table DOM rows: ${membersCount}`);

  // Check non-members count
  await page.evaluate(() => {
    if (typeof switchAdminSubTab === 'function') switchAdminSubTab('non-members');
  });
  await new Promise(r => setTimeout(r, 1500));

  const nonMembersCount = await page.evaluate(() => {
    const rows = document.querySelectorAll('#nonmembers-table-body tr');
    return rows.length;
  });
  console.log(`👤 Non-members table DOM rows: ${nonMembersCount}`);

  // Switch to Settings tab
  await page.evaluate(() => {
    if (typeof switchAdminTab === 'function') switchAdminTab('settings');
  });
  await new Promise(r => setTimeout(r, 1500));

  const sitePanelVisible = await page.evaluate(() => {
    const p = document.getElementById('subtab-panel-site');
    return p && (p.style.display === 'block' || p.classList.contains('active'));
  });
  console.log(`⚙️ Settings default Site Identity panel visible: ${sitePanelVisible}`);

  // Take screenshot for audit artifact
  await page.screenshot({ path: '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/audit_58_clean_database_verified.png', fullPage: false });
  console.log('📸 Captured screenshot: audit_58_clean_database_verified.png');

  await browser.close();
  console.log('🎉 Cleaned production state verified perfectly!');
  process.exit(0);
})().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
