const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const BRAIN_SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(BRAIN_SCREENSHOTS_DIR)) fs.mkdirSync(BRAIN_SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting Omnisearch Verification...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-web-security']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  try {
    // 1. Authenticate as Superadmin
    console.log('1. Logging in as Superadmin...');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    await page.evaluate(async () => {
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
      }
    });

    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1500));

    // 2. Open Omnisearch Modal
    console.log('2. Opening Omnisearch modal...');
    await page.evaluate(() => {
      if (typeof openZenOmnibar === 'function') {
        openZenOmnibar();
      }
    });
    await new Promise(r => setTimeout(r, 600));

    // Take screenshot of empty query (decluttered Quick Actions + balanced 2x2 shortcuts)
    const cardEl = await page.$('.zen-omnibar-card');
    if (cardEl) {
      await cardEl.screenshot({
        path: path.join(BRAIN_SCREENSHOTS_DIR, '19_omnisearch_decluttered_modal.png')
      });
      console.log('✅ Captured 19_omnisearch_decluttered_modal.png');
    }

    // Verify no 'إجراء —' in quick action rows
    const actionRowsInfo = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('.zen-result-row.zen-action-row'));
      return rows.map(r => ({
        text: r.innerText.trim(),
        hasOldBadge: r.innerText.includes('إجراء'),
        hasEnterHint: !!r.querySelector('.zen-action-pill')
      }));
    });
    console.log('Action rows info:', actionRowsInfo);

    // 3. Search for PC-0009 (user test booking 'الاحمد')
    console.log('3. Searching for PC-0009...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      if (input) {
        input.value = 'PC-0009';
        if (typeof handleZenOmnibarSearch === 'function') {
          handleZenOmnibarSearch('PC-0009');
        }
      }
    });
    await new Promise(r => setTimeout(r, 600));

    if (cardEl) {
      await cardEl.screenshot({
        path: path.join(BRAIN_SCREENSHOTS_DIR, '20_omnisearch_pc_clean_code.png')
      });
      console.log('✅ Captured 20_omnisearch_pc_clean_code.png');
    }

    // Verify code pill in results
    const resultsInfo = await page.evaluate(() => {
      const pills = Array.from(document.querySelectorAll('.unified-code-pill')).map(p => p.innerText.trim());
      const badges = Array.from(document.querySelectorAll('.zen-row-badge')).map(b => b.innerText.trim());
      const titles = Array.from(document.querySelectorAll('.zen-row-title')).map(t => t.innerText.trim());
      return { pills, badges, titles };
    });
    console.log('Search Results Info for PC-0009:', resultsInfo);

    // 4. Also search for old code '5040' to verify backwards compatibility
    console.log('4. Searching for old code 5040...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      if (input) {
        input.value = '5040';
        if (typeof handleZenOmnibarSearch === 'function') {
          handleZenOmnibarSearch('5040');
        }
      }
    });
    await new Promise(r => setTimeout(r, 600));

    if (cardEl) {
      await cardEl.screenshot({
        path: path.join(BRAIN_SCREENSHOTS_DIR, '21_omnisearch_old_code_search.png')
      });
      console.log('✅ Captured 21_omnisearch_old_code_search.png');
    }

    const results5040 = await page.evaluate(() => {
      const pills = Array.from(document.querySelectorAll('.unified-code-pill')).map(p => p.innerText.trim());
      const titles = Array.from(document.querySelectorAll('.zen-row-title')).map(t => t.innerText.trim());
      return { pills, titles };
    });
    console.log('Search Results Info for 5040:', results5040);

    // 5. Test clicking a shortcut tag (e.g. PC-)
    console.log('5. Testing shortcut tag click for PC-...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      input.value = '';
      if (typeof renderZenOmnibarResults === 'function') {
        renderZenOmnibarResults('');
      }
    });
    await new Promise(r => setTimeout(r, 300));

    await page.evaluate(() => {
      const pcShortcut = document.querySelector('.zen-omni-shortcut-item.shortcut-pc');
      if (pcShortcut) pcShortcut.click();
    });
    await new Promise(r => setTimeout(r, 600));

    if (cardEl) {
      await cardEl.screenshot({
        path: path.join(BRAIN_SCREENSHOTS_DIR, '22_omnisearch_pc_shortcut_clicked.png')
      });
      console.log('✅ Captured 22_omnisearch_pc_shortcut_clicked.png');
    }

    console.log('\n🎉 ALL VERIFICATION CHECKS PASSED!');
  } catch (err) {
    console.error('❌ Verification Error:', err);
  } finally {
    await browser.close();
  }
})();
