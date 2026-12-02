const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/code_restructuring';
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting Code Standardization & Smart Search E2E Test...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    // 1. Authenticate directly via API to get real JWT token
    console.log('▶️ Authenticating via API...');
    const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
    });
    const loginData = await loginRes.json();
    assert.ok(loginData.success, 'Login must succeed');
    const token = loginData.token;

    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle2' });
    await page.evaluate((tok, usr) => {
      localStorage.setItem('adminToken', tok);
      localStorage.setItem('superAdminToken', tok);
      localStorage.setItem('admin_username', usr.email);
      localStorage.setItem('admin_role', usr.role);
      localStorage.setItem('adminUser', JSON.stringify(usr));
      localStorage.setItem('admin_user_obj', JSON.stringify(usr));
      window.currentLoggedAdminUser = usr;
      if (typeof showAdminDashboardView === 'function') showAdminDashboardView();
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('requests');
      if (typeof loadAdminBookings === 'function') loadAdminBookings();
    }, token, loginData.user);

    await new Promise(r => setTimeout(r, 2000));

    // Capture 01: Bookings table with official standardized codes
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '01_bookings_official_codes.png'),
      fullPage: false
    });
    console.log('📸 Captured 01_bookings_official_codes.png');

    // Verify booking codes in table
    const tableCodes = await page.evaluate(() => {
      const pills = Array.from(document.querySelectorAll('#bookingsTableBody .unified-code-pill .code-text'));
      return pills.map(p => p.innerText.trim());
    });
    console.log('📋 Existing booking codes in table:', tableCodes);
    assert.ok(tableCodes.includes('MJR-2026-0001'), 'Must contain official booking code MJR-2026-0001');
    assert.ok(!tableCodes.includes('MJR-P2-TEST'), 'Must NOT contain test code MJR-P2-TEST');

    // 2. Test Smart Search: Search by specific code MJR-2026-0001
    console.log('▶️ Searching specifically by code: MJR-2026-0001');
    await page.evaluate(() => {
      const inp = document.getElementById('admin-search-input');
      inp.removeAttribute('readonly');
      inp.value = 'MJR-2026-0001';
      if (typeof filterBookings === 'function') filterBookings();
    });
    await new Promise(r => setTimeout(r, 500));

    const searchResult1 = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('#bookingsTableBody tr'));
      return rows.map(r => r.innerText);
    });
    console.log(`📋 Search for MJR-2026-0001 returned ${searchResult1.length} row(s)`);
    assert.strictEqual(searchResult1.length, 1, 'Search for MJR-2026-0001 must return exactly 1 row');
    assert.ok(searchResult1[0].includes('محمد نور غشيم'), 'Must match Nur / Rouya');
    assert.ok(!searchResult1[0].includes('طارق الخالد'), 'Must NOT match Tariq');

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '02_search_by_code_exact_match.png'),
      fullPage: false
    });
    console.log('📸 Captured 02_search_by_code_exact_match.png');

    // 3. Test Search by 0002 (digits)
    console.log('▶️ Searching by code digits: 0002');
    await page.evaluate(() => {
      const inp = document.getElementById('admin-search-input');
      inp.value = '0002';
      if (typeof filterBookings === 'function') filterBookings();
    });
    await new Promise(r => setTimeout(r, 500));

    const searchResult2 = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('#bookingsTableBody tr'));
      return rows.map(r => r.innerText);
    });
    console.log(`📋 Search for 0002 returned ${searchResult2.length} row(s)`);
    assert.strictEqual(searchResult2.length, 1, 'Search for 0002 must return exactly 1 row');
    assert.ok(searchResult2[0].includes('طارق الخالد'), 'Must match Takween / Tariq');

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '03_search_by_digits_isolated.png'),
      fullPage: false
    });
    console.log('📸 Captured 03_search_by_digits_isolated.png');

    // 4. Test Community Members Archive: Standardized 4-digit codes & Search
    console.log('▶️ Switching to Community Members CRM...');
    await page.evaluate(async () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('archive');
      if (typeof switchArchiveSubTab === 'function') switchArchiveSubTab('members');
      const memBtn = document.getElementById('arch-subtab-members');
      if (memBtn) memBtn.click();
      if (typeof loadArchiveCommunityMembers === 'function') await loadArchiveCommunityMembers();
    });
    await new Promise(r => setTimeout(r, 2000));

    const initialMemberCodes = await page.evaluate(() => {
      const cells = Array.from(document.querySelectorAll('#archive-members-tbody .member-id-cell, #archive-members-tbody td:first-child'));
      return cells.slice(0, 5).map(c => c.innerText.trim());
    });
    console.log('📋 First members loaded:', initialMemberCodes);

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '04_community_members_4digit_codes.png'),
      fullPage: false
    });
    console.log('📸 Captured 04_community_members_4digit_codes.png');

    // Test Search in Community Members: search 'MEM-0001' or '1'
    console.log('▶️ Searching community members for code: 1');
    const memberRows = await page.evaluate(() => {
      const inp = document.getElementById('archive-members-search-input');
      inp.value = '1';
      if (typeof renderArchiveMembers === 'function') renderArchiveMembers();
      const rows = Array.from(document.querySelectorAll('#archive-members-tbody tr')).filter(r => r.id !== 'quick-add-member-row');
      return rows.map(r => r.innerText);
    });

    console.log(`📋 Search for '1' in members returned ${memberRows.length} member(s):`, memberRows[0]?.slice(0, 40));
    assert.strictEqual(memberRows.length, 1, 'Searching 1 in member CRM must return only MEM-0001 (not 50 people!)');
    assert.ok(memberRows[0].includes('غنى حتاحت'), 'Must return Ghena (MEM-0001)');

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '05_member_search_isolated.png'),
      fullPage: false
    });
    console.log('📸 Captured 05_member_search_isolated.png');

    console.log('\n🎉 ALL CODE STANDARDIZATION & SMART SEARCH TESTS PASSED WITH 100% SUCCESS!');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
