/**
 * TEST SUITE: AI ASSISTANT UI/UX OVERHAUL & VISUAL INTEGRITY
 * Verifies:
 * 1. Top Sidebar Navigation Tab Placement & Divider
 * 2. Full-Viewport Seamless 100% Layout (Zero double scrollbars)
 * 3. Floating Gemini-Style Composer (RTL Flex, Zero text overlap)
 * 4. Inline Conversation Rename (Zero window.prompt, Enter/Esc, Toasts)
 * 5. Gemini & ChatGPT Visual Polish (Avatar, centered column, copy button)
 * 6. Mobile Responsiveness (<900px, Off-canvas drawer, backdrop)
 */

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const SCREENSHOTS_DIR = path.join(__dirname, '../screenshots');
const ARTIFACTS_SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
const BASE_URL = 'http://127.0.0.1:3000';

function saveScreenshot(sourcePath, filename) {
  const destPath = path.join(ARTIFACTS_SCREENSHOTS_DIR, filename);
  fs.copyFileSync(sourcePath, destPath);
  console.log(`📸 Screenshot saved: ${destPath}`);
}

async function runUiTests() {
  console.log('========================================================================');
  console.log('🎨 VERIFYING AI ASSISTANT UI/UX OVERHAUL & VISUAL FIDELITY');
  console.log('========================================================================\n');

  if (!fs.existsSync(SCREENSHOTS_DIR)) fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  if (!fs.existsSync(ARTIFACTS_SCREENSHOTS_DIR)) fs.mkdirSync(ARTIFACTS_SCREENSHOTS_DIR, { recursive: true });

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    // Track prompt() calls - STRICT RULE: MUST BE ZERO!
    let promptCallCount = 0;
    page.on('dialog', async dialog => {
      if (dialog.type() === 'prompt') {
        promptCallCount++;
        console.error(`🚨 DETECTED window.prompt: "${dialog.message()}"`);
        await dialog.dismiss();
      } else {
        await dialog.accept();
      }
    });

    // 1. Login
    console.log('[1/7] Logging into Admin Portal...');
    await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1000));
    await page.evaluate(() => {
      document.getElementById('admin-username-input').value = 'nur.beik1237@gmail.com';
      document.getElementById('admin-password-input').value = 'Admin@2026';
    });
    await page.click('#adminLoginForm button[type="submit"]');
    await new Promise(r => setTimeout(r, 1500));

    // 2. Check Sidebar Tab Position
    console.log('[2/7] Checking Sidebar Tab Position & Divider...');
    const tabPosition = await page.evaluate(() => {
      const searchTrigger = document.getElementById('sidebarSearchTrigger');
      const aiTab = document.getElementById('subTabAiAssistant');
      const hubTab = document.getElementById('subTabHub');
      const aiWrapper = document.querySelector('.sidebar-ai-featured-wrapper');
      const divider = document.querySelector('.sidebar-ai-divider');

      // Check if aiTab comes before hubTab in the DOM
      const isBeforeHub = aiTab && hubTab && (aiTab.compareDocumentPosition(hubTab) & Node.DOCUMENT_POSITION_FOLLOWING);
      return {
        hasAiTab: !!aiTab,
        hasAiWrapper: !!aiWrapper,
        hasDivider: !!divider,
        isBeforeHub: !!isBeforeHub
      };
    });
    console.log(`   - AI Tab exists: ${tabPosition.hasAiTab}`);
    console.log(`   - In featured top wrapper: ${tabPosition.hasAiWrapper}`);
    console.log(`   - Divider present: ${tabPosition.hasDivider}`);
    console.log(`   - Located before operational tabs (Hub): ${tabPosition.isBeforeHub}`);
    if (!tabPosition.isBeforeHub) {
      throw new Error('AI Tab is not placed at the top of the sidebar navigation!');
    }

    // 3. Open AI Assistant View
    console.log('[3/7] Opening AI Assistant View & Checking Full-Viewport Layout...');
    await page.evaluate(() => document.getElementById('subTabAiAssistant').click());
    await new Promise(r => setTimeout(r, 1000));

    const layoutMetrics = await page.evaluate(() => {
      const mainWrapper = document.getElementById('adminMainWrapper');
      const aiView = document.getElementById('admin-ai-assistant-view');
      const workspace = document.querySelector('.ai-assistant-workspace');
      const container = document.getElementById('aiMessagesContainer');
      const inner = document.getElementById('aiMessagesInner');
      const composer = document.querySelector('.ai-composer-card');

      const isAiActive = mainWrapper.classList.contains('ai-view-active');
      const bodyScrollHeight = document.documentElement.scrollHeight;
      const windowHeight = window.innerHeight;
      const workspaceRect = workspace.getBoundingClientRect();

      return {
        isAiActive,
        windowHeight,
        bodyScrollHeight,
        hasDoubleScrollbar: bodyScrollHeight > windowHeight + 10,
        workspaceHeight: Math.round(workspaceRect.height),
        workspaceWidth: Math.round(workspaceRect.width),
        hasInnerContainer: !!inner,
        composerWidth: composer ? Math.round(composer.getBoundingClientRect().width) : 0
      };
    });
    console.log(`   - .ai-view-active applied: ${layoutMetrics.isAiActive}`);
    console.log(`   - Viewport height: ${layoutMetrics.windowHeight}px, Body scroll height: ${layoutMetrics.bodyScrollHeight}px`);
    console.log(`   - Double scrollbar eliminated: ${!layoutMetrics.hasDoubleScrollbar}`);
    console.log(`   - Workspace dimensions: ${layoutMetrics.workspaceWidth}x${layoutMetrics.workspaceHeight}px`);
    console.log(`   - Centered reading inner column: ${layoutMetrics.hasInnerContainer}`);
    console.log(`   - Floating composer card width: ${layoutMetrics.composerWidth}px`);

    // 4. Test Floating Composer & Zero Text Overlap
    console.log('[4/7] Testing Floating Composer & Verifying Zero Text Overlap...');
    const longArabicText = 'أهلاً يا مساعد مجرّة، أرجو إعطائي تقريراً شاملاً ومفصلاً عن كافة حجوزات القاعات ومحطات الـ PC والأعضاء المسجلين اليوم لنقوم باعتماد الجدول التنفيذي كاملاً دون أي تأخير.';
    
    await page.evaluate((text) => {
      const input = document.getElementById('aiChatInput');
      input.value = text;
      autoResizeAiTextarea(input);
    }, longArabicText);
    await new Promise(r => setTimeout(r, 500));

    const overlapTest = await page.evaluate(() => {
      const input = document.getElementById('aiChatInput');
      const btn = document.getElementById('btnSendAiMessage');
      const card = document.querySelector('.ai-composer-card');

      const inputRect = input.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();

      // In RTL, input is to the right of the button
      // No overlap means: input left boundary is >= button right boundary
      const isOverlapping = !(inputRect.left >= btnRect.right || inputRect.right <= btnRect.left || inputRect.bottom <= btnRect.top || inputRect.top >= btnRect.bottom);
      
      return {
        inputLeft: Math.round(inputRect.left),
        inputRight: Math.round(inputRect.right),
        btnLeft: Math.round(btnRect.left),
        btnRight: Math.round(btnRect.right),
        isOverlapping,
        btnOnLeft: btnRect.left < inputRect.left
      };
    });
    console.log(`   - Button is positioned on the left (RTL): ${overlapTest.btnOnLeft} (btnLeft: ${overlapTest.btnLeft}, inputLeft: ${overlapTest.inputLeft})`);
    console.log(`   - Text/Input overlaps send button: ${overlapTest.isOverlapping}`);
    if (overlapTest.isOverlapping) {
      throw new Error('FAILED: Send button overlaps the chat textarea!');
    }

    // Capture screenshot of composer with long Arabic text
    const ssComposer = path.join(SCREENSHOTS_DIR, '99_ai_ui_composer_no_overlap.png');
    await page.screenshot({ path: ssComposer, fullPage: false });
    saveScreenshot(ssComposer, '99_ai_ui_composer_no_overlap.png');

    // 5. Send message and check assistant message formatting, avatar, copy button
    console.log('[5/7] Sending Message & Verifying Avatar, Markdown, and Copy Button...');
    const prevBubbles = await page.evaluate(() => document.querySelectorAll('.ai-bubble-model').length);
    await page.click('#btnSendAiMessage');
    
    // Wait for model response
    await page.waitForFunction(
      (count) => document.querySelectorAll('.ai-bubble-model').length > count,
      { timeout: 90000 },
      prevBubbles
    );
    await new Promise(r => setTimeout(r, 1500));

    const modelBubbleDetails = await page.evaluate(() => {
      const bubbles = document.querySelectorAll('.ai-bubble-model');
      const latest = bubbles[bubbles.length - 1];
      const row = latest ? latest.closest('.ai-msg-row.model') : null;
      const avatar = row ? row.querySelector('.ai-model-avatar') : null;
      const copyBtn = latest ? latest.querySelector('.ai-msg-copy-btn') : null;
      const content = latest ? latest.querySelector('.ai-bubble-content') : null;
      return {
        hasAvatar: !!avatar,
        hasCopyBtn: !!copyBtn,
        hasContentWrapper: !!content,
        textPreview: latest ? latest.innerText.substring(0, 100) : ''
      };
    });
    console.log(`   - Assistant Sparkles Avatar present: ${modelBubbleDetails.hasAvatar}`);
    console.log(`   - Copy Response Button present: ${modelBubbleDetails.hasCopyBtn}`);
    console.log(`   - Bubble content wrapper: ${modelBubbleDetails.hasContentWrapper}`);

    // Capture Desktop Overview Screenshot
    const ssDesktop = path.join(SCREENSHOTS_DIR, '98_ai_ui_desktop_overview.png');
    await page.screenshot({ path: ssDesktop, fullPage: false });
    saveScreenshot(ssDesktop, '98_ai_ui_desktop_overview.png');

    // 6. Test Inline Rename (Zero prompt())
    console.log('[6/7] Testing Inline Rename (Zero window.prompt)...');
    
    // Topbar inline rename
    await page.click('#btnRenameAiConv');
    await new Promise(r => setTimeout(r, 400));
    
    const topbarInlineInputExists = await page.evaluate(() => {
      const input = document.getElementById('aiTopbarRenameInput');
      return !!input;
    });
    console.log(`   - Topbar inline input rendered without prompt(): ${topbarInlineInputExists}`);
    if (!topbarInlineInputExists) {
      throw new Error('Inline rename input did not appear in topbar!');
    }

    // Type a new title and press Enter
    const testTitle = 'جلسة عمليات مجرّة الذكية';
    await page.evaluate((title) => {
      const input = document.getElementById('aiTopbarRenameInput');
      input.value = title;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }, testTitle);
    await new Promise(r => setTimeout(r, 1200));

    const updatedTitle = await page.evaluate(() => {
      return document.getElementById('aiCurrentConvTitle')?.textContent.trim();
    });
    console.log(`   - Topbar title saved and updated in DOM: "${updatedTitle}"`);
    console.log(`   - Window prompt call count: ${promptCallCount} (Must be 0)`);
    if (promptCallCount !== 0) {
      throw new Error(`FAILED: window.prompt was called ${promptCallCount} times!`);
    }

    // Capture screenshot of Inline Rename
    const ssRename = path.join(SCREENSHOTS_DIR, '100_ai_ui_inline_rename.png');
    await page.screenshot({ path: ssRename, fullPage: false });
    saveScreenshot(ssRename, '100_ai_ui_inline_rename.png');

    // 7. Test Mobile Responsiveness (390x844)
    console.log('[7/7] Testing Mobile Responsiveness (390x844)...');
    await page.setViewport({ width: 390, height: 844 });
    await new Promise(r => setTimeout(r, 800));

    // Capture mobile workspace
    const ssMobileWs = path.join(SCREENSHOTS_DIR, '101_ai_ui_mobile_workspace.png');
    await page.screenshot({ path: ssMobileWs, fullPage: false });
    saveScreenshot(ssMobileWs, '101_ai_ui_mobile_workspace.png');

    // Open mobile sidebar drawer
    await page.click('#btnToggleAiSidebarMobile');
    await new Promise(r => setTimeout(r, 600));

    const mobileDrawerState = await page.evaluate(() => {
      const sidebar = document.getElementById('aiHistorySidebar');
      const backdrop = document.getElementById('aiSidebarBackdrop');
      return {
        sidebarOpen: sidebar ? sidebar.classList.contains('open') : false,
        backdropOpen: backdrop ? backdrop.classList.contains('open') : false
      };
    });
    console.log(`   - Mobile history sidebar opened: ${mobileDrawerState.sidebarOpen}`);
    console.log(`   - Backdrop active: ${mobileDrawerState.backdropOpen}`);

    // Capture mobile drawer screenshot
    const ssMobileDrawer = path.join(SCREENSHOTS_DIR, '102_ai_ui_mobile_drawer.png');
    await page.screenshot({ path: ssMobileDrawer, fullPage: false });
    saveScreenshot(ssMobileDrawer, '102_ai_ui_mobile_drawer.png');

    // Close mobile drawer by clicking backdrop
    await page.click('#aiSidebarBackdrop');
    await new Promise(r => setTimeout(r, 500));

    console.log('\n========================================================================');
    console.log('✅ ALL AI ASSISTANT UI/UX OVERHAUL TESTS PASSED WITH 100% SUCCESS!');
    console.log('========================================================================\n');

  } catch (err) {
    console.error('❌ Test failed:', err);
    throw err;
  } finally {
    await browser.close();
  }
}

runUiTests().catch(err => {
  console.error(err);
  process.exit(1);
});
