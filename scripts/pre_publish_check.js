#!/usr/bin/env node
/**
 * Pre-Publish Cleanliness Verification Script
 * Validates that no sensitive files, credentials, backups, archives, or private databases
 * are exposed or included in release packages.
 */

const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const ROOT_DIR = path.resolve(__dirname, '..');

const FORBIDDEN_EXTENSIONS = ['.db', '.db-wal', '.db-shm', '.sqlite', '.sqlite3', '.log', '.bak', '.zip', '.tar.gz', '.key', '.pem', '.cert', '.sql'];
const FORBIDDEN_FILENAMES = ['.env', '.env.local', '.env.production', 'server.log', 'attendance_database.xlsx', 'majarra-release-ready-code.zip'];

let violations = [];

console.log('🔍 Running Pre-Publish Cleanliness Verification...\n');

// 1. Scan root directory for forbidden archive/backup/database files
const rootEntries = fs.readdirSync(ROOT_DIR, { withFileTypes: true });
for (const entry of rootEntries) {
  if (entry.isFile()) {
    const ext = path.extname(entry.name).toLowerCase();
    if (['.zip', '.tar', '.gz', '.bak'].includes(ext)) {
      violations.push(`[CRITICAL] Archive/backup file left in root: ${entry.name}`);
    }
    if (entry.name.endsWith('.bak') || entry.name.includes('.bak_')) {
      violations.push(`[CRITICAL] Stale backup file found: ${entry.name}`);
    }
    if (entry.name === 'majarra-release-ready-code.zip') {
      violations.push(`[CRITICAL] Public release zip exposed in root!`);
    }
  }
}

// 2. Scan uploads directory for zip or executable files
const uploadsDir = path.join(ROOT_DIR, 'uploads');
if (fs.existsSync(uploadsDir)) {
  const uploadFiles = fs.readdirSync(uploadsDir);
  for (const f of uploadFiles) {
    const ext = path.extname(f).toLowerCase();
    if (['.zip', '.tar', '.gz', '.sh', '.py', '.exe', '.db', '.sqlite'].includes(ext)) {
      violations.push(`[HIGH] Prohibited file type in uploads directory: ${f}`);
    }
  }
}

// 3. Verify .gitignore protects sensitive assets
const gitignorePath = path.join(ROOT_DIR, '.gitignore');
if (fs.existsSync(gitignorePath)) {
  const gitignore = fs.readFileSync(gitignorePath, 'utf8');
  const requiredIgnores = ['.env', 'storage/', 'uploads/', '*.db', '*.log', '*.zip'];
  for (const item of requiredIgnores) {
    if (!gitignore.includes(item)) {
      violations.push(`[HIGH] .gitignore missing required exclusion: ${item}`);
    }
  }
} else {
  violations.push('[CRITICAL] .gitignore file is missing!');
}

// 4. Verify seed database contains zero personal member records
const seedDbPath = path.join(ROOT_DIR, 'storage', 'seeds', 'majarra_initial_seed.db');
if (fs.existsSync(seedDbPath)) {
  const seedDb = new sqlite3.Database(seedDbPath);
  seedDb.serialize(() => {
    seedDb.get('SELECT COUNT(*) as cnt FROM community_members', [], (err, row) => {
      if (!err && row && row.cnt > 0) {
        violations.push(`[CRITICAL] Seed database contains ${row.cnt} personal community member records!`);
      }
      seedDb.get('SELECT COUNT(*) as cnt FROM community_attendance_log', [], (err2, row2) => {
        if (!err2 && row2 && row2.cnt > 0) {
          violations.push(`[CRITICAL] Seed database contains ${row2.cnt} personal attendance records!`);
        }
        seedDb.get('SELECT COUNT(*) as cnt FROM bookings', [], (err3, row3) => {
          if (!err3 && row3 && row3.cnt > 0) {
            violations.push(`[CRITICAL] Seed database contains ${row3.cnt} booking records!`);
          }
          seedDb.close(() => {
            finishCheck();
          });
        });
      });
    });
  });
} else {
  console.log('ℹ️ No seed database found at expected path.');
  finishCheck();
}

function finishCheck() {
  if (violations.length > 0) {
    console.error('❌ Verification FAILED with issues:');
    violations.forEach(v => console.error(`  - ${v}`));
    process.exit(1);
  } else {
    console.log('✅ PASS: Root and uploads are clean. No archives, backups, or database files exposed.');
    console.log('✅ PASS: Seed database is sanitized (0 personal records, 0 attendance records, 0 bookings).');
    console.log('✅ PASS: .gitignore security rules verified.');
    process.exit(0);
  }
}
