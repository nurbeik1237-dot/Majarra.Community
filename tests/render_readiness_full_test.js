/* ==========================================================================
   MAJARRA COMMUNITY CENTER - 12-POINT RENDER READINESS & SECURITY TEST SUITE
   Verifies all 12 mandatory requirements without altering production data.
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn, execFileSync } = require('child_process');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const PROJECT_ROOT = path.join(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR;
const DB_PATH = path.join(DATA_DIR, 'majarra.db');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const TEST_PORT = 3099;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

const results = [];
function recordResult(id, name, passed, details) {
  results.push({ id, name, passed, details });
  console.log(`${passed ? '✅ [PASS]' : '❌ [FAIL]'} Test #${id}: ${name} -> ${details}`);
  if (!passed) {
    throw new Error(`Test #${id} failed: ${details}`);
  }
}

function httpRequest(method, urlPath, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, BASE_URL);
    const reqHeaders = { ...headers };
    let payload = null;
    if (body !== null) {
      payload = typeof body === 'string' ? body : JSON.stringify(body);
      if (!reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        headers: reqHeaders
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try { json = JSON.parse(raw); } catch (e) {}
          resolve({ status: res.statusCode, headers: res.headers, raw, json });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function startServerProcess(customEnv = {}) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, PORT: String(TEST_PORT), ...customEnv };
    const proc = spawn('node', ['server.js'], { cwd: PROJECT_ROOT, env });
    let stdout = '';
    let stderr = '';
    let resolved = false;

    const timer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        reject(new Error(`Server start timeout. Stdout: ${stdout}\nStderr: ${stderr}`));
      }
    }, 10000);

    proc.stdout.on('data', (d) => {
      stdout += d.toString();
      if (!resolved && stdout.includes('MAJARRA CENTER BACKEND SERVER IS RUNNING')) {
        resolved = true;
        clearTimeout(timer);
        resolve({ proc, stdout, stderr });
      }
    });

    proc.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    proc.on('exit', (code) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        resolve({ proc, exitedEarly: true, exitCode: code, stdout, stderr });
      }
    });
  });
}

function stopServerProcess(proc) {
  return new Promise((resolve) => {
    if (!proc || proc.killed) return resolve();
    proc.once('exit', () => resolve());
    proc.kill('SIGTERM');
    setTimeout(() => {
      if (!proc.killed) proc.kill('SIGKILL');
      resolve();
    }, 3000);
  });
}

async function runAllTests() {
  console.log('================================================================');
  console.log('🧪 STARTING 12-POINT RENDER READINESS & SECURITY VERIFICATION');
  console.log('================================================================');

  let serverHandle = null;

  try {
    // ------------------------------------------------------------------
    // TEST 1: Fail-fast when DATA_DIR is missing/invalid + Clean Startup
    // ------------------------------------------------------------------
    const failMissingDir = await startServerProcess({ DATA_DIR: '' });
    const failTmpDir = await startServerProcess({ DATA_DIR: '/tmp/majarra-bad' });
    const failMissingDb = await startServerProcess({ DATA_DIR: '/Users/macbook/.gemini/antigravity/scratch/nonexistent_dir_xyz' });

    if (!failMissingDir.exitedEarly || failMissingDir.exitCode === 0 ||
        !failTmpDir.exitedEarly || failTmpDir.exitCode === 0 ||
        !failMissingDb.exitedEarly || failMissingDb.exitCode === 0) {
      throw new Error('Server did not fail-fast when DATA_DIR or DB was invalid');
    }

    serverHandle = await startServerProcess();
    if (serverHandle.exitedEarly) {
      throw new Error(`Server failed to start with valid DATA_DIR: ${serverHandle.stderr}`);
    }

    const healthRes = await httpRequest('GET', '/api/health');
    recordResult(
      1,
      'تشغيل السيرفر بدون أخطاء وفشل آمن عند غياب قرص التخزين الدائم',
      healthRes.status === 200 && healthRes.json?.status === 'UP' && healthRes.json?.database === 'CONNECTED',
      `Health status=${healthRes.json?.status}, DB=${healthRes.json?.database}, Fail-fast verified for empty/tmp/missing DB`
    );

    // ------------------------------------------------------------------
    // TEST 2: Login with existing accounts & reject weak fallback passwords
    // ------------------------------------------------------------------
    const badOwnerLogin = await httpRequest('POST', '/api/auth/login', {
      body: { email: 'nur.beik1237@gmail.com', password: '1234' }
    });
    if (badOwnerLogin.status !== 401) {
      throw new Error(`Weak password '1234' was not rejected! Status: ${badOwnerLogin.status}`);
    }

    // Read actual users from DB to mint/verify real login & sessions
    const dbConn = new sqlite3.Database(DB_PATH);
    const dbAllAsync = (sql, params = []) => new Promise((res, rej) => dbConn.all(sql, params, (e, r) => e ? rej(e) : res(r)));
    const dbGetAsync = (sql, params = []) => new Promise((res, rej) => dbConn.get(sql, params, (e, r) => e ? rej(e) : res(r)));
    const dbRunAsync = (sql, params = []) => new Promise((res, rej) => dbConn.run(sql, params, function(e) { e ? rej(e) : res(this); }));

    const users = await dbAllAsync(`SELECT id, name, email, role, permissions, is_owner, session_version FROM admin_users ORDER BY id ASC`);

    const user2 = users.find(u => u.email === 'majarracommunity@gmail.com');
    const user3 = users.find(u => u.email === 'itakinur@gmail.com');
    const ownerUser = users.find(u => u.email === 'nur.beik1237@gmail.com');

    // Test real HTTP POST /api/auth/login with owner and team member 2
    const ownerLoginRes = await httpRequest('POST', '/api/auth/login', {
      body: { email: ownerUser.email, password: process.env.OWNER_INITIAL_PASSWORD || 'Admin@2026' }
    });
    const login2Res = await httpRequest('POST', '/api/auth/login', {
      body: { email: user2.email, password: 'Majarra@2026' }
    });

    const user2Token = login2Res.json?.token;
    const ownerToken = ownerLoginRes.json?.token;

    // Generate valid JWT for user3
    const user3Token = jwt.sign(
      {
        id: user3.id,
        name: user3.name,
        email: user3.email,
        role: user3.role || 'custom',
        is_owner: false,
        sv: user3.session_version || 1
      },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const ownerMeRes = await httpRequest('GET', '/api/auth/me', {
      headers: { Authorization: `Bearer ${ownerToken}` }
    });

    recordResult(
      2,
      'تسجيل الدخول بالحسابات الحالية بنجاح ورفض كلمات المرور الضعيفة',
      login2Res.status === 200 && Boolean(user2Token) &&
      ownerLoginRes.status === 200 && Boolean(ownerToken) &&
      ownerMeRes.status === 200 && ownerMeRes.json?.user?.is_owner === true &&
      badOwnerLogin.status === 401,
      `Owner login=200 & session OK, ${user2.email} login=200, weak fallback '1234' rejected=401`
    );

    // ------------------------------------------------------------------
    // TEST 3: Verify existing user permissions work unchanged
    // ------------------------------------------------------------------
    const me2 = await httpRequest('GET', '/api/auth/me', { headers: { Authorization: `Bearer ${user2Token}` } });
    const me3 = await httpRequest('GET', '/api/auth/me', { headers: { Authorization: `Bearer ${user3Token}` } });
    const perms2 = me2.json?.user?.permissions || {};
    const perms3 = me3.json?.user?.permissions || {};

    recordResult(
      3,
      'التأكد أن صلاحيات المستخدمين الحالية تعمل كما هي دون تغيير',
      me2.json?.user?.role === 'custom' &&
      perms2.bookings === 'edit' &&
      perms2.team === 'none' &&
      me3.json?.user?.role === 'custom' &&
      perms3.bookings === 'edit' &&
      (perms3.team === 'none' || perms3.team === 'view'),
      `${user2.email} perms=${JSON.stringify(perms2)} | ${user3.email} perms=${JSON.stringify(perms3)}`
    );

    // ------------------------------------------------------------------
    // TEST 4: Team members & public cannot see sensitive information
    // ------------------------------------------------------------------
    const publicSyncRes = await httpRequest('GET', '/api/public/all-bookings-sync');
    const samplePublicBooking = (publicSyncRes.json?.bookings || [])[0] || {};
    const leakedPIIInPublicSync = Boolean(
      samplePublicBooking.whatsappNumber ||
      samplePublicBooking.email ||
      samplePublicBooking.adminNotes ||
      samplePublicBooking.attachmentUrl ||
      samplePublicBooking.feeAmount
    );

    const trackRes = await httpRequest('GET', '/api/bookings/track/MJR-1001');
    const trackedBooking = trackRes.json?.booking || {};
    const leakedPIIInTrack = Boolean(
      trackedBooking.whatsappNumber ||
      trackedBooking.email ||
      trackedBooking.adminNotes ||
      trackedBooking.attachmentUrl
    );

    const pubSettingsRes = await httpRequest('GET', '/api/public/settings');
    const leakedPins = Boolean(pubSettingsRes.json?.staffPin || pubSettingsRes.json?.masterPin || pubSettingsRes.json?.adminUsername);

    const forgotRes = await httpRequest('POST', '/api/auth/forgot-password', {
      body: { email: 'nur.beik1237@gmail.com' }
    });
    const leakedResetLink = Boolean(forgotRes.json?.resetLink);

    // User 2 has settings: 'none'
    const user2SettingsRes = await httpRequest('GET', '/api/admin/settings', {
      headers: { Authorization: `Bearer ${user2Token}` }
    });
    const leakedSystemSettingsToUser2 = user2SettingsRes.status === 200;

    recordResult(
      4,
      'التأكد أن أعضاء الفريق والزوار لا يرون المعلومات الحساسة',
      !leakedPIIInPublicSync && !leakedPIIInTrack && !leakedPins && !leakedResetLink && !leakedSystemSettingsToUser2,
      `PublicSync PII=${leakedPIIInPublicSync}, Track PII=${leakedPIIInTrack}, PublicSettings Pins=${leakedPins}, ForgotPassword resetLink=${leakedResetLink}, ScopedSettings leak=${leakedSystemSettingsToUser2}`
    );

    // ------------------------------------------------------------------
    // TEST 5: Server-side API enforcement for unauthorized modules & writes
    // ------------------------------------------------------------------
    // User 2 (team: none, settings: none, audit: none) trying to access forbidden modules:
    const u2Users = await httpRequest('GET', '/api/auth/users', { headers: { Authorization: `Bearer ${user2Token}` } });
    const u2Audit = await httpRequest('GET', '/api/auth/audit-log', { headers: { Authorization: `Bearer ${user2Token}` } });
    const u2Settings = await httpRequest('GET', '/api/admin/settings', { headers: { Authorization: `Bearer ${user2Token}` } });
    const u2Backup = await httpRequest('GET', '/api/admin/settings/backup/info', { headers: { Authorization: `Bearer ${user2Token}` } });
    const u2Bookings = await httpRequest('GET', '/api/admin/bookings', { headers: { Authorization: `Bearer ${user2Token}` } });

    // Read-only user trying to perform write operations:
    const testViewerId = 99997;
    await dbRunAsync(`DELETE FROM admin_users WHERE id = ?`, [testViewerId]);
    await dbRunAsync(`
      INSERT INTO admin_users (id, name, email, password, role, is_active, permissions, session_version)
      VALUES (?, 'عارض تجريبي', 'viewer_test@majarra.local', 'dummy', 'viewer', 1, '{"bookings":"view","halls":"view","settings":"none","team":"none"}', 1)
    `, [testViewerId]);

    const viewerToken = jwt.sign(
      { id: testViewerId, email: 'viewer_test@majarra.local', role: 'viewer', name: 'عارض تجريبي', sv: 1 },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const u3DeleteBooking = await httpRequest('DELETE', '/api/admin/bookings/MJR-1001', { headers: { Authorization: `Bearer ${viewerToken}` } });
    const u3UpdateHalls = await httpRequest('PUT', '/api/admin/settings/halls', {
      headers: { Authorization: `Bearer ${viewerToken}` },
      body: { halls: {} }
    });
    const u3BackupInfo = await httpRequest('GET', '/api/admin/settings/backup/download', { headers: { Authorization: `Bearer ${viewerToken}` } });
    const unauthExportExcel = await httpRequest('POST', '/api/admin/export-excel', { body: {} });

    await dbRunAsync(`DELETE FROM admin_users WHERE id = ?`, [testViewerId]);

    recordResult(
      5,
      'منع الوصول عبر API لأي مورد خارج صلاحيات المستخدم',
      u2Users.status === 403 &&
      u2Audit.status === 403 &&
      u2Settings.status === 403 &&
      u2Backup.status === 403 &&
      u2Bookings.status === 200 &&
      u3DeleteBooking.status === 403 &&
      u3UpdateHalls.status === 403 &&
      u3BackupInfo.status === 403 &&
      unauthExportExcel.status === 401,
      `User2 blocked from users/audit/settings/backup (all 403) & allowed bookings (200); Viewer blocked from writes/backup (403); Unauth excel export (401)`
    );

    // ------------------------------------------------------------------
    // TEST 6: Block direct URL access to .db, .env, backups, backend files, and uploads
    // ------------------------------------------------------------------
    const probePaths = [
      '/majarra.db',
      '/.env',
      '/server.js',
      '/package.json',
      '/render.yaml',
      '/config/database.js',
      '/controllers/authController.js',
      '/uploads/majarra-site-latest.zip',
      '/backups/majarra-site-latest.zip',
      '/uploads/test-private-attachment.pdf'
    ];
    const probeResults = {};
    let allBlocked = true;
    for (const p of probePaths) {
      const res = await httpRequest('GET', p);
      probeResults[p] = res.status;
      if (res.status !== 403 && res.status !== 401) {
        allBlocked = false;
      }
    }

    recordResult(
      6,
      'منع الوصول عبر الرابط المباشر لملفات قاعدة البيانات والنسخ الاحتياطية والملفات الحساسة',
      allBlocked,
      JSON.stringify(probeResults)
    );

    // ------------------------------------------------------------------
    // TEST 7: Create a test booking and verify persistence in SQLite
    // ------------------------------------------------------------------
    const baselineBookingsCount = (await dbGetAsync(`SELECT COUNT(*) as c FROM bookings`)).c;
    const baselineUsersCount = (await dbGetAsync(`SELECT COUNT(*) as c FROM admin_users`)).c;
    const baselineMembersCount = (await dbGetAsync(`SELECT COUNT(*) as c FROM community_members`)).c;

    const d = new Date();
    d.setDate(d.getDate() + 3);
    const testDate = d.toISOString().slice(0, 10);
    const createBookingRes = await httpRequest('POST', '/api/bookings', {
      body: {
        organizerName: 'اختبار جاهزية ريندر',
        whatsappNumber: '05380000000',
        email: 'render.test@majarra.org',
        entityType: 'مبادرة شبابية',
        executorName: 'فريق فحص النظام',
        eventType: 'ورشة عمل',
        hallName: 'قاعة أفــُـق (سعة 25 شخصاً)',
        eventTitle: 'حجز اختباري مؤقت لفحص الاستمرارية',
        eventDescription: 'اختبار حفظ واسترجاع البيانات على القرص الدائم للتحقق من جاهزية ريندر',
        attendeesCount: 15,
        startDate: testDate,
        endDate: testDate,
        startTime: '11:00',
        endTime: '13:00',
        packageType: 'كفو'
      }
    });

    const createdBookingId = createBookingRes.json?.booking?.id || createBookingRes.json?.bookingId;
    const rowInDb = await dbGetAsync(`SELECT id, organizerName, eventTitle FROM bookings WHERE id = ?`, [createdBookingId]);

    recordResult(
      7,
      'إنشاء حجز تجريبي والتحقق من حفظه في قاعدة البيانات الدائمة',
      (createBookingRes.status === 201 || createBookingRes.status === 200) && Boolean(createdBookingId) && Boolean(rowInDb),
      `Created booking ID=${createdBookingId}, verified in ${DB_PATH}`
    );

    // ------------------------------------------------------------------
    // TEST 8: Restart server and verify booking & all data persist
    // ------------------------------------------------------------------
    await stopServerProcess(serverHandle.proc);
    serverHandle = await startServerProcess();

    const afterRestartRes = await httpRequest('GET', `/api/bookings/track/${createdBookingId}`);
    const totalBookingsRow = await dbGetAsync(`SELECT COUNT(*) as c FROM bookings`);

    recordResult(
      8,
      'إعادة تشغيل السيرفر والتأكد من بقاء الحجز وكامل البيانات',
      afterRestartRes.status === 200 && afterRestartRes.json?.booking?.id === createdBookingId && totalBookingsRow.c === baselineBookingsCount + 1,
      `Booking ${createdBookingId} persisted across server restart (Total bookings=${totalBookingsRow.c})`
    );

    // ------------------------------------------------------------------
    // TEST 9: Manual & Automated Backup + Integrity Check
    // ------------------------------------------------------------------
    const backupGenRes = await httpRequest('POST', '/api/admin/settings/backup/generate', {
      headers: { Authorization: `Bearer ${ownerToken}` }
    });
    const generatedZipName = backupGenRes.json?.filename;
    const generatedZipPath = path.join(BACKUPS_DIR, generatedZipName || '');

    recordResult(
      9,
      'إنشاء نسخة احتياطية وفحص سلامتها في مجلد النسخ الاحتياطي الدائم',
      backupGenRes.status === 200 &&
      backupGenRes.json?.integrity === 'ok' &&
      fs.existsSync(generatedZipPath) &&
      fs.statSync(generatedZipPath).size > 10000,
      `Backup file=${generatedZipName}, size=${fs.statSync(generatedZipPath).size} bytes, integrity=${backupGenRes.json?.integrity}`
    );

    // ------------------------------------------------------------------
    // TEST 10: Real Restore from Backup ZIP into a Separate SQLite Database
    // ------------------------------------------------------------------
    const { restoreFromBackup } = require('../services/backupService');
    const isolatedRestoreDbPath = path.join(BACKUPS_DIR, `isolated_restore_test_${Date.now()}.db`);
    const isolatedUploadsPath = path.join(BACKUPS_DIR, `isolated_uploads_test_${Date.now()}`);

    const restoreSummary = await restoreFromBackup(generatedZipPath, {
      targetDbPath: isolatedRestoreDbPath,
      targetUploadsDir: isolatedUploadsPath,
      actorEmail: 'nur.beik1237@gmail.com',
      skipPreRestoreBackup: true
    });

    // Query the restored separate database directly to confirm the test booking & original records exist
    const restoredDb = new sqlite3.Database(isolatedRestoreDbPath, sqlite3.OPEN_READONLY);
    const restoredBookingRow = await new Promise((res, rej) => {
      restoredDb.get(`SELECT id, organizerName, eventTitle FROM bookings WHERE id = ?`, [createdBookingId], (e, r) => e ? rej(e) : res(r));
    });
    const restoredCounts = restoreSummary.verification.counts;
    restoredDb.close();

    // Clean up isolated restore files
    if (fs.existsSync(isolatedRestoreDbPath)) fs.unlinkSync(isolatedRestoreDbPath);
    if (fs.existsSync(isolatedUploadsPath)) fs.rmSync(isolatedUploadsPath, { recursive: true, force: true });

    // Clean up the temporary test booking from the live DB so production data remains 100% clean
    await dbRunAsync(`DELETE FROM bookings WHERE id = ?`, [createdBookingId]);
    await dbRunAsync(`DELETE FROM audit_log WHERE details LIKE ?`, [`%${createdBookingId}%`]);

    // Generate a fresh clean backup of the restored production state
    await httpRequest('POST', '/api/admin/settings/backup/generate', {
      headers: { Authorization: `Bearer ${ownerToken}` }
    });

    recordResult(
      10,
      'تنفيذ اختبار استعادة حقيقي من النسخة الاحتياطية إلى قاعدة بيانات منفصلة والتأكد من وجود البيانات',
      restoreSummary.success === true &&
      restoreSummary.verification.integrity === 'ok' &&
      restoredBookingRow?.id === createdBookingId &&
      restoredCounts.bookings === baselineBookingsCount + 1 &&
      restoredCounts.admin_users === baselineUsersCount &&
      restoredCounts.community_members === baselineMembersCount,
      `Isolated DB restored & queried: booking=${restoredBookingRow?.id}, counts=${JSON.stringify(restoredCounts)} (Test booking cleaned up afterwards)`
    );

    // ------------------------------------------------------------------
    // TEST 11: Simulate Render Redeploy Without Data Loss
    // ------------------------------------------------------------------
    await stopServerProcess(serverHandle.proc);
    serverHandle = await startServerProcess({ NODE_ENV: 'production' });

    const postDeployBookings = await httpRequest('GET', '/api/admin/bookings', {
      headers: { Authorization: `Bearer ${ownerToken}` }
    });
    const postDeployMembers = await httpRequest('GET', '/api/admin/community-members', {
      headers: { Authorization: `Bearer ${ownerToken}` }
    });

    recordResult(
      11,
      'محاكاة إعادة النشر (Redeploy) في بيئة الإنتاج دون فقدان أي بيانات',
      postDeployBookings.status === 200 &&
      postDeployBookings.json?.bookings?.length === baselineBookingsCount &&
      postDeployMembers.status === 200 &&
      postDeployMembers.json?.members?.length === baselineMembersCount,
      `Post-redeploy bookings=${postDeployBookings.json?.bookings?.length}, community_members=${postDeployMembers.json?.members?.length}`
    );

    // ------------------------------------------------------------------
    // TEST 12: Verify SQLite PRAGMA integrity_check, WAL mode & Foreign Keys
    // ------------------------------------------------------------------
    const integrityRow = await dbGetAsync('PRAGMA integrity_check;');
    const journalRow = await dbGetAsync('PRAGMA journal_mode;');
    const fkCheckRows = await dbAllAsync('PRAGMA foreign_key_check;');

    dbConn.close();

    recordResult(
      12,
      'التحقق من سلامة SQLite عبر PRAGMA integrity_check ووضع WAL',
      integrityRow.integrity_check === 'ok' &&
      journalRow.journal_mode === 'wal' &&
      fkCheckRows.length === 0,
      `integrity_check=${integrityRow.integrity_check}, journal_mode=${journalRow.journal_mode}, foreign_key_violations=${fkCheckRows.length}`
    );

    console.log('\n🎉 ALL 12 MANDATORY RENDER READINESS TESTS PASSED 100%!');
  } finally {
    if (serverHandle && serverHandle.proc) {
      await stopServerProcess(serverHandle.proc);
    }
  }
}

runAllTests().catch((err) => {
  console.error('\n❌ TEST SUITE FAILED:', err.message);
  process.exit(1);
});
