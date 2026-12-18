/* =====================================================================
   api.js — ตัวเรียก REST API กลาง (แนบ Session Cookie + CSRF Token อัตโนมัติ)
   ===================================================================== */

const API_ORIGIN = window.location.protocol === 'file:' ? 'http://localhost:5000' : '';

let csrfToken = null;

function captureCsrf(payload) {
  if (!payload) return;
  if (typeof payload.csrfToken === 'string') csrfToken = payload.csrfToken;
  else if (payload.data && typeof payload.data.csrfToken === 'string') csrfToken = payload.data.csrfToken;
}

async function fetchCsrfToken() {
  try {
    const res = await fetch(API_ORIGIN + '/api/auth/csrf', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    const data = await res.json().catch(() => null);
    if (data && data.csrfToken) csrfToken = data.csrfToken;
  } catch (err) {
    csrfToken = null;
  }
  return csrfToken;
}

async function apiRequest(path, { method = 'GET', body, isForm = false, _retry = true } = {}) {
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const options = { method, credentials: 'include', headers: { Accept: 'application/json' } };

  if (isMutation) {
    if (!csrfToken) await fetchCsrfToken();
    if (csrfToken) options.headers['X-CSRF-Token'] = csrfToken;
  }

  if (body !== undefined && body !== null) {
    if (isForm) {
      options.body = body;
    } else {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
  }

  let res;
  try {
    res = await fetch(API_ORIGIN + '/api' + path, options);
  } catch (err) {
    const error = new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบว่าเซิร์ฟเวอร์ทำงานอยู่');
    error.network = true;
    throw error;
  }

  let data = null;
  try {
    data = await res.json();
  } catch (err) {
    data = null;
  }
  captureCsrf(data);

  // CSRF Token หมดอายุ/ไม่ตรง (เช่น Session ถูกออกใหม่) → ขอ Token ใหม่แล้วลองครั้งเดียว
  if (res.status === 403 && data && data.code === 'CSRF_INVALID' && isMutation && _retry) {
    csrfToken = null;
    await fetchCsrfToken();
    return apiRequest(path, { method, body, isForm, _retry: false });
  }

  if (!res.ok) {
    const error = new Error((data && data.message) || 'เกิดข้อผิดพลาดในการทำรายการ');
    error.status = res.status;
    error.code = data && data.code;
    error.errors = data && data.errors;
    error.requestId = data && data.requestId;

    // Session หมดอายุ/ยังไม่เข้าสู่ระบบในหน้าที่ต้อง Login → กลับหน้าเข้าสู่ระบบ
    if (res.status === 401 && document.body && document.body.dataset.public !== '1') {
      const page = window.location.pathname.split('/').pop() || '';
      if (!['login.html', 'register.html'].includes(page)) {
        window.location.replace('login.html');
      }
    }
    throw error;
  }

  return data;
}

const Api = {
  get: (path) => apiRequest(path),
  post: (path, body, isForm = false) => apiRequest(path, { method: 'POST', body, isForm }),
  put: (path, body, isForm = false) => apiRequest(path, { method: 'PUT', body, isForm }),
  patch: (path, body) => apiRequest(path, { method: 'PATCH', body }),
  del: (path) => apiRequest(path, { method: 'DELETE' }),
  refreshCsrf: fetchCsrfToken,
  getCsrfToken: () => csrfToken,
};
