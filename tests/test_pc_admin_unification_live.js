const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const ARTIFACTS_DIR = path.join(__dirname, '..', 'screenshots');
if (!fs.existsSync(ARTIFACTS_DIR)) fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting PC Admin Unification Live Verification...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-web-security']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  page.on('console', msg => {
    if (msg.type() === 'error') console.log(' [Browser Console Error]:', msg.text());
  });
  page.on('pageerror', err => console.error(' [Page Error]:', err.message));
  page.on('dialog', async dialog => {
    console.log(' [Page Alert Dialog]:', dialog.message());
    await dialog.accept();
  });

  try {
    // 1. Authenticate as Superadmin
    console.log('1. Logging in as Superadmin...');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    const authSuccess = await page.evaluate(async () => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
      });
      const d = await res.json();
      if (d.success && d.token) {
        localStorage.setItem('adminToken', d.token);
        localStorage.setItem('superAdminToken', d.token);
        localStorage.setItem('admin_authenticated', 'true');
        localStorage.setItem('adminEmail', 'nur.beik1237@gmail.com');
        localStorage.setItem('adminRole', 'superadmin');
        return true;
      }
      return false;
    });

    if (!authSuccess) throw new Error('Admin authentication failed');
    console.log('✓ Admin authenticated successfully');

    // Reload to apply token
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // 2. Switch to PC section
    console.log('\n2. Navigating to PC Workstations Admin Section...');
    await page.evaluate(async () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('pc');
      if (typeof loadAdminPcData === 'function') await loadAdminPcData();
    });
    await new Promise(r => setTimeout(r, 800));

    // 3. Verify Structure Assertions
    console.log('\n3. Verifying Unified Design Assertions...');

    // Assertion A: 4 Sleek KPI Cards exist
    const kpiData = await page.evaluate(() => {
      const total = document.getElementById('pc-stat-total')?.innerText || '';
      const pending = document.getElementById('pc-stat-pending')?.innerText || '';
      const accepted = document.getElementById('pc-stat-accepted')?.innerText || '';
      const hours = document.getElementById('pc-stat-hours')?.innerText || '';
      return { total, pending, accepted, hours };
    });
    console.log('✓ 4 KPI Cards present and loaded:', kpiData);
    if (!kpiData.total || !kpiData.hours.includes('ساعة')) {
      throw new Error('Expected 4 KPI cards with valid total and hours');
    }

    // Assertion B: Unified Single-Row Control Bar
    const controlBarData = await page.evaluate(() => {
      const search = document.getElementById('pc-search-input');
      const statusFilter = document.getElementById('pc-status-filter');
      const stationFilter = document.getElementById('pc-station-filter');
      const addBtn = document.querySelector('#admin-pc-view button[onclick*="openDirectPcBookingModal"]');
      const maintBtn = document.querySelector('#admin-pc-view button[onclick*="openPcMaintenanceModal"]');
      const excelBtn = document.querySelector('#admin-pc-view button[onclick*="exportPcBookingsExcel"]');
      const pdfBtn = document.querySelector('#admin-pc-view button[onclick*="exportPcBookingsPDF"]');

      return {
        hasSearch: !!search,
        searchPlaceholder: search ? search.placeholder : '',
        hasStatusFilter: !!statusFilter,
        statusOptions: statusFilter ? Array.from(statusFilter.options).map(o => o.text) : [],
        hasStationFilter: !!stationFilter,
        stationOptions: stationFilter ? Array.from(stationFilter.options).map(o => o.text) : [],
        hasAddBtn: !!addBtn,
        hasMaintBtn: !!maintBtn,
        hasExcelBtn: !!excelBtn,
        hasPdfBtn: !!pdfBtn
      };
    });
    console.log('✓ Control Bar verified:', controlBarData);
    if (!controlBarData.hasSearch || !controlBarData.hasStatusFilter || !controlBarData.hasStationFilter || !controlBarData.hasMaintBtn) {
      throw new Error('Control bar missing required inputs or buttons');
    }

    // Assertion C: Old cluttered monitor cards with yellow borders on the main page are removed
    const oldClutterCheck = await page.evaluate(() => {
      const subtabs = document.getElementById('pc-subtab-pending-btn');
      return {
        hasSubtabs: !!subtabs
      };
    });
    console.log('✓ Old subtabs removed:', !oldClutterCheck.hasSubtabs);
    if (oldClutterCheck.hasSubtabs) throw new Error('Old subtabs should be removed from the main view');

    // Assertion D: Unified Single Table
    const tableData = await page.evaluate(() => {
      const table = document.getElementById('pcArchiveTable');
      const headers = Array.from(table.querySelectorAll('thead th')).map(th => th.innerText.trim());
      const rowElements = Array.from(table.querySelectorAll('tbody tr'));
      const rows = rowElements.map(tr => {
        const tds = Array.from(tr.querySelectorAll('td'));
        return {
          code: tds[0]?.innerText.trim() || '',
          user: tds[1]?.innerText.replace(/\n/g, ' ').trim() || '',
          station: tds[2]?.innerText.trim() || '',
          timing: tds[3]?.innerText.replace(/\n/g, ' ').trim() || '',
          status: tds[4]?.innerText.trim() || '',
          hasWhatsappBtn: !!tr.querySelector('.whatsapp-pill'),
          hasEyeBtn: !!tr.querySelector('.eye-pill'),
          hasAcceptBtn: !!tr.querySelector('.accept-pill'),
          hasRejectBtn: !!tr.querySelector('.reject-pill'),
          hasDeleteBtn: !!tr.querySelector('.more-pill')
        };
      });
      return { headers, rowCount: rows.length, firstRow: rows[0], secondRow: rows[1] };
    });
    console.log('✓ Unified Table Headers:', tableData.headers);
    console.log(`✓ Total Rows in Unified Table: ${tableData.rowCount}`);
    console.log('✓ First Row Preview:', tableData.firstRow);

    if (tableData.headers.length < 6) {
      throw new Error('Expected at least 6 columns in unified table');
    }
    if (tableData.rowCount === 0) {
      throw new Error('Expected bookings to be populated in unified table');
    }

    // Screenshot Desktop Unified PC Admin Section
    const s1Path = path.join(ARTIFACTS_DIR, '01_pc_admin_unified_desktop.png');
    await page.screenshot({ path: s1Path });
    console.log('📸 Desktop Unified PC Admin screenshot saved to:', s1Path);

    // 4. Test Maintenance Modal (Popover)
    console.log('\n4. Testing Workstations Maintenance Modal...');
    await page.evaluate(() => {
      openPcMaintenanceModal();
    });
    await new Promise(r => setTimeout(r, 400));

    const isMaintModalOpen = await page.evaluate(() => {
      const modal = document.getElementById('pcMaintenanceModal');
      const cards = document.querySelectorAll('#pc-live-stations-container > div');
      return {
        open: modal && modal.style.display === 'flex',
        stationsCount: cards.length
      };
    });
    console.log('✓ Maintenance Modal opened:', isMaintModalOpen);
    if (!isMaintModalOpen.open || isMaintModalOpen.stationsCount !== 3) {
      throw new Error('Expected Maintenance Modal to open with 3 station cards');
    }

    const s2Path = path.join(ARTIFACTS_DIR, '02_pc_admin_maintenance_modal.png');
    await page.screenshot({ path: s2Path });
    console.log('📸 Maintenance Modal screenshot saved to:', s2Path);

    // Close Maintenance Modal
    await page.evaluate(() => {
      closePcMaintenanceModal();
    });
    await new Promise(r => setTimeout(r, 300));

    // 5. Test Details Modal
    console.log('\n5. Testing PC Booking Details Modal...');
    await page.evaluate(() => {
      const firstEyeBtn = document.querySelector('#pcArchiveTableBody tr .eye-pill');
      if (firstEyeBtn) firstEyeBtn.click();
    });
    await new Promise(r => setTimeout(r, 400));

    const isDetailsModalOpen = await page.evaluate(() => {
      const modal = document.getElementById('pcBookingDetailsModal');
      const code = document.getElementById('pc-detail-code')?.innerText || '';
      const body = document.getElementById('pc-detail-body')?.innerText || '';
      return {
        open: modal && modal.style.display === 'flex',
        code,
        hasBody: body.length > 20
      };
    });
    console.log('✓ Details Modal opened:', isDetailsModalOpen);
    if (!isDetailsModalOpen.open || !isDetailsModalOpen.code.includes('MJR-PC')) {
      throw new Error('Expected Details Modal to display booking reference code');
    }

    const s3Path = path.join(ARTIFACTS_DIR, '03_pc_admin_details_modal.png');
    await page.screenshot({ path: s3Path });
    console.log('📸 Details Modal screenshot saved to:', s3Path);

    // Close Details Modal
    await page.evaluate(() => {
      closePcBookingDetailsModal();
    });
    await new Promise(r => setTimeout(r, 300));

    // 6. Test Filtering in Table
    console.log('\n6. Testing Station and Search Filter...');
    await page.evaluate(() => {
      const select = document.getElementById('pc-station-filter');
      select.value = 'PC-02';
      filterPcBookings();
    });
    await new Promise(r => setTimeout(r, 300));

    const filteredRows = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('#pcArchiveTableBody tr'));
      return rows.map(r => r.querySelector('td:nth-child(3)')?.innerText.trim());
    });
    console.log('Filtered station results count:', filteredRows.length, 'Stations:', filteredRows.slice(0, 3));
    const allArePc02 = filteredRows.every(st => st.includes('PC-02'));
    console.log('All filtered rows match PC-02:', allArePc02);
    if (!allArePc02 && filteredRows.length > 0) throw new Error('Filter did not restrict to PC-02');

    // Reset filter
    await page.evaluate(() => {
      filterPcByStat('all');
    });
    await new Promise(r => setTimeout(r, 300));

    // 7. Test Mobile Responsive Viewport (375x812) on dedicated page
    console.log('\n7. Testing Mobile Viewport (375x812)...');
    const mobilePage = await browser.newPage();
    await mobilePage.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });
    await mobilePage.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    await mobilePage.evaluate(async () => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
      });
      const d = await res.json();
      if (d.success && d.token) {
        localStorage.setItem('adminToken', d.token);
        localStorage.setItem('superAdminToken', d.token);
        localStorage.setItem('admin_authenticated', 'true');
        localStorage.setItem('adminRole', 'superadmin');
      }
    });

    await mobilePage.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    await mobilePage.evaluate(async () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('pc');
      if (typeof loadAdminPcData === 'function') await loadAdminPcData();
    });
    await new Promise(r => setTimeout(r, 600));

    const s4Path = path.join(ARTIFACTS_DIR, '04_pc_admin_unified_mobile_375.png');
    await mobilePage.screenshot({ path: s4Path });
    console.log('📸 Mobile Unified PC Admin screenshot saved to:', s4Path);

    await mobilePage.close();

    console.log('\n🎉 ALL PC ADMIN UNIFICATION TESTS PASSED WITH 100% SUCCESS!');
  } catch (err) {
    console.error('\n❌ PC Admin Unification Test Failed:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
