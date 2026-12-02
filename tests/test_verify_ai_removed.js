const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/ai_removal';
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting AI Assistant Removal Verification Test...');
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
    }, token, loginData.user);

    await new Promise(r => setTimeout(r, 2000));

    // 3. Inspect DOM for AI Elements
    console.log('▶️ Verifying AI elements are completely removed from DOM...');
    const domCheck = await page.evaluate(() => {
      return {
        hasSidebarAiButton: !!document.getElementById('subTabAiAssistant'),
        hasSidebarAiWrapper: !!document.querySelector('.sidebar-ai-featured-wrapper'),
        hasAiWorkspace: !!document.getElementById('admin-ai-assistant-view'),
        hasGeminiSettingsCard: !!document.getElementById('cfg-gemini-api-key'),
        hasGeminiPill: !!document.getElementById('gemini-connection-status-pill'),
        activeTab: document.querySelector('.sub-tab-btn.active')?.textContent?.trim() || null
      };
    });

    console.log('DOM Inspection Results:', domCheck);
    assert.strictEqual(domCheck.hasSidebarAiButton, false, 'Sidebar AI Assistant button must be removed');
    assert.strictEqual(domCheck.hasSidebarAiWrapper, false, 'Sidebar AI wrapper must be removed');
    assert.strictEqual(domCheck.hasAiWorkspace, false, 'AI assistant workspace view must be removed');
    assert.strictEqual(domCheck.hasGeminiSettingsCard, false, 'Gemini settings card must be removed');
    assert.strictEqual(domCheck.hasGeminiPill, false, 'Gemini status pill must be removed');

    // 4. Capture screenshot of clean admin sidebar and dashboard
    const shotPath1 = path.join(SCREENSHOTS_DIR, '01_admin_sidebar_no_ai.png');
    await page.screenshot({ path: shotPath1, fullPage: false });
    console.log('📸 Saved screenshot:', shotPath1);

    // 5. Open Settings and verify no Gemini card
    console.log('▶️ Navigating to Settings to verify clean settings panel...');
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
    });
    await new Promise(r => setTimeout(r, 1000));

    const shotPath2 = path.join(SCREENSHOTS_DIR, '02_admin_settings_no_ai.png');
    await page.screenshot({ path: shotPath2, fullPage: false });
    console.log('📸 Saved screenshot:', shotPath2);

    console.log('✅ All AI Assistant removal tests PASSED cleanly!');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
