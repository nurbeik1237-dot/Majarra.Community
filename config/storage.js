/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PERSISTENT STORAGE CONFIGURATION (Universal / Hostinger Ready)
   - Supports Hostinger hPanel, VPS, Render, and Local environments seamlessly
   - Enforces persistent data storage for DB, Uploads, and Backups
   - Graceful fallback to project 'data/' directory if external disk is not specified
   - Safe seeding to prevent data loss or empty databases
   ========================================================================== */

const path = require('path');
const fs = require('fs');
const os = require('os');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const PROJECT_ROOT = path.resolve(__dirname, '..');

function fatalStorageError(message) {
  console.error('===========================================================');
  console.error(`❌ [FATAL STORAGE ERROR] ${message}`);
  console.error('===========================================================');
  process.exit(1);
}

function isValidSqliteFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 4096) {
      return false;
    }
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    if (bytesRead < 16) return false;
    return buf.toString('utf8', 0, 15) === 'SQLite format 3';
  } catch (e) {
    return false;
  }
}

function resolveStorageDirectory() {
  const rawDataDir = (process.env.DATA_DIR || '').trim();
  const sysTmp = path.resolve(os.tmpdir());

  // 1. If explicit DATA_DIR is provided and valid, verify and use it
  if (rawDataDir) {
    const candidatePath = path.resolve(rawDataDir);
    const normalizedCandidate = candidatePath.replace(/^\/private/, '');
    const normalizedSysTmp = sysTmp.replace(/^\/private/, '');

    // Never allow temporary OS directories
    const isTemp =
      normalizedCandidate === '/tmp' ||
      normalizedCandidate.startsWith('/tmp/') ||
      normalizedCandidate === '/var/tmp' ||
      normalizedCandidate.startsWith('/var/tmp/') ||
      normalizedCandidate === normalizedSysTmp ||
      normalizedCandidate.startsWith(normalizedSysTmp + '/');

    if (!isTemp) {
      // If it exists or can be created
      try {
        if (!fs.existsSync(candidatePath)) {
          fs.mkdirSync(candidatePath, { recursive: true });
        }
        if (fs.existsSync(candidatePath)) {
          return candidatePath;
        }
      } catch (err) {
        console.warn(`⚠️ [Storage] Configured DATA_DIR (${candidatePath}) could not be accessed: ${err.message}. Falling back to default data directory.`);
      }
    } else {
      console.warn(`⚠️ [Storage] Configured DATA_DIR points to a temporary directory. Falling back to default data directory.`);
    }
  }

  // 2. Default Universal Fallback: persistent data/ folder inside project root
  const defaultDataDir = path.join(PROJECT_ROOT, 'data');
  if (!fs.existsSync(defaultDataDir)) {
    try {
      fs.mkdirSync(defaultDataDir, { recursive: true });
    } catch (err) {
      fatalStorageError(`Failed to create default data directory (${defaultDataDir}): ${err.message}`);
    }
  }
  return defaultDataDir;
}

function validateAndInitStorage() {
  const dataDir = resolveStorageDirectory();

  // Verify dataDir is a directory and writable
  let stat;
  try {
    stat = fs.statSync(dataDir);
  } catch (err) {
    fatalStorageError(`Cannot stat DATA_DIR (${dataDir}): ${err.message}`);
  }

  if (!stat.isDirectory()) {
    fatalStorageError(`DATA_DIR (${dataDir}) is not a directory.`);
  }

  try {
    fs.accessSync(dataDir, fs.constants.R_OK | fs.constants.W_OK);
    const probeFile = path.join(dataDir, `.write_probe_${process.pid}_${Date.now()}`);
    fs.writeFileSync(probeFile, 'ok', 'utf8');
    fs.unlinkSync(probeFile);
  } catch (err) {
    fatalStorageError(`Persistent storage directory DATA_DIR (${dataDir}) is not writable: ${err.message}`);
  }

  // Subdirectories: uploads & backups
  const uploadsDir = path.join(dataDir, 'uploads');
  const backupsDir = path.join(dataDir, 'backups');

  try {
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });
  } catch (err) {
    fatalStorageError(`Failed to initialize subdirectories in DATA_DIR (${dataDir}): ${err.message}`);
  }

  // Resolve DB_PATH
  const dbPath = process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : path.join(dataDir, 'majarra.db');

  // Verify existing database file or initialize from clean seed
  if (!fs.existsSync(dbPath)) {
    const candidateSeeds = [
      process.env.INITIAL_SEED_DB_PATH ? path.resolve(process.env.INITIAL_SEED_DB_PATH) : null,
      path.join(PROJECT_ROOT, 'storage', 'seeds', 'majarra_initial_seed.db'),
      path.join(PROJECT_ROOT, 'majarra.db'),
      path.join(os.homedir(), '.gemini', 'antigravity', 'scratch', 'majarra-release-data', 'majarra.db')
    ].filter(Boolean);

    let seedFound = false;
    for (const seedPath of candidateSeeds) {
      if (fs.existsSync(seedPath) && isValidSqliteFile(seedPath)) {
        fs.copyFileSync(seedPath, dbPath);
        console.log(`✅ [Storage] Initialized persistent database at ${dbPath} from verified seed: ${seedPath}`);
        seedFound = true;
        break;
      }
    }

    if (!seedFound) {
      fatalStorageError(
        `Original SQLite database file not found at (${dbPath}) and no valid initial seed was found. Automatic creation of an empty database is disabled to protect system integrity.`
      );
    }
  }

  if (!isValidSqliteFile(dbPath)) {
    fatalStorageError(`Database file at (${dbPath}) is empty, corrupted, or not a valid SQLite 3 database.`);
  }

  console.log(`📁 [Storage] Using persistent storage at: ${dataDir}`);
  console.log(`🗄️ [Storage] Active database: ${dbPath}`);

  return {
    DATA_DIR: dataDir,
    DB_PATH: dbPath,
    UPLOADS_DIR: uploadsDir,
    BACKUPS_DIR: backupsDir
  };
}

const storageConfig = validateAndInitStorage();

module.exports = {
  ...storageConfig,
  isValidSqliteFile,
  validateAndInitStorage
};
