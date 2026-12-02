const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/booking_modal_redesign');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

const delay = ms => new Promise(res => setTimeout(res, ms));

async function run() {
  console.log('🚀 Verifying booking details modal redesign...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 950 });

    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'domcontentloaded' });
    await delay(1000);

    // Login as Owner
    await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
    await page.type('#admin-password-input', 'Admin@2026');
    await page.click('#adminLoginForm button[type="submit"]');

    await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
    console.log('✅ Logged in successfully');

    // Go to requests / bookings tab
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') {
        switchAdminSubTab('requests');
      }
    });
    await delay(1200);

    // Trigger showBookingDetailsModal for the first booking or a test booking
    const bookingOpened = await page.evaluate(() => {
      if (window.bookings && window.bookings.length > 0) {
        // Find one with entityType or first booking
        const target = window.bookings.find(b => b.entityType) || window.bookings[0];
        showBookingDetailsModal(target.id);
        return target.id;
      }
      return null;
    });

    console.log('Opened booking modal for ID:', bookingOpened);
    await delay(800);

    // Verify modal is visible
    const modalVisible = await page.evaluate(() => {
      const modal = document.getElementById('booking-details-modal');
      return modal && modal.style.display !== 'none';
    });
    console.log('Modal visible:', modalVisible);

    const shotPath = path.join(SCREENSHOTS_DIR, '01_clean_booking_modal.png');
    await page.screenshot({ path: shotPath, fullPage: false });
    console.log('📸 Screenshot saved to:', shotPath);

  } catch (err) {
    console.error('❌ Error during verification:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

run();
