const puppeteer = require('puppeteer');
const path = require('path');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';

(async () => {
  console.log('Testing PC Working Hours in Puppeteer...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });

  // 1. Select Station PC-01
  await page.evaluate(() => {
    selectStation('PC-01');
    goToStep(2);
  });
  await new Promise(r => setTimeout(r, 1000));

  // 2. Select Date: 2026-11-25 (which has a 10:00 booking)
  await page.evaluate(async () => {
    await selectDate('2026-11-25');
  });
  await new Promise(r => setTimeout(r, 1200));

  // Capture Step 2 with the Start Time dropdown options inspected
  const startOptions = await page.evaluate(() => {
    const select = document.getElementById('pc-start-time-select');
    return Array.from(select.options).map(o => ({
      value: o.value,
      text: o.innerText,
      disabled: o.disabled
    }));
  });
  console.log('Start Time Options on PC-01 (2026-11-25):', startOptions);

  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '51_pc_start_times_full_schedule_with_disabled.png') });
  console.log('📸 Saved 51_pc_start_times_full_schedule_with_disabled.png');

  // 3. Select Start Time 11:00 and check End Time Options
  await page.evaluate(() => {
    const select = document.getElementById('pc-start-time-select');
    select.value = '11:00';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await new Promise(r => setTimeout(r, 1000));

  const endOptions = await page.evaluate(() => {
    const select = document.getElementById('pc-end-time-select');
    return Array.from(select.options).map(o => ({
      value: o.value,
      text: o.innerText,
      disabled: o.disabled
    }));
  });
  console.log('End Time Options from 11:00 to closing (20:00):', endOptions);

  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '52_pc_end_times_full_schedule_up_to_closing.png') });
  console.log('📸 Saved 52_pc_end_times_full_schedule_up_to_closing.png');

  // 4. Select Station PC-02 (completely empty day)
  await page.evaluate(async () => {
    goToStep(1);
    selectStation('PC-02');
    goToStep(2);
    await selectDate('2026-11-25');
  });
  await new Promise(r => setTimeout(r, 1000));

  const pc2StartOptions = await page.evaluate(() => {
    const select = document.getElementById('pc-start-time-select');
    return Array.from(select.options).map(o => ({
      value: o.value,
      text: o.innerText,
      disabled: o.disabled
    }));
  });
  console.log('PC-02 Start Time Options (All open 09:00 to 19:00):', pc2StartOptions);

  // Select 09:00 AM on PC-02
  await page.evaluate(() => {
    const select = document.getElementById('pc-start-time-select');
    select.value = '09:00';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await new Promise(r => setTimeout(r, 1000));

  const pc2EndOptions = await page.evaluate(() => {
    const select = document.getElementById('pc-end-time-select');
    return Array.from(select.options).map(o => ({
      value: o.value,
      text: o.innerText,
      disabled: o.disabled
    }));
  });
  console.log('PC-02 End Time Options starting from 09:00 up to 20:00:', pc2EndOptions);

  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '53_pc02_all_hours_from_09_to_20.png') });
  console.log('📸 Saved 53_pc02_all_hours_from_09_to_20.png');

  await browser.close();
  console.log('Test completed successfully.');
})();
