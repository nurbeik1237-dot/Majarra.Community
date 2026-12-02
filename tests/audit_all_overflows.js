const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://127.0.0.1:3000';
const SCREENSHOT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/overflow_audit';
if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const VIEWPORTS = [
  { width: 1440, height: 900, name: '1440px_desktop' },
  { width: 1366, height: 768, name: '1366px_laptop' },
  { width: 1280, height: 800, name: '1280px_compact' },
  { width: 375, height: 812, name: '375px_mobile' }
];

async function authenticate(page) {
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
  });
  const loginData = await loginRes.json();

  await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((tok, u) => {
    localStorage.setItem('adminToken', tok);
    localStorage.setItem('superAdminToken', tok);
    localStorage.setItem('admin_authenticated', 'true');
    localStorage.setItem('admin_user_obj', JSON.stringify(u));
    localStorage.setItem('adminEmail', u.email);
    localStorage.setItem('admin_username', u.email);
    localStorage.setItem('adminIsOwner', 'true');
    localStorage.setItem('adminRole', 'superadmin');
    document.cookie = 'token=' + tok + '; path=/;';
    document.cookie = 'majarra_admin_token=' + tok + '; path=/;';
  }, loginData.token, loginData.user);

  await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1500));
}

async function inspectPageOverflow(page, label) {
  return await page.evaluate((lbl) => {
    const docWidth = document.documentElement.scrollWidth;
    const winWidth = window.innerWidth;
    const bodyWidth = document.body.scrollWidth;
    const docOverflow = Math.max(0, docWidth - winWidth, bodyWidth - winWidth);

    const overflowingElements = [];
    const all = document.querySelectorAll('*');
    for (const el of all) {
      if (el.offsetWidth <= 0 || el.offsetHeight <= 0) continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;

      // Ignore off-canvas mobile drawer or elements intentionally hidden
      if (el.closest('.admin-sidebar') && winWidth <= 992) continue;
      if (el.closest('.drawer') || el.closest('.offscreen') || el.closest('#sidebarBackdrop')) continue;

      // Check if element has horizontal scroll that overflows its container
      if (el.scrollWidth > el.clientWidth + 2 && !['auto', 'scroll'].includes(style.overflowX)) {
        // If an ancestor clips it, it's not a visual bug
        let parent = el.parentElement;
        let isClipped = false;
        while (parent && parent !== document.body) {
          const pStyle = window.getComputedStyle(parent);
          if (['hidden', 'clip'].includes(pStyle.overflowX) || ['hidden', 'clip'].includes(pStyle.overflow)) {
            isClipped = true;
            break;
          }
          parent = parent.parentElement;
        }
        if (!isClipped) {
          overflowingElements.push({
            tag: el.tagName,
            id: el.id,
            className: (el.className || '').toString().slice(0, 50),
            clientWidth: el.clientWidth,
            scrollWidth: el.scrollWidth,
            overflow: el.scrollWidth - el.clientWidth,
            reason: 'unhandled_scrollWidth'
          });
        }
      }

      // Check if table-responsive has significant table overflow
      if (el.classList && el.classList.contains('table-responsive')) {
        const table = el.querySelector('table');
        if (table && table.offsetWidth > el.clientWidth) {
          overflowingElements.push({
            tag: 'TABLE_RESPONSIVE',
            id: el.id || (table ? table.id : ''),
            className: (el.className || '').toString().slice(0, 50),
            clientWidth: el.clientWidth,
            scrollWidth: table.offsetWidth,
            overflow: table.offsetWidth - el.clientWidth,
            reason: 'table_exceeds_container'
          });
        }
      }

      // Check bounding rect going outside window horizontally
      const rect = el.getBoundingClientRect();
      if (rect.right > winWidth + 5 || rect.left < -5) {
        if (!['fixed', 'absolute'].includes(style.position)) {
          let parent = el.parentElement;
          let isClipped = false;
          while (parent && parent !== document.body) {
            const pStyle = window.getComputedStyle(parent);
            if (['hidden', 'clip'].includes(pStyle.overflowX) || ['hidden', 'clip'].includes(pStyle.overflow)) {
              isClipped = true;
              break;
            }
            parent = parent.parentElement;
          }
          if (!isClipped) {
            overflowingElements.push({
              tag: el.tagName,
              id: el.id,
              className: (el.className || '').toString().slice(0, 50),
              rectLeft: Math.round(rect.left),
              rectRight: Math.round(rect.right),
              winWidth,
              reason: 'outside_screen_rect'
            });
          }
        }
      }
    }

    return {
      label: lbl,
      winWidth,
      docWidth,
      bodyWidth,
      docOverflow,
      overflowingElements: overflowingElements.slice(0, 15)
    };
  }, label);
}

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const allFindings = [];

  const adminTabs = [
    { id: 'subTabHub', tabKey: 'hub', name: 'الرئيسية (Hub)' },
    { id: 'subTabRequests', tabKey: 'requests', name: 'الحجوزات (Requests)' },
    { id: 'subTabPc', tabKey: 'pc', name: 'محطات الـ PC (PC Bookings)' },
    { id: 'subTabCalendar', tabKey: 'calendar', name: 'التقويم (Calendar)' },
    { id: 'subTabDynamicEvents', tabKey: 'dynamicEvents', name: 'الفعاليات (Events)' },
    { id: 'subTabMonthlyActivities', tabKey: 'monthlyActivities', name: 'الأنشطة الشهرية (Monthly Activities)' },
    { id: 'subTabArchive', tabKey: 'archive', name: 'الأرشيف (Archive)' },
    { id: 'subTabFeedbacks', tabKey: 'feedbacks', name: 'التقييمات (Feedbacks)' },
    { id: 'subTabBio', tabKey: 'bio', name: 'الروابط (Bio)' },
    { id: 'subTabSettings', tabKey: 'settings', name: 'الإعدادات (Settings)' }
  ];

  console.log('🔍 STARTING COMPREHENSIVE OVERFLOW AUDIT ACROSS ALL INTERFACES...');

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await authenticate(page);

  for (const vp of VIEWPORTS) {
    console.log(`\n📐 Testing Viewport: ${vp.name} (${vp.width}x${vp.height})...`);
    await page.setViewport({ width: vp.width, height: vp.height });
    await new Promise(r => setTimeout(r, 400));

    for (const tab of adminTabs) {
      try {
        await page.evaluate((tKey) => {
          if (typeof switchAdminSubTab === 'function') switchAdminSubTab(tKey);
        }, tab.tabKey);
        await new Promise(r => setTimeout(r, 350));

        if (tab.tabKey === 'archive') {
          const archiveInnerTabs = ['bookings', 'members', 'nonmembers', 'dashboard'];
          for (const aTab of archiveInnerTabs) {
            await page.evaluate((aT) => {
              if (typeof switchArchivePanel === 'function') switchArchivePanel(aT);
            }, aTab);
            await new Promise(r => setTimeout(r, 300));
            const res = await inspectPageOverflow(page, `Admin > ${tab.name} > ${aTab} [${vp.name}]`);
            if (res.docOverflow > 0 || res.overflowingElements.length > 0) {
              allFindings.push(res);
            }
          }
        } else {
          const res = await inspectPageOverflow(page, `Admin > ${tab.name} [${vp.name}]`);
          if (res.docOverflow > 0 || res.overflowingElements.length > 0) {
            allFindings.push(res);
          }
        }

        // Take verification screenshot at 1280px compact laptop
        if (vp.width === 1280 && ['requests', 'pc', 'archive'].includes(tab.tabKey)) {
          await page.screenshot({ path: path.join(SCREENSHOT_DIR, `admin_${tab.tabKey}_1280px.png`), fullPage: false });
        }
      } catch (err) {
        console.error(`Error inspecting tab ${tab.tabKey}:`, err.message);
      }
    }
  }

  await page.close();

  // 2. Audit Public Pages
  const publicPages = [
    { url: `${BASE_URL}/index.html`, name: 'Index (الرئيسية)' },
    { url: `${BASE_URL}/book.html`, name: 'Book (حجز قاعة)' },
    { url: `${BASE_URL}/pc-booking.html`, name: 'PC Booking (حجز جهاز)' },
    { url: `${BASE_URL}/calendar.html`, name: 'Calendar (التقويم)' },
    { url: `${BASE_URL}/bio.html`, name: 'Bio (الروابط)' },
    { url: `${BASE_URL}/builder.html`, name: 'Builder (بناء الاستمارات)' }
  ];

  const pubPage = await browser.newPage();
  for (const vp of [VIEWPORTS[1], VIEWPORTS[2], VIEWPORTS[3]]) { // 1366, 1280, 375
    await pubPage.setViewport({ width: vp.width, height: vp.height });

    for (const p of publicPages) {
      try {
        await pubPage.goto(p.url, { waitUntil: 'domcontentloaded' });
        await new Promise(r => setTimeout(r, 500));
        const res = await inspectPageOverflow(pubPage, `Public > ${p.name} [${vp.name}]`);
        if (res.docOverflow > 0 || res.overflowingElements.length > 0) {
          allFindings.push(res);
        }

        // Take screenshot of calendar and builder on mobile to prove clean layout
        if (vp.width === 375 && (p.name.includes('Calendar') || p.name.includes('Builder'))) {
          const fname = p.name.includes('Calendar') ? 'calendar_mobile_375px.png' : 'builder_mobile_375px.png';
          await pubPage.screenshot({ path: path.join(SCREENSHOT_DIR, fname), fullPage: false });
        }
      } catch (e) {
        console.error(`Error auditing ${p.name}:`, e.message);
      }
    }
  }
  await pubPage.close();

  console.log(`\n========================================`);
  console.log(`📊 AUDIT COMPLETE! Total issues found: ${allFindings.length}`);
  fs.writeFileSync(path.join(SCREENSHOT_DIR, 'overflow_audit_results.json'), JSON.stringify(allFindings, null, 2));

  if (allFindings.length === 0) {
    console.log('🎉 PERFECT! ZERO OVERFLOWS ACROSS ALL INTERFACES & VIEWPORTS!');
  } else {
    allFindings.forEach(f => {
      console.log(`\n❌ [${f.label}]`);
      console.log(`   Page/Doc Overflow: ${f.docOverflow}px (Window: ${f.winWidth}px, Doc: ${f.docWidth}px)`);
      f.overflowingElements.forEach(el => {
        console.log(`   -> ${el.tag}#${el.id}.${el.className}: ${el.reason} (client: ${el.clientWidth}, scroll: ${el.scrollWidth}, overflow: ${el.overflow || (el.rectRight - el.winWidth)})`);
      });
    });
  }

  await browser.close();
})();
