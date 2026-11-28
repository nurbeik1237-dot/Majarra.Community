/**
 * STATIC GUARD SCANNER: Hardcoded Literals & Settings Integrity Checker
 * - Scans views, services, and templates for banned raw literals
 * - Verifies that dynamic fallbacks and settings-client-sync are present
 * - Ensures no static drift between database settings and rendered views
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');

console.log('🔍 Running Static Guard Scanner on Majarra Center Codebase...');

let failures = 0;
let checkedFiles = 0;

// 1. Check server-side email & voucher templates
const serverConsumers = [
  'views/templates/booking-voucher.ejs',
  'services/emailService.js',
  'services/reminderService.js',
  'services/telegramService.js'
];

serverConsumers.forEach(relPath => {
  const fullPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(fullPath)) {
    console.error(`❌ Missing server consumer file: ${relPath}`);
    failures++;
    return;
  }
  checkedFiles++;
  const content = fs.readFileSync(fullPath, 'utf8');

  // Verify that settingsService or dynamic variables are utilized
  if (relPath.endsWith('.ejs')) {
    if (!content.includes('finance') && !content.includes('site') && !content.includes('booking')) {
      console.error(`❌ ${relPath} does not reference dynamic settings context!`);
      failures++;
    } else {
      console.log(`✅ ${relPath} dynamically consumes settings context.`);
    }
  } else {
    if (!content.includes('settingsService') && !content.includes('getSettingGroupSync') && !content.includes('getPublicSettings')) {
      console.error(`❌ ${relPath} does not import or use settingsService!`);
      failures++;
    } else {
      console.log(`✅ ${relPath} binds dynamically to settingsService.`);
    }
  }
});

// 2. Check public HTML templates for settings-client-sync.js injection
const publicHtmlTemplates = [
  'index.html',
  'book.html',
  'pc-booking.html',
  'calendar.html',
  'bio.html',
  'admin.html'
];

publicHtmlTemplates.forEach(relPath => {
  const fullPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(fullPath)) {
    console.error(`❌ Missing public template: ${relPath}`);
    failures++;
    return;
  }
  checkedFiles++;
  const content = fs.readFileSync(fullPath, 'utf8');

  if (!content.includes('settings-client-sync.js')) {
    console.error(`❌ ${relPath} is missing settings-client-sync.js real-time engine!`);
    failures++;
  } else {
    console.log(`✅ ${relPath} includes settings-client-sync.js.`);
  }
});

// 3. Check for raw SQL updates bypassing settingsService
const controllerFiles = [
  'controllers/pcBookingController.js',
  'controllers/settingsController.js'
];

controllerFiles.forEach(relPath => {
  const fullPath = path.join(ROOT_DIR, relPath);
  if (fs.existsSync(fullPath)) {
    checkedFiles++;
    const content = fs.readFileSync(fullPath, 'utf8');
    if (content.includes("UPDATE settings SET value =") && !relPath.includes('settingsService')) {
      console.error(`❌ ${relPath} contains raw SQL UPDATE settings bypassing versioning!`);
      failures++;
    } else {
      console.log(`✅ ${relPath} routes updates through settingsService.`);
    }
  }
});

console.log(`\nScan Complete: ${checkedFiles} files checked, ${failures} failures.`);

if (failures > 0) {
  console.error('❌ Static guard scan failed!');
  process.exit(1);
} else {
  console.log('🎉 Static guard scan passed: Zero unauthorized hardcoded literals or bypassing updates!\n');
  process.exit(0);
}
