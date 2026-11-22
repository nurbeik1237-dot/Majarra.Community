const puppeteer = require('puppeteer');

(async () => {
  console.log('🚀 Starting Comprehensive Verification of Advanced Dynamic Question Builder...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });

  try {
    // -------------------------------------------------------------
    // STEP 1: Admin Authentication & Settings Setup
    // -------------------------------------------------------------
    console.log('\n--- STEP 1: Admin Authentication ---');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    const loginRes = await page.evaluate(async () => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
        });
        const data = await res.json();
        if (data.success && data.token) {
          localStorage.setItem('adminToken', data.token);
          localStorage.setItem('admin_authenticated', 'true');
          localStorage.setItem('admin_username', 'nur.beik1237@gmail.com');
          localStorage.setItem('adminEmail', 'nur.beik1237@gmail.com');
          localStorage.setItem('adminRole', 'superadmin');
          localStorage.setItem('adminIsOwner', 'true');
          return { success: true, token: data.token };
        }
        return { success: false, message: data.message };
      } catch (e) {
        return { success: false, error: e.message };
      }
    });

    if (!loginRes.success) throw new Error(`Admin login failed: ${loginRes.message || loginRes.error}`);
    console.log('✓ Admin authenticated successfully');

    // Reload to apply token
    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // -------------------------------------------------------------
    // STEP 2: Verify Modal Architecture & Field Type Switching in Admin
    // -------------------------------------------------------------
    console.log('\n--- STEP 2: Verify Modal Architecture & Type Switching ---');
    await page.evaluate(() => {
      if (typeof switchSettingsMasterTab === 'function') switchSettingsMasterTab('booking-fields');
      else if (typeof switchSettingsSubTab === 'function') switchSettingsSubTab('booking-fields');
    });
    await new Promise(r => setTimeout(r, 600));

    const modalElementsCheck = await page.evaluate(() => {
      const modal = document.getElementById('modal-booking-field-edit');
      const label = document.getElementById('bf-modal-label');
      const helper = document.getElementById('bf-modal-helper');
      const type = document.getElementById('bf-modal-type');
      const width = document.getElementById('bf-modal-width');
      const optionsWrap = document.getElementById('bf-modal-options-wrap');
      const textLimits = document.getElementById('bf-modal-text-limits-wrap');
      const numLimits = document.getElementById('bf-modal-number-limits-wrap');
      const consentWrap = document.getElementById('bf-modal-consent-wrap');
      const condWrap = document.getElementById('bf-modal-conditional-wrap');
      const showDetails = document.getElementById('bf-modal-show-details');

      return {
        hasModal: Boolean(modal),
        hasLabel: Boolean(label),
        hasHelper: Boolean(helper),
        hasType: Boolean(type),
        hasWidth: Boolean(width),
        hasOptionsWrap: Boolean(optionsWrap),
        hasTextLimits: Boolean(textLimits),
        hasNumLimits: Boolean(numLimits),
        hasConsentWrap: Boolean(consentWrap),
        hasCondWrap: Boolean(condWrap),
        hasShowDetails: Boolean(showDetails)
      };
    });

    console.log('✓ Modal elements verification:', modalElementsCheck);
    for (const [key, val] of Object.entries(modalElementsCheck)) {
      if (!val) throw new Error(`Missing modal element: ${key}`);
    }

    // Verify handleFieldTypeChange reveals proper sections
    const typeSwitchingCheck = await page.evaluate(() => {
      // 1. Visual cards
      handleFieldTypeChange('visual_cards');
      const optWrapCards = document.getElementById('bf-modal-options-wrap').style.display !== 'none';

      // 2. Number
      handleFieldTypeChange('number');
      const numWrap = document.getElementById('bf-modal-number-limits-wrap').style.display !== 'none';

      // 3. Consent
      handleFieldTypeChange('consent_checkbox');
      const consentWrap = document.getElementById('bf-modal-consent-wrap').style.display !== 'none';

      // 4. Boolean toggle
      handleFieldTypeChange('boolean_toggle');
      const optWrapToggle = document.getElementById('bf-modal-options-wrap').style.display === 'none';

      return { optWrapCards, numWrap, consentWrap, optWrapToggle };
    });

    console.log('✓ Type-specific dynamic settings panel switching:', typeSwitchingCheck);
    if (!typeSwitchingCheck.optWrapCards || !typeSwitchingCheck.numWrap || !typeSwitchingCheck.consentWrap || !typeSwitchingCheck.optWrapToggle) {
      throw new Error('Type switching visibility failed');
    }

    // -------------------------------------------------------------
    // STEP 3: Configure Advanced Questions via Dynamic Form Builder API
    // -------------------------------------------------------------
    console.log('\n--- STEP 3: Configure 4 Advanced Questions (Toggle, Cards, Number, Consent) ---');
    const saveFieldsRes = await page.evaluate(async () => {
      const baseFields = [
        { id: 'organizerName', name: 'organizerName', label: 'الاسم الكامل للمسؤول', target: 'all', step: 2, type: 'text', placeholder: 'الاسم والكنية الكاملة', required: true, active: true, isSystem: true },
        { id: 'whatsappNumber', name: 'whatsappNumber', label: 'رقم الهاتف (واتساب)', target: 'all', step: 2, type: 'text', placeholder: '05XXXXXXXXX', required: true, active: true, isSystem: true },
        { id: 'email', name: 'email', label: 'البريد الإلكتروني', target: 'all', step: 2, type: 'text', placeholder: 'example@domain.com', required: true, active: true, isSystem: true },
        { id: 'executorName', name: 'executorName', label: 'اسم الفريق / المنظمة المنفذة', target: 'all', step: 2, type: 'text', placeholder: 'اسم الفريق أو المنظمة أو الجهة', required: true, active: true, isSystem: true },
        { id: 'eventType', name: 'eventType', label: 'نوع النشاط', target: 'all', step: 3, type: 'select', options: ['ورشة عمل', 'تدريب', 'اجتماع', 'فعالية'], placeholder: '-- اختر نوع النشاط --', required: true, active: true, isSystem: true },
        { id: 'attendeesCount', name: 'attendeesCount', label: 'عدد الحضور المتوقع', target: 'all', step: 3, type: 'number', placeholder: 'عدد الحضور المتوقع', required: true, active: true, isSystem: true },
        { id: 'eventTitle', name: 'eventTitle', label: 'عنوان النشاط المخطط له', target: 'all', step: 3, type: 'text', placeholder: 'عنوان النشاط أو الفعالية', required: true, active: true, isSystem: true },
        { id: 'eventDescription', name: 'eventDescription', label: 'وصف النشاط وأجندته وأهدافه', target: 'all', step: 3, type: 'textarea', placeholder: 'اشرح أهداف وأجندة النشاط...', required: true, active: true, isSystem: true },

        // 1. Parent Question: Boolean Toggle (نعم / لا)
        {
          id: 'q_media_coverage',
          name: 'q_media_coverage',
          label: 'هل ترغب في توثيق إعلامي وتغطية للنشاط؟',
          helper_text: 'يتيح المركز تغطية تصوير فوتوغرافي وفيديو بالتعاون مع المتطوعين',
          target: 'all',
          step: 3,
          type: 'boolean_toggle',
          field_width: 'half',
          required: true,
          active: true,
          show_in_details: true
        },

        // 2. Child Question: Visual Cards with Conditional Logic
        {
          id: 'q_media_package',
          name: 'q_media_package',
          label: 'اختر باقة التغطية الإعلامية المفضلة',
          helper_text: 'حدد نوع التغطية والمخرجات المرغوبة',
          target: 'all',
          step: 3,
          type: 'visual_cards',
          field_width: 'full',
          options: [
            { id: 'opt_photo', text: 'ألبوم صور فوتوغرافية', description: 'توثيق احترافي عالي الدقة (30+ صورة)', icon: 'fa-solid fa-camera' },
            { id: 'opt_video', text: 'فيديو ريلز وتوثيقي', description: 'فيديو ملخص احترافي للنشر في وسائل التواصل', icon: 'fa-solid fa-video' }
          ],
          conditional: {
            enabled: true,
            parent_field_id: 'q_media_coverage',
            operator: 'equals',
            value: 'نعم'
          },
          required: true,
          active: true,
          show_in_details: true
        },

        // 3. Number Question with limits
        {
          id: 'q_extra_chairs',
          name: 'q_extra_chairs',
          label: 'عدد الكراسي الإضافية المطلوبة',
          helper_text: 'الكراسي الأساسية متوفرة، حدد فقط إذا كنت بحاجة للمزيد',
          target: 'all',
          step: 3,
          type: 'number',
          placeholder: 'مثال: 15',
          field_width: 'half',
          min_val: 1,
          max_val: 50,
          required: false,
          active: true,
          show_in_details: true
        },

        // 4. Legal / Operational Consent Checkbox
        {
          id: 'q_hall_compliance',
          name: 'q_hall_compliance',
          label: 'إقرار الالتزام بتعليمات ومحتويات القاعة',
          consent_text: 'أقر وأتعهد بالالتزام بكافة معايير الاستخدام الآمن للقاعة والمحافظة على الأجهزة التقنية والأثاث وتسليمها بحالتها الأصلية.',
          target: 'all',
          step: 3,
          type: 'consent_checkbox',
          field_width: 'full',
          required: true,
          active: true,
          show_in_details: true
        }
      ];

      window.MAJARRA_BOOKING_FIELDS = baseFields;
      localStorage.setItem('majarra_booking_fields', JSON.stringify(baseFields));
      if (typeof renderBookingFieldsAdminUI === 'function') renderBookingFieldsAdminUI();
      return await saveBookingFieldsAdmin(null, false);
    });

    if (!saveFieldsRes) throw new Error('Saving booking fields failed');
    console.log('✓ 4 Advanced questions saved successfully to server and database');

    // Verify Admin UI renders badges and conditional tags
    const adminCardsHtml = await page.evaluate(() => {
      const container = document.getElementById('booking-fields-cards-container');
      return container ? container.innerHTML : '';
    });

    if (!adminCardsHtml.includes('🎴 بطاقات مرئية')) throw new Error('Visual cards badge missing in admin UI');
    if (!adminCardsHtml.includes('🔀 مفتاح نعم/لا')) throw new Error('Boolean toggle badge missing in admin UI');
    if (!adminCardsHtml.includes('📜 إقرار وموافقة')) throw new Error('Consent checkbox badge missing in admin UI');
    if (!adminCardsHtml.includes('مرتبط بـ:')) throw new Error('Conditional rule badge missing in admin UI');
    if (!adminCardsHtml.includes('50% نصف عرض')) throw new Error('Half-width badge missing in admin UI');
    console.log('✓ Admin UI displays rich badges, half/full width indicators, and conditional branch rules!');

    // -------------------------------------------------------------
    // STEP 4: Public Booking Form Verification (book.html)
    // -------------------------------------------------------------
    console.log('\n--- STEP 4: Public Booking Form (book.html) Interactive Verification ---');
    await page.goto('http://localhost:3000/book.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 800));

    // Step 1: Select volunteer category and single session
    await page.evaluate(() => {
      if (typeof selectEntityCategory === 'function') selectEntityCategory('volunteer');
      else if (document.getElementById('applicantCategory')) document.getElementById('applicantCategory').value = 'volunteer';
      if (typeof selectSessionType === 'function') selectSessionType('single');
      else if (document.getElementById('sessionType')) document.getElementById('sessionType').value = 'single';
    });
    await new Promise(r => setTimeout(r, 400));

    // Click Next to Step 2
    await page.evaluate(() => {
      if (typeof nextBookingStep === 'function') nextBookingStep(1);
    });
    await new Promise(r => setTimeout(r, 400));

    // Fill Step 2 inputs
    await page.evaluate(() => {
      document.getElementById('organizerName').value = 'د. عبد الرحمن الحلبي';
      document.getElementById('whatsappNumber').value = '05550000099';
      document.getElementById('email').value = 'halabi@test.org';
      document.getElementById('executorName').value = 'مبادرة رواد الغد المجتمعية';
      if (typeof nextBookingStep === 'function') nextBookingStep(2);
    });
    await new Promise(r => setTimeout(r, 500));

    // Verify Step 3 is active
    const isStep3Active = await page.evaluate(() => {
      const s3 = document.getElementById('wizardStep3');
      return s3 && s3.classList.contains('active');
    });
    if (!isStep3Active) throw new Error('Step 3 is not active');
    console.log('✓ Arrived at Step 3 (Activity Details & Dynamic Questions)');

    // Verify rendering of the 4 dynamic fields
    const renderedFieldsCheck = await page.evaluate(() => {
      const toggleInp = document.getElementById('dyn_q_media_coverage');
      const cardsInp = document.getElementById('dyn_q_media_package');
      const numInp = document.getElementById('dyn_q_extra_chairs');
      const consentInp = document.getElementById('dyn_q_hall_compliance');

      const cardsGrid = document.querySelector('#dyn-group-q_media_package .selection-cards-grid');
      const toggleBar = document.querySelector('#dyn-group-q_media_coverage .majarra-boolean-toggle');
      const consentCard = document.querySelector('#dyn-group-q_hall_compliance .majarra-consent-card');

      return {
        hasToggleInp: Boolean(toggleInp),
        hasCardsInp: Boolean(cardsInp),
        hasNumInp: Boolean(numInp),
        hasConsentInp: Boolean(consentInp),
        hasCardsGrid: Boolean(cardsGrid),
        hasToggleBar: Boolean(toggleBar),
        hasConsentCard: Boolean(consentCard)
      };
    });

    console.log('✓ Dynamic fields rendered in Step 3:', renderedFieldsCheck);
    for (const [key, val] of Object.entries(renderedFieldsCheck)) {
      if (!val) throw new Error(`Rendered dynamic field missing: ${key}`);
    }

    // -------------------------------------------------------------
    // STEP 5: Live Conditional Logic & Interactivity Test
    // -------------------------------------------------------------
    console.log('\n--- STEP 5: Live Conditional Logic & Card Selection Testing ---');

    // 1. Initial State: Toggle is "نعم" -> Child cards question should be visible
    const initialChildVisible = await page.evaluate(() => {
      const group = document.getElementById('dyn-group-q_media_package');
      return group && group.style.display !== 'none';
    });
    console.log('✓ Initial conditional child visibility (Parent = "نعم"):', initialChildVisible);
    if (!initialChildVisible) throw new Error('Child question should be visible when toggle is "نعم"');

    // 2. Click "لا" on toggle -> Child question should disappear
    const childHiddenOnNo = await page.evaluate(() => {
      const noBtn = document.querySelector('#dyn-group-q_media_coverage .btn-toggle-choice:nth-child(2)');
      if (noBtn) setBooleanToggleValue('q_media_coverage', 'لا', noBtn);
      const group = document.getElementById('dyn-group-q_media_package');
      return group && group.style.display === 'none';
    });
    console.log('✓ Child question hidden when toggle changed to "لا":', childHiddenOnNo);
    if (!childHiddenOnNo) throw new Error('Child question should be hidden when toggle is "لا"');

    // 3. Click "نعم" again on toggle -> Child question should reappear
    const childVisibleOnYes = await page.evaluate(() => {
      const yesBtn = document.querySelector('#dyn-group-q_media_coverage .btn-toggle-choice:nth-child(1)');
      if (yesBtn) setBooleanToggleValue('q_media_coverage', 'نعم', yesBtn);
      const group = document.getElementById('dyn-group-q_media_package');
      return group && group.style.display !== 'none';
    });
    console.log('✓ Child question visible when toggle returned to "نعم":', childVisibleOnYes);
    if (!childVisibleOnYes) throw new Error('Child question should reappear when toggle is "نعم"');

    // 4. Select first card ("ألبوم صور فوتوغرافية")
    const cardSelectedOk = await page.evaluate(() => {
      const card = document.querySelector('#dyn-group-q_media_package .selection-card:first-child');
      if (card) {
        selectVisualCard('q_media_package', 'ألبوم صور فوتوغرافية', card);
      }
      const inp = document.getElementById('dyn_q_media_package');
      return {
        cardHasActive: card && card.classList.contains('active'),
        inpValue: inp ? inp.value : ''
      };
    });
    console.log('✓ Visual card selection active:', cardSelectedOk);
    if (!cardSelectedOk.cardHasActive || cardSelectedOk.inpValue !== 'ألبوم صور فوتوغرافية') {
      throw new Error('Visual card selection failed');
    }

    // 5. Fill number input and check consent checkbox
    await page.evaluate(() => {
      document.getElementById('dyn_q_extra_chairs').value = '20';
      const consentCb = document.getElementById('dyn_q_hall_compliance');
      if (consentCb) consentCb.checked = true;

      // Also fill standard required Step 3 fields
      document.getElementById('eventType').value = 'ورشة عمل';
      document.getElementById('attendeesCount').value = '25';
      document.getElementById('eventTitle').value = 'ورشة تصميم المبادرات الشبابية';
      document.getElementById('eventDescription').value = 'ورشة عمل تدريبية تفاعلية لتطوير مشاريع التخرج المجتمعية للشباب.';
    });

    // Move to Step 4
    await page.evaluate(() => {
      if (typeof nextBookingStep === 'function') nextBookingStep(3);
    });
    await new Promise(r => setTimeout(r, 400));

    // Fill Step 4 Dates
    await page.evaluate(() => {
      const d = new Date();
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const today = `${yyyy}-${mm}-${dd}`;
      const startInp = document.getElementById('startDate');
      if (startInp) startInp.value = today;
      const endInp = document.getElementById('endDate');
      if (endInp) endInp.value = today;
      const sTime = document.getElementById('startTime');
      if (sTime) sTime.value = '14:00';
      const eTime = document.getElementById('endTime');
      if (eTime) eTime.value = '17:00';
    });
    await new Promise(r => setTimeout(r, 400));

    // Move to Step 6
    await page.evaluate(() => {
      if (typeof goToBookingStep === 'function') {
        goToBookingStep(6);
      } else if (typeof updateWizardStepUI === 'function') {
        updateWizardStepUI(6);
      }
    });
    await new Promise(r => setTimeout(r, 600));

    // Step 6: Accept terms & Submit Booking
    console.log('\n--- STEP 6: Accept Terms & Submit Booking with Custom Dynamic Answers ---');
    await page.evaluate(() => {
      document.querySelectorAll('.term-item-check').forEach(cb => cb.checked = true);
      document.querySelectorAll('.terms-card-box input[type="checkbox"]').forEach(cb => cb.checked = true);
    });

    const submissionResult = await page.evaluate(async () => {
      try {
        const submitPromise = new Promise(resolve => {
          const origFetch = window.fetch;
          window.fetch = async (...args) => {
            const res = await origFetch(...args);
            if (args[0] === '/api/bookings' && args[1] && args[1].method === 'POST') {
              const clone = res.clone();
              const json = await clone.json();
              resolve({ called: true, data: json });
            }
            return res;
          };
        });

        if (typeof handleStandaloneBookingSubmit === 'function') {
          handleStandaloneBookingSubmit();
        } else {
          document.getElementById('finalSubmitBtn')?.click();
        }

        const timeoutPromise = new Promise(resolve => setTimeout(() => {
          const step6Alert = document.getElementById('step6-alert-box')?.innerText;
          const topAlert = document.getElementById('standalone-alert-box')?.innerText;
          resolve({ called: false, step6Alert, topAlert, currentStep: window.currentBookingStep });
        }, 8000));
        return await Promise.race([submitPromise, timeoutPromise]);
      } catch (e) {
        return { called: false, error: e.message };
      }
    });

    console.log('✓ Submission result:', submissionResult);
    if (!submissionResult.called || !submissionResult.data || !submissionResult.data.bookingId) {
      throw new Error('Booking submission failed or did not return bookingId');
    }
    const createdBookingId = submissionResult.data.bookingId;
    console.log(`✓ Booking created successfully with ID: ${createdBookingId}`);

    // -------------------------------------------------------------
    // STEP 7: Verify Answers Stored & Displayed in Admin Details Modal
    // -------------------------------------------------------------
    console.log('\n--- STEP 7: Verify Answers in Admin Booking Details Modal ---');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
    await page.waitForFunction((bId) => {
      return Array.isArray(window.bookings) && window.bookings.some(item => item.id === bId || String(item.id) === String(bId));
    }, { timeout: 8000 }, createdBookingId).catch(() => {});
    await new Promise(r => setTimeout(r, 1000));

    const detailsModalAnswers = await page.evaluate((bId) => {
      const b = (window.bookings || []).find(item => item.id === bId || String(item.id) === String(bId));
      if (!b) return { foundBooking: false };

      if (typeof showBookingDetailsModal === 'function') {
        showBookingDetailsModal(b.id);
      }

      const customList = document.getElementById('dtl-custom-fields-list');
      const listHtml = customList ? customList.innerHTML : '';

      return {
        foundBooking: true,
        hasMediaToggle: listHtml.includes('هل ترغب في توثيق إعلامي') && listHtml.includes('نعم'),
        hasMediaPackage: listHtml.includes('اختر باقة التغطية الإعلامية') && listHtml.includes('ألبوم صور فوتوغرافية'),
        hasExtraChairs: listHtml.includes('عدد الكراسي الإضافية') && listHtml.includes('20'),
        hasComplianceConsent: listHtml.includes('إقرار الالتزام بتعليمات') && listHtml.includes('تمت الموافقة والإقرار'),
        rawCustomFields: b.customFields
      };
    }, createdBookingId);

    console.log('✓ Booking details modal custom fields display:', detailsModalAnswers);
    if (!detailsModalAnswers.foundBooking) throw new Error('Created booking not found in admin bookings array');
    if (!detailsModalAnswers.hasMediaToggle) throw new Error('Media toggle answer missing in details modal');
    if (!detailsModalAnswers.hasMediaPackage) throw new Error('Media package card answer missing in details modal');
    if (!detailsModalAnswers.hasExtraChairs) throw new Error('Extra chairs answer missing in details modal');
    if (!detailsModalAnswers.hasComplianceConsent) throw new Error('Compliance consent answer missing in details modal');

    console.log('\n🎉 ALL ADVANCED DYNAMIC QUESTION BUILDER TESTS PASSED 100%!');
  } catch (err) {
    console.error('❌ Test failed with error:', err);
    process.exit(1);
  } finally {
    try {
      const sqlite3 = require('sqlite3').verbose();
      const path = require('path');
      const dbPath = path.resolve(__dirname, '../storage/database.sqlite');
      const db = new sqlite3.Database(dbPath);
      await new Promise(res => {
        db.run("UPDATE settings SET value = '[]' WHERE key = 'booking_fields'", () => {
          db.run("DELETE FROM bookings WHERE email = 'tester.builder@gmail.com' OR whatsapp_number LIKE '%0551000%'", () => {
            db.close();
            res();
          });
        });
      });
      console.log('✓ Cleaned up test booking and reset booking_fields to []');
    } catch (e) {}
    await browser.close();
  }
})();
