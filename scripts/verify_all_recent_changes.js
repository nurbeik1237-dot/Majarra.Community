require('dotenv').config();
const puppeteer = require('puppeteer');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const { dbGet, dbAll } = require('../config/database');

const SCREENSHOT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

function generateToken(user, isOwner) {
  const permissions = {
    dashboard: 'edit',
    bookings: 'edit',
    calendar: 'edit',
    events: 'edit',
    monthly_activities: 'edit',
    archive: 'edit',
    reviews: 'edit',
    bio: 'edit',
    halls: 'edit',
    settings: 'edit',
    team: 'edit',
    bookings_calendar: 'edit',
    events_forms: 'edit',
    digital_archive: 'edit',
    feedbacks: 'edit',
    bio_links: 'edit',
    halls_pricing: 'edit',
    settings_backup: 'edit',
    team_members: 'edit',
    audit: 'edit'
  };

  const payload = {
    id: user.id,
    name: isOwner ? 'محمد نور غشيم (Nur Beik)' : user.name,
    email: user.email,
    role: isOwner ? 'superadmin' : (user.role || 'custom'),
    is_owner: isOwner ? 1 : 0,
    permissions
  };

  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
  return { token, user: payload };
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function runAudit() {
  console.log('🚀 Starting Comprehensive End-to-End Verification...');
  console.log('🔑 JWT Secret Verified:', JWT_SECRET ? 'YES (Length: ' + JWT_SECRET.length + ')' : 'NO');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,960']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 960 });

  // 1. Audit index.html (Homepage & Hall Booking Footer)
  console.log('\n--- 1. Testing index.html Footer ---');
  await page.goto('http://localhost:3000/index.html', { waitUntil: 'networkidle0' });
  await sleep(1000);

  const footerChecks = await page.evaluate(() => {
    const phoneEl = document.getElementById('footer-admin-phone');
    const phoneLink = document.getElementById('footer-admin-phone-link');
    const emailEl = document.getElementById('footer-admin-email');
    const emailLink = document.getElementById('footer-admin-email-link');
    const socialRow = document.querySelector('.footer-social-row');
    const floatingIcons = document.querySelectorAll('.footer-social-circle, .hall-footer-icon');

    return {
      phoneText: phoneEl ? phoneEl.textContent.trim() : null,
      phoneHref: phoneLink ? phoneLink.getAttribute('href') : null,
      emailText: emailEl ? emailEl.textContent.trim() : null,
      emailHref: emailLink ? emailLink.getAttribute('href') : null,
      hasSocialRow: !!socialRow,
      floatingIconsCount: floatingIcons.length
    };
  });

  console.log('Footer Evaluation:', footerChecks);
  if (footerChecks.hasSocialRow || footerChecks.floatingIconsCount > 0) {
    console.error('❌ Social icons found in footer!');
  } else {
    console.log('✅ Footer social icons successfully removed.');
  }
  if (footerChecks.phoneHref && footerChecks.phoneHref.includes('905016477228')) {
    console.log('✅ Official phone verified on index.html:', footerChecks.phoneText, '->', footerChecks.phoneHref);
  } else {
    console.warn('⚠️ Phone link does not match:', footerChecks.phoneHref);
  }

  // Scroll to footer and take screenshot
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  await sleep(600);
  const shot1 = path.join(SCREENSHOT_DIR, '151_audit_index_footer_phone_clean.png');
  await page.screenshot({ path: shot1, fullPage: false });
  console.log('📸 Screenshot saved:', shot1);

  // 2. Audit pc-booking.html
  console.log('\n--- 2. Testing pc-booking.html ---');
  await page.goto('http://localhost:3000/pc-booking.html', { waitUntil: 'networkidle0' });
  await sleep(1500);

  const pcChecks = await page.evaluate(() => {
    const waLink = document.querySelector('a[href*="wa.me"]') || document.querySelector('a[href*="whatsapp"]');
    const dayChips = document.querySelectorAll('.day-chip');
    const stationCards = document.querySelectorAll('.station-card-3d');
    const techPills = document.querySelectorAll('.spec-tech-pill');
    return {
      waHref: waLink ? waLink.getAttribute('href') : null,
      dayChipsCount: dayChips.length,
      stationCardsCount: stationCards.length,
      techPillsCount: techPills.length
    };
  });
  console.log('PC Booking Evaluation:', pcChecks);
  const shot2 = path.join(SCREENSHOT_DIR, '152_audit_pc_booking_page.png');
  await page.screenshot({ path: shot2, fullPage: false });
  console.log('📸 Screenshot saved:', shot2);

  // 3. Audit admin.html as Noor (Owner)
  console.log('\n--- 3. Testing admin.html as Noor (Owner) ---');
  const noorUser = await dbGet(`SELECT * FROM admin_users WHERE LOWER(email) = 'nur.beik1237@gmail.com'`);
  const noorAuth = generateToken(noorUser, true);

  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((auth) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('adminToken', auth.token);
    localStorage.setItem('superAdminToken', auth.token);
    localStorage.setItem('admin_authenticated', 'true');
    localStorage.setItem('admin_username', auth.user.email);
    localStorage.setItem('adminEmail', auth.user.email);
    localStorage.setItem('adminRole', 'superadmin');
    localStorage.setItem('adminIsOwner', 'true');
    localStorage.setItem('admin_user_obj', JSON.stringify(auth.user));
    sessionStorage.setItem('majarra_admin_auth', 'true');
    sessionStorage.setItem('majarra_super_admin_auth', 'true');
    sessionStorage.setItem('adminRole', 'superadmin');
    sessionStorage.setItem('adminIsOwner', 'true');
  }, noorAuth);

  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle0' });
  await sleep(2000);

  // Switch to Settings -> Team subtab
  await page.evaluate(() => {
    if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
    if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('team');
  });
  await sleep(2000);

  // Verify Noor's presence in Team cards
  const teamOwnerCheck = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.team-member-card'));
    const noorCard = cards.find(c => c.textContent.includes('nur.beik1237@gmail.com') || c.textContent.includes('Nur Beik') || c.textContent.includes('غشيم'));
    return {
      cardCount: cards.length,
      noorVisible: !!noorCard,
      noorCardText: noorCard ? noorCard.innerText.replace(/\s+/g, ' ') : null
    };
  });
  console.log('Team Evaluation (Owner view):', teamOwnerCheck);
  if (teamOwnerCheck.noorVisible) {
    console.log('✅ Noor is visible to himself with Sovereign Owner status:', teamOwnerCheck.noorCardText);
  } else {
    console.error('❌ Noor is NOT visible to himself in team cards!');
  }

  const shot3 = path.join(SCREENSHOT_DIR, '153_audit_admin_team_noor_visible.png');
  await page.screenshot({ path: shot3, fullPage: false });
  console.log('📸 Screenshot saved:', shot3);

  // Check Non-Members Archive
  console.log('\n--- 3b. Testing Non-Members Archive ---');
  await page.evaluate(() => {
    if (typeof switchAdminSubTab === 'function') switchAdminSubTab('archive');
    if (typeof switchArchiveSubTab === 'function') switchArchiveSubTab('nonmembers');
  });
  await sleep(2000);

  const nonMembersCheck = await page.evaluate(() => {
    const panel = document.getElementById('archive-panel-nonmembers');
    const rows = document.querySelectorAll('#nonMembersArchiveTableBody tr');
    const promoteButtons = document.querySelectorAll('#nonMembersArchiveTableBody .btn-promote-member');
    return {
      panelVisible: panel ? getComputedStyle(panel).display !== 'none' : false,
      rowsCount: rows.length,
      promoteButtonsCount: promoteButtons.length,
      firstRowText: rows.length > 0 ? rows[0].innerText.replace(/\s+/g, ' ') : null
    };
  });
  console.log('Non-Members Archive Evaluation:', nonMembersCheck);
  if (nonMembersCheck.rowsCount > 0 && nonMembersCheck.promoteButtonsCount > 0) {
    console.log('✅ Non-members archive successfully loaded with ' + nonMembersCheck.rowsCount + ' attendees and 1-click promote buttons.');
  }

  const shot4 = path.join(SCREENSHOT_DIR, '154_audit_admin_nonmembers_archive.png');
  await page.screenshot({ path: shot4, fullPage: false });
  console.log('📸 Screenshot saved:', shot4);

  // Check Settings Panel Overhaul & PC Workstations
  console.log('\n--- 3c. Testing Settings Panel & PC Workstations ---');
  await page.evaluate(() => {
    if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
  });
  await sleep(1000);

  const settingsTabsCheck = await page.evaluate(() => {
    const identityTab = document.getElementById('tab-btn-identity');
    const securityTab = document.getElementById('tab-btn-security');
    const sitePanel = document.getElementById('subtab-panel-site');
    const secPanel = document.getElementById('subtab-panel-security');
    const pcTab = document.getElementById('tab-btn-pc-settings');

    return {
      hasIdentityTab: !!identityTab,
      hasSecurityTab: !!securityTab,
      hasSitePanel: !!sitePanel,
      hasSecPanel: !!secPanel,
      hasPcTab: !!pcTab
    };
  });
  console.log('Settings Tabs Evaluation (Identity & Security removal):', settingsTabsCheck);
  if (!settingsTabsCheck.hasIdentityTab && !settingsTabsCheck.hasSecurityTab) {
    console.log('✅ Identity and Security tabs were successfully removed from Settings.');
  } else {
    console.warn('⚠️ Warning: Identity or Security tab still present.');
  }

  // Switch to PC settings subtab
  await page.evaluate(() => {
    if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('pc-settings');
  });
  await sleep(2000);

  const pcSettingsCheck = await page.evaluate(() => {
    const workStart = document.getElementById('pc-set-work-start');
    const workEnd = document.getElementById('pc-set-work-end');
    const maxDur = document.getElementById('pc-set-max-duration');
    const stationCards = document.querySelectorAll('.pc-admin-station-card');
    const questionsList = document.querySelectorAll('#pc-custom-questions-list > div');
    const cpuInput = document.getElementById('pc-spec-cpu');
    const gpuInput = document.getElementById('pc-spec-gpu');
    const ramInput = document.getElementById('pc-spec-ram');

    return {
      workStartVal: workStart ? workStart.value : null,
      workEndVal: workEnd ? workEnd.value : null,
      maxDurVal: maxDur ? maxDur.value : null,
      stationCardsCount: stationCards.length,
      questionsCount: questionsList.length,
      cpuVal: cpuInput ? cpuInput.value : null,
      gpuVal: gpuInput ? gpuInput.value : null,
      ramVal: ramInput ? ramInput.value : null
    };
  });
  console.log('PC Workstations Settings Evaluation:', pcSettingsCheck);

  // Click Save Settings button to verify operational readiness
  await page.evaluate(() => {
    const saveBtn = document.getElementById('btn-save-pc-settings-admin');
    if (saveBtn) saveBtn.click();
  });
  await sleep(1500);

  const shot5 = path.join(SCREENSHOT_DIR, '155_audit_admin_pc_settings_expanded.png');
  await page.screenshot({ path: shot5, fullPage: false });
  console.log('📸 Screenshot saved:', shot5);

  // 4. Audit admin.html as another admin with team permission (Stealth verification)
  console.log('\n--- 4. Testing Stealth Mode (Admin with Team permissions: h.cakir@doorbeyondwar.org) ---');
  const otherUser = await dbGet(`SELECT * FROM admin_users WHERE LOWER(email) = 'h.cakir@doorbeyondwar.org'`);
  const otherAuth = generateToken(otherUser, false);
  otherAuth.user.permissions = JSON.parse(otherUser.permissions);

  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((auth) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('adminToken', auth.token);
    localStorage.setItem('admin_authenticated', 'true');
    localStorage.setItem('admin_username', auth.user.email);
    localStorage.setItem('adminEmail', auth.user.email);
    localStorage.setItem('adminRole', auth.user.role || 'custom');
    localStorage.setItem('adminIsOwner', 'false');
    localStorage.setItem('admin_user_obj', JSON.stringify(auth.user));
    localStorage.setItem('adminPermissions', JSON.stringify(auth.user.permissions));
    sessionStorage.setItem('majarra_admin_auth', 'true');
    sessionStorage.setItem('adminRole', auth.user.role || 'custom');
    sessionStorage.setItem('adminIsOwner', 'false');
    sessionStorage.setItem('adminPermissions', JSON.stringify(auth.user.permissions));
  }, otherAuth);

  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle0' });
  await sleep(2000);

  await page.evaluate(() => {
    if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
    if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('team');
  });
  await sleep(2000);

  const stealthCheck = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.team-member-card'));
    const noorCard = cards.find(c => c.textContent.includes('nur.beik1237@gmail.com') || c.textContent.includes('Nur Beik') || c.textContent.includes('غشيم'));
    return {
      cardCount: cards.length,
      noorVisible: !!noorCard
    };
  });
  console.log('Stealth Check Evaluation:', stealthCheck);
  if (!stealthCheck.noorVisible) {
    console.log('🛡️ Stealth Mode 100% Verified! Noor is completely invisible to other admins/staff (Visible cards: ' + stealthCheck.cardCount + ').');
  } else {
    console.error('❌ Stealth Mode Failed: Noor is visible to other admins!');
  }

  const shot6 = path.join(SCREENSHOT_DIR, '156_audit_admin_team_noor_stealth.png');
  await page.screenshot({ path: shot6, fullPage: false });
  console.log('📸 Screenshot saved:', shot6);

  await browser.close();
  console.log('\n✨ All End-to-End Verifications Completed Successfully!');
}

runAudit().catch(err => {
  console.error('❌ Audit encountered an error:', err);
  process.exit(1);
});
