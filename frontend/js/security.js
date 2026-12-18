/* security.js — หน้า Security Audit & Monitoring (Admin เท่านั้น) */
(async function () {
  const session = await UI.init('security');
  if (!session) return;
  const me = session.user;
  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;

  const EVENT_LABEL = {
    login: 'เข้าสู่ระบบ',
    logout: 'ออกจากระบบ',
    register: 'สมัครสมาชิก',
    suspicious_login: 'Login ผิดปกติ / ถูกจำกัดบัญชี',
    abnormal_login: 'Login จาก IP ใหม่',
    access_denied: 'ถูกปฏิเสธสิทธิ์การเข้าถึง',
    idor_attempt: 'พยายามเข้าถึงข้อมูลผู้อื่น (IDOR)',
    csrf_failed: 'CSRF Token ไม่ถูกต้อง',
    origin_rejected: 'Origin ไม่อนุญาต',
    rate_limit_exceeded: 'ถูกจำกัดอัตราการเรียก API',
    invalid_request: 'Request ผิดรูปแบบ',
    invalid_content_type: 'Content-Type ไม่ถูกต้อง',
    file_upload: 'อัปโหลดไฟล์',
    api_not_found: 'เรียก API ที่ไม่มีอยู่',
    book_create: 'เพิ่มหนังสือ',
    book_update: 'แก้ไขหนังสือ',
    book_delete: 'ลบหนังสือ',
    member_create: 'เพิ่มสมาชิก',
    member_update: 'แก้ไขข้อมูลสมาชิก',
    member_delete: 'ลบสมาชิก',
    borrow: 'ยืมหนังสือ',
    return: 'คืนหนังสือ',
    setting_change: 'เปลี่ยนค่าระบบ',
    role_change: 'เปลี่ยน Role',
    account_status_change: 'เปลี่ยนสถานะบัญชี',
    unlock_account: 'ปลดล็อกบัญชี',
    password_change: 'เปลี่ยนรหัสผ่าน',
    profile_update: 'แก้ไขโปรไฟล์',
    security_error: 'ข้อผิดพลาดด้านความปลอดภัย',
  };

  const SEVERITY = {
    critical: { label: 'วิกฤต', cls: 'pill-red' },
    high: { label: 'สูง', cls: 'pill-red' },
    medium: { label: 'ปานกลาง', cls: 'pill-amber' },
    low: { label: 'ต่ำ', cls: 'pill-blue' },
    info: { label: 'ข้อมูล', cls: 'pill-gray' },
  };

  const state = {
    page: 1,
    limit: 20,
    event_type: '',
    result: '',
    severity: '',
    search: '',
  };
  const logCache = new Map();

  function eventLabel(type) {
    return EVENT_LABEL[type] ? `${EVENT_LABEL[type]}` : type;
  }

  function severityPill(sev) {
    const s = SEVERITY[sev] || SEVERITY.info;
    return `<span class="pill ${s.cls}">${s.label}</span>`;
  }

  function resultPill(result) {
    return result === 'success'
      ? '<span class="pill pill-green"><i class="fa-solid fa-check"></i> สำเร็จ</span>'
      : '<span class="pill pill-red"><i class="fa-solid fa-xmark"></i> ล้มเหลว</span>';
  }

  function shortDetails(details) {
    if (!details || typeof details !== 'object') return '-';
    const parts = [];
    if (details.reason) parts.push(String(details.reason));
    if (details.limiter) parts.push(`limiter: ${details.limiter}`);
    if (Array.isArray(details.fields)) parts.push(`fields: ${details.fields.join(', ')}`);
    if (details.target_user_id) parts.push(`target: #${details.target_user_id}`);
    if (details.book_id) parts.push(`book: #${details.book_id}`);
    if (details.transaction_id) parts.push(`tx: #${details.transaction_id}`);
    if (details.old_role && details.new_role) parts.push(`${details.old_role} → ${details.new_role}`);
    if (details.new_status) parts.push(`status: ${details.new_status}`);
    const text = parts.join(' · ') || JSON.stringify(details);
    return esc(text.length > 90 ? text.slice(0, 87) + '...' : text);
  }

  // ---------- Overview ----------
  function renderStats(counts, lockedCount) {
    const items = [
      { icon: 'fa-clipboard-list', tone: 'si-blue', value: counts.total_events, label: 'Audit Log ทั้งหมด', hint: `ล้มเหลวใน 24 ชม. ${counts.failures_24h} รายการ` },
      { icon: 'fa-right-to-bracket', tone: 'si-orange', value: counts.failed_logins_24h, label: 'Login ล้มเหลว (24 ชม.)', hint: `Login ผิดปกติ ${counts.suspicious_24h} รายการ` },
      { icon: 'fa-user-shield', tone: 'si-red', value: counts.high_risk_24h, label: 'เหตุการณ์เสี่ยงสูง/วิกฤต (24 ชม.)', hint: `CSRF/Origin ถูกบล็อก ${counts.csrf_blocked_24h} รายการ` },
      { icon: 'fa-ban', tone: 'si-green', value: counts.unauthorized_24h, label: 'เข้าถึงโดยไม่ได้รับอนุญาต (24 ชม.)', hint: `Rate Limit ${counts.rate_limited_24h} รายการ` },
      { icon: 'fa-user-lock', tone: 'si-blue', value: lockedCount, label: 'บัญชีถูกจำกัดชั่วคราว', hint: lockedCount > 0 ? 'Admin ปลดล็อกได้จากตารางด้านล่าง' : 'ไม่มีบัญชีที่ถูกจำกัด' },
    ];
    $('secStatGrid').innerHTML = items.map((it) => `
      <div class="stat-card">
        <span class="stat-icon ${it.tone}"><i class="fa-solid ${it.icon}"></i></span>
        <div class="stat-value">${Number(it.value).toLocaleString('th-TH')}</div>
        <div class="stat-label">${esc(it.label)}</div>
        <div class="stat-hint">${esc(it.hint)}</div>
      </div>`).join('');
  }

  function alertItemHtml(a) {
    return `
      <div class="sec-alert-item">
        ${severityPill(a.severity)}
        <div class="sec-alert-main">
          <div class="sec-alert-title">${esc(eventLabel(a.event_type))} (${esc(a.event_type)})</div>
          <div class="sec-alert-sub">
            ${a.username ? `ผู้ใช้: <b>${esc(a.username)}</b>${a.role ? ` (${esc(a.role)})` : ''} · ` : ''}
            IP: ${esc(a.ip_address || '-')} · ${UI.formatDateTime(a.created_at)}
            ${a.details && a.details.reason ? ` · ${esc(a.details.reason)}` : ''}
          </div>
        </div>
        <div class="sec-alert-side">${resultPill(a.result)}</div>
      </div>`;
  }

  async function loadOverview() {
    try {
      const res = await Api.get('/security/overview');
      const d = res.data;
      renderStats(d.counts, d.locked_accounts.length);
      $('alertList').innerHTML = d.alerts.length
        ? `<div class="sec-alert-list">${d.alerts.map(alertItemHtml).join('')}</div>`
        : '<div class="notice notice-green mb-0"><i class="fa-solid fa-shield-halved"></i><span>ไม่พบเหตุการณ์เสี่ยงสูงหรือเหตุการณ์ที่ต้องตรวจสอบในช่วง 7 วันที่ผ่านมา</span></div>';
      renderLocked(d.locked_accounts);
    } catch (err) {
      $('alertList').innerHTML = `<div class="notice notice-red mb-0"><i class="fa-solid fa-triangle-exclamation"></i><span>${esc(err.message)}</span></div>`;
    }
  }

  function renderLocked(rows) {
    const tbody = $('lockedBody');
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="5">${UI.emptyState('fa-user-shield', 'ไม่มีบัญชีที่ถูกจำกัดชั่วคราว', 'ระบบจะล็อกบัญชีอัตโนมัติเมื่อมีการ Login ล้มเหลวหลายครั้ง และปลดล็อกอัตโนมัติเมื่อครบกำหนด')}</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map((r) => `
      <tr>
        <td>
          <div class="cell-title">${esc(r.full_name)}</div>
          <div class="cell-sub">${esc(r.username)}${r.member_code ? ` · ${esc(r.member_code)}` : ''}</div>
        </td>
        <td><span class="pill pill-blue">${esc(UI.ROLE_LABEL[r.role] || r.role)}</span></td>
        <td>${Number(r.failed_login_attempts) || 0} ครั้ง</td>
        <td>${UI.formatDateTime(r.locked_until)}</td>
        <td class="text-end">
          <span class="cell-actions">
            <button type="button" class="btn btn-soft btn-sm" data-unlock="${r.id}"><i class="fa-solid fa-unlock"></i> ปลดล็อก</button>
            ${r.role !== 'admin' && r.id !== me.id ? `<button type="button" class="btn btn-danger btn-sm" data-suspend="${r.id}" data-name="${esc(r.full_name)}"><i class="fa-solid fa-user-slash"></i> ระงับบัญชี</button>` : ''}
          </span>
        </td>
      </tr>`).join('');
  }

  // ---------- Audit Logs ----------
  async function loadLogs(showToast = false) {
    const params = new URLSearchParams();
    params.set('page', state.page);
    params.set('limit', state.limit);
    if (state.event_type) params.set('event_type', state.event_type);
    if (state.result) params.set('result', state.result);
    if (state.severity) params.set('severity', state.severity);
    if (state.search) params.set('search', state.search);

    $('logBody').innerHTML = '<tr><td colspan="8" class="loading-row"><span class="spinner"></span> กำลังโหลดข้อมูล...</td></tr>';
    try {
      const res = await Api.get('/security/logs?' + params.toString());
      logCache.clear();
      res.data.forEach((r) => logCache.set(String(r.id), r));
      const tbody = $('logBody');
      if (!res.data.length) {
        tbody.innerHTML = `<tr><td colspan="8">${UI.emptyState('fa-clipboard-list', 'ไม่พบ Audit Log', 'ลองปรับตัวกรองหรือคำค้นหาใหม่')}</td></tr>`;
      } else {
        tbody.innerHTML = res.data.map((r) => `
          <tr>
            <td><div class="cell-sub" style="margin-top:0">${UI.formatDateTime(r.created_at)}</div></td>
            <td>${severityPill(r.severity)}</td>
            <td>
              <div class="cell-title">${esc(eventLabel(r.event_type))}</div>
              <div class="cell-sub">${esc(r.event_type)}</div>
            </td>
            <td>
              ${r.username ? `<div class="cell-title">${esc(r.username)}</div><div class="cell-sub">${esc(r.role || '')}${r.user_id ? ` · #${r.user_id}` : ''}</div>` : '<span class="muted">-</span>'}
            </td>
            <td>${resultPill(r.result)}</td>
            <td class="cell-sub" style="margin-top:0">${esc(r.ip_address || '-')}</td>
            <td><div style="max-width:230px;font-size:.76rem;color:var(--ink-soft);word-break:break-word">${esc(r.method || '')} ${esc(r.path || '')}</div></td>
            <td class="text-end">
              <button type="button" class="btn btn-ghost btn-sm" data-view="${r.id}"><i class="fa-solid fa-eye"></i> ดู</button>
            </td>
          </tr>`).join('');
      }
      $('tableInfo').textContent = UI.pagerInfo(res.pagination, 'รายการ');
      $('footInfo').textContent = `หน้า ${res.pagination.page} จาก ${res.pagination.totalPages}`;
      UI.renderPager($('pager'), res.pagination, (p) => { state.page = p; loadLogs(); });
      if (showToast) UI.toast('success', 'อัปเดตข้อมูลล่าสุดแล้ว');
    } catch (err) {
      $('logBody').innerHTML = `<tr><td colspan="8">${UI.emptyState('fa-plug-circle-xmark', 'โหลด Audit Log ไม่สำเร็จ', err.message)}</td></tr>`;
      $('tableInfo').textContent = '-';
      $('footInfo').textContent = '-';
      $('pager').innerHTML = '';
    }
  }

  function openLogModal(id) {
    const r = logCache.get(String(id));
    if (!r) return;
    const rows = [
      ['เวลา', UI.formatDateTime(r.created_at)],
      ['Request ID', r.request_id || '-'],
      ['Event', `${eventLabel(r.event_type)} (${r.event_type})`],
      ['ผลลัพธ์', r.result === 'success' ? 'สำเร็จ (success)' : 'ล้มเหลว (failure)'],
      ['ระดับความเสี่ยง', (SEVERITY[r.severity] || SEVERITY.info).label],
      ['ผู้ใช้งาน', r.username ? `${r.username}${r.role ? ` (${r.role})` : ''}${r.user_id ? ` · user_id #${r.user_id}` : ''}` : '-'],
      ['IP Address', r.ip_address || '-'],
      ['Method / Path', `${r.method || '-'} ${r.path || '-'}`],
      ['HTTP Status', r.status_code || '-'],
    ];
    $('logBodyDetail').innerHTML = `
      <div class="log-detail-grid">
        ${rows.map(([k, v]) => `<div class="row"><span class="k">${esc(k)}</span><span class="v">${esc(String(v))}</span></div>`).join('')}
      </div>
      <div class="form-label mt-3">Details (JSON — ผ่านการตัดข้อมูลลับแล้ว)</div>
      <pre class="code-block">${esc(r.details ? JSON.stringify(r.details, null, 2) : '-')}</pre>`;
    const modal = $('logModal');
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeModal(id) {
    const modal = $(id);
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  // ---------- Events ----------
  $('lockedBody').addEventListener('click', async (e) => {
    const unlockBtn = e.target.closest('button[data-unlock]');
    const suspendBtn = e.target.closest('button[data-suspend]');

    if (unlockBtn) {
      const userId = Number(unlockBtn.dataset.unlock);
      const ok = await UI.confirm({ title: 'ปลดล็อกบัญชีนี้?', text: 'ผู้ใช้จะสามารถเข้าสู่ระบบได้ทันที', icon: 'question', confirmText: 'ปลดล็อก' });
      if (!ok) return;
      try {
        UI.setBtnLoading(unlockBtn, true, 'กำลังดำเนินการ...');
        const res = await Api.post('/security/unlock', { user_id: userId });
        UI.toast('success', res.message || 'ปลดล็อกบัญชีสำเร็จ');
        await loadOverview();
      } catch (err) {
        UI.alertError('ปลดล็อกไม่สำเร็จ', err.message);
        UI.setBtnLoading(unlockBtn, false);
      }
    }

    if (suspendBtn) {
      const userId = Number(suspendBtn.dataset.suspend);
      const name = suspendBtn.dataset.name || '';
      const ok = await UI.confirm({
        title: 'ระงับการใช้งานบัญชีนี้?',
        html: `<b>${esc(name)}</b> จะไม่สามารถเข้าสู่ระบบหรือเรียก API ได้ทันที จนกว่าจะเปิดใช้งานอีกครั้ง`,
        icon: 'warning',
        confirmText: 'ระงับบัญชี',
        confirmColor: '#bf3a2b',
      });
      if (!ok) return;
      try {
        UI.setBtnLoading(suspendBtn, true, 'กำลังระงับ...');
        const res = await Api.patch(`/security/accounts/${userId}/status`, { status: 'suspended' });
        UI.toast('success', res.message || 'ระงับบัญชีสำเร็จ');
        await Promise.all([loadOverview(), loadLogs()]);
      } catch (err) {
        UI.alertError('ระงับบัญชีไม่สำเร็จ', err.message);
        UI.setBtnLoading(suspendBtn, false);
      }
    }
  });

  $('logBody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-view]');
    if (btn) openLogModal(btn.dataset.view);
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });
  $('logModal').addEventListener('click', (e) => {
    if (e.target === $('logModal')) closeModal('logModal');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal('logModal');
  });

  const debouncedSearch = UI.debounce(() => {
    state.search = $('searchInput').value.trim();
    state.page = 1;
    loadLogs();
  }, 400);
  $('searchInput').addEventListener('input', debouncedSearch);

  const filterPairs = [
    ['eventFilter', 'event_type'],
    ['resultFilter', 'result'],
    ['severityFilter', 'severity'],
  ];
  filterPairs.forEach(([id, key]) => {
    $(id).addEventListener('change', () => {
      state[key] = $(id).value;
      state.page = 1;
      loadLogs();
    });
  });

  $('limitSelect').addEventListener('change', () => {
    state.limit = Number($('limitSelect').value) || 20;
    state.page = 1;
    loadLogs();
  });

  $('btnReset').addEventListener('click', () => {
    $('searchInput').value = '';
    $('eventFilter').value = '';
    $('resultFilter').value = '';
    $('severityFilter').value = '';
    $('limitSelect').value = '20';
    Object.assign(state, { page: 1, limit: 20, event_type: '', result: '', severity: '', search: '' });
    loadLogs();
  });

  $('btnRefresh').addEventListener('click', async () => {
    const btn = $('btnRefresh');
    UI.setBtnLoading(btn, true, 'กำลังโหลด...');
    await Promise.all([loadOverview(), loadLogs(true)]);
    UI.setBtnLoading(btn, false);
  });

  await Promise.all([loadOverview(), loadLogs()]);
})();
