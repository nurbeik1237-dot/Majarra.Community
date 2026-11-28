/**
 * ============================================================================
 * MAJARRA COMMUNITY CENTER - PM2 ECOSYSTEM CONFIGURATION (Production VPS)
 * ============================================================================
 * Optimized for single-instance Node.js + SQLite (WAL) to prevent inter-process locks.
 * Supports auto-restart, memory caps, and Turkey timezone (Europe/Istanbul).
 */

module.exports = {
  apps: [
    {
      name: 'majarra-center',
      script: 'server.js',
      cwd: __dirname,
      // Strictly use 1 instance in 'fork' mode for SQLite WAL concurrency stability
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      // Tailored for 1GB-2GB RAM VPS to prevent system starvation
      max_memory_restart: '550M',
      restart_delay: 3000,
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        TZ: 'Europe/Istanbul',
        DATA_DIR: '/var/data',
        DB_PATH: '/var/data/majarra.db',
        PUPPETEER_SKIP_DOWNLOAD: 'true'
      },
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: '/var/log/majarra-error.log',
      out_file: '/var/log/majarra-out.log',
      merge_logs: true
    }
  ]
};
