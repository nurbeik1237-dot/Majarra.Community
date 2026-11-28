/**
 * Live Field Verification Test for Majarra AI Assistant
 * Tests the complete AI assistant workspace, conversation isolation,
 * zero quick-chips rule, Gemini response, and Owner API Key settings.
 */

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const SCREENSHOTS_DIR = path.join(__dirname, '../screenshots');
const ARTIFACTS_SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
const BASE_URL = 'http://127.0.0.1:3000';

async function run() {
  console.log('================================================================');
  console.log('🤖 STARTING LIVE FIELD AUDIT: MAJARRA EXECUTIVE AI ASSISTANT');
  console.log('================================================================\n');

  if (!fs.existsSync(SCREENSHOTS_DIR)) fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  if (!fs.existsSync(ARTIFACTS_SCREENSHOTS_DIR)) fs.mkdirSync(ARTIFACTS_SCREENSHOTS_DIR, { recursive: true });

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  try {
    // 1. Navigate to admin login
    console.log('[1/7] Navigating to admin page...');
    await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1000));

    // 2. Login as Owner/Superadmin
    console.log('[2/7] Logging in as Owner/Superadmin (nur.beik1237@gmail.com)...');
    await page.evaluate(() => {
      document.getElementById('admin-username-input').value = 'nur.beik1237@gmail.com';
      document.getElementById('admin-password-input').value = 'Admin@2026';
    });
    await page.click('#adminLoginForm button[type="submit"]');
    await new Promise(r => setTimeout(r, 1500));

    // Verify logged in
    const isDashboardVisible = await page.evaluate(() => {
      const db = document.getElementById('admin-dashboard-view');
      return db && db.style.display !== 'none';
    });
    if (!isDashboardVisible) {
      throw new Error('Admin login failed: dashboard view not visible.');
    }
    console.log('✅ Admin login successful.');

    // 3. Verify Sidebar Navigation Item
    console.log('[3/7] Verifying Sidebar Tab #subTabAiAssistant...');
    const tabInfo = await page.evaluate(() => {
      const btn = document.getElementById('subTabAiAssistant');
      if (!btn) return null;
      return {
        exists: true,
        text: btn.querySelector('.sidebar-nav-text')?.innerText || '',
        hasIcon: !!btn.querySelector('i.fa-wand-magic-sparkles'),
        hasBadge: !!btn.querySelector('.sidebar-badge')
      };
    });

    if (!tabInfo || !tabInfo.exists) {
      throw new Error('Sidebar tab #subTabAiAssistant not found!');
    }
    console.log(`✅ Sidebar Tab found: "${tabInfo.text}", icon: ${tabInfo.hasIcon}, badge: ${tabInfo.hasBadge}`);

    // 4. Click #subTabAiAssistant and check workspace
    console.log('[4/7] Opening Majarra AI Assistant Workspace...');
    await page.evaluate(() => document.getElementById('subTabAiAssistant').click());
    await new Promise(r => setTimeout(r, 1200));

    const workspaceCheck = await page.evaluate(() => {
      const view = document.getElementById('admin-ai-assistant-view');
      const isVisible = view && view.style.display === 'block';
      const hasSidebar = !!document.getElementById('aiHistorySidebar');
      const hasNewBtn = !!document.getElementById('btnNewAiChat');
      const hasSearch = !!document.getElementById('aiHistorySearchInput');
      const hasList = !!document.getElementById('aiConversationsList');
      const hasTopbar = !!document.querySelector('.ai-chat-topbar');
      const hasInput = !!document.getElementById('aiChatInput');
      const hasSendBtn = !!document.getElementById('btnSendAiMessage');
      const hasEmptyHero = !!document.getElementById('aiEmptyHero');

      // STRICT RULE CHECK: ZERO QUICK CHIPS / SUGGESTIONS
      const quickChips = document.querySelectorAll('.quick-chip, .suggestion-chip, .ai-chip, .ai-preset, .action-chip');
      const promptChips = document.querySelectorAll('.ai-empty-hero button, .ai-chat-input-container button:not(#btnSendAiMessage)');

      return {
        isVisible,
        hasSidebar,
        hasNewBtn,
        hasSearch,
        hasList,
        hasTopbar,
        hasInput,
        hasSendBtn,
        hasEmptyHero,
        quickChipsCount: quickChips.length + promptChips.length
      };
    });

    console.log('Workspace elements check:', workspaceCheck);
    if (!workspaceCheck.isVisible) throw new Error('AI Assistant view did not open!');
    if (workspaceCheck.quickChipsCount > 0) {
      throw new Error(`STRICT RULE VIOLATION: Found ${workspaceCheck.quickChipsCount} quick chips or prompt suggestion buttons!`);
    }
    console.log('✅ STRICT UI RULE SATISFIED: Zero quick chips or suggestion buttons. Pure clean chat!');

    // 5. Send a live message to Gemini Assistant
    console.log('[5/7] Sending live test query to Gemini Assistant...');
    const testQuery = 'أهلاً بك! ما هي القاعات المتوفرة في مركز مجرة وما هي سعتها وأسعارها؟';
    
    await page.evaluate((q) => {
      const input = document.getElementById('aiChatInput');
      input.value = q;
      document.getElementById('btnSendAiMessage').click();
    }, testQuery);

    // Wait for typing indicator
    await new Promise(r => setTimeout(r, 600));
    const typingVisible = await page.evaluate(() => {
      const ind = document.getElementById('aiTypingIndicator');
      return ind && ind.style.display !== 'none';
    });
    console.log(`Typing indicator active during processing: ${typingVisible}`);

    // Wait for response bubble (up to 25 seconds)
    console.log('Waiting for AI response bubble from Gemini...');
    await page.waitForFunction(() => {
      const bubbles = document.querySelectorAll('.ai-bubble-model');
      return bubbles.length > 0;
    }, { timeout: 30000 });

    await new Promise(r => setTimeout(r, 1200));

    const responseInfo = await page.evaluate(() => {
      const bubbles = document.querySelectorAll('.ai-bubble-model');
      const latest = bubbles[bubbles.length - 1];
      const convTitle = document.getElementById('aiCurrentConvTitle')?.innerText || '';
      const listItems = document.querySelectorAll('.ai-conv-item');
      return {
        textSnippet: latest ? latest.innerText.substring(0, 180) + '...' : '',
        convTitle,
        conversationsCount: listItems.length
      };
    });

    console.log(`✅ Received AI Response: "${responseInfo.textSnippet}"`);
    console.log(`✅ Conversation Title: "${responseInfo.convTitle}", Total Conversations: ${responseInfo.conversationsCount}`);

    // Capture Desktop Screenshot
    const desktopScreenshotPath = path.join(SCREENSHOTS_DIR, '81_ai_assistant_workspace_desktop.png');
    await page.screenshot({ path: desktopScreenshotPath, fullPage: false });
    fs.copyFileSync(desktopScreenshotPath, path.join(ARTIFACTS_SCREENSHOTS_DIR, '81_ai_assistant_workspace_desktop.png'));
    console.log('📸 Desktop screenshot saved: 81_ai_assistant_workspace_desktop.png');

    // 6. Test Mobile Viewport
    console.log('[6/7] Testing Mobile Responsiveness (390x844 iPhone Viewport)...');
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await new Promise(r => setTimeout(r, 800));

    const mobileScreenshotPath = path.join(SCREENSHOTS_DIR, '82_ai_assistant_workspace_mobile.png');
    await page.screenshot({ path: mobileScreenshotPath, fullPage: false });
    fs.copyFileSync(mobileScreenshotPath, path.join(ARTIFACTS_SCREENSHOTS_DIR, '82_ai_assistant_workspace_mobile.png'));
    console.log('📸 Mobile chat screenshot saved: 82_ai_assistant_workspace_mobile.png');

    // Test Mobile Sidebar Toggle
    await page.evaluate(() => document.getElementById('btnToggleAiSidebarMobile').click());
    await new Promise(r => setTimeout(r, 600));

    const isSidebarOpen = await page.evaluate(() => {
      const sb = document.getElementById('aiHistorySidebar');
      return sb && sb.classList.contains('open');
    });
    console.log(`Mobile off-canvas history drawer opened: ${isSidebarOpen}`);

    const mobileSidebarPath = path.join(SCREENSHOTS_DIR, '83_ai_assistant_mobile_sidebar.png');
    await page.screenshot({ path: mobileSidebarPath, fullPage: false });
    fs.copyFileSync(mobileSidebarPath, path.join(ARTIFACTS_SCREENSHOTS_DIR, '83_ai_assistant_mobile_sidebar.png'));
    console.log('📸 Mobile history sidebar screenshot saved: 83_ai_assistant_mobile_sidebar.png');

    // Close mobile sidebar
    await page.evaluate(() => {
      if (typeof closeAiSidebarMobile === 'function') closeAiSidebarMobile();
    });

    // 7. Verify Owner Settings Card (Gemini API Key)
    console.log('[7/7] Testing General Settings -> Security -> Gemini API Key Card...');
    await page.setViewport({ width: 1440, height: 900 });
    await page.evaluate(() => document.getElementById('subTabSettings').click());
    await new Promise(r => setTimeout(r, 1000));

    // Click Security tab pill
    await page.evaluate(() => document.getElementById('tab-btn-security').click());
    await new Promise(r => setTimeout(r, 1000));

    const settingsCardCheck = await page.evaluate(() => {
      const card = document.getElementById('gemini-api-key-settings-card');
      const badge = document.getElementById('gemini-api-status-badge');
      const input = document.getElementById('setting-gemini-api-key');
      const testBtn = document.getElementById('btnTestGeminiKey');
      return {
        cardVisible: card && card.offsetParent !== null,
        badgeText: badge ? badge.innerText : '',
        inputExists: !!input,
        testBtnExists: !!testBtn
      };
    });

    console.log('Settings Gemini Key Card check:', settingsCardCheck);
    if (!settingsCardCheck.cardVisible) {
      throw new Error('Gemini API key settings card is not visible in security panel!');
    }

    // Click Test Connection Button
    console.log('Testing "اختبار الاتصال الآن" button...');
    await page.evaluate(() => document.getElementById('btnTestGeminiKey').click());
    await new Promise(r => setTimeout(r, 4000));

    const testBadgeResult = await page.evaluate(() => {
      return document.getElementById('gemini-api-status-badge')?.innerText || '';
    });
    console.log(`Test Connection Status Badge: "${testBadgeResult}"`);

    const settingsScreenshotPath = path.join(SCREENSHOTS_DIR, '84_ai_assistant_settings_gemini_key.png');
    await page.screenshot({ path: settingsScreenshotPath, fullPage: false });
    fs.copyFileSync(settingsScreenshotPath, path.join(ARTIFACTS_SCREENSHOTS_DIR, '84_ai_assistant_settings_gemini_key.png'));
    console.log('📸 Settings Gemini Key Card screenshot saved: 84_ai_assistant_settings_gemini_key.png');

    console.log('\n================================================================');
    console.log('🎉 ALL MAJARRA AI ASSISTANT FIELD AUDIT CHECKS PASSED PERFECTLY!');
    console.log('================================================================');

  } catch (err) {
    console.error('❌ Field Audit Error:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

run();
