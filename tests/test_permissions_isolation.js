const http = require('http');

function post(path, data, token) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path,
      method: 'POST',
      headers
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(body) }); }
        catch(e) { resolve({ status: res.statusCode, raw: body }); }
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function get(path, token) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path,
      method: 'GET',
      headers
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(body) }); }
        catch(e) { resolve({ status: res.statusCode, raw: body }); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function runTest() {
  console.log('--- 1. Logging in as Master Owner ---');
  const ownerLogin = await post('/api/auth/login', {
    email: 'nur.beik1237@gmail.com',
    password: 'Admin@2026'
  });
  console.log('Owner login status:', ownerLogin.status, 'success:', ownerLogin.data?.success);
  const ownerToken = ownerLogin.data?.token;
  if (!ownerToken) throw new Error('Owner login failed');

  console.log('--- 2. Creating test user with ONLY digital_archive: view ---');
  const testEmail = 'staff_test_' + Date.now() + '@majarra.org';
  const createUser = await post('/api/auth/users', {
    name: 'موظف الأرشيف التجريبي',
    email: testEmail,
    password: 'Password@123',
    role: 'custom',
    permissions: {
      bookings_calendar: 'none',
      events_forms: 'none',
      digital_archive: 'view',
      feedbacks: 'none',
      bio_links: 'none',
      halls_pricing: 'none',
      settings_backup: 'none'
    }
  }, ownerToken);
  console.log('Create user status:', createUser.status, 'message:', createUser.data?.message);

  console.log('--- 3. Logging in as test user ---');
  const staffLogin = await post('/api/auth/login', {
    email: testEmail,
    password: 'Password@123'
  });
  console.log('Staff login status:', staffLogin.status, 'success:', staffLogin.data?.success);
  const staffToken = staffLogin.data?.token;
  console.log('Staff permissions in login response:', staffLogin.data?.user?.permissions);

  console.log('--- 4. Testing Archive Read (/api/admin/community-members) (Allowed: 200) ---');
  const archiveRead = await get('/api/admin/community-members', staffToken);
  console.log('Archive read status (Expected 200):', archiveRead.status, 'success:', archiveRead.data?.success);

  console.log('--- 5. Testing Archive Edit (Blocked: ReadOnly 403) ---');
  const archiveEdit = await post('/api/admin/community-members', { fullName: 'عضو تجريبي', phone: '0555555555' }, staffToken);
  console.log('Archive edit status (Expected 403):', archiveEdit.status, archiveEdit.data?.message);

  console.log('--- 6. Testing Bookings Calendar Read (/api/admin/bookings) (Blocked: 403) ---');
  const bookingsRead = await get('/api/admin/bookings', staffToken);
  console.log('Bookings read status (Expected 403):', bookingsRead.status, bookingsRead.data?.message);

  console.log('--- 7. Testing Events Read (/api/admin/events) (Blocked: 403) ---');
  const eventsRead = await get('/api/admin/events', staffToken);
  console.log('Events read status (Expected 403):', eventsRead.status, eventsRead.data?.message);

  console.log('--- 8. Testing Settings & User Management (/api/auth/users) (Blocked: 403) ---');
  const usersRead = await get('/api/auth/users', staffToken);
  console.log('Users read status (Expected 403):', usersRead.status, usersRead.data?.message);

  console.log('--- 9. Testing Halls & Pricing (/api/admin/settings/halls) (Blocked: 403) ---');
  const hallsRead = await get('/api/admin/settings', staffToken);
  console.log('Settings read status (Expected 403):', hallsRead.status, hallsRead.data?.message);

  const passed = archiveRead.status === 200 &&
                 archiveEdit.status === 403 &&
                 bookingsRead.status === 403 &&
                 eventsRead.status === 403 &&
                 usersRead.status === 403 &&
                 hallsRead.status === 403;

  if (passed) {
    console.log('\n🎉 ALL 6 PERMISSIONS ISOLATION TESTS PASSED 100%! ZERO LEAKAGE!');
  } else {
    console.error('\n❌ SOME PERMISSIONS TESTS FAILED!');
  }
}

runTest().catch(console.error);
