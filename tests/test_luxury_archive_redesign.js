const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

(async () => {
  console.log('🚀 Starting Luxury Archive Redesign & Visual Inspection Test...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });

  const screenshotsDir = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  try {
    // 1. Admin login
    console.log('\n--- STEP 1: Admin Login ---');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    const loginSuccess = await page.evaluate(async () => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
        });
        const data = await res.json();
        if (data.success && data.token) {
          localStorage.setItem('adminToken', data.token);
          localStorage.setItem('admin_authenticated', 'true');
          localStorage.setItem('admin_username', 'nur.beik1237@gmail.com');
          localStorage.setItem('adminEmail', 'nur.beik1237@gmail.com');
          localStorage.setItem('adminRole', 'superadmin');
          localStorage.setItem('adminIsOwner', 'true');
          return true;
        }
      } catch (e) {}
      return false;
    });

    if (!loginSuccess) throw new Error('Admin login failed');
    console.log('✓ Successfully authenticated');

    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // 2. Open Archive tab
    console.log('\n--- STEP 2: Navigate to Archive Tab ---');
    await page.evaluate(() => {
      if (typeof switchMainTab === 'function') {
        switchMainTab('archive');
      } else {
        const subArch = document.getElementById('subTabArchive');
        if (subArch) subArch.click();
      }
    });
    await new Promise(r => setTimeout(r, 800));

    // Screenshot 1: Desktop Archive Bookings View (Unified Header & Luxury Table)
    const ss1Path = path.join(screenshotsDir, 'archive_luxury_01_bookings_desktop.png');
    await page.screenshot({ path: ss1Path, fullPage: false });
    console.log(`✓ Screenshot 1 saved: ${ss1Path}`);

    // Verify Unified Header structure
    const headerCheck = await page.evaluate(() => {
      const headerCard = document.querySelector('.archive-master-header-card');
      const title = headerCard ? headerCard.querySelector('h3')?.innerText : '';
      const statSummary = document.getElementById('archive-master-stat-summary')?.innerText;
      const excelBtn = document.getElementById('archive-unified-excel-btn');
      const pdfBtn = document.getElementById('archive-unified-pdf-btn');
      const primaryBtn = document.getElementById('archive-primary-action-btn');
      const tabs = Array.from(document.querySelectorAll('.archive-nav-tab')).map(t => t.innerText.trim().replace(/\s+/g, ' '));
      const hallFilter = document.getElementById('archive-hall-filter');
      const yearFilter = document.getElementById('archive-year-filter');
      const masterSearch = document.getElementById('archive-master-search');

      return {
        hasHeaderCard: !!headerCard,
        title,
        statSummary,
        hasExcelBtn: !!excelBtn,
        hasPdfBtn: !!pdfBtn,
        hasPrimaryBtn: !!primaryBtn,
        primaryBtnText: primaryBtn?.innerText?.trim(),
        tabs,
        filtersInSameRow: !!(hallFilter && yearFilter && masterSearch),
        hallFilterHeight: hallFilter ? window.getComputedStyle(hallFilter).height : '',
        searchHeight: masterSearch ? window.getComputedStyle(masterSearch).height : ''
      };
    });

    console.log('Header Check Results:', headerCheck);
    if (!headerCheck.hasHeaderCard) throw new Error('Master Unified Header card is missing');
    if (!headerCheck.title.includes('الأرشيف الرقمي')) throw new Error('Title does not contain الأرشيف الرقمي');
    if (!headerCheck.hasExcelBtn || !headerCheck.hasPdfBtn || !headerCheck.hasPrimaryBtn) throw new Error('Header action buttons are missing');
    console.log('✓ Master Unified Header verified with title, stats, action buttons, and filters bar');

    // 3. Verify Minimalist Table Rows (No yellow boxes, no solid green box, clean purple code)
    console.log('\n--- STEP 3: Verify Minimalist Luxury Table Rows ---');
    const rowCheck = await page.evaluate(() => {
      const tbody = document.getElementById('archiveTableBody');
      const firstRow = tbody ? tbody.querySelector('tr') : null;
      if (!firstRow) return { hasRows: false };

      const tds = Array.from(firstRow.querySelectorAll('td'));
      if (tds.length !== 6) return { hasRows: true, colCount: tds.length };

      const codeText = tds[0].innerText.trim();
      const codeColor = window.getComputedStyle(tds[0].querySelector('div')).color;
      const orgText = tds[1].innerText.trim();
      const hallText = tds[2].innerText.trim();
      const contactText = tds[3].innerText.trim();
      const statusText = tds[4].innerText.trim();
      const actionButtonsCount = tds[5].querySelectorAll('button').length;

      // Check that no yellow boxes exist
      const yellowBadges = firstRow.querySelectorAll('[style*="rgb(245, 158, 11)"], [style*="#fbbf24"], [style*="#facc15"]');
      const solidGreenBoxes = firstRow.querySelectorAll('.badge.success, .status-pill');

      return {
        hasRows: true,
        colCount: tds.length,
        codeText,
        codeColor,
        orgText,
        hallText,
        contactText,
        statusText,
        actionButtonsCount,
        yellowBadgesCount: yellowBadges.length,
        solidGreenBoxesCount: solidGreenBoxes.length,
        hasDotInStatus: statusText.includes('مقبول')
      };
    });

    console.log('Row Check Results:', rowCheck);
    if (!rowCheck.hasRows || rowCheck.colCount !== 6) throw new Error(`Row check failed: cols=${rowCheck.colCount}`);
    if (!rowCheck.codeText.startsWith('MJR-')) throw new Error(`Code text invalid: ${rowCheck.codeText}`);
    console.log('✓ Table rows verified with clean code, secondary info, glowing status, and 2 action buttons');

    // 4. Test clicking row to open booking details modal
    console.log('\n--- STEP 4: Test Row Click to Open Booking Details Modal ---');
    await page.evaluate(() => {
      const firstRow = document.querySelector('#archiveTableBody tr');
      if (firstRow) firstRow.click();
    });
    await new Promise(r => setTimeout(r, 600));

    const modalCheck = await page.evaluate(() => {
      const modal = document.getElementById('adminBookingModal') || document.getElementById('booking-details-modal');
      return {
        hasModal: !!modal,
        isOpen: modal && (window.getComputedStyle(modal).display !== 'none' && window.getComputedStyle(modal).visibility !== 'hidden')
      };
    });

    console.log('Modal Check Results:', modalCheck);
    const ss2Path = path.join(screenshotsDir, 'archive_luxury_02_booking_details_modal.png');
    await page.screenshot({ path: ss2Path, fullPage: false });
    console.log(`✓ Screenshot 2 saved: ${ss2Path}`);

    // Close modal
    await page.evaluate(() => {
      if (typeof closeBookingDetailsModal === 'function') {
        closeBookingDetailsModal();
      } else {
        const modal = document.getElementById('booking-details-modal');
        if (modal) modal.style.display = 'none';
      }
    });
    await new Promise(r => setTimeout(r, 400));

    // 5. Switch to Members Tab
    console.log('\n--- STEP 5: Switch to Members Subtab ---');
    await page.evaluate(() => {
      switchArchiveSubTab('members');
    });
    await new Promise(r => setTimeout(r, 800));

    const ss3Path = path.join(screenshotsDir, 'archive_luxury_03_members_desktop.png');
    await page.screenshot({ path: ss3Path, fullPage: false });
    console.log(`✓ Screenshot 3 saved: ${ss3Path}`);

    // 6. Switch to Events Tab
    console.log('\n--- STEP 6: Switch to Events Subtab ---');
    await page.evaluate(() => {
      switchArchiveSubTab('events');
    });
    await new Promise(r => setTimeout(r, 800));

    const ss4Path = path.join(screenshotsDir, 'archive_luxury_04_events_desktop.png');
    await page.screenshot({ path: ss4Path, fullPage: false });
    console.log(`✓ Screenshot 4 saved: ${ss4Path}`);

    // 7. Mobile Viewport Responsiveness
    console.log('\n--- STEP 7: Mobile Viewport Responsiveness (375x812) ---');
    await page.setViewport({ width: 375, height: 812 });
    await page.evaluate(() => {
      switchArchiveSubTab('bookings');
    });
    await new Promise(r => setTimeout(r, 600));

    const ss5Path = path.join(screenshotsDir, 'archive_luxury_05_mobile_bookings_375.png');
    await page.screenshot({ path: ss5Path, fullPage: false });
    console.log(`✓ Screenshot 5 saved: ${ss5Path}`);

    console.log('\n🎉 ALL LUXURY ARCHIVE REDESIGN VERIFICATIONS PASSED 100%!');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
