const puppeteer = require('puppeteer');
const path = require('path');

const ARTIFACTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
const delay = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

  console.log('Navigating to http://localhost:3000/admin.html ...');
  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

  // Login
  console.log('Logging in as Owner...');
  await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
  await page.type('#admin-password-input', 'Admin@2026');
  await page.click('#adminLoginForm button[type="submit"]');

  await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
  console.log('✅ Logged in successfully!');
  await delay(1500);

  // 1. Navigate to Settings — default should open 'site' (هوية ومعلومات المركز)
  console.log('Switching to Settings tab...');
  await page.evaluate(() => {
    switchAdminSubTab('settings');
  });
  await delay(1500);

  // Verify Horizontal Navbar & Site Identity Panel
  const siteCheck = await page.evaluate(() => {
    const nav = document.querySelector('.settings-horizontal-navbar');
    const tabs = document.querySelectorAll('.settings-nav-tab');
    const sitePanel = document.getElementById('subtab-panel-site');
    const siteName = document.getElementById('cfg-site-name');
    const siteTagline = document.getElementById('cfg-site-tagline');
    const siteHours = document.getElementById('cfg-site-hours');
    const siteBanner = document.getElementById('cfg-site-banner');
    const logoImg = document.getElementById('cfg-logo-preview');
    return {
      navbarFound: !!nav,
      tabsCount: tabs.length,
      sitePanelVisible: sitePanel && getComputedStyle(sitePanel).display !== 'none',
      siteNameVal: siteName ? siteName.value : null,
      siteTaglineVal: siteTagline ? siteTagline.value : null,
      siteHoursVal: siteHours ? siteHours.value : null,
      siteBannerVal: siteBanner ? siteBanner.value : null,
      logoSrc: logoImg ? logoImg.src : null
    };
  });
  console.log('Site Identity Check:', siteCheck);

  // Screenshot 1: Site Identity
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_53_settings_site_identity.png'),
    fullPage: false
  });
  console.log('Saved audit_53_settings_site_identity.png');

  // 2. Switch to Contact & Footer Tab
  console.log('Switching to Contact & Footer tab...');
  await page.evaluate(() => {
    switchSettingsMasterTab('contact');
  });
  await delay(1200);

  // Screenshot 2: Contact Channels & Live Footer Preview
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_54_settings_contact_and_footer.png'),
    fullPage: false
  });
  console.log('Saved audit_54_settings_contact_and_footer.png');

  // 3. Switch to Pricing Tab
  console.log('Switching to Pricing tab...');
  await page.evaluate(() => {
    switchSettingsMasterTab('pricing');
  });
  await delay(1200);

  // Screenshot 3: Pricing
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_55_settings_pricing.png'),
    fullPage: false
  });
  console.log('Saved audit_55_settings_pricing.png');

  // 4. Switch to Backup Tab
  console.log('Switching to Backup tab...');
  await page.evaluate(() => {
    switchSettingsMasterTab('backup');
  });
  await delay(1200);

  const backupCheck = await page.evaluate(() => {
    const backupPanel = document.getElementById('subtab-panel-backup');
    const filenameEl = document.getElementById('backup-filename-display');
    return {
      backupPanelVisible: backupPanel && getComputedStyle(backupPanel).display !== 'none',
      filename: filenameEl ? filenameEl.innerText : null
    };
  });
  console.log('Backup Check:', backupCheck);

  // Screenshot 4: Backup System
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_56_settings_backup_system.png'),
    fullPage: false
  });
  console.log('Saved audit_56_settings_backup_system.png');

  // 5. Mobile Responsive Viewport Check
  console.log('Testing Mobile Viewport (390x844)...');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.evaluate(() => {
    switchSettingsMasterTab('site');
  });
  await delay(1200);

  // Screenshot 5: Mobile Responsive
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_57_settings_mobile_horizontal.png'),
    fullPage: false
  });
  console.log('Saved audit_57_settings_mobile_horizontal.png');

  console.log('🎉 All Settings Suite v3 tests completed successfully!');
  await browser.close();
})();
