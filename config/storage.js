/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PERSISTENT STORAGE CONFIGURATION (Render Ready)
   - Enforces DATA_DIR environment variable for all persistent storage
   - Prevents storing persistent data in project directory or temp directories
   - Fails fast with clear error message if persistent storage or DB is inaccessible
   - Prevents automatic creation of empty SQLite databases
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

function validateAndInitStorage() {
  const rawDataDir = (process.env.DATA_DIR || '').trim();
  if (!rawDataDir) {
    fatalStorageError(
      'Environment variable DATA_DIR is not set. Persistent disk path (e.g., /var/data on Render) is strictly required.'
    );
  }

  const dataDir = path.resolve(rawDataDir);
  const sysTmp = path.resolve(os.tmpdir());

  // 1. Prevent using project directory or subdirectories of project code for persistent data
  if (dataDir === PROJECT_ROOT || dataDir.startsWith(PROJECT_ROOT + path.sep)) {
    fatalStorageError(
      `DATA_DIR (${dataDir}) points inside the application code directory (${PROJECT_ROOT}). Persistent data must be stored on an external persistent disk.`
    );
  }

  // 2. Prevent using temporary OS directories (/tmp, /var/tmp, os.tmpdir())
  const normalizedDataDir = dataDir.replace(/^\/private/, '');
  const normalizedSysTmp = sysTmp.replace(/^\/private/, '');
  if (
    normalizedDataDir === '/tmp' ||
    normalizedDataDir.startsWith('/tmp/') ||
    normalizedDataDir === '/var/tmp' ||
    normalizedDataDir.startsWith('/var/tmp/') ||
    normalizedDataDir === normalizedSysTmp ||
    normalizedDataDir.startsWith(normalizedSysTmp + '/')
  ) {
    fatalStorageError(
      `DATA_DIR (${dataDir}) points to a temporary directory. Volatile temp directories are forbidden for persistent data.`
    );
  }

  // 3. Verify DATA_DIR exists and is accessible/writable
  if (!fs.existsSync(dataDir)) {
    fatalStorageError(
      `Persistent storage directory DATA_DIR (${dataDir}) does not exist or persistent disk is not mounted.`
    );
  }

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
    fatalStorageError(
      `Persistent storage directory DATA_DIR (${dataDir}) is not writable: ${err.message}`
    );
  }

  // 4. Initialize persistent subdirectories
  const uploadsDir = path.join(dataDir, 'uploads');
  const backupsDir = path.join(dataDir, 'backups');

  try {
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });
  } catch (err) {
    fatalStorageError(`Failed to initialize subdirectories in DATA_DIR (${dataDir}): ${err.message}`);
  }

  // 5. Resolve and validate DB_PATH inside DATA_DIR
  const dbPath = process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : path.join(dataDir, 'majarra.db');

  if (!dbPath.startsWith(dataDir + path.sep)) {
    fatalStorageError(
      `Database path (${dbPath}) must reside inside DATA_DIR (${dataDir}).`
    );
  }

  // 6. Verify existing database file — NEVER auto-create an empty database!
  if (!fs.existsSync(dbPath)) {
    const defaultRepoSeed = path.join(PROJECT_ROOT, 'storage', 'seeds', 'majarra_initial_seed.db');
    const customSeed = process.env.INITIAL_SEED_DB_PATH ? path.resolve(process.env.INITIAL_SEED_DB_PATH) : null;
    const seedPath = (customSeed && fs.existsSync(customSeed)) ? customSeed : (fs.existsSync(defaultRepoSeed) ? defaultRepoSeed : null);

    if (seedPath && isValidSqliteFile(seedPath)) {
      fs.copyFileSync(seedPath, dbPath);
      console.log(`✅ [Storage] Initialized persistent database at ${dbPath} from verified initial seed ${seedPath}`);
    } else {
      fatalStorageError(
        `Original SQLite database file not found at (${dbPath}) and no valid initial seed was found. Automatic creation of an empty database is strictly disabled to prevent data loss.`
      );
    }
  }

  if (!isValidSqliteFile(dbPath)) {
    fatalStorageError(
      `Database file at (${dbPath}) is empty, corrupted, or not a valid SQLite 3 database. Refusing to start.`
    );
  }

  return {
    DATA_DIR: dataDir,
    DB_PATH: dbPath,
    UPLOADS_DIR: uploadsDir,
    BACKUPS_DIR: backupsDir
  };
}

function isValidSqliteFile(filePath) {
  try {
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

const storageConfig = validateAndInitStorage();

module.exports = {
  ...storageConfig,
  isValidSqliteFile,
  validateAndInitStorage
};
