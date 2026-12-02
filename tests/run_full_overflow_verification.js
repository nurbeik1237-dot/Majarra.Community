const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://127.0.0.1:3000';
const SHOT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/full_verification';
if (!fs.existsSync(SHOT_DIR)) fs.mkdirSync(SHOT_DIR, { recursive: true });

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const results = [];

  // Helper to inspect page overflow
  async function checkOverflow(page, label, vpName) {
    const data = await page.evaluate((lbl, vp) => {
      const docW = document.documentElement.scrollWidth;
      const winW = window.innerWidth;
      const bodyW = document.body.scrollWidth;
      const docOverflow = Math.max(0, docW - winW, bodyW - winW);

      // Check all elements in the view
      const visibleBlowouts = [];
      const all = document.querySelectorAll('*');
      for (const el of all) {
        if (el.offsetWidth <= 0 || el.offsetHeight <= 0) continue;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        if (['fixed', 'absolute'].includes(style.position)) continue;

        // Ignore mobile offscreen drawer
        if (el.closest('.admin-sidebar') && winW <= 992) continue;
        if (el.closest('.drawer') || el.closest('#sidebarBackdrop')) continue;

        const rect = el.getBoundingClientRect();
        if (rect.right > winW + 3 || rect.left < -3) {
          // Check if clipped by an ancestor
          let p = el.parentElement;
          let clipped = false;
          while (p && p !== document.body) {
            const ps = window.getComputedStyle(p);
            if (['hidden', 'clip'].includes(ps.overflowX) || ['hidden', 'clip'].includes(ps.overflow)) {
              clipped = true;
              break;
            }
            p = p.parentElement;
          }
          if (!clipped) {
            visibleBlowouts.push({
              tag: el.tagName,
              id: el.id,
              cls: (el.className || '').toString().slice(0, 40),
              rectLeft: Math.round(rect.left),
              rectRight: Math.round(rect.right),
              winW
            });
          }
        }
      }

      return {
        label: `${lbl} [${vp}]`,
        winW,
        docW,
        bodyW,
        docOverflow,
        blowouts: visibleBlowouts.slice(0, 5)
      };
    }, label, vpName);

    results.push(data);
    return data;
  }

  // 1. Authenticate Admin Page
  const adminPage = await browser.newPage();
  await adminPage.setViewport({ width: 1440, height: 900 });

  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
  });
  const loginData = await loginRes.json();

  await adminPage.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
  await adminPage.evaluate((tok, u) => {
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

  await adminPage.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1200));

  const adminViews = [
    'hub', 'requests', 'pc', 'calendar', 'dynamicEvents', 
    'monthlyActivities', 'archive', 'feedbacks', 'bio', 'settings'
  ];

  const viewports = [
    { w: 1440, h: 900, name: '1440px_desktop' },
    { w: 1366, h: 768, name: '1366px_laptop' },
    { w: 1280, h: 800, name: '1280px_compact_laptop' },
    { w: 375, h: 812, name: '375px_mobile' }
  ];

  console.log('🚀 TESTING ADMIN VIEWS ACROSS ALL VIEWPORTS...');
  for (const vp of viewports) {
    await adminPage.setViewport({ width: vp.w, height: vp.h });
    await new Promise(r => setTimeout(r, 300));

    for (const v of adminViews) {
      await adminPage.evaluate(viewKey => switchAdminSubTab(viewKey), v);
      await new Promise(r => setTimeout(r, 350));

      if (v === 'archive') {
        const subTabs = ['bookings', 'events', 'members', 'nonmembers'];
        for (const st of subTabs) {
          await adminPage.evaluate(stKey => switchArchiveSubTab(stKey), st);
          await new Promise(r => setTimeout(r, 300));
          const res = await checkOverflow(adminPage, `Admin > Archive > ${st}`, vp.name);
          if (res.docOverflow > 0 || res.blowouts.length > 0) {
            console.log(`❌ ${res.label}: docOverflow=${res.docOverflow}px, blowouts=${res.blowouts.length}`);
          }
        }
      } else {
        const res = await checkOverflow(adminPage, `Admin > ${v}`, vp.name);
        if (res.docOverflow > 0 || res.blowouts.length > 0) {
          console.log(`❌ ${res.label}: docOverflow=${res.docOverflow}px, blowouts=${res.blowouts.length}`);
        }
      }

      // Take screenshots on 1280px compact
      if (vp.w === 1280 && ['requests', 'pc', 'archive'].includes(v)) {
        await adminPage.screenshot({ path: path.join(SHOT_DIR, `admin_${v}_1280px.png`), fullPage: false });
      }
    }
  }

  await adminPage.close();

  // 2. Public Pages
  console.log('\n🚀 TESTING PUBLIC PAGES ACROSS VIEWPORTS...');
  const publicPages = [
    { url: `${BASE_URL}/index.html`, name: 'Index' },
    { url: `${BASE_URL}/book.html`, name: 'Book' },
    { url: `${BASE_URL}/pc-booking.html`, name: 'PC_Booking' },
    { url: `${BASE_URL}/calendar.html`, name: 'Calendar' },
    { url: `${BASE_URL}/bio.html`, name: 'Bio' },
    { url: `${BASE_URL}/builder.html`, name: 'Builder' }
  ];

  const pubPage = await browser.newPage();
  for (const vp of viewports) {
    await pubPage.setViewport({ width: vp.w, height: vp.h });

    for (const p of publicPages) {
      try {
        await pubPage.goto(p.url, { waitUntil: 'load', timeout: 15000 });
        await new Promise(r => setTimeout(r, 600));
        const res = await checkOverflow(pubPage, `Public > ${p.name}`, vp.name);
        if (res.docOverflow > 0 || res.blowouts.length > 0) {
          console.log(`❌ ${res.label}: docOverflow=${res.docOverflow}px, blowouts=${res.blowouts.length}`);
        } else {
          console.log(`✅ ${res.label}: PERFECT (0px overflow)`);
        }

        // Take screenshot of Calendar and Builder on mobile 375px
        if (vp.w === 375 && ['Calendar', 'Builder', 'Book'].includes(p.name)) {
          await pubPage.screenshot({ path: path.join(SHOT_DIR, `public_${p.name}_375px_mobile.png`), fullPage: false });
        }
      } catch (err) {
        console.error(`Warning auditing ${p.name} on ${vp.name}:`, err.message);
      }
    }
  }
  await pubPage.close();
  await browser.close();

  const failures = results.filter(r => r.docOverflow > 0 || r.blowouts.length > 0);
  console.log(`\n==============================================`);
  console.log(`📊 TOTAL AUDIT CHECKS: ${results.length}`);
  console.log(`🎯 TOTAL ISSUES DETECTED: ${failures.length}`);
  if (failures.length === 0) {
    console.log('✅ ALL VIEWS & PAGES PASS 100% WITH ZERO HORIZONTAL OVERFLOW!');
  } else {
    failures.forEach(f => {
      console.log(`- ${f.label}: docOverflow=${f.docOverflow}px, blowouts=${JSON.stringify(f.blowouts)}`);
    });
  }

  fs.writeFileSync(path.join(SHOT_DIR, 'summary.json'), JSON.stringify({ total: results.length, issues: failures.length, failures, all: results }, null, 2));
})();
