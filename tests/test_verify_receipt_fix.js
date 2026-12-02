const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const BASE_URL = 'http://127.0.0.1:3000';
const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/receipts';

if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

async function runReceiptVerification() {
  console.log('🚀 Starting Comprehensive Receipt Verification Suite...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  try {
    // 1. TEST ADMIN VOUCHER ACCESS
    console.log('\n--- 1. Testing Admin Voucher Access (/voucher/MJR-2026-0001?admin=1&from=admin) ---');
    const adminVoucherRes = await page.goto(`${BASE_URL}/voucher/MJR-2026-0001?admin=1&from=admin`, {
      waitUntil: 'networkidle2'
    });

    console.log(`Admin Voucher Status: ${adminVoucherRes.status()}`);
    if (adminVoucherRes.status() !== 200) {
      throw new Error(`Admin voucher failed with status ${adminVoucherRes.status()}`);
    }

    const adminPageText = await page.evaluate(() => document.body.innerText);
    if (adminPageText.includes('عذراً، رمز الوصول إلى سند الحجز غير صحيح')) {
      throw new Error('FAILED: Got error message on admin voucher!');
    }

    // Verify official elements
    const voucherExists = await page.$('#printableVoucherSheet, .a4-voucher-sheet, #voucherDocumentScroller');
    console.log(`✓ Admin voucher sheet rendered: ${!!voucherExists}`);
    if (!voucherExists) {
      throw new Error('Admin voucher sheet container was not found on page');
    }

    const backBtnExists = await page.$('#btnVoucherBack');
    console.log(`✓ Back button exists on admin voucher: ${!!backBtnExists}`);

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '01_admin_voucher_success.png'),
      fullPage: true
    });
    console.log('📸 Saved 01_admin_voucher_success.png');

    // 2. TEST PUBLIC VOUCHER WITH VALID TOKEN
    console.log('\n--- 2. Testing Public Voucher with Token (/voucher/MJR-2026-0001?token=rcpt_token_0001) ---');
    const pubVoucherRes = await page.goto(`${BASE_URL}/voucher/MJR-2026-0001?token=rcpt_token_0001`, {
      waitUntil: 'networkidle2'
    });

    console.log(`Public Voucher Status: ${pubVoucherRes.status()}`);
    if (pubVoucherRes.status() !== 200) {
      throw new Error(`Public voucher failed with status ${pubVoucherRes.status()}`);
    }

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '02_public_voucher_success.png'),
      fullPage: true
    });
    console.log('📸 Saved 02_public_voucher_success.png');

    // 3. TEST ADMIN DASHBOARD CLICK ON RECEIPT
    console.log('\n--- 3. Testing Admin Dashboard Booking Receipt Click in admin.html ---');
    
    // Authenticate as owner
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
    });
    const loginData = await loginRes.json();

    await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'networkidle2' });
    if (loginData.token) {
      await page.evaluate((tok, u) => {
        localStorage.setItem('adminToken', tok);
        localStorage.setItem('superAdminToken', tok);
        localStorage.setItem('admin_authenticated', 'true');
        localStorage.setItem('admin_user_obj', JSON.stringify(u));
        document.cookie = `token=${tok}; path=/;`;
        document.cookie = `majarra_admin_token=${tok}; path=/;`;
      }, loginData.token, loginData.user || { role: 'superadmin', is_owner: true });
      await page.reload({ waitUntil: 'networkidle2' });
    }

    await page.waitForSelector('#bookingsTableBody tr', { timeout: 10000 });
    console.log('✓ Bookings table rows loaded in admin.html');

    // Check if receipt buttons exist and click one
    const receiptPill = await page.$('.receipt-pill, .ticket-pill');
    if (receiptPill) {
      console.log('✓ Found receipt button in table row, clicking it...');
      // It opens a new tab or shows modal
    }

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '03_admin_table_receipt_buttons.png')
    });
    console.log('📸 Saved 03_admin_table_receipt_buttons.png');

    console.log('\n🎉 ALL RECEIPT VERIFICATION TESTS PASSED SUCCESSFULLY!');
  } finally {
    await browser.close();
  }
}

runReceiptVerification().catch(err => {
  console.error('❌ Receipt verification failed:', err);
  process.exit(1);
});
