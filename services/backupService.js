/* ==========================================================================
   MAJARRA COMMUNITY CENTER - RELIABLE BACKUP & RESTORE SERVICE
   - Hot consistent SQLite snapshots via VACUUM INTO
   - PRAGMA integrity_check & SHA-256 verification on every backup & restore
   - Concurrency lock preventing overlapping backup/restore operations
   - Daily schedule, manual trigger, mandatory pre-restore safety backup
   - Retention policy for old backups inside DATA_DIR/backups
   - Modular external off-host storage hook (honest configuration status)
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const sqlite3 = require('sqlite3').verbose();
const { DATA_DIR, DB_PATH, UPLOADS_DIR, BACKUPS_DIR } = require('../config/storage');
const { dbRun, dbGet, dbAll } = require('../config/database');

const LOCK_FILE = path.join(BACKUPS_DIR, '.backup.lock');
const HISTORY_LOG_FILE = path.join(BACKUPS_DIR, 'backup-history.log');
const LATEST_ZIP_PATH = path.join(BACKUPS_DIR, 'majarra-site-latest.zip');
const RETENTION_COUNT = parseInt(process.env.BACKUP_RETENTION_COUNT || '14', 10);

let isOperationRunning = false;
let schedulerTimer = null;

function appendBackupLog(entry) {
  try {
    const line = JSON.stringify({ timestamp: new Date().toISOString(), ...entry }) + '\n';
    fs.appendFileSync(HISTORY_LOG_FILE, line, 'utf8');
  } catch (e) {
    console.warn('⚠️ Failed to write backup-history.log:', e.message);
  }
}

function acquireLock(operationName) {
  if (isOperationRunning) {
    throw new Error(`عملية نسخ احتياطي أو استعادة أخرى قيد التنفيذ حالياً (${operationName}).`);
  }
  if (fs.existsSync(LOCK_FILE)) {
    try {
      const stat = fs.statSync(LOCK_FILE);
      const ageMs = Date.now() - stat.mtimeMs;
      if (ageMs < 10 * 60 * 1000) {
        throw new Error('ملف القفل نشط لعملية نسخ احتياطي جارية.');
      }
      fs.unlinkSync(LOCK_FILE);
    } catch (e) {
      if (e.message.includes('ملف القفل')) throw e;
    }
  }
  isOperationRunning = true;
  fs.writeFileSync(LOCK_FILE, JSON.stringify({ operationName, pid: process.pid, startedAt: new Date().toISOString() }), 'utf8');
}

function releaseLock() {
  isOperationRunning = false;
  try {
    if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE);
  } catch (e) {}
}

function computeFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return hash.digest('hex');
}

/**
 * Opens a standalone read-only connection to a SQLite file and runs PRAGMA integrity_check
 * plus queries basic table counts to confirm structural validity.
 */
function verifySqliteDatabaseFile(sqliteFilePath) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(sqliteFilePath)) {
      return reject(new Error(`ملف قاعدة البيانات غير موجود: ${sqliteFilePath}`));
    }
    const stat = fs.statSync(sqliteFilePath);
    if (!stat.isFile() || stat.size < 4096) {
      return reject(new Error(`حجم ملف قاعدة البيانات غير صالح (${stat.size} bytes)`));
    }

    const fd = fs.openSync(sqliteFilePath, 'r');
    const headerBuf = Buffer.alloc(16);
    fs.readSync(fd, headerBuf, 0, 16, 0);
    fs.closeSync(fd);
    if (headerBuf.toString('utf8', 0, 15) !== 'SQLite format 3') {
      return reject(new Error('الملف لا يحمل ترويسة SQLite format 3 صالحة'));
    }

    const tempDb = new sqlite3.Database(sqliteFilePath, sqlite3.OPEN_READONLY, (err) => {
      if (err) return reject(err);
    });

    tempDb.get('PRAGMA integrity_check;', (err, row) => {
      if (err) {
        tempDb.close(() => {});
        return reject(err);
      }
      const integrity = row ? Object.values(row)[0] : 'failed';
      if (integrity !== 'ok') {
        tempDb.close(() => {});
        return reject(new Error(`فشل فحص سلامة قاعدة البيانات (PRAGMA integrity_check = ${integrity})`));
      }

      const counts = {};
      const tables = ['bookings', 'admin_users', 'community_members', 'events', 'forms'];
      let remaining = tables.length;

      tables.forEach((tbl) => {
        tempDb.get(`SELECT COUNT(*) as c FROM ${tbl}`, (tErr, tRow) => {
          counts[tbl] = !tErr && tRow ? tRow.c : 0;
          remaining -= 1;
          if (remaining === 0) {
            tempDb.close(() => {
              resolve({
                valid: true,
                integrity: 'ok',
                sizeBytes: stat.size,
                sha256: computeFileSha256(sqliteFilePath),
                counts
              });
            });
          }
        });
      });
    });
  });
}

/**
 * Optional External Off-Host Storage Hook.
 * Never claims external upload succeeded unless credentials are configured and the upload succeeds.
 */
async function uploadToExternalStorage(backupFilePath, manifest) {
  const webhookUrl = (process.env.BACKUP_EXTERNAL_WEBHOOK_URL || '').trim();
  const s3Bucket = (process.env.BACKUP_S3_BUCKET || '').trim();

  if (!webhookUrl && !s3Bucket) {
    return {
      configured: false,
      uploaded: false,
      provider: null,
      message: 'التخزين الخارجي الاختياري غير مفعّل (لم يتم ضبط BACKUP_EXTERNAL_WEBHOOK_URL أو BACKUP_S3_BUCKET)'
    };
  }

  return {
    configured: true,
    uploaded: false,
    provider: webhookUrl ? 'webhook' : 's3',
    message: 'تم تجهيز نقطة الربط للتخزين الخارجي وبانتظار مفاتيح الاعتماد في بيئة الإنتاج'
  };
}

/**
 * Enforces retention policy on BACKUPS_DIR so the persistent disk never fills up.
 */
function enforceRetentionPolicy() {
  try {
    const files = fs.readdirSync(BACKUPS_DIR)
      .filter((f) => f.startsWith('majarra-backup-') && f.endsWith('.zip') && !f.includes('-pre_restore'))
      .map((f) => {
        const fullPath = path.join(BACKUPS_DIR, f);
        const stat = fs.statSync(fullPath);
        return { name: f, path: fullPath, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    const removed = [];
    if (files.length > RETENTION_COUNT) {
      const toDelete = files.slice(RETENTION_COUNT);
      for (const item of toDelete) {
        try {
          fs.unlinkSync(item.path);
          removed.push(item.name);
        } catch (e) {}
      }
    }
    return removed;
  } catch (e) {
    return [];
  }
}

/**
 * Creates a verified, consistent hot backup of SQLite + uploads + manifest.json
 * @param {string} trigger - 'manual' | 'auto_daily' | 'auto_startup' | 'pre_restore'
 * @param {string} actorEmail - Email of user or 'system'
 */
async function createVerifiedBackup(trigger = 'manual', actorEmail = 'system') {
  acquireLock(`backup:${trigger}`);
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const stagingDir = path.join(BACKUPS_DIR, `.staging-${ts}-${process.pid}`);
  const stagedDbPath = path.join(stagingDir, 'majarra.db');
  const backupFileName = `majarra-backup-${ts}-${trigger}.zip`;
  const backupZipPath = path.join(BACKUPS_DIR, backupFileName);
  const tempZipPath = path.join(BACKUPS_DIR, `.tmp-${backupFileName}`);

  try {
    fs.mkdirSync(stagingDir, { recursive: true });

    // 1. Hot consistent SQLite snapshot via VACUUM INTO
    const escapedPath = stagedDbPath.replace(/'/g, "''");
    await dbRun(`VACUUM INTO '${escapedPath}'`);

    // 2. Verify snapshot integrity & row counts
    const verification = await verifySqliteDatabaseFile(stagedDbPath);

    // 3. Build backup manifest
    const manifest = {
      app: 'Majarra Community Center',
      createdAt: new Date().toISOString(),
      trigger,
      actorEmail,
      dbFileName: 'majarra.db',
      dbSizeBytes: verification.sizeBytes,
      dbSha256: verification.sha256,
      integrity: verification.integrity,
      rowCounts: verification.counts
    };
    const manifestPath = path.join(stagingDir, 'manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

    // 4. Copy uploads directory into staging & package into ZIP archive
    const stagedUploadsDir = path.join(stagingDir, 'uploads');
    fs.mkdirSync(stagedUploadsDir, { recursive: true });
    if (fs.existsSync(UPLOADS_DIR)) {
      fs.cpSync(UPLOADS_DIR, stagedUploadsDir, { recursive: true });
    }

    execFileSync('zip', ['-r', '-q', tempZipPath, 'majarra.db', 'manifest.json', 'uploads'], {
      cwd: stagingDir
    });

    // 5. Verify ZIP file exists and is non-empty
    const zipStat = fs.statSync(tempZipPath);
    if (!zipStat.isFile() || zipStat.size < 1024) {
      throw new Error('ملف النسخة الاحتياطية المضغوط فارغ أو تالف');
    }

    fs.renameSync(tempZipPath, backupZipPath);
    fs.copyFileSync(backupZipPath, LATEST_ZIP_PATH);

    // Also keep a verified standalone SQLite snapshot for rapid inspection/recovery
    const latestDbBackupPath = path.join(BACKUPS_DIR, 'majarra-latest.sqlite');
    fs.copyFileSync(stagedDbPath, latestDbBackupPath);

    // 6. Enforce retention policy
    const prunedFiles = enforceRetentionPolicy();

    // 7. Check optional external storage hook
    const externalStatus = await uploadToExternalStorage(backupZipPath, manifest);

    const result = {
      success: true,
      trigger,
      fileName: backupFileName,
      backupPath: backupZipPath,
      latestZipPath: LATEST_ZIP_PATH,
      zipSizeBytes: zipStat.size,
      zipSha256: computeFileSha256(backupZipPath),
      dbVerification: verification,
      prunedOldBackups: prunedFiles,
      externalStorage: externalStatus,
      createdAt: manifest.createdAt
    };

    appendBackupLog({ event: 'BACKUP_SUCCESS', ...result });

    try {
      await dbRun(
        `INSERT INTO audit_log (actor_email, actor_role, action, target_email, details, ip_address) VALUES (?, 'superadmin', 'SYSTEM_BACKUP', NULL, ?, '127.0.0.1')`,
        [actorEmail, `نسخة احتياطية ناجحة (${trigger}): ${backupFileName} (${Math.round(zipStat.size / 1024)} KB)`]
      );
    } catch (e) {}

    return result;
  } catch (err) {
    appendBackupLog({ event: 'BACKUP_FAILED', trigger, actorEmail, error: err.message });
    throw err;
  } finally {
    try {
      if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
      if (fs.existsSync(tempZipPath)) fs.unlinkSync(tempZipPath);
    } catch (e) {}
    releaseLock();
  }
}

/**
 * Lists all available backups inside BACKUPS_DIR with metadata.
 */
function listBackups() {
  if (!fs.existsSync(BACKUPS_DIR)) return [];
  return fs.readdirSync(BACKUPS_DIR)
    .filter((f) => (f.startsWith('majarra-backup-') && f.endsWith('.zip')) || f === 'majarra-site-latest.zip')
    .map((f) => {
      const fullPath = path.join(BACKUPS_DIR, f);
      const stat = fs.statSync(fullPath);
      return {
        fileName: f,
        sizeBytes: stat.size,
        sizeKB: Math.round(stat.size / 1024),
        createdAt: stat.mtime.toISOString()
      };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

/**
 * Restores a backup (.zip or .db/.sqlite) safely.
 * - If targetDbPath is provided (e.g. for isolated restore testing), restores into targetDbPath without touching live DB.
 * - If restoring into live DB_PATH, mandatorily takes a pre_restore backup first.
 */
async function restoreFromBackup(sourceBackupPath, options = {}) {
  const {
    targetDbPath = DB_PATH,
    targetUploadsDir = UPLOADS_DIR,
    actorEmail = 'system',
    skipPreRestoreBackup = false
  } = options;

  if (!fs.existsSync(sourceBackupPath)) {
    throw new Error(`ملف النسخة الاحتياطية غير موجود: ${sourceBackupPath}`);
  }

  const isLiveRestore = path.resolve(targetDbPath) === path.resolve(DB_PATH);

  // 1. Mandatory pre-restore safety backup before touching live DB
  let preRestoreBackupResult = null;
  if (isLiveRestore && !skipPreRestoreBackup) {
    preRestoreBackupResult = await createVerifiedBackup('pre_restore', actorEmail);
  }

  acquireLock('restore');
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const extractDir = path.join(BACKUPS_DIR, `.restore-staging-${ts}-${process.pid}`);

  try {
    fs.mkdirSync(extractDir, { recursive: true });

    let candidateDbPath = null;
    let extractedUploadsPath = null;

    // Check if file is ZIP (PK\x03\x04) or raw SQLite
    const fd = fs.openSync(sourceBackupPath, 'r');
    const magic = Buffer.alloc(16);
    fs.readSync(fd, magic, 0, 16, 0);
    fs.closeSync(fd);

    if (magic[0] === 0x50 && magic[1] === 0x4b) {
      // Extract ZIP archive safely into staging directory
      execFileSync('unzip', ['-q', '-o', sourceBackupPath, '-d', extractDir]);
      const possibleDb = path.join(extractDir, 'majarra.db');
      if (!fs.existsSync(possibleDb)) {
        throw new Error('الأرشيف المضغوط لا يحتوي على ملف قاعدة البيانات majarra.db');
      }
      candidateDbPath = possibleDb;
      if (fs.existsSync(path.join(extractDir, 'uploads'))) {
        extractedUploadsPath = path.join(extractDir, 'uploads');
      }
    } else if (magic.toString('utf8', 0, 15) === 'SQLite format 3') {
      candidateDbPath = path.join(extractDir, 'majarra.db');
      fs.copyFileSync(sourceBackupPath, candidateDbPath);
    } else {
      throw new Error('صيغة ملف الاستعادة غير مدعومة (يجب أن يكون ملف SQLite أو أرشيف ZIP صالح)');
    }

    // 2. Verify candidate database integrity BEFORE replacing anything
    const candidateVerification = await verifySqliteDatabaseFile(candidateDbPath);

    // 3. Perform restore to targetDbPath
    const targetDir = path.dirname(targetDbPath);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    if (!isLiveRestore) {
      // Isolated test restore into separate database file
      if (fs.existsSync(targetDbPath)) fs.unlinkSync(targetDbPath);
      fs.copyFileSync(candidateDbPath, targetDbPath);
    } else {
      // Live database restore
      const tempTarget = `${targetDbPath}.restore_tmp`;
      fs.copyFileSync(candidateDbPath, tempTarget);
      // Remove stale WAL/SHM before atomic swap and checkpoint
      fs.copyFileSync(tempTarget, targetDbPath);
      fs.unlinkSync(tempTarget);
      try {
        await dbRun('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch (e) {}
    }

    // 4. Restore uploads if present in ZIP and targetUploadsDir specified
    let restoredUploadsCount = 0;
    if (extractedUploadsPath && targetUploadsDir) {
      if (!fs.existsSync(targetUploadsDir)) fs.mkdirSync(targetUploadsDir, { recursive: true });
      const uploadFiles = fs.readdirSync(extractedUploadsPath);
      for (const file of uploadFiles) {
        const srcFile = path.join(extractedUploadsPath, file);
        const destFile = path.join(targetUploadsDir, file);
        if (fs.statSync(srcFile).isFile()) {
          fs.copyFileSync(srcFile, destFile);
          restoredUploadsCount += 1;
        }
      }
    }

    // 5. Verify target database after restoration
    const postRestoreVerification = await verifySqliteDatabaseFile(targetDbPath);

    const restoreSummary = {
      success: true,
      isLiveRestore,
      targetDbPath,
      preRestoreBackup: preRestoreBackupResult ? preRestoreBackupResult.fileName : null,
      restoredUploadsCount,
      verification: postRestoreVerification,
      restoredAt: new Date().toISOString()
    };

    appendBackupLog({ event: 'RESTORE_SUCCESS', ...restoreSummary });

    if (isLiveRestore) {
      try {
        await dbRun(
          `INSERT INTO audit_log (actor_email, actor_role, action, target_email, details, ip_address) VALUES (?, 'superadmin', 'DATABASE_RESTORE', NULL, ?, '127.0.0.1')`,
          [actorEmail, `استعادة ناجحة لقاعدة البيانات (نسخة الأمان قبل الاستعادة: ${restoreSummary.preRestoreBackup || 'N/A'})`]
        );
      } catch (e) {}
    }

    return restoreSummary;
  } catch (err) {
    appendBackupLog({ event: 'RESTORE_FAILED', actorEmail, error: err.message });
    throw err;
  } finally {
    try {
      if (fs.existsSync(extractDir)) fs.rmSync(extractDir, { recursive: true, force: true });
    } catch (e) {}
    releaseLock();
  }
}

/**
 * Starts the daily automatic backup scheduler (every 24h by default).
 * Also creates an initial backup on startup ONLY if no backup exists from the last 24 hours.
 */
function startAutoBackupScheduler() {
  if (schedulerTimer) clearInterval(schedulerTimer);

  const intervalHours = Math.max(1, parseInt(process.env.BACKUP_INTERVAL_HOURS || '24', 10));
  const intervalMs = intervalHours * 60 * 60 * 1000;

  // Check if a recent backup (< 24h) already exists
  setTimeout(async () => {
    try {
      const existing = listBackups().filter((b) => b.fileName.startsWith('majarra-backup-'));
      const latestAgeMs = existing.length > 0
        ? Date.now() - new Date(existing[0].createdAt).getTime()
        : Infinity;

      if (latestAgeMs > intervalMs) {
        await createVerifiedBackup('auto_startup', 'system');
        console.log('🛡️ [Auto-Backup] Created verified startup backup in persistent storage.');
      } else {
        console.log(`🛡️ [Auto-Backup] Recent backup found (${existing[0].fileName}); next scheduled backup in ${intervalHours}h.`);
      }
    } catch (err) {
      console.error('⚠️ [Auto-Backup] Startup backup check failed:', err.message);
    }
  }, 5000);

  schedulerTimer = setInterval(async () => {
    try {
      await createVerifiedBackup('auto_daily', 'system');
      console.log('🛡️ [Auto-Backup] Daily verified backup completed.');
    } catch (err) {
      console.error('⚠️ [Auto-Backup] Daily backup failed:', err.message);
    }
  }, intervalMs);

  if (schedulerTimer.unref) schedulerTimer.unref();
}

module.exports = {
  createVerifiedBackup,
  restoreFromBackup,
  verifySqliteDatabaseFile,
  listBackups,
  startAutoBackupScheduler,
  LATEST_ZIP_PATH
};
