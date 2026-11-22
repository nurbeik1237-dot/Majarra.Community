#!/usr/bin/env node
/**
 * MAJARRA COMMUNITY CENTER - SECURE OWNER PASSWORD PROVISIONING SCRIPT
 * Usage:
 *   node scripts/set_owner_password.js [password]
 *   OR: OWNER_PASSWORD="your-strong-password" node scripts/set_owner_password.js
 *   OR run interactively without arguments to be prompted securely.
 */

const readline = require('readline');
const bcrypt = require('bcryptjs');
const { dbGet, dbRun } = require('../config/database');

const OWNER_EMAIL = 'nur.beik1237@gmail.com';

async function promptPassword() {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    // Mute terminal echo for password entry
    const stdin = process.openStdin();
    const onData = (char) => {
      char = char + '';
      switch (char) {
        case '\n':
        case '\r':
        case '\u0004':
          stdin.removeListener('data', onData);
          break;
        default:
          process.stdout.write('\x1B[2K\x1B[200Dأدخل كلمة مرور المالك الجديدة (مخفية): ' + Array(rl.line.length + 1).join('*'));
          break;
      }
    };
    process.stdin.on('data', onData);

    rl.question('أدخل كلمة مرور المالك الجديدة (مخفية): ', (password) => {
      rl.history = rl.history.slice(1);
      rl.close();
      console.log('');
      resolve(password.trim());
    });
  });
}

async function setOwnerPassword() {
  let password = process.argv[2] || process.env.OWNER_PASSWORD;

  if (!password) {
    if (process.stdin.isTTY) {
      password = await promptPassword();
    } else {
      console.error('❌ Error: Password not provided. Supply via argument, OWNER_PASSWORD env var, or interactive TTY.');
      process.exit(1);
    }
  }

  if (!password || password.length < 10) {
    console.error('❌ Error: Owner password must be at least 10 characters long.');
    process.exit(1);
  }

  try {
    const owner = await dbGet(`SELECT id, email FROM admin_users WHERE LOWER(email) = ?`, [OWNER_EMAIL]);

    const hashedPassword = await bcrypt.hash(password, 12);

    if (owner) {
      await dbRun(
        `UPDATE admin_users
         SET password = ?,
             plain_password = NULL,
             role = 'owner',
             is_owner = 1,
             is_active = 1,
             session_version = COALESCE(session_version, 1) + 1
         WHERE id = ?`,
        [hashedPassword, owner.id]
      );
      console.log(`✅ SUCCESS: Owner account (${OWNER_EMAIL}) password updated securely.`);
      console.log(`🔒 Role set to 'owner' with is_owner = 1. Legacy sessions invalidated.`);
    } else {
      await dbRun(
        `INSERT INTO admin_users (name, email, password, role, is_owner, is_active, session_version)
         VALUES ('مالك المركز', ?, ?, 'owner', 1, 1, 1)`,
        [OWNER_EMAIL, hashedPassword]
      );
      console.log(`✅ SUCCESS: Created Owner account (${OWNER_EMAIL}) with secure bcrypt password hash.`);
    }

    process.exit(0);
  } catch (err) {
    console.error('❌ Database error:', err.message);
    process.exit(1);
  }
}

setOwnerPassword();
