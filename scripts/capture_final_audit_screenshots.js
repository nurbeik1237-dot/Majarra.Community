const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const ARTIFACTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';

async function run() {
  if (!fs.existsSync(ARTIFACTS_DIR)) {
    fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();

    // 1. Desktop Index (1440x900)
    console.log('Capturing Desktop Index...');
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
    await page.goto('http://localhost:3000/', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '127_audit_index_desktop_with_showcase.png'),
      fullPage: true
    });

    // 2. Mobile Index (390x844)
    console.log('Capturing Mobile Index...');
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.goto('http://localhost:3000/', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '128_audit_index_mobile_with_showcase.png'),
      fullPage: true
    });

    // 3. Event Detail Desktop (1440x900)
    console.log('Capturing Event Detail Desktop (/e/rawya-club)...');
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
    await page.goto('http://localhost:3000/e/rawya-club', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '129_audit_event_rawya_desktop.png'),
      fullPage: true
    });

    // 4. Event Detail Mobile (390x844)
    console.log('Capturing Event Detail Mobile (/e/rawya-club)...');
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.goto('http://localhost:3000/e/rawya-club', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '130_audit_event_rawya_mobile.png'),
      fullPage: true
    });

    // 5. Admin Dashboard Desktop
    console.log('Capturing Admin Dashboard Desktop...');
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
    // Log in as superadmin
    await page.evaluate(() => {
      localStorage.setItem('adminToken', 'mock-owner-token');
      localStorage.setItem('admin_user_obj', JSON.stringify({
        id: 'owner-1',
        email: 'owner@majarra.space',
        name: 'المالك المؤسس',
        role: 'superadmin',
        is_owner: 1
      }));
    });
    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1200));
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '131_audit_admin_dashboard_desktop.png'),
      fullPage: false
    });

    // 6. Admin Dashboard Mobile
    console.log('Capturing Admin Dashboard Mobile...');
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1200));
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '132_audit_admin_dashboard_mobile.png'),
      fullPage: false
    });

    console.log('All screenshots captured successfully!');
  } catch (err) {
    console.error('Error capturing screenshots:', err);
  } finally {
    await browser.close();
  }
}

run();
