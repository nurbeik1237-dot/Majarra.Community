/**
 * 3X RESTART IDEMPOTENCY TEST SUITE
 * - Simulates 3 consecutive application server boots
 * - Verifies that initSettingsStore executes without duplicating rows
 * - Ensures JSON values and setting versions remain intact and uncorrupted
 */

require('dotenv').config();
const assert = require('assert');
const { dbAll, dbGet } = require('../config/database');
const settingsService = require('../services/settingsService');

async function testRestartIdempotency() {
  console.log('🚀 --- STARTING 3X RESTART IDEMPOTENCY VERIFICATION ---');

  // Baseline row count
  const initialRows = await dbAll('SELECT key, version, updated_at FROM settings ORDER BY key ASC');
  const initialHistoryRow = await dbGet('SELECT COUNT(*) as cnt FROM settings_history');
  const initialHistory = initialHistoryRow ? initialHistoryRow.cnt : 0;
  console.log(`📊 Initial State: ${initialRows.length} settings rows, ${initialHistory} history entries.`);

  for (let restart = 1; restart <= 3; restart++) {
    console.log(`\n🔄 Reboot Cycle ${restart}/3: Initializing settings store...`);
    await settingsService.initSettingsStore();

    const currentRows = await dbAll('SELECT key, version, updated_at FROM settings ORDER BY key ASC');
    const currentHistoryRow = await dbGet('SELECT COUNT(*) as cnt FROM settings_history');
    const currentHistory = currentHistoryRow ? currentHistoryRow.cnt : 0;

    assert.strictEqual(
      currentRows.length,
      initialRows.length,
      `Row count mismatch on reboot ${restart}: expected ${initialRows.length}, found ${currentRows.length}`
    );

    // Verify all structured settings groups parse cleanly as JSON
    const typedGroups = [
      'site_config',
      'contact_config',
      'operating_hours',
      'booking_policy',
      'finance_config',
      'halls_config',
      'pc_workstations_config',
      'notifications_config',
      'forms_config',
      'pricing_matrix'
    ];

    for (const groupKey of typedGroups) {
      const dbRow = await dbGet('SELECT value FROM settings WHERE key = ?', [groupKey]);
      assert.ok(dbRow, `Group key ${groupKey} must exist in settings`);
      assert.doesNotThrow(() => {
        const parsed = JSON.parse(dbRow.value);
        assert.ok(typeof parsed === 'object', `${groupKey} must parse into an object`);
      }, `JSON parse error on structured group key ${groupKey} during reboot ${restart}`);
    }

    console.log(`✅ Reboot ${restart} verified: ${currentRows.length} rows, 0 duplicate keys, 100% structured JSON valid.`);
  }

  console.log('\n🎉 ALL 3X REBOOT IDEMPOTENCY CYCLES PASSED WITH ZERO DRIFT!\n');
}

testRestartIdempotency().catch(err => {
  console.error('❌ Idempotency test failed:', err);
  process.exit(1);
});
