const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/team_tasks';
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting Team Tasks & Coordination Board Linear Pro Verification Test...');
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

    // 3. Verify Elements Existence
    console.log('▶️ Verifying Linear Pro UI components in DOM...');
    const elementsCheck = await page.evaluate(() => {
      return {
        hasBoardContainer: !!document.getElementById('team-tasks-list-container'),
        hasStatActive: !!document.getElementById('team-stat-active'),
        hasStatUrgent: !!document.getElementById('team-stat-urgent'),
        hasStatRate: !!document.getElementById('team-stat-rate'),
        hasSearchInput: !!document.getElementById('team-task-search-input'),
        hasPriorityFilter: !!document.getElementById('team-task-priority-filter'),
        hasActivityFilter: !!document.getElementById('team-task-activity-filter'),
        hasQuickForm: !!document.getElementById('team-quick-task-form'),
        hasPrioritySelect: !!document.getElementById('team-task-priority-select'),
        hasDueDateInput: !!document.getElementById('team-task-due-date-input'),
        activeCount: document.getElementById('team-stat-active') ? document.getElementById('team-stat-active').textContent : null,
        urgentCount: document.getElementById('team-stat-urgent') ? document.getElementById('team-stat-urgent').textContent : null,
        completionRate: document.getElementById('team-stat-rate') ? document.getElementById('team-stat-rate').textContent : null
      };
    });

    console.log('UI Components Check:', elementsCheck);
    assert.ok(elementsCheck.hasBoardContainer, 'Tasks container must be present');
    assert.ok(elementsCheck.hasStatActive, 'Active stat element must be present');
    assert.ok(elementsCheck.hasSearchInput, 'Search input must be present');
    assert.ok(elementsCheck.hasPriorityFilter, 'Priority filter must be present');
    assert.ok(elementsCheck.hasQuickForm, 'Quick form must be present');

    // 4. Create a new Urgent Task with Due Date
    console.log('▶️ Creating an urgent team task with due date...');
    const testTaskText = 'تجهيز معدات التصوير والصوت لتوثيق ورشة صناعة المحتوى';
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    await page.evaluate((taskText, dueDate) => {
      const inputEl = document.getElementById('team-task-text-input');
      const prioEl = document.getElementById('team-task-priority-select');
      const dateEl = document.getElementById('team-task-due-date-input');
      if (inputEl) inputEl.value = taskText;
      if (prioEl) prioEl.value = 'urgent';
      if (dateEl) dateEl.value = dueDate;
      if (typeof handleCreateTeamTask === 'function') {
        handleCreateTeamTask();
      }
    }, testTaskText, tomorrowStr);

    await new Promise(r => setTimeout(r, 1500));

    // Verify task row rendered
    const taskVerified = await page.evaluate((text) => {
      const container = document.getElementById('team-tasks-list-container');
      const rows = container ? container.querySelectorAll('.linear-task-row') : [];
      let found = null;
      rows.forEach(r => {
        if (r.textContent.includes(text)) {
          found = {
            textFound: true,
            hasSquircleCheck: !!r.querySelector('.task-squircle-check'),
            hasUrgentBadge: !!r.querySelector('.task-priority-urgent'),
            hasDateBadge: !!r.querySelector('.task-date-badge'),
            hasAssigneeChip: !!r.querySelector('.task-assignee-chip')
          };
        }
      });
      return found;
    }, testTaskText);

    console.log('Verified Created Urgent Task:', taskVerified);
    assert.ok(taskVerified && taskVerified.textFound, 'Created task must be found in the DOM');
    assert.ok(taskVerified.hasUrgentBadge, 'Created task must show urgent badge');
    assert.ok(taskVerified.hasDateBadge, 'Created task must show due date badge');
    assert.ok(taskVerified.hasAssigneeChip, 'Created task must show assignee chip');

    // Scroll to the team board smoothly
    await page.evaluate(() => {
      const el = document.getElementById('team-quick-task-form');
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 600));

    // Capture 01: Linear Pro Overview
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '01_team_tasks_linear_pro_overview.png'),
      fullPage: false
    });
    console.log('📸 Captured 01_team_tasks_linear_pro_overview.png');

    // 5. Test Live Search Filtering
    console.log('▶️ Testing live search filter...');
    await page.evaluate(() => {
      const searchInput = document.getElementById('team-task-search-input');
      if (searchInput) {
        searchInput.value = 'التصوير';
        if (typeof handleTeamTaskSearch === 'function') {
          handleTeamTaskSearch('التصوير');
        }
      }
    });
    await new Promise(r => setTimeout(r, 600));

    // Capture 02: Filtered Search State
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '02_team_tasks_filtered_search.png'),
      fullPage: false
    });
    console.log('📸 Captured 02_team_tasks_filtered_search.png');

    // 6. Clear search and test Priority Filter (🔴 عاجل فقط)
    console.log('▶️ Clearing search and testing priority filter...');
    await page.evaluate(() => {
      if (typeof clearTeamTaskSearch === 'function') clearTeamTaskSearch();
      const prioFilter = document.getElementById('team-task-priority-filter');
      if (prioFilter) {
        prioFilter.value = 'urgent';
        if (typeof handleTeamTaskFilterChange === 'function') handleTeamTaskFilterChange();
      }
    });
    await new Promise(r => setTimeout(r, 600));

    // Capture 03: Priority Filter
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '03_team_tasks_priority_filtered.png'),
      fullPage: false
    });
    console.log('📸 Captured 03_team_tasks_priority_filtered.png');

    // 7. Reset filters to all and switch to Completed Tab
    console.log('▶️ Switching to completed tasks tab...');
    await page.evaluate(() => {
      const prioFilter = document.getElementById('team-task-priority-filter');
      if (prioFilter) {
        prioFilter.value = 'all';
        if (typeof handleTeamTaskFilterChange === 'function') handleTeamTaskFilterChange();
      }
      if (typeof setTeamTasksFilter === 'function') setTeamTasksFilter('completed');
    });
    await new Promise(r => setTimeout(r, 600));

    // Capture 04: Completed Tab
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '04_team_tasks_completed_tab.png'),
      fullPage: false
    });
    console.log('📸 Captured 04_team_tasks_completed_tab.png');

    // Reset back to all tasks
    await page.evaluate(() => {
      if (typeof setTeamTasksFilter === 'function') setTeamTasksFilter('all');
    });

    console.log('✅ ALL VERIFICATION TESTS PASSED SUCCESSFULLY!');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
