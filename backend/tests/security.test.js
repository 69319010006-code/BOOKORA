/* =====================================================================
   BOOKORA — Security Test Suite
   รันกับ Test Server แยกพอร์ต (ค่าเริ่มต้น 5600) โดยไม่รบกวนเซิร์ฟเวอร์หลัก
   วิธีรัน:  cd backend && npm run test:security
   หมายเหตุ: ใช้ได้เฉพาะ Local / Test Environment ที่ได้รับอนุญาตเท่านั้น
   ===================================================================== */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const mysql = require('mysql2/promise');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const BACKEND_DIR = path.join(__dirname, '..');
const COVER_DIR = path.join(BACKEND_DIR, 'uploads', 'covers');
const TEST_PORT = Number(process.env.SECURITY_TEST_PORT) || 5600;
const BASE = `http://127.0.0.1:${TEST_PORT}`;

let passed = 0;
let failed = 0;
const failures = [];

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}
function eq(actual, expected, msg) {
  if (actual !== expected) throw new Error(`${msg || 'expected'}: got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    failures.push({ name, message: err.message });
    console.log(`  FAIL  ${name}\n        -> ${err.message}`);
  }
}

// ---------- HTTP Client (Cookie Jar + CSRF Token) ----------
class Client {
  constructor(ip = null) {
    this.cookies = new Map();
    this.csrf = null;
    this.ip = ip;
  }

  cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  storeCookies(res) {
    const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const raw of list) {
      const [pair] = raw.split(';');
      const idx = pair.indexOf('=');
      if (idx < 0) continue;
      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      if (!value || /Max-Age=0/i.test(raw) || /Expires=Thu, 01 Jan 1970/i.test(raw)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  async raw(method, urlPath, { body, headers = {}, form = false } = {}) {
    const h = { Accept: 'application/json', ...headers };
    if (this.ip) h['X-Forwarded-For'] = this.ip;
    const cookie = this.cookieHeader();
    if (cookie) h.Cookie = cookie;

    const options = { method, headers: h };
    if (body !== undefined && body !== null) {
      if (form) {
        options.body = body;
      } else {
        h['Content-Type'] = h['Content-Type'] || 'application/json';
        options.body = typeof body === 'string' ? body : JSON.stringify(body);
      }
    }
    const res = await fetch(BASE + urlPath, options);
    this.storeCookies(res);
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (err) { data = null; }
    return { status: res.status, data, text, headers: res.headers };
  }

  async fetchCsrf() {
    const r = await this.raw('GET', '/api/auth/csrf');
    this.csrf = r.data && r.data.csrfToken ? r.data.csrfToken : null;
    return this.csrf;
  }

  async request(method, urlPath, { body, headers = {}, form = false, csrf = true } = {}) {
    const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    const h = { ...headers };
    if (isMutation && csrf) {
      if (!this.csrf) await this.fetchCsrf();
      if (this.csrf) h['X-CSRF-Token'] = this.csrf;
    }
    const res = await this.raw(method, urlPath, { body, headers: h, form });
    if (res.data) {
      if (typeof res.data.csrfToken === 'string') this.csrf = res.data.csrfToken;
      else if (res.data.data && typeof res.data.data.csrfToken === 'string') this.csrf = res.data.data.csrfToken;
    }
    return res;
  }

  async login(username, password, opts = {}) {
    await this.fetchCsrf();
    const res = await this.request('POST', '/api/auth/login', { body: { username, password }, ...opts });
    if (res.data && res.data.csrfToken) this.csrf = res.data.csrfToken;
    return res;
  }

  get(urlPath, opts = {}) { return this.request('GET', urlPath, opts); }
  post(urlPath, body, opts = {}) { return this.request('POST', urlPath, { body, ...opts }); }
  put(urlPath, body, opts = {}) { return this.request('PUT', urlPath, { body, ...opts }); }
  patch(urlPath, body, opts = {}) { return this.request('PATCH', urlPath, { body, ...opts }); }
  del(urlPath, opts = {}) { return this.request('DELETE', urlPath, opts); }
}

// ---------- Test Server ----------
let serverProc = null;
let db = null;

function startServer() {
  return new Promise((resolve, reject) => {
    const env = {
      ...process.env,
      NODE_ENV: 'development',
      HOST: '127.0.0.1',
      PORT: String(TEST_PORT),
      TRUST_PROXY: '1',
      LOGIN_RATE_LIMIT: '12',
      REGISTER_RATE_LIMIT: '3',
      SEARCH_RATE_LIMIT: '8',
      API_RATE_LIMIT: '1000',
      LOGIN_MAX_ATTEMPTS: '5',
      LOGIN_LOCK_MINUTES: '15',
    };
    serverProc = spawn(process.execPath, ['server.js'], { cwd: BACKEND_DIR, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) { settled = true; reject(new Error('Test server เริ่มไม่ทันเวลา: ' + out.slice(-400))); }
    }, 20000);
    serverProc.stdout.on('data', (d) => {
      out += d.toString();
      if (!settled && out.includes('พร้อมใช้งาน')) {
        settled = true;
        clearTimeout(timer);
        resolve();
      }
    });
    serverProc.stderr.on('data', (d) => { out += d.toString(); });
    serverProc.on('exit', (code) => {
      if (!settled) { settled = true; clearTimeout(timer); reject(new Error(`Test server ออกก่อนกำหนด (code ${code}): ${out.slice(-400)}`)); }
    });
  });
}

async function stopServer() {
  if (!serverProc) return;
  const proc = serverProc;
  serverProc = null;
  await new Promise((resolve) => {
    proc.once('exit', resolve);
    proc.kill('SIGTERM');
    setTimeout(() => { try { proc.kill('SIGKILL'); } catch (err) { /* ignore */ } resolve(); }, 3000);
  });
}

async function cleanupTempData() {
  if (!db) return;
  try {
    const [books] = await db.execute("SELECT cover_image FROM books WHERE isbn LIKE '97899900000%'");
    for (const b of books) {
      if (b.cover_image && b.cover_image.startsWith('/uploads/covers/')) {
        const file = path.join(COVER_DIR, path.basename(b.cover_image));
        try { fs.unlinkSync(file); } catch (err) { /* ignore */ }
      }
    }
    await db.execute("DELETE FROM users WHERE username LIKE 'sectest%'");
    await db.execute("DELETE FROM books WHERE isbn LIKE '97899900000%'");
    await db.execute("DELETE FROM notifications WHERE title LIKE 'แจ้งเตือนความปลอดภัย%' AND created_at >= NOW() - INTERVAL 1 HOUR");
  } catch (err) {
    console.warn('[CLEANUP] ล้างข้อมูลทดสอบไม่สำเร็จ:', err.message);
  }
}

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

(async () => {
  console.log(`\nBOOKORA Security Test Suite — ${BASE}\n`);
  try {
    db = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'bookora_app',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'bookora_db',
      dateStrings: true,
    });
    await cleanupTempData();
    await startServer();

    const admin = new Client();
    const adminLogin = await admin.login('admin', 'admin123');
    assert(adminLogin.status === 200, `admin login failed: ${adminLogin.status} ${adminLogin.text.slice(0, 120)}`);

    const member = new Client();
    const memberLogin = await member.login('M001', 'member123');
    assert(memberLogin.status === 200, `member login failed: ${memberLogin.status}`);
    const memberId = memberLogin.data.data.id;

    const librarian = new Client();
    const librarianLogin = await librarian.login('librarian', 'librarian123');
    assert(librarianLogin.status === 200, `librarian login failed: ${librarianLogin.status}`);

    // ================================================================
    // 1) SECURITY HEADERS & REQUEST HANDLING
    // ================================================================
    console.log('\n[1] Security Headers & Request Handling');

    await test('Security headers (Helmet) ถูกส่งครบและไม่เปิดเผย X-Powered-By', async () => {
      const r = await new Client().raw('GET', '/pages/index.html');
      eq(r.status, 200, 'index status');
      const csp = r.headers.get('content-security-policy') || '';
      assert(csp.includes("default-src 'self'"), 'CSP default-src');
      assert(csp.includes("script-src 'self'"), 'CSP script-src');
      assert(csp.includes("script-src-attr 'none'"), 'CSP script-src-attr none');
      assert(csp.includes("frame-ancestors 'none'"), 'CSP frame-ancestors');
      eq(r.headers.get('x-frame-options'), 'DENY', 'X-Frame-Options');
      eq(r.headers.get('x-content-type-options'), 'nosniff', 'X-Content-Type-Options');
      assert((r.headers.get('referrer-policy') || '').includes('strict-origin'), 'Referrer-Policy');
      eq(r.headers.get('cross-origin-opener-policy'), 'same-origin', 'COOP');
      assert(!r.headers.get('x-powered-by'), 'X-Powered-By must be absent');
      assert(r.headers.get('x-request-id'), 'X-Request-Id must exist');
    });

    await test('API ที่ไม่มีอยู่ตอบ 404 JSON พร้อม requestId และไม่มี Stack Trace', async () => {
      const r = await new Client().get('/api/does-not-exist');
      eq(r.status, 404, 'status');
      eq(r.data.success, false, 'success');
      assert(r.data.requestId, 'requestId');
      assert(!/at\s+\w+\s+\(/.test(r.text), 'must not contain stack trace');
    });

    await test('Request Body ใหญ่เกินกำหนดถูกปฏิเสธ 413', async () => {
      const big = { username: 'a'.repeat(150 * 1024), password: 'x' };
      const r = await new Client().raw('POST', '/api/auth/login', { body: big });
      eq(r.status, 413, 'status');
      assert(r.data && r.data.success === false, 'json error');
    });

    await test('Content-Type ที่ไม่รองรับถูกปฏิเสธ 415', async () => {
      const r = await new Client().raw('POST', '/api/auth/login', {
        body: 'username=admin&password=admin123',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      eq(r.status, 415, 'status');
      eq(r.data.code, 'UNSUPPORTED_MEDIA_TYPE', 'code');
    });

    await test('JSON ผิดรูปแบบถูกปฏิเสธ 400', async () => {
      const r = await new Client().raw('POST', '/api/auth/login', {
        body: '{"username": "admin", ',
        headers: { 'Content-Type': 'application/json' },
      });
      eq(r.status, 400, 'status');
      assert(r.data && r.data.success === false, 'json error');
    });

    await test('CORS อนุญาตเฉพาะ Origin ที่กำหนด', async () => {
      const allowedOrigin = `http://localhost:${TEST_PORT}`;
      const ok = await new Client().raw('OPTIONS', '/api/auth/login', {
        headers: { Origin: allowedOrigin, 'Access-Control-Request-Method': 'POST' },
      });
      eq(ok.headers.get('access-control-allow-origin'), allowedOrigin, 'allowed origin');
      const bad = await new Client().raw('OPTIONS', '/api/auth/login', {
        headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'POST' },
      });
      assert(!bad.headers.get('access-control-allow-origin'), 'evil origin must not get ACAO');
    });

    // ================================================================
    // 2) CSRF & ORIGIN
    // ================================================================
    console.log('\n[2] CSRF & Origin Protection');

    await test('POST ที่เปลี่ยนข้อมูลโดยไม่มี CSRF Token ถูกปฏิเสธ 403', async () => {
      const c = new Client();
      await c.fetchCsrf();
      const r = await c.request('POST', '/api/auth/login', { body: { username: 'admin', password: 'admin123' }, csrf: false });
      eq(r.status, 403, 'status');
      eq(r.data.code, 'CSRF_INVALID', 'code');
    });

    await test('CSRF Token ผิดถูกปฏิเสธ 403', async () => {
      const c = new Client();
      await c.fetchCsrf();
      const r = await c.request('POST', '/api/auth/login', {
        body: { username: 'admin', password: 'admin123' },
        headers: { 'X-CSRF-Token': 'f'.repeat(64) },
        csrf: false,
      });
      eq(r.status, 403, 'status');
      eq(r.data.code, 'CSRF_INVALID', 'code');
    });

    await test('Origin ที่ไม่อนุญาตถูกปฏิเสธ 403 (แม้มี CSRF Token)', async () => {
      const c = new Client();
      await c.fetchCsrf();
      const r = await c.request('POST', '/api/auth/login', {
        body: { username: 'admin', password: 'admin123' },
        headers: { Origin: 'http://evil.example' },
      });
      eq(r.status, 403, 'status');
      eq(r.data.code, 'ORIGIN_REJECTED', 'code');
    });

    await test('CSRF Token ถูกออกใหม่หลัง Login สำเร็จ (กัน Token Fixation)', async () => {
      const c = new Client();
      await c.fetchCsrf();
      const before = c.csrf;
      const r = await c.login('M001', 'member123');
      eq(r.status, 200, 'login status');
      assert(c.csrf && c.csrf !== before, 'csrf token must rotate after login');
    });

    await test('GET /api/auth/me สำหรับ Guest ตอบ 200 user=null พร้อม CSRF Token', async () => {
      const r = await new Client().get('/api/auth/me');
      eq(r.status, 200, 'status');
      eq(r.data.data.user, null, 'user');
      assert(r.data.data.csrfToken && r.data.data.csrfToken.length === 64, 'csrfToken');
    });

    // ================================================================
    // 3) AUTHENTICATION & SESSION SECURITY
    // ================================================================
    console.log('\n[3] Authentication & Session Security');

    await test('Cookie Session มี HttpOnly, SameSite=Lax และ Path=/', async () => {
      const c = new Client();
      await c.fetchCsrf();
      const r = await c.request('POST', '/api/auth/login', { body: { username: 'librarian', password: 'librarian123' } });
      eq(r.status, 200, 'login status');
      const cookies = r.headers.getSetCookie();
      const sid = cookies.find((x) => x.startsWith('bookora.sid='));
      assert(sid, 'session cookie must exist');
      assert(/HttpOnly/i.test(sid), 'HttpOnly');
      assert(/SameSite=Lax/i.test(sid), 'SameSite=Lax');
      assert(/Path=\//i.test(sid), 'Path=/');
    });

    await test('Session ID เปลี่ยนหลัง Login (Session Fixation Protection)', async () => {
      const c = new Client();
      await c.fetchCsrf();
      const before = c.cookies.get('bookora.sid');
      assert(before, 'guest session id');
      const r = await c.login('librarian', 'librarian123');
      eq(r.status, 200, 'login status');
      const after = c.cookies.get('bookora.sid');
      assert(after && after !== before, 'session id must change after login');
    });

    await test('API ที่ต้อง Login ตอบ 401 เมื่อไม่ได้เข้าสู่ระบบ', async () => {
      const r = await new Client().get('/api/borrows');
      eq(r.status, 401, 'status');
    });

    await test('Logout ทำลาย Session เดิม (นำ Cookie เดิมมาใช้ซ้ำไม่ได้)', async () => {
      const c = new Client();
      await c.login('librarian', 'librarian123');
      const oldCookie = c.cookieHeader();
      const out = await c.post('/api/auth/logout');
      eq(out.status, 200, 'logout status');
      const reuse = await new Client().raw('GET', '/api/borrows', { headers: { Cookie: oldCookie } });
      eq(reuse.status, 401, 'old session must be invalid');
    });

    await test('ไม่เปิดเผย Password Hash หรือข้อมูลลับใน API Response', async () => {
      const r = await admin.get('/api/auth/me');
      eq(r.status, 200, 'me status');
      assert(!/password|\$2[aby]\$/.test(r.text), 'response must not contain password/hash');
      const login = await new Client().login('admin', 'admin123');
      assert(!/password|\$2[aby]\$/.test(login.text), 'login response must not contain password/hash');
    });

    await test('Login รหัสผ่านผิดตอบ 401 แบบข้อความกลาง ๆ และบันทึก Audit Log', async () => {
      const c = new Client('10.9.9.10');
      const r = await c.login('M001', 'wrong-password-xyz');
      eq(r.status, 401, 'status');
      eq(r.data.message, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 'generic message');
      const logs = await admin.get('/api/security/logs?event_type=login&result=failure&search=M001&limit=5');
      eq(logs.status, 200, 'logs status');
      assert(logs.data.data.length >= 1, 'failed login must be audited');
    });

    // ================================================================
    // 4) AUTHORIZATION / RBAC / IDOR
    // ================================================================
    console.log('\n[4] Authorization, RBAC & IDOR Protection');

    await test('Member ถูกปฏิเสธ API ของเจ้าหน้าที่ (403)', async () => {
      for (const [method, url, body] of [
        ['GET', '/api/members'],
        ['GET', '/api/security/logs'],
        ['GET', '/api/security/overview'],
        ['GET', '/api/dashboard/stats'],
        ['PUT', '/api/settings', { library_name: 'HACK', fine_per_day: 0, loan_days: 1, due_soon_days: 1, max_books_default: 20 }],
        ['POST', '/api/books', { title: 'x' }],
        ['DELETE', '/api/books/1'],
      ]) {
        const r = await member.request(method, url, { body });
        eq(r.status, 403, `${method} ${url}`);
      }
    });

    await test('Librarian ถูกปฏิเสธงานเฉพาะ Admin (Security Audit / Settings / Role)', async () => {
      const sec = await librarian.get('/api/security/overview');
      eq(sec.status, 403, 'security overview');
      const logs = await librarian.get('/api/security/logs');
      eq(logs.status, 403, 'security logs');
      const set = await librarian.put('/api/settings', { library_name: 'BOOKORA', fine_per_day: 5, loan_days: 14, due_soon_days: 3, max_books_default: 3 });
      eq(set.status, 403, 'settings update');
      const role = await librarian.patch('/api/members/3/role', { role: 'admin' });
      eq(role.status, 403, 'role change');
      const dash = await librarian.get('/api/dashboard/stats');
      eq(dash.status, 200, 'dashboard stats');
      eq(dash.data.data.security, null, 'librarian must not receive security data');
    });

    await test('Member อ่านรายการยืมของสมาชิกคนอื่นไม่ได้ (IDOR) และถูกบันทึก Audit', async () => {
      const r = await member.get('/api/borrows/2');
      eq(r.status, 403, 'status');
      const logs = await admin.get('/api/security/logs?event_type=idor_attempt&limit=5');
      assert(logs.data.data.some((l) => l.username === 'M001'), 'idor_attempt audit log');
    });

    await test('Member คืนหนังสือของสมาชิกคนอื่นไม่ได้ (IDOR)', async () => {
      const r = await member.post('/api/borrows/2/return');
      eq(r.status, 403, 'status');
    });

    await test('Member ส่ง user_id ของคนอื่นในรายการยืม ได้เฉพาะข้อมูลของตัวเอง', async () => {
      const r = await member.get('/api/borrows?user_id=4&limit=100');
      eq(r.status, 200, 'status');
      assert(r.data.data.every((row) => Number(row.user_id) === Number(memberId)), 'must only return own rows');
    });

    await test('Member ไม่สามารถแก้ Role/Status ผ่าน Profile (Mass Assignment)', async () => {
      const me = await member.get('/api/auth/me');
      const u = me.data.data.user;
      const r = await member.put('/api/auth/profile', {
        full_name: u.full_name,
        email: u.email,
        phone: u.phone,
        classroom: u.classroom,
        role: 'admin',
        status: 'suspended',
        max_books: 99,
      });
      eq(r.status, 200, 'profile update status');
      const after = await member.get('/api/auth/me');
      eq(after.data.data.user.role, 'member', 'role must stay member');
      eq(after.data.data.user.status, 'active', 'status must stay active');
      eq(Number(after.data.data.user.max_books), Number(u.max_books), 'max_books must not change');
    });

    await test('สมัครสมาชิกด้วย role=admin ถูกบังคับเป็น member ที่ฝั่ง Server', async () => {
      const c = new Client('10.9.9.70');
      await c.fetchCsrf();
      const r = await c.post('/api/auth/register', {
        full_name: 'Security Register',
        username: 'sectest_reg',
        email: 'sectest_reg@example.com',
        phone: '0800000001',
        classroom: 'TEST',
        password: 'Test1234',
        confirm_password: 'Test1234',
        role: 'admin',
        status: 'suspended',
        max_books: 99,
      });
      eq(r.status, 201, `register status: ${r.text.slice(0, 120)}`);
      eq(r.data.data.role, 'member', 'role');
      eq(r.data.data.status, 'active', 'status');
      eq(Number(r.data.data.max_books), 3, 'max_books default');
    });

    await test('Notification ของผู้ใช้อื่นถูกปฏิเสธ (404) และบันทึก Audit', async () => {
      const [rows] = await db.execute('SELECT id FROM notifications WHERE user_id <> ? ORDER BY id DESC LIMIT 1', [memberId]);
      assert(rows[0], 'need notification of another user');
      const r = await member.patch(`/api/notifications/${rows[0].id}/read`);
      eq(r.status, 404, 'status');
      const logs = await admin.get('/api/security/logs?event_type=access_denied&search=notification&limit=5');
      assert(logs.data.data.length >= 1, 'access_denied audit log');
    });

    // ================================================================
    // 5) INPUT VALIDATION / SQL INJECTION / XSS
    // ================================================================
    console.log('\n[5] Input Validation, SQL Injection & XSS');

    await test('SQL Injection ใน Login ถูกป้องกัน (401)', async () => {
      const c = new Client('10.9.9.11');
      const r = await c.login("admin' OR '1'='1", 'anything');
      eq(r.status, 401, 'status');
    });

    await test('SQL Injection ใน Search ถูกป้องกันด้วย Parameterized Query', async () => {
      const r = await new Client().get("/api/books?search=' OR 1=1 --");
      eq(r.status, 200, 'status');
      eq(r.data.data.length, 0, 'must not return all rows');
      const all = await new Client().get('/api/books?limit=100');
      assert(all.data.pagination.total >= 12, 'books table must remain intact');
    });

    await test('SQL Injection ใน Sort ถูกปฏิเสธโดย Schema Validation (400)', async () => {
      const r = await new Client().get('/api/books?sort=' + encodeURIComponent('title; DROP TABLE books'));
      eq(r.status, 400, 'status');
      const all = await new Client().get('/api/books?limit=1');
      eq(all.status, 200, 'books still available');
    });

    await test('พารามิเตอร์ id ผิดรูปแบบถูกปฏิเสธ 400', async () => {
      const r = await new Client().get('/api/books/' + encodeURIComponent('1 OR 1=1'));
      eq(r.status, 400, 'status');
    });

    await test('Schema Validation ปฏิเสธข้อมูลหนังสือไม่ครบ/ผิดชนิด (400)', async () => {
      const r = await admin.post('/api/books', { title: '', author: '', publisher: '', isbn: '', category_id: 'abc', total_copies: 0, location: '' });
      eq(r.status, 400, 'status');
      assert(r.data.errors && r.data.errors.title, 'field errors');
    });

    await test('XSS Payload ถูก Sanitize (ตัดแท็ก HTML) ก่อนบันทึก', async () => {
      const r = await admin.post('/api/books', {
        title: '<script>alert(1)</script>XSS Book',
        author: 'Tester',
        publisher: 'Test Publisher',
        isbn: '9789990000016',
        category_id: 1,
        description: '<img src=x onerror=alert(1)>desc',
        total_copies: 1,
        location: 'T-XSS',
      });
      eq(r.status, 201, `status: ${r.text.slice(0, 120)}`);
      assert(!/<script|<img/i.test(r.data.data.title), 'title must be sanitized');
      assert(!/<img/i.test(r.data.data.description), 'description must be sanitized');
    });

    // ================================================================
    // 6) FILE UPLOAD SECURITY
    // ================================================================
    console.log('\n[6] File Upload Security');

    function bookForm(overrides = {}, file = null) {
      const fd = new FormData();
      const base = {
        title: 'Security Upload Test', author: 'Tester', publisher: 'Test Publisher',
        isbn: '9789990000023', category_id: '1', description: '', total_copies: '1', location: 'T-UP',
        ...overrides,
      };
      Object.entries(base).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('cover', file.blob, file.name);
      return fd;
    }

    await test('อัปโหลดไฟล์ที่ไม่ใช่รูปภาพ (evil.php) ถูกปฏิเสธ 400', async () => {
      const file = { blob: new Blob(['<?php echo "hack"; ?>'], { type: 'image/jpeg' }), name: 'evil.php' };
      const r = await admin.post('/api/books', bookForm({}, file), { form: true });
      eq(r.status, 400, 'status');
      assert(r.data.code === 'UNSUPPORTED_FILE_TYPE' || r.data.errors, 'rejected');
    });

    await test('อัปโหลดไฟล์ปลอมที่อ้างเป็น image/png (Magic Bytes ไม่ตรง) ถูกปฏิเสธ 400', async () => {
      const file = { blob: new Blob(['this is not a real png file'], { type: 'image/png' }), name: 'fake.png' };
      const r = await admin.post('/api/books', bookForm({}, file), { form: true });
      eq(r.status, 400, 'status');
      eq(r.data.code, 'INVALID_FILE_CONTENT', 'code');
    });

    await test('อัปโหลดรูปภาพจริงผ่าน และไฟล์ถูกเสิร์ฟพร้อม nosniff + ถูกลบเมื่อลบหนังสือ', async () => {
      const file = { blob: new Blob([PNG_1X1], { type: 'image/png' }), name: 'cover.png' };
      const r = await admin.post('/api/books', bookForm({}, file), { form: true });
      eq(r.status, 201, `status: ${r.text.slice(0, 160)}`);
      const cover = r.data.data.cover_image;
      assert(cover && cover.startsWith('/uploads/covers/'), 'cover path');
      const img = await new Client().raw('GET', cover);
      eq(img.status, 200, 'cover served');
      eq(img.headers.get('x-content-type-options'), 'nosniff', 'nosniff on upload');
      const del = await admin.del(`/api/books/${r.data.data.id}`);
      eq(del.status, 200, 'delete book');
      const gone = await new Client().raw('GET', cover);
      eq(gone.status, 404, 'cover must be removed with book');
    });

    // ================================================================
    // 7) ACCOUNT LOCKOUT, RATE LIMIT & MONITORING
    // ================================================================
    console.log('\n[7] Account Lockout, Rate Limiting & Monitoring');

    let tempMemberId = null;

    await test('สร้างบัญชีทดสอบสำหรับ Lockout/Suspend', async () => {
      const r = await admin.post('/api/members', {
        full_name: 'Security Lock Test', username: 'sectest_lock', email: 'sectest_lock@example.com',
        phone: '0800000002', classroom: 'TEST', status: 'active', max_books: 2, password: 'Test1234',
      });
      eq(r.status, 201, `status: ${r.text.slice(0, 140)}`);
      tempMemberId = r.data.data.id;
    });

    await test('Login ล้มเหลว 5 ครั้ง → บัญชีถูกจำกัดชั่วคราว 423 + Audit + แจ้งเตือน Admin', async () => {
      const c = new Client('10.9.9.1');
      let last = null;
      for (let i = 0; i < 5; i += 1) last = await c.login('sectest_lock', 'wrong-pass');
      eq(last.status, 423, '5th failure status');
      eq(last.data.code, 'ACCOUNT_LOCKED', 'code');
      const c2 = new Client('10.9.9.2');
      const locked = await c2.login('sectest_lock', 'Test1234');
      eq(locked.status, 423, 'correct password must still be blocked while locked');
      const ov = await admin.get('/api/security/overview');
      assert(ov.data.data.locked_accounts.some((a) => a.username === 'sectest_lock'), 'locked account listed');
      const logs = await admin.get('/api/security/logs?event_type=suspicious_login&search=sectest_lock&limit=5');
      assert(logs.data.data.length >= 1, 'suspicious_login audit');
      const notif = await admin.get('/api/notifications?limit=50');
      assert(notif.data.data.some((n) => n.title.includes('แจ้งเตือนความปลอดภัย')), 'admin notification');
    });

    await test('Admin ปลดล็อกบัญชีได้ทันที และ Login กลับมาใช้งานได้', async () => {
      const un = await admin.post('/api/security/unlock', { user_id: tempMemberId });
      eq(un.status, 200, 'unlock status');
      const c = new Client('10.9.9.3');
      const r = await c.login('sectest_lock', 'Test1234');
      eq(r.status, 200, 'login after unlock');
      const logs = await admin.get('/api/security/logs?event_type=unlock_account&limit=5');
      assert(logs.data.data.length >= 1, 'unlock_account audit');
    });

    await test('Admin ระงับบัญชีที่สงสัยได้ และบัญชีนั้นถูกบล็อกทันที (Login 403)', async () => {
      const sus = await admin.patch(`/api/security/accounts/${tempMemberId}/status`, { status: 'suspended' });
      eq(sus.status, 200, 'suspend status');
      const c = new Client('10.9.9.4');
      const r = await c.login('sectest_lock', 'Test1234');
      eq(r.status, 403, 'suspended login status');
      eq(r.data.code, 'ACCOUNT_SUSPENDED', 'code');
      const act = await admin.patch(`/api/security/accounts/${tempMemberId}/status`, { status: 'active' });
      eq(act.status, 200, 'reactivate status');
      const c2 = new Client('10.9.9.5');
      const ok = await c2.login('sectest_lock', 'Test1234');
      eq(ok.status, 200, 'login after reactivate');
    });

    await test('Rate Limit Login: พยายามล้มเหลวเกินกำหนดจาก IP เดียวกันได้ 429', async () => {
      const c = new Client('10.9.9.99');
      await c.fetchCsrf();
      let last = null;
      for (let i = 0; i < 13; i += 1) {
        last = await c.post('/api/auth/login', { username: `sectest_nouser_${i}`, password: 'x' });
      }
      eq(last.status, 429, '13th attempt status');
      const logs = await admin.get('/api/security/logs?event_type=rate_limit_exceeded&limit=5');
      assert(logs.data.data.length >= 1, 'rate_limit_exceeded audit');
    });

    await test('Rate Limit Register: สร้างบัญชีถี่เกินกำหนดได้ 429', async () => {
      const c = new Client('10.9.9.88');
      await c.fetchCsrf();
      let last = null;
      for (let i = 0; i < 4; i += 1) last = await c.post('/api/auth/register', {});
      eq(last.status, 429, '4th register status');
    });

    await test('Rate Limit Search: เรียกค้นหาถี่เกินกำหนดได้ 429', async () => {
      const c = new Client('10.9.9.77');
      let last = null;
      for (let i = 0; i < 9; i += 1) last = await c.get('/api/books?search=a');
      eq(last.status, 429, '9th search status');
    });

    // ================================================================
    // 8) AUDIT LOG SECURITY
    // ================================================================
    console.log('\n[8] Audit Log Security');

    await test('Audit Log ดูได้เฉพาะ Admin และแก้ไข/ลบผ่าน API ไม่ได้', async () => {
      const m = await member.get('/api/security/logs');
      eq(m.status, 403, 'member denied');
      const l = await librarian.get('/api/security/logs');
      eq(l.status, 403, 'librarian denied');
      const a = await admin.get('/api/security/logs?limit=5');
      eq(a.status, 200, 'admin allowed');
      const row = a.data.data[0];
      assert(row.request_id && row.event_type && row.result && row.created_at, 'audit fields');
      const del = await admin.del('/api/security/logs/1');
      eq(del.status, 404, 'no delete endpoint');
      const put = await admin.put('/api/security/logs/1', { result: 'success' });
      eq(put.status, 404, 'no update endpoint');
    });

    await test('Audit Log ไม่บันทึก Password / Token / Secret', async () => {
      const a = await admin.get('/api/security/logs?limit=100');
      const text = JSON.stringify(a.data.data);
      for (const secret of ['admin123', 'member123', 'librarian123', 'Test1234', 'wrong-pass']) {
        assert(!text.includes(secret), `audit log must not contain "${secret}"`);
      }
      assert(!/csrfToken|bookora\.sid|SESSION_SECRET/i.test(text), 'audit log must not contain tokens/secrets');
    });

    await test('Audit Log บันทึก Role Change / Setting Change / Member / Book / Borrow / Return', async () => {
      const role1 = await admin.patch(`/api/members/${tempMemberId}/role`, { role: 'librarian' });
      eq(role1.status, 200, 'role change to librarian');
      const role2 = await admin.patch(`/api/members/${tempMemberId}/role`, { role: 'member' });
      eq(role2.status, 200, 'role change back to member');
      const set = await admin.put('/api/settings', { library_name: 'BOOKORA', fine_per_day: 5, loan_days: 14, due_soon_days: 3, max_books_default: 3 });
      eq(set.status, 200, 'settings update');
      const logs = await admin.get('/api/security/logs?limit=100');
      const types = new Set(logs.data.data.map((l) => l.event_type));
      for (const t of ['role_change', 'setting_change', 'member_create', 'book_create', 'book_delete', 'login', 'logout']) {
        assert(types.has(t), `audit event missing: ${t}`);
      }
    });

    // ================================================================
    // 9) DATABASE TRANSACTION INTEGRITY
    // ================================================================
    console.log('\n[9] Database Transaction Integrity');

    let bookA = null;
    let bookB = null;
    let borrower = null;
    let borrowerId = null;

    await test('เตรียมข้อมูลทดสอบการยืม-คืน (หนังสือ 2 เล่ม + สมาชิกโควตา 1 เล่ม)', async () => {
      const b1 = await admin.post('/api/books', {
        title: 'Security Test Book A', author: 'Tester', publisher: 'Test Publisher', isbn: '9789990000030',
        category_id: 1, description: '', total_copies: 1, location: 'T-01',
      });
      eq(b1.status, 201, `book A: ${b1.text.slice(0, 120)}`);
      bookA = b1.data.data.id;
      const b2 = await admin.post('/api/books', {
        title: 'Security Test Book B', author: 'Tester', publisher: 'Test Publisher', isbn: '9789990000047',
        category_id: 1, description: '', total_copies: 2, location: 'T-02',
      });
      eq(b2.status, 201, 'book B');
      bookB = b2.data.data.id;
      const m = await admin.post('/api/members', {
        full_name: 'Security Borrow Test', username: 'sectest_borrow', email: 'sectest_borrow@example.com',
        phone: '0800000003', classroom: 'TEST', status: 'active', max_books: 1, password: 'Test1234',
      });
      eq(m.status, 201, `member: ${m.text.slice(0, 120)}`);
      borrowerId = m.data.data.id;
      borrower = new Client('10.9.9.20');
      const lg = await borrower.login('sectest_borrow', 'Test1234');
      eq(lg.status, 200, 'borrower login');
    });

    await test('ยืมหนังสือสำเร็จ → สต็อกลดลง 1 และกันการยืมซ้ำ/ยืมเกินจำนวน', async () => {
      const r = await borrower.post('/api/borrows', { items: [{ book_id: bookA, qty: 1 }] });
      eq(r.status, 201, `borrow status: ${r.text.slice(0, 140)}`);
      eq(Number(r.data.data.user_id), Number(borrowerId), 'borrow for self');
      const b = await admin.get(`/api/books/${bookA}`);
      eq(Number(b.data.data.available_copies), 0, 'available after borrow');
      const again = await borrower.post('/api/borrows', { items: [{ book_id: bookA, qty: 1 }] });
      eq(again.status, 400, 'no stock / duplicate must fail');
      const bAfter = await admin.get(`/api/books/${bookA}`);
      eq(Number(bAfter.data.data.available_copies), 0, 'stock must not go negative');
    });

    await test('Member ไม่สามารถยืมแทนสมาชิกคนอื่นได้ (Server ใช้ Session ID)', async () => {
      const m = await admin.post('/api/members', {
        full_name: 'Security Borrow Other', username: 'sectest_borrow2', email: 'sectest_borrow2@example.com',
        phone: '0800000004', classroom: 'TEST', status: 'active', max_books: 1, password: 'Test1234',
      });
      eq(m.status, 201, `member2: ${m.text.slice(0, 120)}`);
      const otherId = m.data.data.id;
      const c = new Client('10.9.9.21');
      const lg = await c.login('sectest_borrow2', 'Test1234');
      eq(lg.status, 200, 'borrower2 login');
      const r = await c.post('/api/borrows', { member_id: 4, items: [{ book_id: bookB, qty: 1 }] });
      eq(r.status, 201, `borrow status: ${r.text.slice(0, 140)}`);
      eq(Number(r.data.data.user_id), Number(otherId), 'must borrow for self only');
      const ret = await c.post(`/api/borrows/${r.data.data.id}/return`);
      eq(ret.status, 200, 'cleanup return');
    });

    await test('คืนหนังสือสำเร็จ → สต็อกกลับมา และป้องกันการคืนซ้ำ', async () => {
      const list = await borrower.get('/api/borrows?status=active&limit=10');
      const tx = list.data.data.find((t) => Number(t.user_id) === Number(borrowerId));
      assert(tx, 'active transaction');
      const ret = await borrower.post(`/api/borrows/${tx.id}/return`);
      eq(ret.status, 200, 'return status');
      const b = await admin.get(`/api/books/${bookA}`);
      eq(Number(b.data.data.available_copies), 1, 'available restored');
      const dup = await borrower.post(`/api/borrows/${tx.id}/return`);
      eq(dup.status, 400, 'double return must fail');
      const b2 = await admin.get(`/api/books/${bookA}`);
      eq(Number(b2.data.data.available_copies), 1, 'stock must not exceed total');
    });

    await test('เกินโควตาการยืมถูกปฏิเสธ และไม่มีการตัดสต็อก', async () => {
      const r = await borrower.post('/api/borrows', { items: [{ book_id: bookB, qty: 2 }] });
      eq(r.status, 400, 'quota exceeded');
      const b = await admin.get(`/api/books/${bookB}`);
      eq(Number(b.data.data.available_copies), 2, 'stock unchanged');
    });

    await test('Member แก้ไขจำนวนเล่มหนังสือผ่าน API ไม่ได้ (403)', async () => {
      const r = await member.put(`/api/books/${bookA}`, {
        title: 'Hacked', author: 'x', publisher: 'x', isbn: '9789990000030', category_id: 1, total_copies: 999, location: 'x',
      });
      eq(r.status, 403, 'status');
    });

    await test('Audit Log บันทึกการยืมและคืนหนังสือ (borrow / return)', async () => {
      const logs = await admin.get('/api/security/logs?limit=100');
      const types = new Set(logs.data.data.map((l) => l.event_type));
      assert(types.has('borrow'), 'borrow audit event');
      assert(types.has('return'), 'return audit event');
    });

    // ================================================================
    // SUMMARY
    // ================================================================
    console.log(`\n========================================`);
    console.log(`  PASS: ${passed}   FAIL: ${failed}`);
    if (failed) {
      console.log('  Failed tests:');
      failures.forEach((f) => console.log(`   - ${f.name}: ${f.message}`));
    }
    console.log(`========================================\n`);
  } catch (err) {
    failed += 1;
    console.error('\n[TEST RUNNER ERROR]', err.message);
  } finally {
    try { await cleanupTempData(); } catch (err) { /* ignore */ }
    if (db) await db.end().catch(() => {});
    await stopServer();
    process.exit(failed ? 1 : 0);
  }
})();
