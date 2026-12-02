const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  
  page.on('console', msg => {
    console.log(`[BROWSER ${msg.type()}]:`, msg.text());
  });

  page.on('pageerror', err => {
    console.error(`[PAGE ERROR]:`, err.message);
  });

  page.on('response', res => {
    if (res.status() >= 400) {
      console.log(`[HTTP ${res.status()}] ${res.url()}`);
    }
  });

  console.log('\n--- 1. Testing /book.html?hall=ofoq ---');
  await page.goto('http://127.0.0.1:3000/book.html?hall=ofoq', { waitUntil: 'networkidle2' });
  const bookTitle = await page.title();
  console.log('Page Title:', bookTitle);

  // Check if wizard is visible or if a loading screen is stuck
  const wizardVisible = await page.evaluate(() => {
    const w = document.querySelector('.booking-standalone-container, #wizardStep1');
    const spinner = document.querySelector('.fa-spinner, .spinner, .loading');
    return {
      wizardExists: !!w,
      spinnerExists: !!spinner,
      bodyText: document.body.innerText.substring(0, 150)
    };
  });
  console.log('Book.html state:', wizardVisible);

  console.log('\n--- 2. Testing /pc-booking.html ---');
  await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });
  const pcTitle = await page.title();
  console.log('PC Page Title:', pcTitle);

  const pcState = await page.evaluate(() => {
    const w = document.querySelector('.pc-card, .station-card, form');
    const spinner = document.querySelector('.fa-spinner, .spinner, .loading');
    return {
      contentExists: !!w,
      spinnerExists: !!spinner,
      bodyText: document.body.innerText.substring(0, 150)
    };
  });
  console.log('pc-booking.html state:', pcState);

  await browser.close();
})();
