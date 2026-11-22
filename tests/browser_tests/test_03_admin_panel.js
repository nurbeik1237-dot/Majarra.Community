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

async function runAdminJourney() {
  console.log('🚀 Starting Journey 3: Full Admin Panel Operations (Owner)');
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
    // 1. Navigate to /admin.html
    console.log('1️⃣ Navigating to http://localhost:3000/admin.html ...');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
    await takeScreenshot(page, '03_admin_01_login_initial.png');

    // 2. Test Invalid Login
    console.log('2️⃣ Testing invalid login credentials...');
    await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
    await page.type('#admin-password-input', 'WrongPassword123');
    await takeScreenshot(page, '03_admin_02_login_typed_wrong.png');

    await page.click('#adminLoginForm button[type="submit"]');
    await delay(1000);
    await takeScreenshot(page, '03_admin_03_login_failed_error.png');

    const errorVisible = await page.$eval('#login-error-banner', el => window.getComputedStyle(el).display !== 'none');
    console.log(`   Invalid login error banner displayed: ${errorVisible ? '✅ YES' : '❌ NO'}`);
    if (!errorVisible) {
      throw new Error('Expected login error banner to be visible upon bad credentials.');
    }

    // 3. Test Successful Login as Owner
    console.log('3️⃣ Logging in with correct Owner credentials (nur.beik1237@gmail.com)...');
    // Clear fields
    await page.$eval('#admin-password-input', el => el.value = '');
    await page.type('#admin-password-input', 'Admin@2026');
    await page.click('#adminLoginForm button[type="submit"]');

    // Wait for authenticated dashboard view to be visible
    await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
    console.log('   ✅ Successfully logged in! Admin dashboard view rendered.');
    await delay(1500); // Allow stats and hub to populate
    await takeScreenshot(page, '03_admin_04_dashboard_hub_view.png');

    // Verify logged in user badge
    const loggedUser = await page.$eval('#logged-admin-user', el => el.textContent.trim());
    console.log(`   Logged in username displayed: ${loggedUser}`);

    // 4. Navigate to Incoming Bookings (Requests)
    console.log('4️⃣ Navigating to Requests / Bookings tab (#subTabRequests)...');
    await page.click('#subTabRequests');
    await page.waitForSelector('#bookingsTableBody tr', { timeout: 8000 });
    await delay(1000);
    await takeScreenshot(page, '03_admin_05_requests_view.png');

    // Check if the newly submitted booking MJR-5251 appears
    const bookingRowData = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('#bookingsTableBody tr'));
      const target = rows.find(r => r.innerText.includes('MJR-5251') || r.innerText.includes('أحمد السعيد'));
      if (target) {
        return {
          found: true,
          text: target.innerText.replace(/\s+/g, ' ')
        };
      }
      return { found: false, text: '' };
    });
    console.log(`   Newly submitted booking MJR-5251 found in Bookings list: ${bookingRowData.found ? '✅ YES' : '❌ NO'}`);
    if (bookingRowData.found) {
      console.log(`   Row content preview: ${bookingRowData.text.slice(0, 100)}...`);
    }

    // Inspect search bar RTL padding clearance
    const searchPadding = await page.$eval('#admin-search-input', el => {
      const cs = window.getComputedStyle(el);
      return {
        paddingRight: cs.paddingRight,
        paddingLeft: cs.paddingLeft
      };
    });
    console.log(`   Bookings search input padding clearance: right=${searchPadding.paddingRight}, left=${searchPadding.paddingLeft}`);

    // Test search filter for MJR-5251
    console.log('   Testing bookings search input filtering...');
    await page.type('#admin-search-input', 'MJR-5251');
    await delay(600);
    await takeScreenshot(page, '03_admin_06_bookings_search_filter.png');

    // 5. Verify / Accept Booking MJR-5251
    console.log('5️⃣ Verifying / Accepting booking MJR-5251...');
    const actionResult = await page.evaluate(() => {
      const acceptBtn = document.querySelector('button[onclick*="updateBookingStatus(\'MJR-5251\', \'accepted\')"]');
      if (acceptBtn) {
        acceptBtn.click();
        return 'clicked_accept';
      }
      const editBtn = document.querySelector('button[onclick*="openEditModal(\'MJR-5251\')"]');
      if (editBtn) {
        return 'already_accepted';
      }
      return 'not_found';
    });

    console.log(`   Action state for MJR-5251: ${actionResult}`);
    await delay(2000);
    await takeScreenshot(page, '03_admin_07_booking_accepted.png');

    // Clear search filter so table returns to full view
    await page.$eval('#admin-search-input', el => { el.value = ''; el.dispatchEvent(new Event('input')); });
    await delay(500);

    // 6. Test Calendar Tab (#subTabCalendar)
    console.log('6️⃣ Navigating to Calendar tab (#subTabCalendar)...');
    await page.click('#subTabCalendar');
    await delay(1500);
    await takeScreenshot(page, '03_admin_08_calendar_view.png');

    // 7. Test Digital Archive Tab (#subTabArchive)
    console.log('7️⃣ Navigating to Digital Archive (#subTabArchive)...');
    await page.click('#subTabArchive');
    await delay(1500);
    await takeScreenshot(page, '03_admin_09_archive_view.png');

    // Test Archive Member search
    const archiveSearchPadding = await page.$eval('#archive-members-search-input', el => {
      const cs = window.getComputedStyle(el);
      return { paddingRight: cs.paddingRight, paddingLeft: cs.paddingLeft };
    });
    console.log(`   Archive search input padding clearance: right=${archiveSearchPadding.paddingRight}, left=${archiveSearchPadding.paddingLeft}`);

    // Type search query
    await page.type('#archive-members-search-input', 'MEM-');
    await delay(600);
    await takeScreenshot(page, '03_admin_10_archive_search_results.png');
    // Clear search
    await page.$eval('#archive-members-search-input', el => { el.value = ''; el.dispatchEvent(new Event('input')); });
    await delay(500);

    // Open first member profile
    console.log('   Testing member profile modal/page click...');
    const memberClicked = await page.evaluate(() => {
      const firstRowBtn = document.querySelector('#archive-members-tbody tr td button[onclick*="openMemberProfilePage"]');
      if (firstRowBtn) {
        firstRowBtn.click();
        return true;
      }
      return false;
    });
    if (memberClicked) {
      await delay(1200);
      await takeScreenshot(page, '03_admin_11_member_profile_page.png');
      console.log('   ✅ Member profile opened successfully.');

      // Close or return back to archive
      const backBtn = await page.$('#admin-member-profile-view button[onclick*="closeMemberProfilePage"]');
      if (backBtn) await backBtn.click();
      await delay(600);
    }

    // 8. Test Halls and Pricing Tab (#subTabHalls)
    console.log('8️⃣ Navigating to Halls & Pricing (#subTabHalls)...');
    await page.click('#subTabHalls');
    await delay(1500);
    await takeScreenshot(page, '03_admin_12_halls_pricing_view.png');

    // 9. Test General Settings Tab (#subTabSettings)
    console.log('9️⃣ Navigating to General Settings (#subTabSettings)...');
    await page.click('#subTabSettings');
    await delay(1500);
    await takeScreenshot(page, '03_admin_13_settings_pricing_subtab.png');

    // Subtab: Team Management
    console.log('   Navigating to Team subtab (#tab-btn-team)...');
    await page.click('#tab-btn-team');
    await delay(1200);
    await takeScreenshot(page, '03_admin_14_settings_team_subtab.png');

    // Subtab: Security & Backup
    console.log('   Navigating to Security subtab (#tab-btn-security)...');
    await page.click('#tab-btn-security');
    await delay(1200);
    await takeScreenshot(page, '03_admin_15_settings_security_subtab.png');

    // Subtab: Audit Log (Owner only)
    console.log('   Navigating to Audit Log subtab (#tab-btn-audit)...');
    const auditBtnVisible = await page.$eval('#tab-btn-audit', el => window.getComputedStyle(el).display !== 'none');
    console.log(`   Audit Log button visible for Owner: ${auditBtnVisible ? '✅ YES' : '❌ NO'}`);
    if (auditBtnVisible) {
      await page.click('#tab-btn-audit');
      await delay(1200);
      await takeScreenshot(page, '03_admin_16_settings_audit_subtab.png');
    }

    // 10. Test Logout
    console.log('🔟 Testing Admin Logout...');
    // The minimalist sidebar expands actions on hover or pin
    await page.hover('.admin-sidebar');
    await delay(500);
    await page.click('.sidebar-icon-action-btn.logout');
    await delay(1500);
    await takeScreenshot(page, '03_admin_17_logged_out_view.png');

    const loginViewVisible = await page.$eval('#admin-login-view', el => window.getComputedStyle(el).display !== 'none');
    console.log(`   Logged out successfully and returned to login view: ${loginViewVisible ? '✅ YES' : '❌ NO'}`);

    console.log(`\n🎉 Journey 3 Completed Successfully! Total console errors during journey: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.log('Errors:', consoleErrors);
    }
  } catch (error) {
    console.error('❌ Journey 3 Error:', error);
    await takeScreenshot(page, '03_admin_error.png');
    throw error;
  } finally {
    await browser.close();
  }
}

runAdminJourney();
