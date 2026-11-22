const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

(async () => {
  console.log('🚀 Starting Verification of Booking Questions Restoration & Dynamic Questions Isolation...');

  const artifactsDir = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
  const localDir = path.resolve(__dirname, '../screenshots');
  if (!fs.existsSync(artifactsDir)) fs.mkdirSync(artifactsDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });

  try {
    // =========================================================================
    // PART 1: PUBLIC BOOKING FORM (booking.html) - VOLUNTEER PATH & STEP 3
    // =========================================================================
    console.log('\n--- PART 1: Testing Volunteer Path on booking.html ---');
    await page.goto('http://localhost:3000/booking.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // Clear any previous session draft or localStorage to guarantee fresh test
    await page.evaluate(() => {
      localStorage.removeItem('majarra_booking_draft_v2');
      localStorage.removeItem('majarra_booking_fields');
    });
    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // Step 1: Verify Category Selection
    const step1Visible = await page.evaluate(() => {
      const s1 = document.getElementById('wizardStep1');
      return s1 && s1.classList.contains('active');
    });
    if (!step1Visible) throw new Error('Step 1 is not active on initial page load');
    console.log('✓ Step 1 is active on initial load');

    // Click Volunteer Card
    await page.evaluate(() => {
      if (typeof selectEntityCategory === 'function') {
        selectEntityCategory('volunteer');
      }
    });
    await new Promise(r => setTimeout(r, 300));

    // Move to Step 2
    await page.evaluate(() => {
      if (typeof nextBookingStep === 'function') nextBookingStep(1);
    });
    await new Promise(r => setTimeout(r, 400));

    // Verify Step 2 fields
    const step2Fields = await page.evaluate(() => {
      const orgName = document.getElementById('organizerName');
      const wa = document.getElementById('whatsappNumber');
      const email = document.getElementById('email');
      const exec = document.getElementById('executorName');
      const execLabel = document.getElementById('executorNameLabel');
      const dynStep2 = document.getElementById('dynamic-fields-step2');

      return {
        hasOrgName: !!orgName,
        hasWa: !!wa,
        hasEmail: !!email,
        hasExec: !!exec,
        execLabelText: execLabel ? execLabel.textContent.trim() : '',
        customFieldsInStep2: dynStep2 ? dynStep2.children.length : 0
      };
    });

    console.log('Step 2 Fields check:', step2Fields);
    if (!step2Fields.hasOrgName || !step2Fields.hasWa || !step2Fields.hasEmail || !step2Fields.hasExec) {
      throw new Error('Step 2 missing core registration fields');
    }
    if (step2Fields.customFieldsInStep2 !== 0) {
      throw new Error(`Step 2 contains unexpected extra custom fields (${step2Fields.customFieldsInStep2})`);
    }
    console.log('✓ Step 2 contains solely the 4 original registration fields (no dummy or custom fields)');

    // Fill Step 2 inputs
    await page.evaluate(() => {
      document.getElementById('organizerName').value = 'أحمد العبدالله';
      document.getElementById('whatsappNumber').value = '05510001122';
      document.getElementById('email').value = 'volunteer.ahmed@example.com';
      document.getElementById('executorName').value = 'فريق بصمة أمل التطوعي';
    });

    // Move to Step 3
    await page.evaluate(() => {
      if (typeof nextBookingStep === 'function') nextBookingStep(2);
    });
    await new Promise(r => setTimeout(r, 500));

    // Verify Step 3: MUST CONTAIN ONLY the 4 original fields
    const step3Fields = await page.evaluate(() => {
      const eventType = document.getElementById('eventType');
      const attendees = document.getElementById('attendeesCount');
      const eventTitle = document.getElementById('eventTitle');
      const eventDesc = document.getElementById('eventDescription');
      const dynStep3 = document.getElementById('dynamic-fields-step3');

      // Check dummy questions that were previously injected
      const dummyCoverage = document.getElementById('q_media_coverage') || document.querySelector('[name="q_media_coverage"]');
      const dummyPackage = document.getElementById('q_media_package') || document.querySelector('[name="q_media_package"]');
      const dummyChairs = document.getElementById('q_extra_chairs') || document.querySelector('[name="q_extra_chairs"]');
      const dummyCompliance = document.getElementById('q_hall_compliance') || document.querySelector('[name="q_hall_compliance"]');

      return {
        hasEventType: !!eventType,
        hasAttendees: !!attendees,
        hasEventTitle: !!eventTitle,
        hasEventDesc: !!eventDesc,
        customFieldsInStep3: dynStep3 ? dynStep3.children.length : 0,
        hasDummyCoverage: !!dummyCoverage,
        hasDummyPackage: !!dummyPackage,
        hasDummyChairs: !!dummyChairs,
        hasDummyCompliance: !!dummyCompliance,
        step3InnerHtml: document.getElementById('wizardStep3').innerHTML
      };
    });

    console.log('Step 3 Fields check:', {
      hasEventType: step3Fields.hasEventType,
      hasAttendees: step3Fields.hasAttendees,
      hasEventTitle: step3Fields.hasEventTitle,
      hasEventDesc: step3Fields.hasEventDesc,
      customFieldsInStep3: step3Fields.customFieldsInStep3,
      hasDummyCoverage: step3Fields.hasDummyCoverage,
      hasDummyPackage: step3Fields.hasDummyPackage,
      hasDummyChairs: step3Fields.hasDummyChairs,
      hasDummyCompliance: step3Fields.hasDummyCompliance
    });

    if (!step3Fields.hasEventType || !step3Fields.hasAttendees || !step3Fields.hasEventTitle || !step3Fields.hasEventDesc) {
      throw new Error('Step 3 missing one of the 4 original core fields');
    }
    if (step3Fields.customFieldsInStep3 !== 0) {
      throw new Error(`Step 3 contains unexpected extra fields (${step3Fields.customFieldsInStep3})`);
    }
    if (step3Fields.hasDummyCoverage || step3Fields.hasDummyPackage || step3Fields.hasDummyChairs || step3Fields.hasDummyCompliance) {
      throw new Error('DUMMY INJECTED FIELDS STILL FOUND IN STEP 3!');
    }
    if (step3Fields.step3InnerHtml.includes('توثيق إعلامي') || step3Fields.step3InnerHtml.includes('باقة التغطية الإعلامية') || step3Fields.step3InnerHtml.includes('الكراسي الإضافية')) {
      throw new Error('Dummy question labels found in Step 3 HTML markup!');
    }
    console.log('✓ Step 3 100% RESTORED to original 4 fields with zero dummy questions!');

    // Capture screenshot of Step 3
    const step3ScreenshotPath = path.join(artifactsDir, '01_booking_step3_restored_clean.png');
    const localStep3Path = path.join(localDir, '01_booking_step3_restored_clean.png');
    await page.screenshot({ path: step3ScreenshotPath });
    fs.copyFileSync(step3ScreenshotPath, localStep3Path);
    console.log(`✓ Screenshot saved: ${step3ScreenshotPath}`);

    // Fill Step 3 inputs
    await page.evaluate(() => {
      document.getElementById('eventType').value = 'ورشة عمل';
      document.getElementById('attendeesCount').value = '20';
      document.getElementById('eventTitle').value = 'ورشة إعداد القادة الشباب';
      document.getElementById('eventDescription').value = 'ورشة عمل تدريبية تفاعلية لتطوير المهارات القيادية للشباب المتطوعين.';
    });

    // Move to Step 4
    await page.evaluate(() => {
      if (typeof nextBookingStep === 'function') nextBookingStep(3);
    });
    await new Promise(r => setTimeout(r, 400));

    // In Step 4: set date within 10 days allowed window (e.g. +3 days)
    await page.evaluate(() => {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + 3);
      const dateStr = targetDate.toISOString().split('T')[0];
      if (document.getElementById('startDateInput')) document.getElementById('startDateInput').value = dateStr;
      if (document.getElementById('endDateInput')) document.getElementById('endDateInput').value = dateStr;
      if (document.getElementById('startDate')) document.getElementById('startDate').value = dateStr;
      if (document.getElementById('endDate')) document.getElementById('endDate').value = dateStr;
      if (document.getElementById('startDateDisplayVal')) document.getElementById('startDateDisplayVal').textContent = dateStr;
      if (document.getElementById('startTime')) document.getElementById('startTime').value = '11:00';
      if (document.getElementById('endTime')) document.getElementById('endTime').value = '14:00';
    });

    // Move next from Step 4 -> For volunteer, Step 5 is skipped, advances straight to Step 6 (Review)
    await page.evaluate(() => {
      if (typeof nextBookingStep === 'function') nextBookingStep(4);
    });
    await new Promise(r => setTimeout(r, 500));

    const currentStepAfter4 = await page.evaluate(() => {
      const s6 = document.getElementById('wizardStep6');
      return s6 && s6.classList.contains('active') ? 6 : (document.getElementById('wizardStep5').classList.contains('active') ? 5 : 'unknown');
    });
    console.log(`Current wizard step after Step 4 for Volunteer: Step ${currentStepAfter4}`);
    if (currentStepAfter4 !== 6) {
      throw new Error(`Volunteer should skip pricing step 5 and go straight to Step 6, but went to Step ${currentStepAfter4}`);
    }
    console.log('✓ Volunteer path correctly skips Step 5 pricing and lands on Step 6 review');

    // =========================================================================
    // PART 2: TESTING ORGANIZATION PATH (booking.html)
    // =========================================================================
    console.log('\n--- PART 2: Testing Organization Path on booking.html ---');
    await page.evaluate(() => {
      if (typeof updateWizardStepUI === 'function') updateWizardStepUI(1);
      if (typeof selectEntityCategory === 'function') selectEntityCategory('organization');
    });
    await new Promise(r => setTimeout(r, 400));

    // Verify Organization details in Step 2
    await page.evaluate(() => {
      if (typeof nextBookingStep === 'function') nextBookingStep(1);
    });
    await new Promise(r => setTimeout(r, 300));

    const orgStep2 = await page.evaluate(() => {
      const label = document.getElementById('executorNameLabel');
      const input = document.getElementById('executorName');
      return {
        labelText: label ? label.textContent.trim() : '',
        placeholder: input ? input.placeholder : ''
      };
    });
    console.log('Organization Step 2 label:', orgStep2);
    if (!orgStep2.labelText.includes('المنظمة') && !orgStep2.labelText.includes('الجهة')) {
      throw new Error('Organization Step 2 executor label was not customized for organization');
    }
    console.log('✓ Organization Step 2 executor label properly tailored for organizations');

    // Advance through 2, 3, 4 to Step 5
    await page.evaluate(() => {
      document.getElementById('organizerName').value = 'د. سامر المحمود';
      document.getElementById('whatsappNumber').value = '05510003344';
      document.getElementById('email').value = 'org.director@foundation.org';
      document.getElementById('executorName').value = 'مؤسسة أفق للتعليم والتمكين';
      nextBookingStep(2);
      document.getElementById('eventType').value = 'تدريب';
      document.getElementById('attendeesCount').value = '25';
      document.getElementById('eventTitle').value = 'ملتقى الابتكار الاجتماعي السنوي';
      document.getElementById('eventDescription').value = 'برنامج تدريبي للمنظمات الأهلية حول استراتيجيات الابتكار وبناء الشراكات.';
      nextBookingStep(3);
      nextBookingStep(4);
    });
    await new Promise(r => setTimeout(r, 500));

    const currentStepAfter4Org = await page.evaluate(() => {
      const s5 = document.getElementById('wizardStep5');
      return s5 && s5.classList.contains('active') ? 5 : 'not_5';
    });
    console.log(`Current wizard step after Step 4 for Organization: Step ${currentStepAfter4Org}`);
    if (currentStepAfter4Org !== 5) {
      throw new Error('Organization path must show Step 5 (official pricing card)');
    }
    console.log('✓ Organization path correctly displays Step 5 official fee schedule');

    // =========================================================================
    // PART 3: ADMIN BOOKING FIELDS MANAGER - CLEAN EMPTY STATE
    // =========================================================================
    console.log('\n--- PART 3: Admin Booking Questions Manager Verification ---');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    // Login as Superadmin
    const adminLoginRes = await page.evaluate(async () => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
        });
        const d = await res.json();
        if (d.success && d.token) {
          localStorage.setItem('adminToken', d.token);
          localStorage.setItem('admin_authenticated', 'true');
          localStorage.setItem('admin_username', 'nur.beik1237@gmail.com');
          localStorage.setItem('adminEmail', 'nur.beik1237@gmail.com');
          localStorage.setItem('adminRole', 'superadmin');
          localStorage.setItem('adminIsOwner', 'true');
          return { success: true };
        }
        return { success: false, msg: d.message };
      } catch (e) {
        return { success: false, err: e.message };
      }
    });

    if (!adminLoginRes.success) throw new Error('Admin login failed: ' + (adminLoginRes.msg || adminLoginRes.err));
    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // Navigate to Settings -> Booking Questions Subtab
    await page.evaluate(() => {
      if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('booking-fields');
      else if (typeof switchSettingsSubTab === 'function') switchSettingsSubTab('booking-fields');
    });
    await new Promise(r => setTimeout(r, 800));

    const adminUiCheck = await page.evaluate(() => {
      const badge = document.getElementById('bf-total-badge');
      const countAll = document.getElementById('bf-tab-count-all');
      const cardsContainer = document.getElementById('booking-fields-cards-container');
      const containerHtml = cardsContainer ? cardsContainer.innerHTML : '';

      return {
        badgeText: badge ? badge.textContent.trim() : '',
        countAllText: countAll ? countAll.textContent.trim() : '',
        hasCards: cardsContainer ? cardsContainer.querySelectorAll('.booking-field-card').length : 0,
        hasEmptyNotice: containerHtml.includes('نموذج الحجز يعمل حالياً بالأسئلة والمسارات الأساسية المعتمدة'),
        hasAddButton: containerHtml.includes('إضافة سؤال مخصص جديد') || containerHtml.includes('إضافة سؤال إضافي مخصص')
      };
    });

    console.log('Admin Questions UI check:', adminUiCheck);
    if (!adminUiCheck.hasEmptyNotice) {
      throw new Error('Admin booking fields manager did not render the approved clean empty state message');
    }
    if (adminUiCheck.hasCards > 0) {
      throw new Error(`Admin booking fields contains ${adminUiCheck.hasCards} cards instead of 0`);
    }
    console.log('✓ Admin booking questions manager correctly shows 0 custom fields and informative notice for protected core fields');

    // Capture screenshot of Admin Questions Panel
    const adminScreenshotPath = path.join(artifactsDir, '02_admin_booking_fields_clean_empty.png');
    const localAdminPath = path.join(localDir, '02_admin_booking_fields_clean_empty.png');
    await page.screenshot({ path: adminScreenshotPath });
    fs.copyFileSync(adminScreenshotPath, localAdminPath);
    console.log(`✓ Admin Screenshot saved: ${adminScreenshotPath}`);

    console.log('\n🌟 ALL RESTORATION & ISOLATION VERIFICATION CHECKS PASSED 100%!');
  } catch (err) {
    console.error('❌ Verification failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
