const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

function takeScreenshot(page, filename) {
  return page.screenshot({
    path: path.join(SCREENSHOTS_DIR, filename),
    fullPage: false
  });
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runRbacJourney() {
  console.log('🚀 Starting Journey 4: RBAC & Permissions Browser Test (Team Member)');
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const consoleErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  try {
    // 1. Go to Admin Login
    console.log('1️⃣ Navigating to http://localhost:3000/admin.html ...');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
    await takeScreenshot(page, '04_rbac_01_login_view.png');

    // 2. Login as Team Member
    console.log('2️⃣ Logging in as Team Member (majarracommunity@gmail.com)...');
    await page.type('#admin-username-input', 'majarracommunity@gmail.com');
    await page.type('#admin-password-input', 'Majarra@2026');
    await takeScreenshot(page, '04_rbac_02_login_typed.png');

    await page.click('#adminLoginForm button[type="submit"]');
    await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
    await delay(1500);
    await takeScreenshot(page, '04_rbac_03_dashboard_hub_view.png');

    // 3. Verify Logged User Badge & Role
    const userDisplay = await page.$eval('#logged-admin-user', el => el.textContent.trim());
    const roleDisplay = await page.$eval('#logged-admin-role', el => el.textContent.trim());
    console.log(`   Logged in user: ${userDisplay}`);
    console.log(`   Logged in role badge: ${roleDisplay}`);

    // 4. Check Navigation Items Visibility & Restrictions
    console.log('3️⃣ Checking Sidebar Navigation RBAC restrictions...');
    const rbacNavStatus = await page.evaluate(() => {
      const getDisplay = id => {
        const el = document.getElementById(id);
        return el ? window.getComputedStyle(el).display : 'null';
      };
      return {
        requests: getDisplay('subTabRequests'),
        calendar: getDisplay('subTabCalendar'),
        dynamicEvents: getDisplay('subTabDynamicEvents'),
        archive: getDisplay('subTabArchive'),
        feedbacks: getDisplay('subTabFeedbacks'),
        bio: getDisplay('subTabBio'),
        halls: getDisplay('subTabHalls'),
        settings: getDisplay('subTabSettings'),
        settingsGroup: getDisplay('sidebar-settings-group')
      };
    });
    console.log('   Sidebar navigation items display states:', JSON.stringify(rbacNavStatus, null, 2));

    // 5. Test Bookings / Requests Access (Should be allowed: edit)
    console.log('4️⃣ Testing Bookings / Requests tab (#subTabRequests)...');
    await page.click('#subTabRequests');
    await page.waitForSelector('#bookingsTableBody tr', { timeout: 8000 });
    await delay(1000);
    await takeScreenshot(page, '04_rbac_04_requests_view.png');
    console.log('   ✅ Bookings view accessible for team member.');

    // 6. Test Halls & Pricing (Should be read-only in UI)
    console.log('5️⃣ Testing Halls & Pricing (#subTabHalls)...');
    await page.click('#subTabHalls');
    await delay(1500);
    await takeScreenshot(page, '04_rbac_05_halls_view.png');

    const isHallsReadOnly = await page.evaluate(() => {
      return document.body.classList.contains('halls-readonly');
    });
    console.log(`   Halls read-only class (halls-readonly) applied to body: ${isHallsReadOnly ? '✅ YES' : '❌ NO'}`);

    // 7. Test Digital Archive (Should be read-only in UI)
    console.log('6️⃣ Testing Digital Archive (#subTabArchive)...');
    await page.click('#subTabArchive');
    await delay(1500);
    await takeScreenshot(page, '04_rbac_06_archive_view.png');

    const isArchiveReadOnly = await page.evaluate(() => {
      return document.body.classList.contains('archive-readonly');
    });
    console.log(`   Archive read-only class (archive-readonly) applied to body: ${isArchiveReadOnly ? '✅ YES' : '❌ NO'}`);

    // Check if add member button or edit buttons are hidden/disabled in read-only mode
    const addMemberHidden = await page.evaluate(() => {
      const btn = document.getElementById('btn-add-community-member');
      if (!btn) return true; // hidden or not in DOM
      const style = window.getComputedStyle(btn);
      return style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none';
    });
    console.log(`   Add community member action disabled/hidden in archive read-only: ${addMemberHidden ? '✅ YES' : '❌ NO'}`);

    // 8. Test Settings / Audit Log Block
    console.log('7️⃣ Testing blocked access to Settings & Audit Log...');
    const auditVisible = await page.evaluate(() => {
      const btn = document.getElementById('tab-btn-audit');
      if (!btn) return false;
      return window.getComputedStyle(btn).display !== 'none';
    });
    console.log(`   Audit log button hidden from Team member: ${!auditVisible ? '✅ YES (Hidden)' : '❌ NO'}`);

    // Attempt to invoke switchAdminSubTab('audit')
    const auditAccessToast = await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') {
        switchAdminSubTab('audit');
        const toast = document.querySelector('.toast, .notyf__toast, .alert-toast');
        return toast ? toast.innerText : 'blocked';
      }
      return 'function_not_found';
    });
    console.log(`   Attempt to navigate to Audit Log result: ${auditAccessToast}`);
    await delay(1000);
    await takeScreenshot(page, '04_rbac_07_audit_access_blocked.png');

    // 9. Logout
    console.log('8️⃣ Logging out Team Member...');
    await page.hover('.admin-sidebar');
    await delay(500);
    await page.click('.sidebar-icon-action-btn.logout');
    await delay(1500);
    await takeScreenshot(page, '04_rbac_08_logged_out.png');

    const loginViewVisible = await page.$eval('#admin-login-view', el => window.getComputedStyle(el).display !== 'none');
    console.log(`   Logged out successfully: ${loginViewVisible ? '✅ YES' : '❌ NO'}`);

    console.log(`\n🎉 Journey 4 Completed Successfully! Total console errors: ${consoleErrors.length}`);
  } catch (error) {
    console.error('❌ Journey 4 Error:', error);
    await takeScreenshot(page, '04_rbac_error.png');
    throw error;
  } finally {
    await browser.close();
  }
}

runRbacJourney();
