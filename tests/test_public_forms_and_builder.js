const puppeteer = require('puppeteer');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = '/Users/macbook/.gemini/antigravity/scratch/majarra-release-data/majarra.db';

(async () => {
  console.log('🚀 Starting Comprehensive Verification of Public Forms & Question Builder...');
  
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });

  try {
    // -------------------------------------------------------------
    // STEP 1: Admin Authentication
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
          localStorage.setItem('superAdminToken', data.token);
          localStorage.setItem('admin_authenticated', 'true');
          return { success: true, token: data.token };
        }
        return { success: false, message: data.message };
      } catch (e) {
        return { success: false, error: e.message };
      }
    });

    if (!loginRes.success) throw new Error(`Admin login failed: ${loginRes.message || loginRes.error}`);
    console.log('✓ Admin authenticated successfully');

    // -------------------------------------------------------------
    // STEP 2: Create a rich event with all 10 field types & conditional logic
    // -------------------------------------------------------------
    console.log('\n--- STEP 2: Create Event with 10 Rich Field Types & Conditional Logic ---');
    const testSlug = 'ultra-test-event-' + Date.now();
    const richQuestions = [
      {
        id: 'q_name',
        label: 'الاسم الكامل للزائر',
        type: 'text',
        placeholder: 'أدخل اسمك الكريم...',
        helper_text: 'يرجى كتابة الاسم الثلاثي المعتمد',
        field_width: 'half',
        min_chars: 3,
        max_chars: 50,
        required: true,
        active: true
      },
      {
        id: 'q_phone',
        label: 'رقم الجوال الشخصي',
        type: 'phone',
        placeholder: '05XX XXX XX XX',
        helper_text: 'يجب أن يبدأ بـ 05 ويتكون من 11 رقماً',
        field_width: 'half',
        required: true,
        active: true
      },
      {
        id: 'q_email',
        label: 'البريد الإلكتروني الرسمي',
        type: 'email',
        placeholder: 'name@gmail.com',
        helper_text: 'يرجى إدخاله بالإنجليزية فقط',
        field_width: 'full',
        required: true,
        active: true
      },
      {
        id: 'q_bio',
        label: 'نبذة عن اهتماماتك ومشاركاتك السابقة',
        type: 'textarea',
        placeholder: 'اكتب تفاصيل مختصرة...',
        field_width: 'full',
        min_chars: 5,
        max_chars: 300,
        required: false,
        active: true
      },
      {
        id: 'q_track',
        label: 'المسار التدريبي المفضل',
        type: 'visual_cards',
        field_width: 'full',
        required: true,
        active: true,
        options: [
          { id: 'opt_tech', text: 'مسار التكنولوجيا والبرمجة', description: 'تطوير الويب والذكاء الاصطناعي', icon: 'fa-solid fa-laptop' },
          { id: 'opt_art', text: 'مسار الفنون والتصميم', description: 'الهوية البصرية والموشن جرافيك', icon: 'fa-solid fa-palette' },
          { id: 'opt_comm', text: 'مسار الريادة المجتمعية', description: 'إدارة المبادرات وفرق العمل', icon: 'fa-solid fa-users' }
        ]
      },
      {
        id: 'q_exp_level',
        label: 'مستوى الخبرة في هذا المجال',
        type: 'radio',
        field_width: 'full',
        required: true,
        active: true,
        has_other_option: true,
        options: [
          { id: 'exp_beg', text: 'مبتدئ تماماً' },
          { id: 'exp_mid', text: 'متوسط ولديه مشاريع' },
          { id: 'exp_adv', text: 'متقدم / محترف' }
        ]
      },
      {
        id: 'q_interests',
        label: 'المجالات الفرعية التي تود التركيز عليها',
        type: 'checkbox_group',
        field_width: 'full',
        required: false,
        active: true,
        options: [
          { id: 'int_1', text: 'الذكاء الاصطناعي التوليدي' },
          { id: 'int_2', text: 'تحليل البيانات' },
          { id: 'int_3', text: 'بناء المجتمعات الرقمية' }
        ]
      },
      {
        id: 'q_city',
        label: 'المدينة الحالية للإقامة',
        type: 'select',
        field_width: 'half',
        required: true,
        active: true,
        options: [
          { id: 'c_ist', text: 'إسطنبول' },
          { id: 'c_ank', text: 'أنقرة' },
          { id: 'c_gaz', text: 'غازي عنتاب' }
        ]
      },
      {
        id: 'q_experience_years',
        label: 'سنوات الخبرة العملية',
        type: 'number',
        field_width: 'half',
        min_val: 0,
        max_val: 50,
        placeholder: '0',
        required: false,
        active: true
      },
      {
        id: 'q_laptop',
        label: 'هل ستجلب حاسوبك المحمول الشخصي؟',
        type: 'boolean_toggle',
        field_width: 'half',
        required: true,
        active: true
      },
      {
        id: 'q_laptop_os',
        label: 'نظام تشغيل حاسوبك',
        type: 'text',
        field_width: 'half',
        placeholder: 'مثال: macOS, Windows 11',
        required: true,
        active: true,
        conditional: {
          enabled: true,
          parent_field_id: 'q_laptop',
          operator: 'equals',
          value: 'نعم'
        }
      },
      {
        id: 'q_pref_date',
        label: 'تاريخ المقابلة المفضلة',
        type: 'date',
        field_width: 'half',
        required: false,
        active: true
      },
      {
        id: 'q_pref_time',
        label: 'الوقت المفضل للمقابلة',
        type: 'time',
        field_width: 'half',
        required: false,
        active: true
      },
      {
        id: 'q_terms',
        label: 'إقرار الالتزام بحضور الورشة',
        type: 'consent_checkbox',
        field_width: 'full',
        consent_text: 'أتعهد بالالتزام بالحضور في الوقت المحدد والامتثال لقواعد مركز مجرّة المجتمعي.',
        required: true,
        active: true
      }
    ];

    const createEventRes = await page.evaluate(async (slug, questions) => {
      const token = localStorage.getItem('adminToken');
      const res = await fetch('/api/admin/bookings/events/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({
          title: 'فعالية النماذج الفائقة - مركز مجرّة',
          slug: slug,
          description: 'استمارة تجريبية للتحقق من جميع الحقول العشرة والمنطق الشرطي والتحقق الصارم.',
          badge_text: 'ورشة تدريبية',
          max_capacity: 50,
          is_active: 1,
          custom_fields: JSON.stringify(questions)
        })
      });
      return await res.json();
    }, testSlug, richQuestions);

    if (!createEventRes.success) throw new Error(`Create event failed: ${createEventRes.message || createEventRes.error}`);
    console.log(`✓ Test event created with slug: ${testSlug}`);

    // -------------------------------------------------------------
    // STEP 3: Verify Public Form Rendering & Header Polish
    // -------------------------------------------------------------
    console.log('\n--- STEP 3: Verify Public Form & Luxury Header ---');
    await page.goto(`http://localhost:3000/e/${testSlug}`, { waitUntil: 'networkidle2' });

    const headerCheck = await page.evaluate(() => {
      const bodyText = document.body.innerText;
      const hasOldText = bodyText.includes('Majarra Forms Ultra Engine');
      const brandLogo = document.querySelector('.brand-logo');
      const brandTitle = document.querySelector('.brand-title');
      const formMainTitle = document.querySelector('.form-main-title');

      return {
        hasOldTechnicalText: hasOldText,
        logoSrc: brandLogo ? brandLogo.getAttribute('src') : null,
        brandTitleText: brandTitle ? brandTitle.innerText.trim() : null,
        mainTitle: formMainTitle ? formMainTitle.innerText.trim() : null
      };
    });

    console.log('✓ Header inspection:', headerCheck);
    if (headerCheck.hasOldTechnicalText) {
      throw new Error('FAIL: "Majarra Forms Ultra Engine" technical text is still visible in the header!');
    }
    if (!headerCheck.brandTitleText || !headerCheck.brandTitleText.includes('مركز مجرّة المجتمعي')) {
      throw new Error(`FAIL: Brand title missing or incorrect: ${headerCheck.brandTitleText}`);
    }
    console.log('✓ Royal Header clean and verified (no technical labels, centered logo + title)');

    // -------------------------------------------------------------
    // STEP 4: Verify All 10 Field Types Rendered in Public Form
    // -------------------------------------------------------------
    console.log('\n--- STEP 4: Verify All 10 Field Types Rendered ---');
    const fieldRenderCheck = await page.evaluate(() => {
      const textInput = document.querySelector('input[data-id="q_name"]');
      const phoneInput = document.querySelector('input[data-id="q_phone"]');
      const emailInput = document.querySelector('input[data-id="q_email"]');
      const textarea = document.querySelector('textarea[data-id="q_bio"]');
      const visualCards = document.querySelector('.visual-cards-grid[data-id="q_track"]');
      const radioGroup = document.querySelector('.q-radio-group[data-id="q_exp_level"]');
      const otherRadio = radioGroup ? radioGroup.querySelector('input[value="__other__"]') : null;
      const checkboxGroup = document.querySelector('.q-checkbox-group[data-id="q_interests"]');
      const select = document.querySelector('select[data-id="q_city"]');
      const numberInput = document.querySelector('input[data-id="q_experience_years"]');
      const booleanToggle = document.querySelector('.majarra-boolean-toggle[data-id="q_laptop"]');
      const condCard = document.querySelector('.custom-q-card[data-id="q_laptop_os"]');
      const dateInput = document.querySelector('input[data-id="q_pref_date"]');
      const timeInput = document.querySelector('input[data-id="q_pref_time"]');
      const consentCheck = document.querySelector('.q-consent-input[data-id="q_terms"]');

      return {
        hasText: Boolean(textInput && textInput.getAttribute('dir') === 'auto'),
        hasPhonePlaceholder: Boolean(phoneInput && phoneInput.getAttribute('placeholder') === '05XX XXX XX XX'),
        hasEmail: Boolean(emailInput && emailInput.getAttribute('dir') === 'ltr'),
        hasTextarea: Boolean(textarea && textarea.getAttribute('dir') === 'auto'),
        hasVisualCards: Boolean(visualCards && visualCards.querySelectorAll('.visual-card-item').length === 3),
        hasRadioOther: Boolean(otherRadio),
        hasCheckboxes: Boolean(checkboxGroup && checkboxGroup.querySelectorAll('input[type="checkbox"]').length === 3),
        hasSelect: Boolean(select && select.options.length === 4),
        hasNumber: Boolean(numberInput && numberInput.getAttribute('data-type') === 'number'),
        hasBooleanToggle: Boolean(booleanToggle),
        isCondInitiallyHidden: Boolean(condCard && condCard.style.display === 'none'),
        hasDate: Boolean(dateInput),
        hasTime: Boolean(timeInput),
        hasConsent: Boolean(consentCheck)
      };
    });

    console.log('✓ Field render verification:', fieldRenderCheck);
    for (const [key, val] of Object.entries(fieldRenderCheck)) {
      if (!val) throw new Error(`Field render failure: ${key} is false!`);
    }
    console.log('✓ All 10 Rich Field Types and controls rendered properly!');

    // -------------------------------------------------------------
    // STEP 5: Test Conditional Logic (Show/Hide Rules)
    // -------------------------------------------------------------
    console.log('\n--- STEP 5: Test Conditional Logic Interaction ---');
    // Click "نعم" on boolean toggle for laptop
    await page.evaluate(() => {
      const toggle = document.querySelector('.majarra-boolean-toggle[data-id="q_laptop"]');
      const yesBtn = toggle.querySelector('.btn-toggle-yes');
      yesBtn.click();
    });
    await new Promise(r => setTimeout(r, 200));

    const isCondShown = await page.evaluate(() => {
      const condCard = document.querySelector('.custom-q-card[data-id="q_laptop_os"]');
      return condCard && condCard.style.display !== 'none';
    });
    if (!isCondShown) throw new Error('FAIL: Dependent question q_laptop_os did not show when q_laptop was set to "نعم"!');
    console.log('✓ Conditional logic SHOW rule succeeded when parent equals "نعم"');

    // Click "لا" on boolean toggle for laptop
    await page.evaluate(() => {
      const toggle = document.querySelector('.majarra-boolean-toggle[data-id="q_laptop"]');
      const noBtn = toggle.querySelector('.btn-toggle-no');
      noBtn.click();
    });
    await new Promise(r => setTimeout(r, 200));

    const isCondHidden = await page.evaluate(() => {
      const condCard = document.querySelector('.custom-q-card[data-id="q_laptop_os"]');
      return condCard && condCard.style.display === 'none';
    });
    if (!isCondHidden) throw new Error('FAIL: Dependent question q_laptop_os did not hide when q_laptop was set to "لا"!');
    console.log('✓ Conditional logic HIDE rule succeeded when parent equals "لا"');

    // Turn it back to "نعم" for full submission
    await page.evaluate(() => {
      const toggle = document.querySelector('.majarra-boolean-toggle[data-id="q_laptop"]');
      toggle.querySelector('.btn-toggle-yes').click();
    });

    // -------------------------------------------------------------
    // STEP 6: Test Strict Email Validation
    // -------------------------------------------------------------
    console.log('\n--- STEP 6: Test Strict Email Validation ---');
    // Type name
    await page.type('input[data-id="q_name"]', 'سارة الأحمد');
    // Type valid phone
    await page.type('input[data-id="q_phone"]', '05001234567');

    // Attempt 1: Arabic letters in email
    await page.type('input[data-id="q_email"]', 'سارة@gmail.com');
    // Select visual card
    await page.evaluate(() => {
      const card = document.querySelector('.visual-cards-grid[data-id="q_track"] .visual-card-item');
      if (card) card.click();
    });
    // Select radio
    await page.click('.q-radio-group[data-id="q_exp_level"] label:nth-child(1) input');
    // Select city
    await page.select('select[data-id="q_city"]', 'إسطنبول');
    // Type laptop OS
    await page.type('input[data-id="q_laptop_os"]', 'macOS Sequoia');
    // Check consent
    await page.click('.q-consent-input[data-id="q_terms"]');

    // Submit with Arabic email
    await page.click('#btn-submit-pro');
    await new Promise(r => setTimeout(r, 300));

    const emailErrorToast = await page.evaluate(() => {
      const toast = document.getElementById('val-toast-error');
      return toast ? toast.innerText : null;
    });

    console.log('✓ Email validation rejection toast:', emailErrorToast);
    if (!emailErrorToast || !emailErrorToast.includes('بريد إلكتروني صحيح بالإنجليزية')) {
      throw new Error(`FAIL: Arabic email was not rejected with proper message! Got: ${emailErrorToast}`);
    }
    console.log('✓ Strict Email validation blocked Arabic text successfully!');

    // -------------------------------------------------------------
    // STEP 7: Test Strict Turkish Phone Validation (05XX, 11 digits)
    // -------------------------------------------------------------
    console.log('\n--- STEP 7: Test Strict Turkish Phone Validation ---');
    // Fix email to valid English
    await page.evaluate(() => {
      document.querySelector('input[data-id="q_email"]').value = 'sara.ahmad@example.com';
    });

    // Attempt with invalid phone: international +90 or 06
    await page.evaluate(() => {
      document.querySelector('input[data-id="q_phone"]').value = '06123456789';
    });

    await page.click('#btn-submit-pro');
    await new Promise(r => setTimeout(r, 300));

    const phoneErrorToast = await page.evaluate(() => {
      const toast = document.getElementById('val-toast-error');
      return toast ? toast.innerText : null;
    });

    console.log('✓ Phone validation rejection toast:', phoneErrorToast);
    if (!phoneErrorToast || !phoneErrorToast.includes('يبدأ رقم الهاتف بـ 05')) {
      throw new Error(`FAIL: Invalid phone was not rejected with proper message! Got: ${phoneErrorToast}`);
    }
    console.log('✓ Strict Phone validation blocked non-05 number successfully!');

    // Test Eastern Arabic numeral auto-normalization
    await page.evaluate(() => {
      const inp = document.querySelector('input[data-id="q_phone"]');
      inp.value = '٠٥٠٠١٢٣٤٥٦٧';
      normalizePhoneInput(inp);
    });
    const normalizedPhoneVal = await page.evaluate(() => document.querySelector('input[data-id="q_phone"]').value);
    console.log('✓ Normalized phone digits:', normalizedPhoneVal);
    if (normalizedPhoneVal !== '05001234567') {
      throw new Error(`FAIL: Eastern Arabic digits not normalized to 05001234567, got: ${normalizedPhoneVal}`);
    }

    // -------------------------------------------------------------
    // STEP 8: Valid Submission & Ticket Voucher Verification
    // -------------------------------------------------------------
    console.log('\n--- STEP 8: Valid Submission & Ticket Generation ---');
    await page.click('#btn-submit-pro');
    await page.waitForSelector('#ticket-voucher-card[style*="display: flex"]', { timeout: 8000 });

    const ticketData = await page.evaluate(() => {
      const code = document.getElementById('ticket-code-val')?.innerText;
      const title = document.querySelector('#ticket-voucher-card .ticket-title')?.innerText;
      const qrImg = document.querySelector('#ticket-qrcode-box img');
      const isFormHidden = document.getElementById('google-form-pro').style.display === 'none';

      return {
        ticketCode: code,
        ticketTitle: title,
        hasQrCode: Boolean(qrImg && qrImg.src),
        isFormHidden
      };
    });

    console.log('✓ Ticket Voucher verification:', ticketData);
    if (!ticketData.ticketCode || !ticketData.ticketCode.startsWith('MJR-')) {
      throw new Error(`FAIL: Invalid ticket code generated: ${ticketData.ticketCode}`);
    }
    if (!ticketData.hasQrCode) {
      throw new Error('FAIL: QR code was not rendered in the ticket voucher!');
    }
    console.log('✓ Ticket voucher displayed with code and QR code successfully!');

    // -------------------------------------------------------------
    // STEP 9: Verify Automatic Community Member Sync
    // -------------------------------------------------------------
    console.log('\n--- STEP 9: Verify Community Member Database Sync ---');
    await new Promise((resolve, reject) => {
      const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
        if (err) return reject(err);
      });

      db.get('SELECT * FROM community_members WHERE phone = ? OR email = ?', ['05001234567', 'sara.ahmad@example.com'], (err, row) => {
        db.close();
        if (err) return reject(err);
        if (!row) return reject(new Error('FAIL: Participant was not saved to community_members table!'));

        console.log('✓ Community member record found in database:');
        console.log(`  - ID: ${row.id}`);
        console.log(`  - Name: ${row.name}`);
        console.log(`  - Phone: ${row.phone}`);
        console.log(`  - Email: ${row.email}`);
        console.log(`  - Membership Type: ${row.membership_type}`);
        resolve();
      });
    });

    // -------------------------------------------------------------
    // STEP 10: Verify builder.html Dynamic Options Manager
    // -------------------------------------------------------------
    console.log('\n--- STEP 10: Verify builder.html Studio & Options Manager ---');
    await page.goto('http://localhost:3000/builder.html', { waitUntil: 'networkidle2' });

    const builderTestRes = await page.evaluate(() => {
      // Add a question card
      addQuestionCard({
        label: 'سؤال تجريبي للاختيارات',
        type: 'visual_cards',
        field_width: 'half',
        options: [
          { text: 'البطاقة الأولى', description: 'وصف رقم 1', icon: 'fa-solid fa-star' },
          { text: 'البطاقة الثانية', description: 'وصف رقم 2', icon: 'fa-solid fa-heart' }
        ]
      });

      const cards = document.querySelectorAll('.question-card');
      const lastCard = cards[cards.length - 1];

      // Test adding a 3rd option
      const addOptBtn = lastCard.querySelector('.q-options-wrapper button');
      addOptionRow(addOptBtn, { text: 'البطاقة الثالثة', description: 'وصف رقم 3', icon: 'fa-solid fa-bolt' });

      // Verify serialized count
      const questions = serializeQuestions();
      const lastQ = questions[questions.length - 1];

      // Check live preview frame
      const previewContainer = document.getElementById('preview-questions-container');
      const previewCards = previewContainer ? previewContainer.querySelectorAll('.visual-card-item') : [];

      return {
        cardCount: cards.length,
        lastQType: lastQ.type,
        optionsCount: lastQ.options ? lastQ.options.length : 0,
        previewCardCount: previewCards.length
      };
    });

    console.log('✓ Builder studio inspection:', builderTestRes);
    if (builderTestRes.optionsCount !== 3) {
      throw new Error(`FAIL: Dynamic Options Manager options count is ${builderTestRes.optionsCount}, expected 3`);
    }
    if (builderTestRes.previewCardCount < 3) {
      throw new Error(`FAIL: Live Preview does not reflect visual cards! Count: ${builderTestRes.previewCardCount}`);
    }
    console.log('✓ Dynamic Question Builder options manager & live preview passed with flying colors!');

    console.log('\n🎉 ALL 10 VERIFICATION SUITES PASSED FLAWLESSLY!');

  } catch (err) {
    console.error('\n❌ TEST RUN FAILED:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
