const puppeteer = require('puppeteer');
const path = require('path');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';

async function runE2ETest() {
  console.log('🚀 Launching Puppeteer E2E Polish Test...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  try {
    // 1. Visit /admin.html and perform Superadmin Login
    console.log('Step 1: Navigating to /admin.html...');
    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle2' });
    await page.evaluate(() => {
      // Clear any prior session
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.reload({ waitUntil: 'networkidle2' });

    console.log('Step 2: Performing Login...');
    // In admin.html, check if auth modal or email/password form is visible
    await page.evaluate(async () => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
      });
      const data = await res.json();
      if (data.token) {
        localStorage.setItem('adminToken', data.token);
        localStorage.setItem('superAdminToken', data.token);
        sessionStorage.setItem('majarra_admin_auth', 'authenticated');
        sessionStorage.setItem('majarra_super_admin_auth', 'authenticated');
      }
    });

    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1500));

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '45_admin_login_success.png'), fullPage: false });
    console.log('📸 Saved 45_admin_login_success.png');

    // 2. Switch to Bookings Tab (Requests)
    console.log('Step 3: Checking Bookings tab...');
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('requests');
    });
    await new Promise(r => setTimeout(r, 1200));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '46_admin_halls_bookings_view.png'), fullPage: false });
    console.log('📸 Saved 46_admin_halls_bookings_view.png');

    // 3. Switch to PC Bookings Tab
    console.log('Step 4: Checking PC Bookings tab...');
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('pc');
    });
    await new Promise(r => setTimeout(r, 1200));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '47_admin_pc_bookings_view.png'), fullPage: false });
    console.log('📸 Saved 47_admin_pc_bookings_view.png');

    // 4. Open Member Dossier (MEM-0032)
    console.log('Step 5: Opening Member Profile (MEM-0032)...');
    await page.evaluate(async () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('archive');
      if (typeof openMemberProfilePage === 'function') {
        await openMemberProfilePage('MEM-0032');
      }
    });
    await new Promise(r => setTimeout(r, 1500));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '48_admin_member_dossier_modal.png'), fullPage: false });
    console.log('📸 Saved 48_admin_member_dossier_modal.png');

    // 5. Test Triggering Custom Confirmation Modal (#majarra-confirm-modal)
    console.log('Step 6: Triggering Majarra Confirmation Modal...');
    await page.evaluate(async () => {
      // Trigger showMajarraConfirm without resolving immediately
      window.showMajarraConfirm({
        title: 'تأكيد إلغاء وحذف الحجز',
        message: 'هل أنت متأكد من رغبتك في إلغاء وحذف حجز محطة العمل (PC-04) نهائياً من سجل هذا العضو؟',
        confirmText: 'نعم، حذف السجل 🗑️',
        cancelText: 'إلغاء الأمر',
        isDanger: true,
        icon: 'fa-trash-can'
      });
    });
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '49_majarra_custom_confirm_modal.png'), fullPage: false });
    console.log('📸 Saved 49_majarra_custom_confirm_modal.png');

    // Close the confirm modal by clicking cancel
    await page.evaluate(() => {
      const cancelBtn = document.getElementById('majarra-confirm-cancel-btn');
      if (cancelBtn) cancelBtn.click();
    });
    await new Promise(r => setTimeout(r, 500));

    // 6. Test Archive Search
    console.log('Step 7: Testing Archive Search...');
    await page.evaluate(async () => {
      if (typeof closeMemberProfilePage === 'function') closeMemberProfilePage();
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('archive');
      if (typeof switchArchiveSubTab === 'function') switchArchiveSubTab('members');
      if (typeof loadArchiveCommunityMembers === 'function') await loadArchiveCommunityMembers();
      const searchInput = document.getElementById('archive-master-search');
      if (searchInput) {
        searchInput.value = 'غشيم';
        if (typeof handleArchiveMasterSearch === 'function') handleArchiveMasterSearch('غشيم');
      }
    });
    await new Promise(r => setTimeout(r, 1200));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '50_admin_omnisearch_results.png'), fullPage: false });
    console.log('📸 Saved 50_admin_omnisearch_results.png');

    console.log('🎉 All E2E polish visual tests completed successfully!');
  } catch (err) {
    console.error('❌ E2E Test Error:', err);
  } finally {
    await browser.close();
  }
}

runE2ETest();
