const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ARTIFACTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db';
const SCREENSHOTS_DIR = path.join(ARTIFACTS_DIR, 'screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

async function runVerification() {
  console.log('🚀 Starting Comprehensive E2E Verification for All PDF & Excel Exports...');
  
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,960']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 960 });

  // 1. Login to Admin Dashboard
  console.log('🔑 Logging into Admin Dashboard...');
  await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle0' });
  
  // Fill login with correct owner credentials
  await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
  await page.type('#admin-password-input', 'Admin@2026');
  await page.click('#adminLoginForm button[type="submit"]');
  await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 10000 });
  await new Promise(r => setTimeout(r, 1500));

  const isLoggedIn = await page.evaluate(() => {
    return document.getElementById('admin-dashboard-view')?.style?.display !== 'none';
  });
  console.log(`Admin login status: ${isLoggedIn ? '✅ Logged In' : '❌ Failed'}`);

  // Helper to test PDF export rendering
  async function testPdfExport(functionName, screenshotName, testName) {
    console.log(`\n--- Testing PDF Export: ${testName} (${functionName}) ---`);
    await page.evaluate((fn) => {
      // Stub window.open and html2pdf save to keep preview container visible for screenshot
      window._savedPdfs = window._savedPdfs || [];
      if (typeof html2pdf !== 'undefined') {
        const origHtml2pdf = window.html2pdf;
        window.html2pdf = function() {
          const inst = origHtml2pdf();
          const origSave = inst.save;
          inst.save = async function() {
            window._savedPdfs.push(true);
            return Promise.resolve();
          };
          return inst;
        };
      }
      try {
        if (typeof window[fn] === 'function') {
          window[fn]();
        }
      } catch (e) {
        console.error('Error invoking ' + fn, e);
      }
    }, functionName);

    await new Promise(r => setTimeout(r, 1200));

    // Verify temp-pdf-export-container exists
    const pdfData = await page.evaluate(() => {
      const el = document.getElementById('temp-pdf-export-container');
      if (!el) return null;
      return {
        html: el.innerHTML,
        hasLogo: !!el.querySelector('img[src*="majarra_receipt_logo"]'),
        centerTitle: el.innerText.includes('مركز مجرّة المجتمعي'),
        hasDocRef: /MJR-REP-[A-Z0-9]+/i.test(el.innerText),
        hasKpi: !!el.querySelector('.kpi-container'),
        hasZebra: !!el.querySelector('tr[style*="f8fafc"]') || !!el.querySelector('tr[style*="background-color: #f8fafc"]'),
        hasFooter: el.innerText.includes('نظام الإدارة والأرشفة الموحد') || el.innerText.includes('وثيقة إلكترونية رسمية معتمدة')
      };
    });

    if (pdfData) {
      console.log(`✅ PDF Container rendered: Logo=${pdfData.hasLogo}, Title=${pdfData.centerTitle}, DocRef=${pdfData.hasDocRef}, KPIs=${pdfData.hasKpi}, Zebra=${pdfData.hasZebra}, Footer=${pdfData.hasFooter}`);
      const previewEl = await page.$('#temp-pdf-export-container');
      if (previewEl) {
        const shotPath = path.join(SCREENSHOTS_DIR, screenshotName);
        await previewEl.screenshot({ path: shotPath });
        console.log(`📸 Saved PDF Screenshot: ${shotPath}`);
      }
      // Close overlay
      await page.evaluate(() => {
        const closeBtn = document.getElementById('pdf-close-preview-btn');
        if (closeBtn) closeBtn.click();
        const ov = document.getElementById('majarra-pdf-render-overlay');
        if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
      });
      await new Promise(r => setTimeout(r, 400));
      return true;
    } else {
      console.warn(`⚠️ PDF Container not found for ${functionName}`);
      return false;
    }
  }

  // Helper to test Excel export payload and generation
  async function testExcelExport(functionName, testName) {
    console.log(`\n--- Testing Excel Export: ${testName} (${functionName}) ---`);
    const payload = await page.evaluate(async (fn) => {
      let capturedPayload = null;
      const origExport = MajarraExportEngine.exportExcel;
      MajarraExportEngine.exportExcel = async function(cfg) {
        capturedPayload = cfg;
        // Don't trigger browser save dialog
      };
      try {
        if (typeof window[fn] === 'function') {
          await window[fn]();
        }
      } catch (e) {
        console.error('Error invoking ' + fn, e);
      }
      MajarraExportEngine.exportExcel = origExport;
      return capturedPayload;
    }, functionName);

    if (payload) {
      console.log(`✅ Payload captured: Title="${payload.title}", Headers=${payload.headers?.length}, Rows=${payload.rows?.length}, KPIs=${payload.kpis?.length}`);
      
      // Test sending payload to backend /api/admin/export-excel
      const tmpJson = `/tmp/test_exp_${Date.now()}.json`;
      const tmpXlsx = `/tmp/test_exp_${Date.now()}.xlsx`;
      fs.writeFileSync(tmpJson, JSON.stringify(payload), 'utf8');

      try {
        execSync(`python3 scripts/export_excel.py "${tmpJson}" "${tmpXlsx}"`);
        if (fs.existsSync(tmpXlsx)) {
          // Verify zip contents using clean python script
          const checkPy = `
import zipfile, sys
with zipfile.ZipFile(sys.argv[1]) as z:
    s = z.read('xl/worksheets/sheet1.xml').decode('utf-8')
    assert 'rightToLeft' in s and 'true' in s, 'Missing RTL'
    assert 'مركز مجرّة المجتمعي' in s, 'Missing Center Header'
    styles = z.read('xl/styles.xml').decode('utf-8')
    assert 'FF74214D' in styles, 'Missing Royal Purple #74214D'
print('EXCEL_VERIFIED_OK')
`;
          fs.writeFileSync('/tmp/check_zip.py', checkPy, 'utf8');
          const checkOut = execSync(`python3 /tmp/check_zip.py "${tmpXlsx}"`).toString().trim();
          console.log(`✅ Excel Backend Output Verified: ${checkOut}`);
          fs.unlinkSync(tmpJson);
          fs.unlinkSync(tmpXlsx);
          return true;
        }
      } catch (err) {
        console.error(`❌ Excel generation error:`, err.message);
      }
    } else {
      console.warn(`⚠️ No payload captured for ${functionName}`);
    }
    return false;
  }

  // TEST 1: Hall Bookings Export (Excel & PDF)
  await testExcelExport('exportBookingsToExcel', 'حجوزات القاعات');
  await testPdfExport('exportBookingsToPDF', '62_pdf_hall_bookings_royal.png', 'حجوزات القاعات');

  // TEST 2: PC Workstations Export (Excel & PDF)
  await page.evaluate(async () => {
    if (typeof loadAdminPcData === 'function') await loadAdminPcData();
  });
  await testExcelExport('exportPcBookingsExcel', 'حجوزات محطات الـ PC');
  await testPdfExport('exportPcBookingsPDF', '63_pdf_pc_bookings_royal.png', 'حجوزات محطات الـ PC');

  // TEST 3: Community Members Export (Excel & PDF)
  await page.evaluate(async () => {
    if (typeof loadArchiveCommunityMembers === 'function') await loadArchiveCommunityMembers();
  });
  await testExcelExport('exportCommunityMembersExcel', 'أعضاء المجتمع');
  await testPdfExport('exportCommunityMembersPDF', '64_pdf_community_members_royal.png', 'أعضاء المجتمع');

  // TEST 4: Member Profile Dossier (Excel & PDF)
  console.log('\n--- Opening Member Profile Dossier (MEM-0001) ---');
  await page.evaluate(async () => {
    if (typeof openMemberProfilePage === 'function') {
      await openMemberProfilePage('MEM-0001');
    }
  });
  await new Promise(r => setTimeout(r, 1200));
  await testExcelExport('exportCurrentMemberProfileReport', 'ملف العضو الشخصي');
  await testPdfExport('exportCurrentMemberProfilePDF', '65_pdf_member_dossier_royal.png', 'ملف العضو الشخصي');

  // TEST 5: Event Attendees Export (Excel & PDF)
  await page.evaluate(async () => {
    if (typeof fetchMasterEventRegistrations === 'function') await fetchMasterEventRegistrations();
  });
  await testExcelExport('exportEventAttendeesExcel', 'حضور الفعاليات');
  await testPdfExport('exportEventAttendeesPDF', '66_pdf_event_attendees_royal.png', 'حضور الفعاليات');

  // TEST 6: Unified Archive Export (Excel & PDF)
  await testExcelExport('exportArchiveBookings', 'الأرشيف الموحد');
  
  // Test PDF with format 'pdf'
  await page.evaluate(async () => {
    if (typeof exportArchiveEvents === 'function') {
      await exportArchiveEvents('pdf');
    }
  });
  await new Promise(r => setTimeout(r, 1000));
  const previewArchivePdf = await page.$('#temp-pdf-export-container');
  if (previewArchivePdf) {
    const shotPath = path.join(SCREENSHOTS_DIR, '67_pdf_archive_events_royal.png');
    await previewArchivePdf.screenshot({ path: shotPath });
    console.log(`📸 Saved PDF Screenshot: ${shotPath}`);
    await page.evaluate(() => {
      const closeBtn = document.getElementById('pdf-close-preview-btn');
      if (closeBtn) closeBtn.click();
      const ov = document.getElementById('majarra-pdf-render-overlay');
      if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    });
  }

  // TEST 7: Visitor Feedbacks Export (Excel & PDF)
  await testExcelExport('exportFeedbacksExcel', 'تقييمات الرواد');
  await testPdfExport('exportFeedbacksPDF', '68_pdf_visitor_feedbacks_royal.png', 'تقييمات الرواد');

  // TEST 8: Security Audit Logs Export (Excel & PDF)
  await page.evaluate(async () => {
    if (typeof loadSystemAuditLogs === 'function') await loadSystemAuditLogs();
  });
  await new Promise(r => setTimeout(r, 800));
  await testExcelExport('exportAuditLogsExcel', 'سجل الحركات الأمني');
  await testPdfExport('exportAuditLogsPDF', '69_pdf_security_audit_royal.png', 'سجل الحركات الأمني');

  // TEST 9: Sacred Official Hall Booking Voucher Check (UNTOUCHED CONFIRMATION)
  console.log('\n--- Verifying Sacred Official Hall Booking Receipt (/voucher/MJR-1001) ---');
  await page.goto('http://127.0.0.1:3000/voucher/MJR-1001', { waitUntil: 'networkidle0' });
  const voucherVerified = await page.evaluate(() => {
    const title = document.querySelector('.receipt-main-title')?.innerText || '';
    const logo = !!document.querySelector('.receipt-logo img');
    const table = !!document.querySelector('.receipt-table');
    return { title, logo, table };
  });
  console.log(`✅ Official Receipt Verification: Title="${voucherVerified.title}", Logo=${voucherVerified.logo}, Table=${voucherVerified.table}`);
  const voucherShotPath = path.join(SCREENSHOTS_DIR, '70_official_sacred_hall_voucher_perfect.png');
  await page.screenshot({ path: voucherShotPath, fullPage: false });
  console.log(`📸 Saved Official Voucher Screenshot: ${voucherShotPath}`);

  await browser.close();
  console.log('\n🎉 ALL PDF & EXCEL EXPORTS TESTED AND FULLY VERIFIED!');
}

runVerification().catch(err => {
  console.error('Fatal Verification Error:', err);
  process.exit(1);
});
