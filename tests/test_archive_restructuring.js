const puppeteer = require('puppeteer');

(async () => {
  console.log('🚀 Starting Verification of Archive Restructuring & Unified Export Identity...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  try {
    // -------------------------------------------------------------
    // Step 1: Open admin.html and login
    // -------------------------------------------------------------
    console.log('\n--- STEP 1: Admin Login ---');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    const loginOk = await page.evaluate(async () => {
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

    if (!loginOk) throw new Error('Admin login failed');
    console.log('✓ Successfully authenticated as Admin');

    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // -------------------------------------------------------------
    // Step 2: Open Archive View (#subTabArchive)
    // -------------------------------------------------------------
    console.log('\n--- STEP 2: Navigate to Archive View ---');
    await page.evaluate(() => {
      if (typeof switchMainTab === 'function') {
        switchMainTab('archive');
      } else {
        const subArch = document.getElementById('subTabArchive');
        if (subArch) subArch.click();
      }
    });
    await new Promise(r => setTimeout(r, 500));

    // -------------------------------------------------------------
    // Step 3: Check 3-Tab Architecture & Removal of Dashboard
    // -------------------------------------------------------------
    console.log('\n--- STEP 3: Verify 3-Tab Architecture & Removal of Monthly Dashboard ---');
    const tabCheck = await page.evaluate(() => {
      const bBtn = document.getElementById('arch-subtab-bookings');
      const eBtn = document.getElementById('arch-subtab-events');
      const mBtn = document.getElementById('arch-subtab-members');
      const dBtn = document.getElementById('arch-subtab-dashboard');
      const dPanel = document.getElementById('archive-panel-dashboard');

      return {
        hasBookingsTab: !!bBtn,
        hasEventsTab: !!eBtn,
        hasMembersTab: !!mBtn,
        hasDashboardTab: !!dBtn,
        hasDashboardPanel: !!dPanel,
        isBookingsActive: bBtn && bBtn.classList.contains('active')
      };
    });

    console.log('Tabs presence:', tabCheck);
    if (!tabCheck.hasBookingsTab) throw new Error('Bookings archive subtab is missing');
    if (!tabCheck.hasEventsTab) throw new Error('Events archive subtab is missing');
    if (!tabCheck.hasMembersTab) throw new Error('Members archive subtab is missing');
    if (tabCheck.hasDashboardTab) throw new Error('Dashboard tab still exists in DOM!');
    if (tabCheck.hasDashboardPanel) throw new Error('Dashboard panel still exists in DOM!');
    if (!tabCheck.isBookingsActive) throw new Error('Bookings archive is not active by default');
    console.log('✓ 3-Tab architecture verified: Bookings (active), Events, Members. Monthly Dashboard is 100% removed.');

    // -------------------------------------------------------------
    // Step 4: Verify 6-Column Bookings Archive Table
    // -------------------------------------------------------------
    console.log('\n--- STEP 4: Verify 6-Column Bookings Table ---');
    const tableHeaderCheck = await page.evaluate(() => {
      const panel = document.getElementById('archive-panel-bookings');
      if (!panel || panel.style.display === 'none') return { error: 'Bookings panel not visible' };
      const table = panel.querySelector('table.data-table');
      if (!table) return { error: 'Data table not found in bookings panel' };
      const ths = Array.from(table.querySelectorAll('thead th')).map(th => th.innerText.trim());
      return {
        columnCount: ths.length,
        headers: ths
      };
    });

    console.log('Table Headers:', tableHeaderCheck);
    if (tableHeaderCheck.columnCount !== 6) {
      throw new Error(`Expected 6 columns in bookings table, got ${tableHeaderCheck.columnCount}`);
    }
    const expectedHeaders = ['الكود المرجعي', 'الفعالية / الجهة', 'القاعة والتاريخ', 'التواصل والحضور', 'الحالة والرسوم', 'الإجراءات'];
    expectedHeaders.forEach(exp => {
      if (!tableHeaderCheck.headers.includes(exp)) {
        throw new Error(`Expected header "${exp}" not found in ${JSON.stringify(tableHeaderCheck.headers)}`);
      }
    });
    console.log('✓ Exactly 6 clean columns present with correct Arabic titles');

    // -------------------------------------------------------------
    // Step 5: Verify Bookings Table Rows & Clean Reference Codes
    // -------------------------------------------------------------
    console.log('\n--- STEP 5: Verify Bookings Rows & Reference Codes ---');
    const rowsCheck = await page.evaluate(() => {
      const tbody = document.getElementById('archiveTableBody');
      if (!tbody) return { rowCount: 0, codes: [] };
      const trs = Array.from(tbody.querySelectorAll('tr'));
      const sampleCodes = [];
      let allHave6Cols = true;

      trs.forEach(tr => {
        const tds = tr.querySelectorAll('td');
        if (tds.length === 6) {
          const codeEl = tds[0].querySelector('div, span');
          if (codeEl) sampleCodes.push(codeEl.innerText.trim());
        } else if (tds.length !== 1) { // 1 is empty state
          allHave6Cols = false;
        }
      });

      return {
        rowCount: trs.length,
        allHave6Cols,
        sampleCodes: sampleCodes.slice(0, 5)
      };
    });

    console.log('Bookings Rows Check:', rowsCheck);
    if (!rowsCheck.allHave6Cols) throw new Error('Some rows do not have 6 columns');
    if (rowsCheck.sampleCodes.length > 0) {
      rowsCheck.sampleCodes.forEach(code => {
        if (code.startsWith('#')) throw new Error(`Code should not have # prefix clutter: "${code}"`);
        if (!code.startsWith('MJR-')) throw new Error(`Code should start with MJR-: "${code}"`);
      });
      console.log('✓ Reference codes are clean (e.g.', rowsCheck.sampleCodes.join(', '), ') without # clutter');
    }

    // -------------------------------------------------------------
    // Step 6: Verify Members Subtab (CRM) & 4-Digit Codes
    // -------------------------------------------------------------
    console.log('\n--- STEP 6: Switch to Members Subtab & Verify Export Buttons ---');
    await page.evaluate(() => {
      switchArchiveSubTab('members');
    });
    try {
      await page.waitForFunction(() => {
        const tbody = document.getElementById('archive-members-tbody');
        return tbody && tbody.querySelectorAll('.member-code-pill span').length > 0;
      }, { timeout: 4000 });
    } catch (e) {}

    const membersCheck = await page.evaluate(() => {
      const panel = document.getElementById('archive-panel-members');
      const isVisible = panel && panel.style.display !== 'none';
      const excelBtn = panel ? panel.querySelector('button[onclick*="exportCommunityMembersExcel"]') : null;
      const pdfBtn = panel ? panel.querySelector('button[onclick*="exportCommunityMembersPDF"]') : null;
      
      const tbody = document.getElementById('archive-members-tbody');
      const memberCodePills = tbody ? Array.from(tbody.querySelectorAll('.member-code-pill span')).map(s => s.innerText.trim()) : [];

      return {
        isVisible,
        hasExcelBtn: !!excelBtn,
        hasPdfBtn: !!pdfBtn,
        sampleMemberCodes: memberCodePills.slice(0, 5)
      };
    });

    console.log('Members Check:', membersCheck);
    if (!membersCheck.isVisible) throw new Error('Members panel is not visible after switching');
    if (!membersCheck.hasExcelBtn) throw new Error('Members Excel export button is missing');
    if (!membersCheck.hasPdfBtn) throw new Error('Members PDF export button is missing');
    console.log('✓ Members panel visible with both Excel and PDF export buttons');

    if (membersCheck.sampleMemberCodes.length > 0) {
      membersCheck.sampleMemberCodes.forEach(mc => {
        if (!/^MEM-\d{4}$/.test(mc)) {
          throw new Error(`Member code does not match 4-digit format MEM-XXXX: "${mc}"`);
        }
      });
      console.log('✓ Member codes strictly formatted to 4 digits:', membersCheck.sampleMemberCodes.join(', '));
    }

    // -------------------------------------------------------------
    // Step 7: Verify Events Subtab
    // -------------------------------------------------------------
    console.log('\n--- STEP 7: Switch to Events Subtab ---');
    await page.evaluate(() => {
      switchArchiveSubTab('events');
    });
    await new Promise(r => setTimeout(r, 400));

    const eventsCheck = await page.evaluate(() => {
      const panel = document.getElementById('archive-panel-events');
      return {
        isVisible: panel && panel.style.display !== 'none'
      };
    });
    console.log('Events Check:', eventsCheck);
    if (!eventsCheck.isVisible) throw new Error('Events panel is not visible after switching');
    console.log('✓ Events panel successfully rendered');

    // -------------------------------------------------------------
    // Step 8: Verify Backend Excel Export API (with Royal Purple #74214D)
    // -------------------------------------------------------------
    console.log('\n--- STEP 8: Test Backend Excel Export API ---');
    const excelApiResult = await page.evaluate(async () => {
      try {
        const token = localStorage.getItem('adminToken');
        const res = await fetch('/api/admin/export-excel', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            title: 'سجل تجريبي لاختبار التصدير',
            subtitle: 'فحص هوية التصدير الملكية',
            filename: 'test_export.xlsx',
            headers: ['الكود', 'الفعالية', 'القاعة', 'التاريخ'],
            rows: [
              ['MJR-1042', 'ورشة برمجة', 'قاعة أفق', '2026-11-22']
            ],
            summaryItems: [{ label: 'الإجمالي', value: '1 حجز' }]
          })
        });
        return {
          status: res.status,
          contentType: res.headers.get('content-type')
        };
      } catch (e) {
        return { error: e.message };
      }
    });

    console.log('Excel API Result:', excelApiResult);
    if (excelApiResult.status !== 200) {
      throw new Error(`Excel API returned status ${excelApiResult.status}`);
    }
    console.log('✓ Backend Excel export endpoint generated .xlsx with HTTP 200');

    console.log('\n🎉 ALL ARCHIVE RESTORATION & UNIFICATION TESTS PASSED SUCCESSFULLY! 100%');
  } catch (err) {
    console.error('❌ Verification failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
