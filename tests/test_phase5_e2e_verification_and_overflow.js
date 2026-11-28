/**
 * PHASE 5 VERIFICATION & PROOF MATRIX TEST SUITE
 * - Multi-viewport testing: 320px, 375px, 768px, 1024px, 1440px, 1920px
 * - Horizontal overflow detector (verifies 0px horizontal scroll on body/doc)
 * - Captures high-fidelity screenshots for each viewport
 * - E2E verification of Settings Center tabs, ARIA states, and sync pill
 */

const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer');
const assert = require('assert');

const BASE_URL = 'http://localhost:3000';
const ARTIFACTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';

const VIEWPORTS = [
  { width: 320, height: 640, name: '320px_mobile_small' },
  { width: 375, height: 812, name: '375px_mobile_standard' },
  { width: 768, height: 1024, name: '768px_tablet' },
  { width: 1024, height: 768, name: '1024px_laptop_small' },
  { width: 1440, height: 900, name: '1440px_desktop' },
  { width: 1920, height: 1080, name: '1920px_fhd_wide' }
];

const delay = ms => new Promise(r => setTimeout(r, ms));

async function runPhase5Suite() {
  console.log('🚀 --- STARTING PHASE 5: VERIFICATION & PROOF MATRIX ---');

  if (!fs.existsSync(ARTIFACTS_DIR)) {
    fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();

    // Collect runtime errors
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    // 1. Log into admin.html
    console.log('\n▶️ STEP 1: Authenticating into admin.html Settings Center...');
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
    await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'networkidle2' });
    await delay(600);

    await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
    await page.type('#admin-password-input', 'MajarraSecure#2026!Str0ng');
    await page.click('#adminLoginForm button[type="submit"]');
    await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 10000 });
    await delay(800);

    // Switch to settings master view
    await page.evaluate(() => {
      if (typeof switchSettingsMasterTab === 'function') {
        switchSettingsMasterTab('site');
      } else if (typeof switchAdminSubTab === 'function') {
        switchAdminSubTab('settings');
      }
    });
    await delay(1000);

    // Verify sync status pill is visible and populated
    const pillText = await page.evaluate(() => {
      const el = document.getElementById('settings-sync-status-pill');
      return el ? el.innerText.trim() : null;
    });
    console.log(`✅ Settings Sync Status Pill verified: "${pillText}"`);
    assert.ok(pillText, 'Sync status pill must be rendered');

    // 2. Multi-viewport responsive audit & overflow inspection
    console.log('\n▶️ STEP 2: Multi-viewport audit and horizontal overflow detection...');

    for (const vp of VIEWPORTS) {
      console.log(`\n  📱 Testing Viewport: ${vp.width}x${vp.height} (${vp.name})...`);
      await page.setViewport({
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 2,
        isMobile: vp.width < 1024
      });
      await delay(600);

      // Check horizontal overflow
      const overflowMetrics = await page.evaluate(() => {
        const docEl = document.documentElement;
        const body = document.body;
        const scrollWidth = Math.max(docEl.scrollWidth, body.scrollWidth);
        const clientWidth = docEl.clientWidth;
        const overflowPx = Math.max(0, scrollWidth - clientWidth);

        // Find overflowing elements if any
        let offendingElements = [];
        if (overflowPx > 0) {
          const all = document.querySelectorAll('*');
          all.forEach(el => {
            const rect = el.getBoundingClientRect();
            if (rect.right > clientWidth + 2) {
              offendingElements.push({
                tag: el.tagName,
                id: el.id,
                className: el.className,
                right: rect.right
              });
            }
          });
        }

        return {
          scrollWidth,
          clientWidth,
          overflowPx,
          offendingCount: offendingElements.length,
          offendingSample: offendingElements.slice(0, 3)
        };
      });

      console.log(`     Metrics: ClientWidth=${overflowMetrics.clientWidth}px, ScrollWidth=${overflowMetrics.scrollWidth}px, Overflow=${overflowMetrics.overflowPx}px`);

      assert.strictEqual(
        overflowMetrics.overflowPx,
        0,
        `Horizontal overflow detected at viewport ${vp.width}px! Overflow=${overflowMetrics.overflowPx}px. Offending: ${JSON.stringify(overflowMetrics.offendingSample)}`
      );
      console.log(`  ✅ 0px Horizontal Overflow at ${vp.width}px!`);

      // Capture screenshot
      const screenshotFileName = `phase5_viewport_${vp.name}.png`;
      const screenshotPath = path.join(ARTIFACTS_DIR, screenshotFileName);
      await page.screenshot({ path: screenshotPath, fullPage: false });
      console.log(`  📸 Screenshot saved: ${screenshotFileName}`);
    }

    // 3. Tab navigation verification across tabs
    console.log('\n▶️ STEP 3: Verifying tab switching in Settings Center...');
    const testTabs = ['site', 'contact', 'pricing', 'policies', 'pc-settings'];
    for (const tabKey of testTabs) {
      await page.evaluate((k) => switchSettingsMasterTab(k), tabKey);
      await delay(400);
      const isTabActive = await page.evaluate((k) => {
        const btn = document.getElementById(`tab-btn-${k}`);
        const activeClass = btn && btn.classList.contains('active');
        const ariaSelected = btn && btn.getAttribute('aria-selected') === 'true';
        return activeClass && ariaSelected;
      }, tabKey);
      assert.ok(isTabActive, `Tab ${tabKey} failed to activate with ARIA selected`);
      console.log(`  ✅ Tab "${tabKey}" switched and ARIA selected successfully.`);
    }

    assert.strictEqual(pageErrors.length, 0, `Page errors detected during execution: ${pageErrors.join(', ')}`);
    console.log('\n🎉 ALL PHASE 5 MULTI-VIEWPORT & OVERFLOW AUDITS PASSED WITH ZERO FAULTS!\n');

  } finally {
    await browser.close();
  }
}

runPhase5Suite().catch(err => {
  console.error('\n❌ Phase 5 suite failed:', err);
  process.exit(1);
});
