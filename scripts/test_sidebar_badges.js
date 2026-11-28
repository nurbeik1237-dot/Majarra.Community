const puppeteer = require('puppeteer');
const path = require('path');

const ARTIFACTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
const delay = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

  console.log('Navigating to http://localhost:3000/admin.html ...');
  await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

  // Type login credentials
  console.log('Logging in as Owner (nur.beik1237@gmail.com)...');
  await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
  await page.type('#admin-password-input', 'Admin@2026');
  await page.click('#adminLoginForm button[type="submit"]');

  await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
  console.log('✅ Logged in successfully!');

  // Wait for requests and PC stats to load
  await delay(2500);

  // Move mouse away to top-left (100, 100) so sidebar is not hovered
  await page.mouse.move(100, 100);
  await delay(600);

  // 1. Collapsed state check
  const collapsedInfo = await page.evaluate(() => {
    const pcBadge = document.getElementById('pc-sidebar-badge');
    const reqBadge = document.getElementById('pending-badge-count');
    const sidebar = document.querySelector('.admin-sidebar');
    const pcStyle = pcBadge ? window.getComputedStyle(pcBadge) : null;
    const reqStyle = reqBadge ? window.getComputedStyle(reqBadge) : null;
    const sidebarStyle = sidebar ? window.getComputedStyle(sidebar) : null;
    return {
      sidebarWidth: sidebarStyle ? sidebarStyle.width : null,
      pcBadge: {
        text: pcBadge ? pcBadge.innerText : null,
        dataEmpty: pcBadge ? pcBadge.dataset.empty : null,
        display: pcStyle ? pcStyle.display : null,
        opacity: pcStyle ? pcStyle.opacity : null,
        visibility: pcStyle ? pcStyle.visibility : null
      },
      reqBadge: {
        text: reqBadge ? reqBadge.innerText : null,
        dataEmpty: reqBadge ? reqBadge.dataset.empty : null,
        display: reqStyle ? reqStyle.display : null,
        opacity: reqStyle ? reqStyle.opacity : null,
        visibility: reqStyle ? reqStyle.visibility : null
      }
    };
  });
  console.log('1. Collapsed state check:', JSON.stringify(collapsedInfo, null, 2));

  // Capture screenshot of collapsed sidebar rail (RTL sidebar is on the right)
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_41_sidebar_collapsed_no_badges.png'),
    clip: { x: 1440 - 100, y: 0, width: 100, height: 750 }
  });
  console.log('Saved audit_41_sidebar_collapsed_no_badges.png');

  // 2. Hover over sidebar to expand it
  console.log('Hovering over sidebar to expand...');
  await page.mouse.move(1400, 200);
  await delay(800);

  const hoveredInfo = await page.evaluate(() => {
    const pcBadge = document.getElementById('pc-sidebar-badge');
    const reqBadge = document.getElementById('pending-badge-count');
    const sidebar = document.querySelector('.admin-sidebar');
    const pcStyle = pcBadge ? window.getComputedStyle(pcBadge) : null;
    const reqStyle = reqBadge ? window.getComputedStyle(reqBadge) : null;
    const sidebarStyle = sidebar ? window.getComputedStyle(sidebar) : null;
    return {
      sidebarWidth: sidebarStyle ? sidebarStyle.width : null,
      pcBadge: {
        text: pcBadge ? pcBadge.innerText : null,
        dataEmpty: pcBadge ? pcBadge.dataset.empty : null,
        display: pcStyle ? pcStyle.display : null,
        opacity: pcStyle ? pcStyle.opacity : null,
        visibility: pcStyle ? pcStyle.visibility : null
      },
      reqBadge: {
        text: reqBadge ? reqBadge.innerText : null,
        dataEmpty: reqBadge ? reqBadge.dataset.empty : null,
        display: reqStyle ? reqStyle.display : null,
        opacity: reqStyle ? reqStyle.opacity : null,
        visibility: reqStyle ? reqStyle.visibility : null
      }
    };
  });
  console.log('2. Hovered state check:', JSON.stringify(hoveredInfo, null, 2));

  // Capture screenshot of expanded sidebar
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_42_sidebar_hovered_with_badges.png'),
    clip: { x: 1440 - 280, y: 0, width: 280, height: 750 }
  });
  console.log('Saved audit_42_sidebar_hovered_with_badges.png');

  // 3. Move mouse away to re-collapse
  await page.mouse.move(100, 100);
  await delay(800);

  // Full page screenshot collapsed
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, 'audit_43_full_page_collapsed.png')
  });
  console.log('Saved audit_43_full_page_collapsed.png');

  await browser.close();
  console.log('Verification completed successfully!');
})();
