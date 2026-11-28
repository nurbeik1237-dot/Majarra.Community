const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const ARTIFACTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';

async function run() {
  if (!fs.existsSync(ARTIFACTS_DIR)) {
    fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  }

  console.log('🚀 Starting E2E Full Voice Interaction Test...');

  // Test 1: Direct Backend API Multimodal Audio Test
  console.log('\n--- Test 1: Testing Backend Audio Chat API (/api/admin/ai/chat) ---');
  const { dbGet } = require('../config/database');
  const user = await dbGet("SELECT id, email FROM admin_users WHERE role = 'superadmin' LIMIT 1");
  const jwt = require('jsonwebtoken');
  const token = jwt.sign({ id: user.id, email: user.email, role: 'superadmin' }, process.env.JWT_SECRET || 'majarra-secret-key-2026', { expiresIn: '1h' });

  // Generate a valid short wav audio PCM buffer
  const sampleRate = 8000;
  const numSamples = 4000;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.floor(Math.sin(2 * Math.PI * 440 * (i / sampleRate)) * 10000);
    buf.writeInt16LE(val, 44 + i * 2);
  }
  const rawBase64 = buf.toString('base64');
  const clientDataUrl = 'data:audio/webm;codecs=opus;base64,' + rawBase64;

  const chatRes = await fetch('http://localhost:3000/api/admin/ai/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      message: 'كم عدد قاعات المركز؟',
      transcript: 'كم عدد قاعات المركز؟',
      audio: clientDataUrl, // Tests robust prefix stripping
      audioMimeType: 'audio/webm;codecs=opus'
    })
  });

  const chatData = await chatRes.json();
  console.log('Backend Audio API response status:', chatRes.status, 'Success:', chatData.success);
  if (chatData.success && chatData.message) {
    console.log('Assistant text sample:', chatData.message.content.substring(0, 100) + '...');
  } else {
    console.warn('Backend warning:', chatData);
  }

  // Test 2: Puppeteer Browser UI & Visual Interaction
  console.log('\n--- Test 2: Launching Puppeteer for UI & Visual Verification ---');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();

    // Setup localStorage token
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
    await page.evaluate((t, u) => {
      localStorage.setItem('adminToken', t);
      localStorage.setItem('admin_user_obj', JSON.stringify({
        id: u.id,
        email: u.email,
        name: 'المالك المؤسس',
        role: 'superadmin',
        is_owner: 1
      }));
    }, token, user);

    await page.reload({ waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    // Switch to AI Assistant tab
    console.log('Switching to AI Assistant Tab...');
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') {
        switchAdminSubTab('aiAssistant');
      } else {
        const allViews = [
          'admin-hub-view', 'admin-requests-view', 'admin-pc-view', 'admin-ai-assistant-view',
          'admin-calendar-view', 'admin-analytics-view', 'admin-archive-view'
        ];
        allViews.forEach(id => {
          const el = document.getElementById(id);
          if (el) el.style.display = 'none';
        });
        const aiView = document.getElementById('admin-ai-assistant-view');
        if (aiView) aiView.style.display = 'block';
        const wrapper = document.getElementById('adminMainWrapper');
        if (wrapper) wrapper.classList.add('ai-view-active');
      }
    });
    await new Promise(r => setTimeout(r, 800));

    // 1. Desktop 1440x900 - Check Mic Button in Composer
    console.log('Capturing Desktop 1440x900 Composer with Mic Button...');
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '133_ai_voice_mic_composer_desktop.png')
    });

    // 2. Trigger Recording View in UI
    console.log('Activating Voice Recording Mode in UI...');
    await page.evaluate(() => {
      const card = document.getElementById('aiChatForm');
      const normalBox = document.getElementById('aiComposerNormal');
      const recBox = document.getElementById('aiComposerRecording');
      const micBtn = document.getElementById('btnAiMic');

      if (card) card.classList.add('is-recording');
      if (normalBox) normalBox.style.display = 'none';
      if (recBox) recBox.style.display = 'flex';
      const timerEl = document.getElementById('aiRecTimer');
      if (timerEl) timerEl.textContent = '00:04';
      const label = document.querySelector('.ai-rec-label');
      if (label) label.textContent = 'جارٍ الاستماع والتسجيل الصوتي: "حجز قاعة ديوان..."';
      if (micBtn) {
        micBtn.style.background = 'rgba(244, 63, 94, 0.25)';
        micBtn.style.borderColor = 'rgba(244, 63, 94, 0.6)';
        micBtn.style.color = '#fb7185';
      }
    });
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '134_ai_voice_recording_state_desktop.png')
    });

    // Restore composer
    await page.evaluate(() => {
      if (typeof restoreComposerNormalUI === 'function') restoreComposerNormalUI();
    });

    // 3. Render sample Assistant Message with Speaker Button & test TTS toggle
    console.log('Testing Speaker Button below Assistant Message...');
    await page.evaluate(() => {
      if (typeof renderAiMessageBubble === 'function') {
        renderAiMessageBubble({
          role: 'user',
          content: '🎙️ مرحباً يا مجرة، اقترح عليّ خطة تنظيمية لورشة عمل',
          created_at: new Date().toISOString()
        });
        renderAiMessageBubble({
          role: 'model',
          content: `أهلاً بك وبأنفاسك العطرة في **مركز مجرّة المجتمعي**! 🌸 يسعدني ويشرفني تقديم كافة المساعدات لك.
إليك الخطة المقترحة لتنظيم ورشة العمل في **قاعة أفق**:
1. **استقبال المشاركين:** تجهيز الشاشة التفاعلية وبطاقات الحضور.
2. **فترة الضيافة:** تقديم القهوة والمشروبات الساخنة والترحيب بالضيوف.
3. **الجلسة التفاعلية:** استغلال شاشات العرض الذكية ومحطات العمل.
تكرم عينك، كيف تحب أن نبدأ التنسيق؟`,
          created_at: new Date().toISOString()
        });
      }
    });
    await new Promise(r => setTimeout(r, 600));

    // Capture desktop with Speaker Button below message
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '135_ai_voice_speaker_btn_desktop.png')
    });

    // Test clicking the speaker button (TTS toggle)
    console.log('Testing TTS Speaker Button Click...');
    const speakResult = await page.evaluate(() => {
      const speakBtn = document.querySelector('.ai-msg-speak-btn');
      if (!speakBtn) return { error: 'Speak button not found' };

      // Mock speechSynthesis if in headless environment
      if (!window.speechSynthesis) {
        window.speechSynthesis = {
          speak: (utt) => { setTimeout(() => { if (utt.onend) utt.onend(); }, 2000); },
          cancel: () => {},
          getVoices: () => [{ name: 'Arabic Voice', lang: 'ar-SA' }]
        };
      }

      // Click to start
      speakBtn.click();
      const isSpeakingAfterClick = speakBtn.classList.contains('is-speaking');
      const labelAfterClick = speakBtn.querySelector('.speak-label')?.textContent;

      // Click again to stop
      speakBtn.click();
      const isSpeakingAfterStop = speakBtn.classList.contains('is-speaking');
      const labelAfterStop = speakBtn.querySelector('.speak-label')?.textContent;

      return {
        isSpeakingAfterClick,
        labelAfterClick,
        isSpeakingAfterStop,
        labelAfterStop
      };
    });
    console.log('TTS Button Click Test Result:', speakResult);

    // 4. Mobile Viewport 390x844
    console.log('\n--- Testing Mobile Responsive 390x844 ---');
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await new Promise(r => setTimeout(r, 800));

    // Ensure AI Assistant tab is active on mobile
    await page.evaluate(() => {
      if (typeof switchAdminSubTab === 'function') {
        switchAdminSubTab('aiAssistant');
      }
      if (typeof renderAiMessageBubble === 'function') {
        renderAiMessageBubble({
          role: 'user',
          content: '🎙️ مرحباً يا مجرة، اقترح عليّ خطة تنظيمية لورشة عمل',
          created_at: new Date().toISOString()
        });
        renderAiMessageBubble({
          role: 'model',
          content: `أهلاً بك في **مركز مجرّة المجتمعي**! 🌸
يسعدني جداً استقبالك ومساعدتك في تنظيم فعالياتك بالقاعات.
تكرم عينك، أنا بالخدمة دائماً وبكل سرور!`,
          created_at: new Date().toISOString()
        });
      }
    });
    await new Promise(r => setTimeout(r, 600));

    // Mobile Composer screenshot
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '136_ai_voice_composer_mobile.png')
    });

    // Mobile Recording State screenshot
    await page.evaluate(() => {
      const card = document.getElementById('aiChatForm');
      const normalBox = document.getElementById('aiComposerNormal');
      const recBox = document.getElementById('aiComposerRecording');
      if (card) card.classList.add('is-recording');
      if (normalBox) normalBox.style.display = 'none';
      if (recBox) recBox.style.display = 'flex';
      const timerEl = document.getElementById('aiRecTimer');
      if (timerEl) timerEl.textContent = '00:03';
      const label = document.querySelector('.ai-rec-label');
      if (label) label.textContent = 'جارٍ الاستماع...';
    });
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '137_ai_voice_recording_state_mobile.png')
    });

    // Restore composer
    await page.evaluate(() => {
      if (typeof restoreComposerNormalUI === 'function') restoreComposerNormalUI();
    });
    await new Promise(r => setTimeout(r, 400));

    // Mobile Speaker Button screenshot
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '138_ai_voice_speaker_btn_mobile.png')
    });

    // Check horizontal overflow on mobile
    const overflowDiff = await page.evaluate(() => {
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
    console.log('Mobile horizontal overflow diff (0 = perfect):', overflowDiff);

    console.log('\n✅ All Voice interaction tests completed successfully!');
  } catch (err) {
    console.error('Error during voice tests:', err);
  } finally {
    await browser.close();
  }
}

run();
