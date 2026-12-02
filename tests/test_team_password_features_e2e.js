const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/password_feature');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

const delay = ms => new Promise(res => setTimeout(res, ms));

function assert(condition, message, detail = '') {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${message} ${detail ? '(' + detail + ')' : ''}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✅ ${message}`);
}

async function run() {
  console.log('🚀 Starting Team Password & Mandatory Change E2E Test Suite...');

  require('dotenv').config();
  const bcrypt = require('bcryptjs');
  const { dbRun } = require('../config/database');
  const { encryptSecret } = require('../services/encryptionService');
  const hash = await bcrypt.hash('Itaki@2026', 10);
  const enc = encryptSecret('Itaki@2026');
  await dbRun('UPDATE admin_users SET password = ?, plain_password = ?, must_change_password = 1 WHERE email = ?', [hash, enc, 'itakinur@gmail.com']);
  const mHash = await bcrypt.hash('Majarra@2026', 10);
  const mEnc = encryptSecret('Majarra@2026');
  await dbRun('UPDATE admin_users SET password = ?, plain_password = ?, must_change_password = 1 WHERE email = ?', [mHash, mEnc, 'majarracommunity@gmail.com']);

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // ─────────────────────────────────────────────────────────────
  // STEP 1: Owner Login & Password Visibility Verification
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- STEP 1: Login as Owner & Check Team Password Display ---');
  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'domcontentloaded' });
  await delay(1000);

  // Log in as Owner
  await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
  await page.type('#admin-password-input', 'Admin@2026');
  await page.click('#adminLoginForm button[type="submit"]');

  await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
  assert(true, 'Owner logged in successfully');

  // Navigate to Settings -> Team subtab
  await page.evaluate(() => {
    if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
    if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('team');
  });
  await delay(1200);

  // Verify team cards container has rendered
  const ownerBanner = await page.$('.team-owner-executive-card');
  const staffCardsCount = await page.$$eval('.team-member-card:not(.team-owner-executive-card)', cards => cards.length);
  assert(ownerBanner !== null && staffCardsCount === 3, 'Owner banner and 3 staff team cards rendered', `Staff count: ${staffCardsCount}`);

  // Find Majarra Community card (ID 3)
  const majarraPassTextBefore = await page.$eval('#card-pass-text-3', el => el.textContent.trim());
  assert(majarraPassTextBefore === '••••••••', 'Majarra password is masked by default', majarraPassTextBefore);

  // Click eye icon on Majarra Community card
  await page.click('#btn-card-pwd-3');
  await delay(300);

  const majarraPassTextAfter = await page.$eval('#card-pass-text-3', el => el.textContent.trim());
  assert(majarraPassTextAfter === 'Majarra@2026', 'Owner can reveal Majarra password', majarraPassTextAfter);

  // Click eye icon on Itaki card (ID 4)
  await page.click('#btn-card-pwd-4');
  await delay(300);
  const itakiPassBeforeChange = await page.$eval('#card-pass-text-4', el => el.textContent.trim());
  assert(itakiPassBeforeChange === 'Itaki@2026', 'Owner can reveal Itaki initial password', itakiPassBeforeChange);

  // Take screenshot of Owner viewing revealed passwords
  const shot1 = path.join(SCREENSHOTS_DIR, '01_owner_revealed_passwords.png');
  await page.screenshot({ path: shot1, fullPage: false });
  console.log('📸 Screenshot saved:', shot1);

  // ─────────────────────────────────────────────────────────────
  // STEP 2: Team Member First Login & Mandatory Password Change
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- STEP 2: Staff Member Login & Mandatory Password Prompt ---');
  
  // Log out Owner
  await page.evaluate(() => performAdminLogout());
  await page.waitForSelector('#admin-login-view', { visible: true, timeout: 5000 });
  await delay(400);
  assert(true, 'Owner logged out cleanly');

  // Log in as Itaki (itakinur@gmail.com) with temporary password (Itaki@2026)
  await page.$eval('#admin-username-input', el => el.value = '');
  await page.$eval('#admin-password-input', el => el.value = '');
  await page.type('#admin-username-input', 'itakinur@gmail.com');
  await page.type('#admin-password-input', 'Itaki@2026');
  await page.click('#adminLoginForm button[type="submit"]');

  // Verify Mandatory Modal pops up and dashboard is NOT visible
  await page.waitForSelector('#mandatory-password-change-modal', { visible: true, timeout: 6000 });
  const isDashVisible = await page.$eval('#admin-dashboard-view', el => el.style.display !== 'none');
  assert(!isDashVisible, 'Dashboard view is strictly blocked while mandatory change modal is active');

  // Take screenshot of mandatory modal
  const shot2 = path.join(SCREENSHOTS_DIR, '02_mandatory_password_modal.png');
  await page.screenshot({ path: shot2, fullPage: false });
  console.log('📸 Screenshot saved:', shot2);

  // Set Itaki's new personal password
  const newStaffPassword = 'NurStaff#2026!Choice';
  await page.type('#mandatory-new-password', newStaffPassword);
  await page.type('#mandatory-confirm-password', newStaffPassword);
  await page.click('#mandatoryPasswordChangeForm button[type="submit"]');

  // Wait for modal to close and dashboard to open
  await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
  const isModalClosed = await page.$eval('#mandatory-password-change-modal', el => el.style.display === 'none');
  assert(isModalClosed, 'Mandatory modal closed after successfully changing password');
  assert(true, 'Staff member entered dashboard after choosing personal password');

  // Take screenshot of staff dashboard
  const shot3 = path.join(SCREENSHOTS_DIR, '03_staff_dashboard_after_password_set.png');
  await page.screenshot({ path: shot3, fullPage: false });
  console.log('📸 Screenshot saved:', shot3);

  // ─────────────────────────────────────────────────────────────
  // STEP 3: Owner Checks Updated Member Password
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- STEP 3: Re-login as Owner & Verify Updated Member Password ---');
  
  // Log out Staff member
  await page.evaluate(() => performAdminLogout());
  await page.waitForSelector('#admin-login-view', { visible: true, timeout: 5000 });
  await delay(400);

  // Log in as Owner again
  await page.$eval('#admin-username-input', el => el.value = '');
  await page.$eval('#admin-password-input', el => el.value = '');
  await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
  await page.type('#admin-password-input', 'Admin@2026');
  await page.click('#adminLoginForm button[type="submit"]');
  await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });

  // Navigate to Team subtab
  await page.evaluate(() => {
    if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
    if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('team');
  });
  await delay(1200);

  // Reveal Itaki's password now
  await page.click('#btn-card-pwd-4');
  await delay(300);

  const itakiPassAfterChoice = await page.$eval('#card-pass-text-4', el => el.textContent.trim());
  assert(itakiPassAfterChoice === newStaffPassword, 'Owner can see the newly chosen password set by member!', itakiPassAfterChoice);

  // Take screenshot of Owner seeing the member's newly chosen password
  const shot4 = path.join(SCREENSHOTS_DIR, '04_owner_sees_member_chosen_password.png');
  await page.screenshot({ path: shot4, fullPage: false });
  console.log('📸 Screenshot saved:', shot4);

  console.log('\n🎉 ALL TEAM PASSWORD FEATURES PASSED 100% WITH ZERO ERRORS!');
  await browser.close();
}

run().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
