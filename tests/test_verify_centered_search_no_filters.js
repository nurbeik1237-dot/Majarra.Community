const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/team_tasks';
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting Centered Search Bar Verification Test...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    // 1. Authenticate via API
    console.log('▶️ Authenticating as admin...');
    const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
    });
    const loginData = await loginRes.json();
    assert.ok(loginData.success, 'Login must succeed');
    const token = loginData.token;

    // 2. Open Admin Page
    console.log('▶️ Loading admin page...');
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
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('hub');
      if (typeof loadTeamTasksHub === 'function') loadTeamTasksHub();
    }, token, loginData.user);

    await new Promise(r => setTimeout(r, 2000));

    // 3. Verify Elements Existence & Centering
    console.log('▶️ Checking filter elements removal and search bar centering...');
    const checkResult = await page.evaluate(() => {
      const searchInput = document.getElementById('team-task-search-input');
      const priorityFilter = document.getElementById('team-task-priority-filter');
      const activityFilter = document.getElementById('team-task-activity-filter');
      const searchContainer = searchInput ? searchInput.closest('div[style*="justify-content: center"]') : null;

      return {
        hasPriorityFilter: !!priorityFilter,
        hasActivityFilter: !!activityFilter,
        hasSearchInput: !!searchInput,
        isCentered: !!searchContainer,
        placeholder: searchInput ? searchInput.placeholder : null
      };
    });

    console.log('DOM Inspection Result:', checkResult);
    assert.strictEqual(checkResult.hasPriorityFilter, false, 'Priority filter dropdown must be removed');
    assert.strictEqual(checkResult.hasActivityFilter, false, 'Activity filter dropdown must be removed');
    assert.strictEqual(checkResult.hasSearchInput, true, 'Search input must exist');
    assert.strictEqual(checkResult.isCentered, true, 'Search input wrapper must be centered');

    // 4. Capture screenshot of default centered state
    const cardEl = await page.$('#team-tasks-list-container');
    const boardSection = await page.$('#section-team-tasks') || await page.$('.team-tasks-card');
    
    // Screenshot 1: Overview with Centered Search
    const shotPath1 = path.join(SCREENSHOTS_DIR, '05_centered_search_no_filters.png');
    await page.screenshot({ path: shotPath1, fullPage: false });
    console.log('📸 Saved screenshot:', shotPath1);

    // 5. Test Live Search typing
    console.log('▶️ Typing into search bar to test live query filtering...');
    await page.type('#team-task-search-input', 'تصوير', { delay: 50 });
    await new Promise(r => setTimeout(r, 600));

    // Verify clear button shows up
    const clearBtnVisible = await page.evaluate(() => {
      const btn = document.getElementById('team-task-search-clear');
      return btn && btn.style.display !== 'none';
    });
    console.log('Clear button visible upon typing:', clearBtnVisible);
    assert.strictEqual(clearBtnVisible, true, 'Clear button must be visible when query is non-empty');

    // Screenshot 2: Active Search State
    const shotPath2 = path.join(SCREENSHOTS_DIR, '06_centered_search_active_typing.png');
    await page.screenshot({ path: shotPath2, fullPage: false });
    console.log('📸 Saved screenshot:', shotPath2);

    console.log('✅ All centered search tests PASSED cleanly!');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
