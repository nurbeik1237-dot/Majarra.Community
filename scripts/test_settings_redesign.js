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

  // 1. Navigate to Settings
  console.log('Switching to Settings tab...');
  await page.evaluate(() => {
    switchAdminSubTab('settings');
    switchSettingsMasterTab('pricing');
  });
  await delay(1500);

  // Verify Master Sidebar
  const sidebarExists = await page.evaluate(() => {
    const sb = document.querySelector('.settings-master-sidebar');
    const items = document.querySelectorAll('.settings-nav-item');
    return {
      sidebarFound: !!sb,
      itemCount: items.length
    };
  });
  console.log('Sidebar check:', sidebarExists);

  // Screenshot 1: Pricing Tab
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_48_settings_pricing_redesign.png'),
    fullPage: false
  });
  console.log('Saved audit_48_settings_pricing_redesign.png');

  // 2. Switch to Contact Tab (the one user showed in media_1795775070143.png)
  console.log('Switching to Contact subtab...');
  await page.evaluate(() => {
    switchSettingsMasterTab('contact');
  });
  await delay(1200);

  // Verify Live Footer Preview elements
  const contactCheck = await page.evaluate(() => {
    const waInput = document.getElementById('cfg-admin-phone');
    const emailInput = document.getElementById('cfg-admin-email');
    const previewBox = document.querySelector('.live-footer-preview-box');
    const monoBtns = document.querySelectorAll('.preview-mono-btn');
    return {
      phone: waInput ? waInput.value : null,
      email: emailInput ? emailInput.value : null,
      previewBoxExists: !!previewBox,
      monoBtnCount: monoBtns.length
    };
  });
  console.log('Contact Check:', contactCheck);

  // Screenshot 2: Contact Tab with Live Footer Preview
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_49_settings_contact_live_preview.png'),
    fullPage: false
  });
  console.log('Saved audit_49_settings_contact_live_preview.png');

  // 3. Switch to Policies Tab
  console.log('Switching to Policies subtab...');
  await page.evaluate(() => {
    switchSettingsMasterTab('policies');
  });
  await delay(1200);

  // Screenshot 3: Policies Tab with Receipt Simulation
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_50_settings_policies_receipt_preview.png'),
    fullPage: false
  });
  console.log('Saved audit_50_settings_policies_receipt_preview.png');

  // 4. Switch to PC Settings Tab
  console.log('Switching to PC Settings subtab...');
  await page.evaluate(() => {
    switchSettingsMasterTab('pc-settings');
  });
  await delay(1200);

  // Screenshot 4: PC Settings Tab
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_51_settings_pc_redesign.png'),
    fullPage: false
  });
  console.log('Saved audit_51_settings_pc_redesign.png');

  // 5. Test Mobile Responsiveness
  console.log('Testing Mobile Viewport (390x844)...');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.evaluate(() => {
    switchSettingsMasterTab('contact');
  });
  await delay(1200);

  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_52_settings_mobile_responsive.png'),
    fullPage: false
  });
  console.log('Saved audit_52_settings_mobile_responsive.png');

  await browser.close();
  console.log('Audit completed successfully!');
})();
