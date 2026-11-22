#!/usr/bin/env node
/**
 * Pre-Publish Cleanliness Verification Script
 * Validates that no sensitive files, credentials, or private databases
 * are exposed in public directories or tracking systems.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const FORBIDDEN_EXTENSIONS = ['.env', '.db', '.sqlite', '.sqlite3', '.log', '.bak', '.zip', '.tar.gz', '.key', '.pem', '.cert', '.sql'];
const FORBIDDEN_FILENAMES = ['.env', '.env.local', '.env.production', 'server.log', 'attendance_database.xlsx', 'majarra.db', 'database.sqlite'];

let violations = [];

function scanDirectory(dir, relativeTo) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(relativeTo, fullPath);

    if (entry.isDirectory()) {
      // Check if forbidden directories made it into public
      if (['storage', 'uploads', 'node_modules', '.git'].includes(entry.name)) {
        violations.push(`[CRITICAL] Prohibited directory located in public folder: ${relPath}`);
      }
      scanDirectory(fullPath, relativeTo);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (FORBIDDEN_EXTENSIONS.includes(ext) || entry.name.startsWith('.env')) {
        violations.push(`[HIGH] Prohibited file extension in public folder: ${relPath}`);
      }
      if (FORBIDDEN_FILENAMES.includes(entry.name.toLowerCase())) {
        violations.push(`[CRITICAL] Sensitive file found in public folder: ${relPath}`);
      }
    }
  }
}

console.log('🔍 Running Pre-Publish Cleanliness Verification...\n');

// 1. Scan public directory
scanDirectory(PUBLIC_DIR, PUBLIC_DIR);

// 2. Verify storage directory separation
const storageDir = path.join(ROOT_DIR, 'storage');
if (!fs.existsSync(storageDir)) {
  violations.push('[WARNING] storage/ directory does not exist.');
} else {
  // Ensure storage is not inside public
  if (storageDir.startsWith(PUBLIC_DIR)) {
    violations.push('[CRITICAL] storage/ directory is located inside public/ web root!');
  }
}

// 3. Verify .gitignore protects sensitive assets
const gitignorePath = path.join(ROOT_DIR, '.gitignore');
if (fs.existsSync(gitignorePath)) {
  const gitignore = fs.readFileSync(gitignorePath, 'utf8');
  const requiredIgnores = ['.env', 'storage/', 'uploads/', '*.db', '*.log'];
  for (const item of requiredIgnores) {
    if (!gitignore.includes(item)) {
      violations.push(`[HIGH] .gitignore missing required exclusion: ${item}`);
    }
  }
} else {
  violations.push('[CRITICAL] .gitignore file is missing!');
}

// Output Results
if (violations.length > 0) {
  console.error('❌ Verification FAILED with issues:');
  violations.forEach(v => console.error(`  - ${v}`));
  process.exit(1);
} else {
  console.log('✅ PASS: Public directory is clean. No sensitive files or private databases exposed.');
  console.log('✅ PASS: Storage isolation and .gitignore configurations verified.');
  process.exit(0);
}
