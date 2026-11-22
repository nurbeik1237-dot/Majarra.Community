const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

function takeScreenshot(page, filename) {
  return page.screenshot({
    path: path.join(SCREENSHOTS_DIR, filename),
    fullPage: false
  });
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

const VIEWPORTS = [
  { name: 'small_mobile', width: 375, height: 667 },
  { name: 'medium_mobile', width: 414, height: 896 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 }
];

const PAGES = [
  { name: 'home', url: 'http://localhost:3000/index.html' },
  { name: 'book', url: 'http://localhost:3000/book.html' },
  { name: 'calendar', url: 'http://localhost:3000/calendar.html' },
  { name: 'bio', url: 'http://localhost:3000/bio.html' },
  { name: 'admin_login', url: 'http://localhost:3000/admin.html' }
];

async function runResponsiveTests() {
  console.log('🚀 Starting Journey 7: Responsive Multi-Device Testing (375px, 414px, 768px, 1440px)');
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  const results = [];

  try {
    for (const vp of VIEWPORTS) {
      console.log(`\n📱 Testing Viewport: ${vp.name} (${vp.width}x${vp.height})...`);
      await page.setViewport({ width: vp.width, height: vp.height });

      for (const p of PAGES) {
        await page.goto(p.url, { waitUntil: 'networkidle2' });
        await delay(500);

        // Check horizontal overflow: scrollWidth > innerWidth
        const overflow = await page.evaluate(() => {
          const scrollW = document.documentElement.scrollWidth;
          const innerW = window.innerWidth;
          const bodyW = document.body.scrollWidth;
          return {
            hasOverflow: scrollW > innerW || bodyW > innerW,
            scrollW,
            innerW,
            bodyW
          };
        });

        const screenshotName = `07_resp_${vp.name}_${p.name}.png`;
        await takeScreenshot(page, screenshotName);

        const status = overflow.hasOverflow ? '❌ OVERFLOW' : '✅ CLEAN';
        console.log(`   - ${p.name.padEnd(12)}: ${status} (scrollWidth: ${overflow.scrollW}px, innerWidth: ${overflow.innerW}px)`);
        results.push({
          viewport: vp.name,
          dimensions: `${vp.width}x${vp.height}`,
          page: p.name,
          hasOverflow: overflow.hasOverflow,
          scrollW: overflow.scrollW,
          innerW: overflow.innerW
        });
      }
    }

    // Now test Admin Authenticated Mobile Viewport (375x667)
    console.log('\n🔒 Testing Authenticated Admin Responsive View (375x667)...');
    await page.setViewport({ width: 375, height: 667 });
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    // Login as Owner
    await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
    await page.type('#admin-password-input', 'Admin@2026');
    await page.click('#adminLoginForm button[type="submit"]');
    await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
    await delay(1200);

    const adminMobileOverflow = await page.evaluate(() => {
      const scrollW = document.documentElement.scrollWidth;
      const innerW = window.innerWidth;
      return {
        hasOverflow: scrollW > innerW,
        scrollW,
        innerW
      };
    });
    console.log(`   Admin Mobile Authenticated: ${adminMobileOverflow.hasOverflow ? '❌ OVERFLOW' : '✅ CLEAN'} (scrollW: ${adminMobileOverflow.scrollW}px, innerW: ${adminMobileOverflow.innerW}px)`);
    await takeScreenshot(page, '07_resp_admin_auth_mobile_375.png');

    // Test Mobile Hamburger Sidebar Toggle
    console.log('   Testing Mobile Hamburger Drawer Open...');
    await page.click('.mobile-hamburger-btn');
    await delay(600);
    const sidebarOpen = await page.evaluate(() => {
      const sidebar = document.getElementById('adminSidebar');
      return sidebar && sidebar.classList.contains('mobile-open');
    });
    console.log(`   Mobile sidebar drawer opened: ${sidebarOpen ? '✅ YES' : '❌ NO'}`);
    await takeScreenshot(page, '07_resp_admin_mobile_sidebar_open.png');

    // Close Mobile Drawer
    await page.click('#adminSidebarBackdrop');
    await delay(500);

    const totalFailed = results.filter(r => r.hasOverflow).length + (adminMobileOverflow.hasOverflow ? 1 : 0);
    console.log(`\n🎉 Responsive Testing Finished! Total overflows detected: ${totalFailed} across 21 test scenarios.`);
  } catch (error) {
    console.error('❌ Responsive Testing Error:', error);
    await takeScreenshot(page, '07_resp_error.png');
    throw error;
  } finally {
    await browser.close();
  }
}

runResponsiveTests();
