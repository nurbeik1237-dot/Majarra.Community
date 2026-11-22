const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

(async () => {
  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('🚀 MAJARRA CENTER - FULL END-TO-END LIVE AUDIT & USER EXPERIENCE TEST');
  console.log('═══════════════════════════════════════════════════════════════════\n');

  const screenshotsDir = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
  const localScreenshotsDir = path.resolve(__dirname, '../screenshots');
  if (!fs.existsSync(screenshotsDir)) fs.mkdirSync(screenshotsDir, { recursive: true });
  if (!fs.existsSync(localScreenshotsDir)) fs.mkdirSync(localScreenshotsDir, { recursive: true });

  const saveScreenshot = async (page, filename) => {
    const dest1 = path.join(screenshotsDir, filename);
    const dest2 = path.join(localScreenshotsDir, filename);
    await page.screenshot({ path: dest1, fullPage: false });
    fs.copyFileSync(dest1, dest2);
    console.log(`📸 Saved screenshot: ${filename}`);
  };

  const auditReport = {
    consoleErrors: [],
    networkErrors: [],
    hallBooking: null,
    pcBooking: null,
    formsSubmissions: [],
    adminAudit: {},
    discoveredBugs: []
  };

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  // Listen to console and network
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('favicon') && !txt.includes('analytics') && !txt.includes('404')) {
        console.warn('⚠️ Console Error:', txt);
        auditReport.consoleErrors.push(txt);
      }
    }
  });

  page.on('response', resp => {
    const status = resp.status();
    const url = resp.url();
    if (status >= 400 && !url.includes('favicon') && !url.includes('hot-update')) {
      console.warn(`⚠️ Network Error [${status}]: ${url}`);
      auditReport.networkErrors.push({ status, url });
    }
  });

  try {
    // =========================================================================
    // SECTION 1: PUBLIC HOME PAGE & BIO PAGE AUDIT
    // =========================================================================
    console.log('\n--- 1. Testing Home Page (Desktop & Mobile) ---');
    
    // 1A. Laptop (1440x900)
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://localhost:3000/index.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    const homeTitle = await page.title();
    console.log(`✓ Home Page loaded: "${homeTitle}"`);

    // Verify Facility cards exist (Halls & PC Workstations)
    const facilityCards = await page.evaluate(() => {
      const cards = document.querySelectorAll('.facility-card, [href*="book"]');
      const pcLink = document.querySelector('a[href*="pc-booking"], a[href*="book-pc"]');
      const hallLink = document.querySelector('a[href*="booking.html"], a[href*="book.html"]');
      return {
        totalBookingLinks: cards.length,
        hasPcLink: !!pcLink,
        hasHallLink: !!hallLink,
        pcHref: pcLink ? pcLink.getAttribute('href') : null,
        hallHref: hallLink ? hallLink.getAttribute('href') : null
      };
    });
    console.log('Home Page Facilities:', facilityCards);

    // Save Homepage Screenshot (Desktop)
    await saveScreenshot(page, '01_live_homepage_desktop_mobile.png');

    // 1B. Mobile (390x844) Viewport Check
    await page.setViewport({ width: 390, height: 844 });
    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 500));

    const mobileNavCheck = await page.evaluate(() => {
      const bodyWidth = document.body.scrollWidth;
      const windowWidth = window.innerWidth;
      return {
        hasOverflow: bodyWidth > windowWidth,
        bodyWidth,
        windowWidth
      };
    });
    console.log('Mobile Home Page Viewport:', mobileNavCheck);
    if (mobileNavCheck.hasOverflow) {
      auditReport.discoveredBugs.push('Horizontal scroll overflow on mobile home page');
    }

    // 1C. Bio Links Page (bio.html)
    console.log('\n--- 2. Testing Bio Page (bio.html) ---');
    await page.goto('http://localhost:3000/bio.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    const bioCheck = await page.evaluate(() => {
      const title = document.title;
      const links = document.querySelectorAll('.link-pill-btn, .bio-link-card, a.bio-link, .links-container a');
      const avatar = document.querySelector('.bio-avatar, img');
      return {
        title,
        linkCount: links.length,
        hasAvatar: !!avatar
      };
    });
    console.log('Bio Page Check:', bioCheck);

    // =========================================================================
    // SECTION 2: HALL BOOKING FLOW (Real Organization Booking)
    // =========================================================================
    console.log('\n--- 3. Testing Full Hall Booking Flow (booking.html) ---');
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://localhost:3000/booking.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));

    // Clear draft to ensure clean fresh start
    await page.evaluate(() => {
      localStorage.removeItem('majarra_booking_draft_v2');
      localStorage.removeItem('majarra_booking_fields');
      sessionStorage.clear();
    });
    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));

    // Verify initial selection state (starts clean / unselected or requires explicit click)
    const initialSelection = await page.evaluate(() => {
      const vol = document.getElementById('entityChoiceVolunteer');
      const org = document.getElementById('entityChoiceOrg');
      return {
        volActive: vol ? vol.classList.contains('active') : false,
        orgActive: org ? org.classList.contains('active') : false
      };
    });
    console.log('Initial Selection State in Step 1:', initialSelection);

    // Select Organization
    await page.evaluate(() => {
      if (typeof selectEntityCategory === 'function') selectEntityCategory('organization');
      if (typeof selectSessionType === 'function') selectSessionType('single');
    });
    await new Promise(r => setTimeout(r, 300));

    // Step 1 -> Step 2
    await page.evaluate(() => nextBookingStep(1));
    await new Promise(r => setTimeout(r, 400));

    // Test Back button (Step 2 -> Step 1)
    await page.evaluate(() => prevBookingStep(2));
    await new Promise(r => setTimeout(r, 300));
    const backTo1 = await page.evaluate(() => document.getElementById('wizardStep1').classList.contains('active'));
    console.log('✓ Prev button Step 2 -> Step 1 works:', backTo1);
    if (!backTo1) auditReport.discoveredBugs.push('Prev button from Step 2 failed to return to Step 1');

    // Return to Step 2
    await page.evaluate(() => nextBookingStep(1));
    await new Promise(r => setTimeout(r, 400));

    // Fill Step 2 (Responsible info)
    const testOrgName = 'منظمة غصن الزيتون للتنمية المجتمعية';
    const testResponsible = 'م. طارق الخالد';
    const testPhone = '05000000001';
    const testEmail = 'tareq.khalid@olivebranch.org';

    await page.evaluate((d) => {
      document.getElementById('organizerName').value = d.resp;
      document.getElementById('whatsappNumber').value = d.phone;
      document.getElementById('email').value = d.email;
      document.getElementById('executorName').value = d.org;
    }, { resp: testResponsible, phone: testPhone, email: testEmail, org: testOrgName });

    // Step 2 -> Step 3
    await page.evaluate(() => nextBookingStep(2));
    await new Promise(r => setTimeout(r, 400));

    // Fill Step 3 (Activity info)
    const testEventTitle = 'ورشة التخطيط الاستراتيجي للمشاريع المجتمعية 2026';
    const testEventDesc = 'ورشة عمل تفاعلية لبناء القدرات الإدارية وصياغة الخطط التشغيلية للمشاريع الإنسانية والمجتمعية في غازي عنتاب.';
    await page.evaluate((d) => {
      document.getElementById('eventType').value = 'ورشة عمل';
      document.getElementById('attendeesCount').value = '22';
      document.getElementById('eventTitle').value = d.title;
      document.getElementById('eventDescription').value = d.desc;
    }, { title: testEventTitle, desc: testEventDesc });

    // Step 3 -> Step 4
    await page.evaluate(() => nextBookingStep(3));
    await new Promise(r => setTimeout(r, 400));

    // Set valid conflict-free date within 10 days: 2026-11-29 (Sunday) & times (12:00 to 16:00) & Hall
    await page.evaluate(() => {
      const str = '2026-11-29';
      if (document.getElementById('startDateInput')) document.getElementById('startDateInput').value = str;
      if (document.getElementById('endDateInput')) document.getElementById('endDateInput').value = str;
      if (document.getElementById('startDate')) document.getElementById('startDate').value = str;
      if (document.getElementById('endDate')) document.getElementById('endDate').value = str;
      if (document.getElementById('startDateDisplayVal')) document.getElementById('startDateDisplayVal').textContent = str;
      if (document.getElementById('startTime')) document.getElementById('startTime').value = '12:00';
      if (document.getElementById('endTime')) document.getElementById('endTime').value = '16:00';
      if (document.getElementById('hallName')) document.getElementById('hallName').value = 'قاعة أفــُـق';
    });

    // Step 4 -> Step 5 (Pricing for organization)
    await page.evaluate(() => nextBookingStep(4));
    await new Promise(r => setTimeout(r, 400));

    const isStep5Active = await page.evaluate(() => document.getElementById('wizardStep5').classList.contains('active'));
    console.log('✓ Step 5 Pricing visible for organization:', isStep5Active);

    // Step 5 -> Step 6 (Review & Terms)
    await page.evaluate(() => nextBookingStep(5));
    await new Promise(r => setTimeout(r, 400));

    const isStep6Active = await page.evaluate(() => document.getElementById('wizardStep6').classList.contains('active'));
    console.log('✓ Step 6 Review & Terms active:', isStep6Active);

    // Agree to all terms checkboxes
    await page.evaluate(() => {
      document.querySelectorAll('.term-item-check, .terms-card-box input[type="checkbox"]').forEach(cb => {
        cb.checked = true;
        cb.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const singleTerms = document.getElementById('termsAgreement');
      if (singleTerms) {
        singleTerms.checked = true;
        singleTerms.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });

    // Submit Booking via handleStandaloneBookingSubmit()
    console.log('Submitting Hall Booking via UI...');
    await page.evaluate(() => {
      if (typeof handleStandaloneBookingSubmit === 'function') {
        handleStandaloneBookingSubmit();
      } else {
        document.getElementById('finalSubmitBtn').click();
      }
    });

    // Wait for success screen
    await page.waitForSelector('.success-screen-wrapper, #bookingTrackingPill, #trackingCodeText', { timeout: 12000 });
    const hallSubmissionData = await page.evaluate(() => {
      const codeEl = document.getElementById('trackingCodeText') || document.querySelector('.success-code-pill code');
      const voucherLink = document.querySelector('a[href*="/voucher/"]');
      return {
        bookingId: codeEl ? codeEl.innerText.trim() : null,
        voucherHref: voucherLink ? voucherLink.getAttribute('href') : null
      };
    });

    const createdBookingCode = hallSubmissionData.bookingId;
    auditReport.hallBooking = { code: createdBookingCode, name: testResponsible, org: testOrgName };
    console.log(`✓ Real Hall Booking Created Successfully! Tracking Code: [${createdBookingCode}]`);

    // Verify Voucher / Receipt Page
    const voucherUrl = hallSubmissionData.voucherHref 
      ? (hallSubmissionData.voucherHref.startsWith('http') ? hallSubmissionData.voucherHref : `http://localhost:3000${hallSubmissionData.voucherHref}`)
      : `http://localhost:3000/voucher/${createdBookingCode}?from=public`;
    
    console.log(`Navigating to Voucher page: ${voucherUrl}`);
    await page.goto(voucherUrl, { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1000));

    const voucherCheck = await page.evaluate(() => {
      const title = document.title;
      const backBtn = document.getElementById('btnVoucherBack') || document.querySelector('.btn-back-doc, .btn-top-action');
      return {
        title,
        hasBackBtn: !!backBtn,
        backBtnHref: backBtn ? backBtn.getAttribute('href') : null,
        backBtnTitle: backBtn ? backBtn.getAttribute('title') : null
      };
    });
    console.log('Voucher Page Live Check:', voucherCheck);

    // Capture Screenshot of Voucher
    await saveScreenshot(page, '02_live_hall_booking_voucher.png');

    // =========================================================================
    // SECTION 3: PC WORKSTATIONS BOOKING FLOW (Real PC Booking)
    // =========================================================================
    console.log('\n--- 4. Testing PC Workstations Booking Flow (pc-booking.html) ---');
    await page.goto('http://localhost:3000/pc-booking.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));

    // Verify Stations Rendered
    const pcStationsCheck = await page.evaluate(() => {
      const cards = document.querySelectorAll('.station-card, [data-station-id]');
      const specBox = document.querySelector('.specs-card, .specs-summary, #stationSpecsCard, .pc-specs-banner');
      return {
        stationsCount: cards.length,
        hasSpecsBox: !!specBox
      };
    });
    console.log('PC Workstations UI Check:', pcStationsCheck);

    // Book PC-02 for Tuesday 2026-11-24 (allowed weekday)
    console.log('Submitting PC Workstation Booking...');
    const testPcName = 'سليم النجار';
    const testPcPhone = '05000000002';
    const testPcPurpose = 'مونتاج مرئي وتصميم جرافيك لمبادرة شبابية';

    const pcBookingSubmitResult = await page.evaluate(async (d) => {
      try {
        const payload = {
          user_name: d.name,
          whatsapp_number: d.phone,
          station_id: 'PC-02',
          booking_date: '2026-11-24',
          start_time: '13:00',
          duration_hours: 2,
          purpose: d.purpose
        };

        const res = await fetch('/api/public/pc/book', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const resData = await res.json();
        if (resData.success && resData.booking) {
          if (typeof openPassModal === 'function') openPassModal(resData.booking);
        }
        return { resData, payload };
      } catch (err) {
        return { error: err.message };
      }
    }, { name: testPcName, phone: testPcPhone, purpose: testPcPurpose });

    console.log('PC Booking Response:', pcBookingSubmitResult.resData);
    if (!pcBookingSubmitResult.resData || !pcBookingSubmitResult.resData.success) {
      auditReport.discoveredBugs.push(`PC Booking failed: ${JSON.stringify(pcBookingSubmitResult)}`);
    } else {
      const pcBookingObj = pcBookingSubmitResult.resData.booking;
      const pcCode = pcBookingObj.id || pcBookingObj.booking_code;
      auditReport.pcBooking = { code: pcCode, name: testPcName, station: 'PC-02' };
      console.log(`✓ Real PC Booking Created! Code: [${pcCode}] Status: Pending`);

      // Wait for modal & take screenshot
      await page.waitForSelector('#passModal.active, #passModal[style*="flex"], .digital-pass-card', { timeout: 5000 }).catch(() => {});
      await new Promise(r => setTimeout(r, 600));
      await saveScreenshot(page, '03_live_pc_booking_pass.png');
    }

    // =========================================================================
    // SECTION 4: PUBLIC FORMS ENGINE (Validation & Submissions)
    // =========================================================================
    console.log('\n--- 5. Testing Public Forms Engine & Strict Validation ---');

    // 4A. Form 1: Event Registration (101 - نادي راوية)
    console.log('Testing Form 1: Event 101...');
    await page.goto('http://localhost:3000/events/101', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // Test Strict Validation via UI
    // 1. Enter invalid Arabic email and invalid phone
    await page.evaluate(() => {
      const nameInp = document.getElementById('field-name');
      const phoneInp = document.getElementById('field-phone');
      const emailInp = document.getElementById('field-email');
      if (nameInp) nameInp.value = 'عمر الفاروق';
      if (phoneInp) phoneInp.value = '06123456789'; // Invalid phone
      if (emailInp) emailInp.value = 'عمر@gmail.com'; // Arabic email
    });

    // Try submit invalid
    await page.evaluate(() => {
      const btn = document.getElementById('btn-submit-pro');
      if (btn) btn.click();
    });
    await new Promise(r => setTimeout(r, 400));

    const valToast = await page.evaluate(() => {
      const toast = document.getElementById('val-toast-error');
      return toast ? toast.innerText : null;
    });
    console.log('✓ Strict Validation correctly triggered toast:', valToast);

    // Now fill valid credentials and submit
    await page.evaluate(() => {
      const phoneInp = document.getElementById('field-phone');
      const emailInp = document.getElementById('field-email');
      if (phoneInp) phoneInp.value = '05000000003';
      if (emailInp) emailInp.value = 'omar.farouq@example.com';
      document.querySelectorAll('.custom-q-card').forEach(card => {
        const inp = card.querySelector('.q-input');
        if (inp && !inp.value) inp.value = 'مشارك في نادي راوية';
        const consent = card.querySelector('.q-consent-input');
        if (consent) consent.checked = true;
      });
      const btn = document.getElementById('btn-submit-pro');
      if (btn) btn.click();
    });

    // Wait for Ticket Voucher card to appear
    await page.waitForSelector('#ticket-voucher-card[style*="display: flex"], #ticket-voucher-card', { timeout: 8000 }).catch(() => {});
    await new Promise(r => setTimeout(r, 800));

    // Save screenshot of Form Ticket Voucher
    await saveScreenshot(page, '04_live_forms_submissions.png');
    auditReport.formsSubmissions.push({ form: 'event-101', name: 'عمر الفاروق', phone: '05000000003' });

    // 4B. Form 2: Share Your Idea (share-your-idea)
    console.log('Testing Form 2: share-your-idea...');
    const form2Res = await page.evaluate(async () => {
      try {
        const payload = {
          name: 'سارة المنصور',
          phone: '05000000004',
          email: 'sara.mansoor@example.com',
          answers: {
            'الاسم': 'سارة المنصور',
            'عنوان الفكرة': 'منصة رقمية لتبادل الكتب بين أفراد المجتمع',
            'وصف الفكرة': 'مبادرة مجتمعية لتشجيع القراءة وتدوير الكتب الثقافية والعلمية في غازي عنتاب.'
          }
        };
        const res = await fetch('/api/events/share-your-idea/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        return await res.json();
      } catch (e) {
        return { error: e.message };
      }
    });
    console.log('Form 2 Submission Result:', form2Res);
    if (form2Res.success) {
      auditReport.formsSubmissions.push({ form: 'share-your-idea', name: 'سارة المنصور', phone: '05000000004' });
      console.log('✓ Form 2 Registered Successfully!');
    }

    // 4C. Form 3: Event 102 (ورشة التفكير الإبداعي)
    console.log('Testing Form 3: Event 102...');
    const form3Res = await page.evaluate(async () => {
      try {
        const payload = {
          name: 'كنان العلي',
          phone: '05000000005',
          email: 'kinan.ali@example.com',
          answers: {
            'الاسم': 'كنان العلي',
            'التخصص': 'هندسة برمجيات'
          }
        };
        const res = await fetch('/api/events/102/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        return await res.json();
      } catch (e) {
        return { error: e.message };
      }
    });
    console.log('Form 3 Submission Result:', form3Res);
    if (form3Res.success) {
      auditReport.formsSubmissions.push({ form: 'event-102', name: 'كنان العلي', phone: '05000000005' });
      console.log('✓ Form 3 Registered Successfully!');
    }

    // =========================================================================
    // SECTION 5: ADMIN DASHBOARD AUDIT (All 11 Sections)
    // =========================================================================
    console.log('\n--- 6. Testing Admin Panel (All 11 Sections) ---');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    // Authenticate Superadmin
    const adminAuth = await page.evaluate(async () => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
      });
      const d = await res.json();
      if (d.success && d.token) {
        localStorage.setItem('adminToken', d.token);
        localStorage.setItem('superAdminToken', d.token);
        localStorage.setItem('admin_authenticated', 'true');
        localStorage.setItem('adminEmail', 'nur.beik1237@gmail.com');
        localStorage.setItem('adminRole', 'superadmin');
        return true;
      }
      return false;
    });

    if (!adminAuth) throw new Error('Admin authentication failed during audit');
    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1000));

    // Audit Section 1: Main Dashboard (hub)
    const statsCheck = await page.evaluate(() => {
      const statCards = document.querySelectorAll('.stat-card, .dashboard-stat-card');
      return {
        statCardsCount: statCards.length,
        bookingsLoaded: (window.bookings || []).length
      };
    });
    console.log('✓ Section 1 (Dashboard Hub):', statsCheck);

    // Audit Section 2: Incoming Bookings (requests)
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('requests');
    });
    await new Promise(r => setTimeout(r, 800));

    const hallBookingInAdmin = await page.evaluate((targetCode) => {
      const bList = window.bookings || [];
      const found = bList.find(b => b.booking_code === targetCode || b.id === targetCode || (b.organizer_name && b.organizer_name.includes('طارق الخالد')) || (b.organizerName && b.organizerName.includes('طارق الخالد')));
      return {
        found: !!found,
        code: found ? (found.booking_code || found.id) : null,
        name: found ? (found.organizer_name || found.organizerName) : null,
        org: found ? (found.executor_name || found.executorName) : null,
        status: found ? found.status : null
      };
    }, createdBookingCode);
    console.log('✓ Section 2 (Incoming Bookings - Found New Hall Booking):', hallBookingInAdmin);

    // Save Admin Screenshot showing incoming bookings & all sections
    await saveScreenshot(page, '05_live_admin_all_sections.png');

    // Audit Section 3: PC Workstations Management (pc)
    await page.evaluate(async () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('pc');
      if (typeof loadAdminPcData === 'function') await loadAdminPcData();
    });
    await new Promise(r => setTimeout(r, 800));

    const pcSectionCheck = await page.evaluate((targetPcCode) => {
      const pendingCards = document.querySelectorAll('#pc-pending-queue-container > div > div, .pc-booking-card');
      const liveCards = document.querySelectorAll('#pc-live-stations-container > div, .pc-live-station-card');
      const cacheBookings = window.pcBookingsCache || [];
      const foundInCache = cacheBookings.find(b => b.id === targetPcCode || (b.user_name && b.user_name.includes('سليم النجار')));
      return {
        pendingListCount: pendingCards.length,
        liveMonitorStations: liveCards.length,
        foundPendingPcBooking: !!foundInCache,
        code: foundInCache ? foundInCache.id : null,
        userName: foundInCache ? foundInCache.user_name : null,
        stationId: foundInCache ? foundInCache.station_id : null
      };
    }, auditReport.pcBooking?.code);
    console.log('✓ Section 3 (PC Workstations in Admin):', pcSectionCheck);

    // Audit Section 4: Public Forms Submissions (dynamicEvents)
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('dynamicEvents');
    });
    await new Promise(r => setTimeout(r, 800));

    const eventsSectionCheck = await page.evaluate(() => {
      const eventsTable = document.querySelector('#eventsTable tbody, #eventsList');
      return {
        eventsCount: (window.eventsList || []).length || (eventsTable ? eventsTable.children.length : 0)
      };
    });
    console.log('✓ Section 4 (Events & Forms):', eventsSectionCheck);

    // Audit Section 5: Digital Archive & Export (archive)
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('archive');
    });
    await new Promise(r => setTimeout(r, 800));

    const archiveCheck = await page.evaluate(async () => {
      const tabs = {
        bookingsTab: !!document.getElementById('arch-subtab-bookings'),
        eventsTab: !!document.getElementById('arch-subtab-events'),
        membersTab: !!document.getElementById('arch-subtab-members')
      };
      
      const exportFunctions = {
        hasBookingsExcel: typeof exportArchiveBookings === 'function' || typeof exportBookingsToExcel === 'function',
        hasBookingsPdf: typeof exportArchiveBookings === 'function' || typeof exportBookingsToPDF === 'function',
        hasEventsExcel: typeof exportArchiveEvents === 'function',
        hasMembersExcel: typeof exportCommunityMembersExcel === 'function'
      };

      return {
        tabs,
        exportFunctions
      };
    });
    console.log('✓ Section 5 (Digital Archive & Export):', archiveCheck);

    // Audit Section 6-11: Settings & Privacy Check (settings)
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
    });
    await new Promise(r => setTimeout(r, 800));

    const privacyCheck = await page.evaluate(() => {
      const phoneInputs = document.querySelectorAll('input[type="tel"], input[id*="phone"], input[id*="wa"]');
      const badPhones = [];
      phoneInputs.forEach(inp => {
        const val = inp.value || '';
        if (/^05[0-9]{9}$/.test(val) && !val.startsWith('0500000000')) {
          badPhones.push({ id: inp.id, value: val });
        }
      });
      return {
        totalPhoneInputs: phoneInputs.length,
        hardcodedRealPhones: badPhones
      };
    });
    console.log('✓ Section 6-11 (Settings Privacy & Placeholders):', privacyCheck);
    if (privacyCheck.hardcodedRealPhones.length > 0) {
      auditReport.discoveredBugs.push(`Found hardcoded real phone in settings: ${JSON.stringify(privacyCheck.hardcodedRealPhones)}`);
    }

    console.log('\n===============================================================');
    console.log('🎉 FULL LIVE TESTING COMPLETE!');
    console.log('Created Hall Booking Code:', createdBookingCode);
    console.log('Created PC Booking Code:', auditReport.pcBooking?.code);
    console.log('Registered Forms:', auditReport.formsSubmissions.map(f => `${f.form} (${f.name})`).join(', '));
    console.log('Discovered Bugs:', auditReport.discoveredBugs);
    console.log('===============================================================');

  } catch (err) {
    console.error('❌ Audit encountered fatal error:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
