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

  // Navigate to Archive and switch to non-members tab directly via JS
  console.log('Switching to non-members subtab...');
  await page.evaluate(() => {
    switchAdminSubTab('archive');
    switchArchiveSubTab('nonmembers');
  });
  await delay(2000);

  // Wait for table to populate
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('#nonMembersArchiveTableBody tr');
    return rows.length > 0;
  }, { timeout: 8000 });

  console.log('Table populated!');
  await delay(800);

  // 1. Capture Full Table Screenshot
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_44_nonmembers_luxury_redesign.png'),
    fullPage: false
  });
  console.log('Saved audit_44_nonmembers_luxury_redesign.png');

  // Check table metrics & styling
  const checkMetrics = await page.evaluate(() => {
    const table = document.querySelector('#archive-panel-nonmembers .data-table');
    const rows = Array.from(document.querySelectorAll('#nonMembersArchiveTableBody tr'));
    const firstRowButtons = rows[0] ? Array.from(rows[0].querySelectorAll('button')).map(b => b.innerText.trim()) : [];
    const hasMoreBtn = !!document.querySelector('.btn-more-activities');
    return {
      rowCount: rows.length,
      firstRowButtons,
      hasMoreBtn,
      tableWidth: table ? table.offsetWidth : 0,
      containerWidth: table && table.parentElement ? table.parentElement.offsetWidth : 0
    };
  });
  console.log('Table metrics:', JSON.stringify(checkMetrics, null, 2));

  // 2. Click on "+N تفاعلات" or more activities button if present, or open modal directly
  const moreBtn = await page.$('.btn-more-activities');
  if (moreBtn) {
    console.log('Clicking more activities button...');
    await moreBtn.click();
    await delay(600);
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, 'audit_45_guest_activities_modal.png'),
      fullPage: false
    });
    console.log('Saved audit_45_guest_activities_modal.png');

    // Close modal
    await page.evaluate(() => {
      if (typeof closeGuestActivitiesModal === 'function') closeGuestActivitiesModal();
    });
    await delay(400);
  } else {
    // If no multi-activity button, open modal for first guest to test it
    console.log('Opening modal for first guest...');
    await page.evaluate(() => {
      if (cachedNonMembersList && cachedNonMembersList[0]) {
        openGuestActivitiesModal(cachedNonMembersList[0].id);
      }
    });
    await delay(600);
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, 'audit_45_guest_activities_modal.png'),
      fullPage: false
    });
    console.log('Saved audit_45_guest_activities_modal.png');
    await page.evaluate(() => {
      if (typeof closeGuestActivitiesModal === 'function') closeGuestActivitiesModal();
    });
    await delay(400);
  }

  // 3. Test Category Filter
  console.log('Testing category filter: Hall bookings...');
  await page.evaluate(() => {
    filterNonMembersByType('hall');
  });
  await delay(600);
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_46_nonmembers_filtered_hall.png'),
    fullPage: false
  });
  console.log('Saved audit_46_nonmembers_filtered_hall.png');

  // Reset to All
  await page.evaluate(() => {
    filterNonMembersByType('all');
  });
  await delay(400);

  // 4. Test Mobile View (390x844)
  console.log('Testing mobile view...');
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await delay(800);
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_47_nonmembers_mobile_luxury_cards.png'),
    fullPage: false
  });
  console.log('Saved audit_47_nonmembers_mobile_luxury_cards.png');

  await browser.close();
  console.log('All tests finished successfully!');
})();
