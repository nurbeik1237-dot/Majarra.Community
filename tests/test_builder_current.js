const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/builder_redesign');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

const delay = ms => new Promise(res => setTimeout(res, ms));

async function run() {
  console.log('🚀 Loading builder.html to verify redesign...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 950 });

    await page.goto('http://127.0.0.1:3000/builder.html', { waitUntil: 'domcontentloaded' });
    await delay(1200);

    // Capture top view
    const shotTop = path.join(SCREENSHOTS_DIR, '01_builder_redesign_top.png');
    await page.screenshot({ path: shotTop, fullPage: false });
    console.log('📸 Top view saved to:', shotTop);

    // Scroll down preview to see nationality and gender options
    await page.evaluate(() => {
      const prevBody = document.querySelector('.preview-body-content');
      if (prevBody) prevBody.scrollTop = 350;
      window.scrollBy(0, 300);
    });
    await delay(600);

    const shotScrolled = path.join(SCREENSHOTS_DIR, '02_builder_redesign_scrolled.png');
    await page.screenshot({ path: shotScrolled, fullPage: false });
    console.log('📸 Scrolled view saved to:', shotScrolled);

  } catch (err) {
    console.error('❌ Error during capture:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

run();
