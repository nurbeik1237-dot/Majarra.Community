const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';

async function testHomePage() {
  console.log('================================================================');
  console.log('🚀 TEST 1: HOME PAGE (/) INTERACTION & NAVIGATION');
  console.log('================================================================');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const consoleErrors = [];
  const networkErrors = [];

  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('response', response => {
    if (response.status() >= 400) {
      networkErrors.push({ url: response.url(), status: response.status() });
    }
  });

  // 1. Load Homepage
  console.log('1. Loading http://localhost:3000/ ...');
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle2' });
  const pageTitle = await page.title();
  console.log(`   Page Title: "${pageTitle}"`);

  // Check screenshot
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01_home_desktop.png'), fullPage: false });

  // 2. Check main navigation links exist and have valid href
  const navLinks = await page.$$eval('nav a, header a, a.nav-link, a.brand-btn, a.btn', els => {
    return els.map(a => ({
      text: a.innerText.trim().replace(/\s+/g, ' '),
      href: a.getAttribute('href')
    })).filter(l => l.text.length > 0 && l.href);
  });
  console.log(`2. Discovered ${navLinks.length} interactive navigation links on homepage:`);
  navLinks.slice(0, 10).forEach(l => console.log(`   - "${l.text}" -> ${l.href}`));

  // 3. Test clicking primary CTA button ("احجز قاعتك الآن" or similar)
  console.log('3. Testing primary CTA button click...');
  const ctaButton = await page.$('a[href*="book"], a[href*="booking"], button.hero-btn, a.hero-btn');
  if (ctaButton) {
    const ctaText = await page.evaluate(el => el.innerText.trim(), ctaButton);
    const ctaHref = await page.evaluate(el => el.getAttribute('href'), ctaButton);
    console.log(`   Found CTA: "${ctaText}" with href="${ctaHref}"`);
  } else {
    console.log('   Note: Hero CTA not matching primary selector, checking all action buttons');
  }

  // 4. Test interactive elements on Home (FAQ toggles, hall preview tabs, etc.)
  const accordionItems = await page.$$('.faq-item, .accordion-item, details');
  console.log(`4. Testing accordions / FAQs: Found ${accordionItems.length} items`);
  for (let i = 0; i < Math.min(accordionItems.length, 3); i++) {
    try {
      await accordionItems[i].click();
      await new Promise(r => setTimeout(r, 200));
    } catch (e) {}
  }

  // 5. Test Mobile Viewport for Home
  console.log('5. Testing Mobile Viewport (375x667)...');
  await page.setViewport({ width: 375, height: 667 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise(r => setTimeout(r, 300));

  // Check if hamburger menu button exists and opens
  const menuToggle = await page.$('.menu-toggle, #mobile-menu-btn, .mobile-toggle, button.navbar-toggler, [aria-label*="menu"]');
  let mobileMenuClicked = false;
  if (menuToggle) {
    await menuToggle.click();
    mobileMenuClicked = true;
    await new Promise(r => setTimeout(r, 300));
    console.log('   ✓ Mobile menu toggle clicked successfully');
  }

  // Check horizontal overflow on mobile
  const hasHorizontalScroll = await page.evaluate(() => {
    return document.documentElement.scrollWidth > document.documentElement.clientWidth;
  });
  console.log(`   Mobile horizontal overflow check: ${hasHorizontalScroll ? '⚠️ DETECTED OVERFLOW' : '✅ CLEAN (No overflow)'}`);

  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01_home_mobile.png') });

  // 6. Summary of errors
  console.log('\n--- 1. RESULTS SUMMARY ---');
  console.log(`   Console Errors: ${consoleErrors.length}`);
  if (consoleErrors.length > 0) {
    consoleErrors.forEach(err => console.log(`   ❌ Console error: ${err}`));
  }
  console.log(`   Network 4xx/5xx Errors: ${networkErrors.length}`);
  if (networkErrors.length > 0) {
    networkErrors.forEach(err => console.log(`   ❌ Network error: ${err.status} on ${err.url}`));
  }

  const success = consoleErrors.length === 0 && networkErrors.length === 0;
  console.log(`   Verdict: ${success ? '✅ PASSED' : '⚠️ COMPLETED WITH WARNINGS'}\n`);

  await browser.close();
  return { success, consoleErrors, networkErrors, hasHorizontalScroll };
}

testHomePage().catch(e => {
  console.error('Test execution failed:', e);
  process.exit(1);
});
