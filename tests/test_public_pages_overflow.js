const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const SHOT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/public_pages';
if (!fs.existsSync(SHOT_DIR)) fs.mkdirSync(SHOT_DIR, { recursive: true });

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();

  const pages = [
    { name: 'index', url: 'http://127.0.0.1:3000/index.html' },
    { name: 'book', url: 'http://127.0.0.1:3000/book.html' },
    { name: 'pc_booking', url: 'http://127.0.0.1:3000/pc-booking.html' },
    { name: 'calendar', url: 'http://127.0.0.1:3000/calendar.html' },
    { name: 'bio', url: 'http://127.0.0.1:3000/bio.html' },
    { name: 'builder', url: 'http://127.0.0.1:3000/builder.html' }
  ];

  const viewports = [
    { w: 1280, h: 800, name: '1280px_compact' },
    { w: 375, h: 812, name: '375px_mobile' }
  ];

  const report = {};

  for (const vp of viewports) {
    report[vp.name] = {};
    await page.setViewport({ width: vp.w, height: vp.h });

    for (const p of pages) {
      try {
        await page.goto(p.url, { waitUntil: 'domcontentloaded' });
        await new Promise(r => setTimeout(r, 400));

        const data = await page.evaluate(() => {
          const docW = document.documentElement.scrollWidth;
          const winW = window.innerWidth;
          const bodyW = document.body.scrollWidth;
          return {
            docW,
            winW,
            bodyW,
            docOverflow: Math.max(0, docW - winW, bodyW - winW)
          };
        });

        report[vp.name][p.name] = data;

        // Screenshot for visual evidence on mobile
        if (vp.w === 375 && ['calendar', 'builder', 'book', 'pc_booking'].includes(p.name)) {
          await page.screenshot({ path: path.join(SHOT_DIR, `${p.name}_375px_mobile.png`), fullPage: false });
        }
      } catch (err) {
        report[vp.name][p.name] = { error: err.message };
      }
    }
  }

  await page.close();
  await browser.close();

  console.log(JSON.stringify(report, null, 2));
})();
