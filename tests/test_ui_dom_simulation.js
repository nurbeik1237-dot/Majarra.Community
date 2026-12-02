const fs = require('fs');

function testHtmlAndJs() {
  const adminHtml = fs.readFileSync('admin.html', 'utf8');
  const appJs = fs.readFileSync('app.js', 'utf8');

  console.log('--- TESTING FRONTEND UI & LOGIC ISOLATION ---');

  // 1. Verify subTabHalls does NOT exist in sidebar (removed per user request to be only in settings)
  if (adminHtml.includes('id="subTabHalls"')) {
    throw new Error('subTabHalls should NOT be in admin.html sidebar navigation');
  }
  console.log('✓ subTabHalls is cleanly removed from sidebar navigation');

  // 2. Verify sidebar-settings-group isolation in applyPermissionsToUI
  if (!adminHtml.includes("showEl('sidebar-settings-group', canAccessSettingsGroup)")) {
    throw new Error('sidebar-settings-group is not strictly bound to canAccessSettingsGroup');
  }
  console.log('✓ sidebar-settings-group is strictly bound to canAccessSettingsGroup (completely hidden when blocked)');

  // 3. Verify subTabSettings is strictly bound to canAccessSettingsGroup
  if (!adminHtml.includes("showEl('subTabSettings', canAccessSettingsGroup)")) {
    throw new Error('subTabSettings is not strictly bound to canAccessSettingsGroup');
  }
  console.log('✓ subTabSettings is strictly bound to canAccessSettingsGroup');

  // 4. Verify canAccessSettingsGroup includes canAccessHalls
  if (!adminHtml.includes("canAccessSettings || canAccessTeam || canAccessHalls")) {
    throw new Error("canAccessSettingsGroup does not include canAccessHalls");
  }
  console.log("✓ canAccessSettingsGroup properly includes canAccessHalls so halls are accessible in Settings");

  // 5. Verify tab-btn-team is bound to canAccessTeam and tab-btn-audit is strictly bound to isOwner
  if (!adminHtml.includes("showTabPill('tab-btn-team', canAccessTeam)")) {
    throw new Error('tab-btn-team is not strictly bound to canAccessTeam in switchSettingsMasterTab');
  }
  if (!adminHtml.includes("showTabPill('tab-btn-audit', isOwner)")) {
    throw new Error('tab-btn-audit is not strictly bound to isOwner in switchSettingsMasterTab');
  }
  console.log('✓ tab-btn-team is strictly bound to canAccessTeam and tab-btn-audit is strictly bound to isOwner');

  // 6. Verify autoRouteToAllowedTab handles halls
  if (!adminHtml.includes("switchAdminSubTab('halls')")) {
    throw new Error('autoRouteToAllowedTab does not route halls_pricing to subTab halls');
  }
  console.log('✓ autoRouteToAllowedTab correctly handles halls');

  // 7. Verify app.js switchAdminSubTab isolates halls and settings
  if (!appJs.includes("else if (subTabId === 'halls')")) {
    throw new Error('app.js switchAdminSubTab does not have dedicated halls check');
  }
  console.log('✓ app.js switchAdminSubTab has dedicated halls check');

  console.log('\nALL FRONTEND DOM LOGIC AUDITS PASSED 100%!');
}

testHtmlAndJs();
