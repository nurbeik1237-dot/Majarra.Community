const http = require('http');

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch(e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });
    req.on('error', reject);
    if (data) {
      req.write(typeof data === 'string' ? data : JSON.stringify(data));
    }
    req.end();
  });
}

async function runScenarioTest() {
  console.log('--- STARTING SCENARIO TEST FOR majarracommunity@gmail.com ---');

  // 1. Login as Master Owner
  const ownerRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/auth/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, { email: 'nur.beik1237@gmail.com', password: 'Admin@2026' });

  if (ownerRes.status !== 200 || !ownerRes.data.token) {
    console.error('Failed to log in as owner:', ownerRes.data);
    process.exit(1);
  }
  const ownerToken = ownerRes.data.token;
  console.log('✓ Master Owner logged in successfully');

  // 2. Configure user `majarracommunity@gmail.com` with the exact permissions matrix from the screenshot
  const targetPerms = {
    bookings_calendar: 'edit',
    events_forms: 'view',
    digital_archive: 'view',
    feedbacks: 'none',
    bio_links: 'view',
    halls_pricing: 'view',
    settings_backup: 'none'
  };

  const usersListRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/auth/users',
    method: 'GET',
    headers: { 'Authorization': `Bearer ${ownerToken}` }
  });

  const existing = (usersListRes.data.users || []).find(u => u.email.toLowerCase() === 'majarracommunity@gmail.com');
  if (existing) {
    const updateRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: `/api/auth/users/${existing.id}`,
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    }, {
      name: 'majarra community',
      password: 'Majarra@2026',
      permissions: targetPerms
    });
    console.log('✓ Updated existing user with screenshot matrix:', updateRes.status);
  } else {
    const createRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/auth/users',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    }, {
      name: 'majarra community',
      email: 'majarracommunity@gmail.com',
      password: 'Majarra@2026',
      permissions: targetPerms
    });
    console.log('✓ Created user with screenshot matrix:', createRes.status);
  }

  // 3. Log in as majarra community
  const userLoginRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/auth/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, { email: 'majarracommunity@gmail.com', password: 'Majarra@2026' });

  if (userLoginRes.status !== 200 || !userLoginRes.data.token) {
    console.error('Failed to log in as user:', userLoginRes.data);
    process.exit(1);
  }
  const userToken = userLoginRes.data.token;
  console.log('✓ Logged in as majarracommunity@gmail.com successfully');

  const headers = { 'Authorization': `Bearer ${userToken}`, 'Content-Type': 'application/json' };

  const testEndpoints = [
    // bookings_calendar: edit
    { name: 'Bookings list (read)', method: 'GET', path: '/api/admin/bookings/stats', expected: 200 },
    // events_forms: view
    { name: 'Events list (read)', method: 'GET', path: '/api/admin/events', expected: 200 },
    { name: 'Events create (write)', method: 'POST', path: '/api/admin/events', data: { title: 'Test' }, expected: 403 },
    // digital_archive: view
    { name: 'Community members (read)', method: 'GET', path: '/api/admin/community-members', expected: 200 },
    { name: 'Community members (write)', method: 'POST', path: '/api/admin/community-members', data: { full_name: 'Test' }, expected: 403 },
    // bio_links: view
    { name: 'Bio links (read)', method: 'GET', path: '/api/admin/settings/bio', expected: 200 },
    { name: 'Bio links (write)', method: 'POST', path: '/api/admin/settings/bio/links', data: { title: 'Test' }, expected: 403 },
    // feedbacks: none (BLOCKED)
    // halls_pricing: view
    { name: 'Settings/Halls (read)', method: 'GET', path: '/api/admin/settings/halls', expected: 200 },
    { name: 'Halls config (write)', method: 'PUT', path: '/api/admin/settings/halls', data: {}, expected: 403 },
    // settings_backup: none (BLOCKED)
    { name: 'Settings site-info (write)', method: 'PUT', path: '/api/admin/settings/site-info', data: {}, expected: 403 },
    { name: 'Settings policies (write)', method: 'PUT', path: '/api/admin/settings/policies', data: {}, expected: 403 },
    { name: 'Settings backup download', method: 'GET', path: '/api/admin/settings/backup/download', expected: 403 },
    // User Management (restricted to owner)
    { name: 'User Management (list)', method: 'GET', path: '/api/auth/users', expected: 403 },
    // Security audit log (restricted to owner)
    { name: 'Audit log (list)', method: 'GET', path: '/api/auth/audit-log', expected: 403 },
  ];

  let passed = 0;
  for (const t of testEndpoints) {
    const res = await request({
      hostname: 'localhost',
      port: 3000,
      path: t.path,
      method: t.method,
      headers
    }, t.data);

    if (res.status === t.expected) {
      console.log(`[PASS] ${t.name}: Got ${res.status} (Expected ${t.expected})`);
      passed++;
    } else {
      console.error(`[FAIL] ${t.name}: Got ${res.status} (Expected ${t.expected})`);
    }
  }

  console.log(`\nRESULTS: ${passed}/${testEndpoints.length} passed.`);
  if (passed === testEndpoints.length) {
    console.log('ALL API RESTRICTIONS PERFECTLY ENFORCED!');
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runScenarioTest().catch(e => {
  console.error('Fatal error:', e);
  process.exit(1);
});
