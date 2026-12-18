/* dashboard.js — แดชบอร์ดสถิติห้องสมุด (Admin / Librarian) */
(async function () {
  const session = await UI.init('dashboard');
  if (!session) return;
  const user = session.user;
  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;

  const first = String(user.full_name || '').trim().split(/\s+/)[0] || user.username;
  $('dashGreeting').textContent = `แดชบอร์ดห้องสมุด · สวัสดี ${first}`;

  let monthlyChart = null;
  let categoryChart = null;
  let lastData = null;

  if (typeof Chart !== 'undefined') {
    Chart.defaults.font.family = "'Prompt', 'Inter', sans-serif";
  }

  function chartPalette() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const css = getComputedStyle(document.documentElement);
    const muted = css.getPropertyValue('--muted').trim() || '#6b7280';
    return dark ? {
      tick: muted || '#9aa6b8', grid: 'rgba(255, 255, 255, 0.07)', tooltipBg: '#0f1520', border: '#161d29',
      gradTop: 'rgba(242, 160, 63, 0.95)', gradBottom: 'rgba(242, 160, 63, 0.35)', hover: '#ffb357',
      donut: ['#7ea6e8', '#f29b38', '#5b8def', '#3fc0b2', '#c07be0'],
      donutHover: ['#9bbcf2', '#ffb357', '#7ea3f0', '#5fd6c8', '#d49ae8'],
    } : {
      tick: muted || '#6b7280', grid: '#eef1f6', tooltipBg: '#172554', border: '#ffffff',
      gradTop: 'rgba(23, 37, 84, 0.95)', gradBottom: 'rgba(93, 140, 214, 0.65)', hover: '#f29b38',
      donut: ['#172554', '#f29b38', '#5b8def', '#12867c', '#a33bb5'],
      donutHover: ['#24408a', '#dd851f', '#3f74dd', '#0f6a62', '#8a2d9c'],
    };
  }

  function renderStats(d) {
    const s = d.summary;
    $('statGrid').innerHTML = `
      <div class="stat-card">
        <span class="stat-icon si-blue"><i class="fa-solid fa-book"></i></span>
        <div class="stat-value">${s.total_titles.toLocaleString('th-TH')}</div>
        <div class="stat-label">จำนวนหนังสือทั้งหมด (ชื่อเรื่อง)</div>
        <div class="stat-hint">${s.total_copies.toLocaleString('th-TH')} เล่มในคลัง</div>
      </div>
      <div class="stat-card">
        <span class="stat-icon si-green"><i class="fa-solid fa-circle-check"></i></span>
        <div class="stat-value">${s.available_copies.toLocaleString('th-TH')}</div>
        <div class="stat-label">หนังสือพร้อมให้ยืม (เล่ม)</div>
        <div class="stat-hint">${s.available_titles.toLocaleString('th-TH')} ชื่อเรื่องที่มีเล่มว่าง</div>
      </div>
      <div class="stat-card">
        <span class="stat-icon si-navy"><i class="fa-solid fa-book-open-reader"></i></span>
        <div class="stat-value">${s.borrowed_copies.toLocaleString('th-TH')}</div>
        <div class="stat-label">หนังสือที่กำลังถูกยืม (เล่ม)</div>
        <div class="stat-hint">${s.active_transactions.toLocaleString('th-TH')} ใบยืมที่ยังไม่คืน</div>
      </div>
      <div class="stat-card">
        <span class="stat-icon si-orange"><i class="fa-solid fa-users"></i></span>
        <div class="stat-value">${s.total_members.toLocaleString('th-TH')}</div>
        <div class="stat-label">จำนวนสมาชิกทั้งหมด</div>
        <div class="stat-hint">${s.suspended_members ? `ถูกระงับสิทธิ์ ${s.suspended_members} คน` : 'ทุกคนใช้งานได้ปกติ'}</div>
      </div>
      <div class="stat-card ${s.overdue > 0 ? 'stat-alert' : ''}">
        <span class="stat-icon si-red"><i class="fa-solid fa-triangle-exclamation"></i></span>
        <div class="stat-value">${s.overdue.toLocaleString('th-TH')}</div>
        <div class="stat-label">หนังสือเกินกำหนดคืน (ใบยืม)</div>
        <div class="stat-hint">${s.overdue > 0 ? 'ต้องติดตามให้สมาชิกนำมาคืน' : 'ไม่มีรายการเกินกำหนด'}</div>
      </div>`;

    $('summaryLine').innerHTML = `
      <div class="notice notice-blue mt-3" style="flex-wrap:wrap;justify-content:space-between">
        <span><i class="fa-solid fa-circle-info"></i> คืนแล้วทั้งหมด <b>${s.returned}</b> ใบยืม (มีค่าปรับ ${s.returned_with_fine} ใบยืม) · ค่าปรับที่เรียกเก็บได้รวม <b>${UI.money(s.total_fines)} บาท</b></span>
        <span>อัตราค่าปรับและจำนวนวันยืมตั้งค่าได้ที่หน้าคืนหนังสือ</span>
      </div>`;

    $('overdueNotice').innerHTML = s.overdue > 0
      ? `<div class="notice notice-red mb-3">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span>มีหนังสือเกินกำหนดคืน <b>${s.overdue} ใบยืม</b> — <a href="returns.html" style="text-decoration:underline;font-weight:600">ไปที่หน้าคืนหนังสือเพื่อติดตามและบันทึกการคืน</a></span>
        </div>`
      : '';
  }

  function renderSecurity(d) {
    const box = $('securityAlerts');
    if (!box) return;
    if (user.role !== 'admin' || !d.security) {
      box.innerHTML = '';
      return;
    }
    const sec = d.security;
    const c = sec.counts || {};
    const alerts = sec.alerts || [];
    const locked = sec.locked_accounts || [];
    const eventLabels = {
      suspicious_login: 'Login ผิดปกติ / ถูกจำกัดบัญชี', abnormal_login: 'Login จาก IP ใหม่',
      idor_attempt: 'พยายามเข้าถึงข้อมูลผู้อื่น', access_denied: 'ถูกปฏิเสธสิทธิ์',
      csrf_failed: 'CSRF Token ไม่ถูกต้อง', origin_rejected: 'Origin ไม่อนุญาต',
      rate_limit_exceeded: 'ถูกจำกัดอัตราการเรียก API', security_error: 'ข้อผิดพลาดด้านความปลอดภัย',
      role_change: 'เปลี่ยน Role', account_status_change: 'เปลี่ยนสถานะบัญชี',
    };
    const sevLabels = { critical: 'วิกฤต', high: 'สูง', medium: 'ปานกลาง', low: 'ต่ำ', info: 'ข้อมูล' };
    const sevCls = { critical: 'pill-red', high: 'pill-red', medium: 'pill-amber', low: 'pill-blue', info: 'pill-gray' };

    if (alerts.length || locked.length) {
      const items = alerts.slice(0, 3).map((a) => `
        <div class="sec-alert-item">
          <span class="pill ${sevCls[a.severity] || 'pill-gray'}">${sevLabels[a.severity] || 'ข้อมูล'}</span>
          <div class="sec-alert-main">
            <div class="sec-alert-title">${esc(eventLabels[a.event_type] || a.event_type)}</div>
            <div class="sec-alert-sub">${a.username ? `${esc(a.username)} · ` : ''}IP ${esc(a.ip_address || '-')} · ${UI.formatDateTime(a.created_at)}</div>
          </div>
        </div>`).join('');
      box.innerHTML = `
        <div class="notice notice-amber mb-3" style="align-items:flex-start">
          <i class="fa-solid fa-shield-halved"></i>
          <div style="flex:1;min-width:0">
            <b>Security Alert:</b> พบเหตุการณ์ด้านความปลอดภัยที่ควรตรวจสอบ
            ${locked.length ? ` · บัญชีถูกจำกัดชั่วคราว <b>${locked.length}</b> บัญชี` : ''}
            ${c.failed_logins_24h ? ` · Login ล้มเหลว 24 ชม. <b>${c.failed_logins_24h}</b> ครั้ง` : ''}
            · <a href="security.html" style="text-decoration:underline;font-weight:600">ไปที่ศูนย์ความปลอดภัย</a>
            <div class="sec-alert-list mt-2">${items}</div>
          </div>
        </div>`;
    } else {
      box.innerHTML = `
        <div class="notice notice-green mb-3">
          <i class="fa-solid fa-shield-halved"></i>
          <span>ไม่พบเหตุการณ์เสี่ยงสูงในช่วง 7 วันที่ผ่านมา · Login ล้มเหลว 24 ชม. ${Number(c.failed_logins_24h) || 0} ครั้ง ·
            <a href="security.html" style="text-decoration:underline;font-weight:600">ดู Security Audit</a></span>
        </div>`;
    }
  }

  function renderRecent(rows) {
    const tbody = $('recentBody');
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="4">${UI.emptyState('fa-inbox', 'ยังไม่มีรายการยืม-คืน', 'เมื่อมีการยืมหนังสือ รายการจะแสดงที่นี่')}</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map((r) => `
      <tr>
        <td>
          <div class="cell-title">${esc(r.borrow_code)}</div>
          <div class="cell-sub">${esc(r.member_name)} · ${esc(r.member_code || '')}</div>
        </td>
        <td>
          <div style="max-width:230px;font-size:.8rem;color:var(--ink-soft)">${esc(r.items_text || '-')}</div>
          <div class="cell-sub">${Number(r.total_items)} เล่ม</div>
        </td>
        <td>${UI.formatDate(r.due_date)}${r.return_date ? `<div class="cell-sub">คืน ${UI.formatDate(r.return_date)}</div>` : ''}</td>
        <td>${UI.borrowBadge(r)}</td>
      </tr>`).join('');
  }

  function renderOverdue(rows) {
    const tbody = $('overdueBody');
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="4">${UI.emptyState('fa-circle-check', 'ไม่มีหนังสือเกินกำหนดคืน', 'ยอดเยี่ยม! สมาชิกทุกคนคืนหนังสือตามกำหนด')}</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map((r) => `
      <tr>
        <td>
          <div class="cell-title">${esc(r.borrow_code)}</div>
          <div class="cell-sub">${esc(r.member_name)} · ${esc(r.member_code || '')}</div>
        </td>
        <td><div style="max-width:220px;font-size:.8rem;color:var(--ink-soft)">${esc(r.items_text || '-')}</div></td>
        <td>${UI.formatDate(r.due_date)}</td>
        <td><span class="pill pill-red"><i class="fa-solid fa-clock"></i> ${r.days_late} วัน</span></td>
      </tr>`).join('');
  }

  function renderCharts(d) {
    if (typeof Chart === 'undefined') return;
    const palette = chartPalette();
    Chart.defaults.color = palette.tick;

    const mCanvas = $('monthlyChart');
    const mCtx = mCanvas.getContext('2d');
    const grad = mCtx.createLinearGradient(0, 0, 0, 280);
    grad.addColorStop(0, palette.gradTop);
    grad.addColorStop(1, palette.gradBottom);
    if (monthlyChart) monthlyChart.destroy();
    monthlyChart = new Chart(mCtx, {
      type: 'bar',
      data: {
        labels: d.monthly.labels,
        datasets: [{
          label: 'จำนวนใบยืม',
          data: d.monthly.values,
          backgroundColor: grad,
          hoverBackgroundColor: palette.hover,
          borderRadius: 9,
          borderSkipped: false,
          maxBarThickness: 44,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: palette.tooltipBg,
            padding: 12,
            cornerRadius: 10,
            callbacks: { label: (c) => ` ยืม ${c.parsed.y} ใบยืม` },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11.5 } } },
          y: {
            beginAtZero: true,
            suggestedMax: Math.max(...d.monthly.values, 4) + 1,
            grid: { color: palette.grid },
            border: { display: false },
            ticks: { precision: 0, stepSize: 1 },
          },
        },
      },
    });

    const cCanvas = $('categoryChart');
    if (categoryChart) categoryChart.destroy();
    categoryChart = new Chart(cCanvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: d.categories.labels,
        datasets: [{
          data: d.categories.values,
          backgroundColor: palette.donut,
          hoverBackgroundColor: palette.donutHover,
          borderWidth: 3,
          borderColor: palette.border,
          hoverOffset: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, padding: 14, font: { size: 11 } } },
          tooltip: {
            backgroundColor: palette.tooltipBg,
            padding: 12,
            cornerRadius: 10,
            callbacks: { label: (c) => ` ${c.label}: ${c.parsed} เล่ม` },
          },
        },
      },
    });
  }

  async function loadDashboard(showToast = false) {
    try {
      const res = await Api.get('/dashboard/stats');
      const d = res.data;
      lastData = d;
      renderStats(d);
      renderRecent(d.recent);
      renderOverdue(d.overdue);
      renderSecurity(d);
      renderCharts(d);
      if (showToast) UI.toast('success', 'อัปเดตข้อมูลล่าสุดแล้ว');
    } catch (err) {
      $('recentBody').innerHTML = `<tr><td colspan="4">${UI.emptyState('fa-plug-circle-xmark', 'โหลดข้อมูลไม่สำเร็จ', err.message)}</td></tr>`;
      $('overdueBody').innerHTML = `<tr><td colspan="4">${UI.emptyState('fa-plug-circle-xmark', 'โหลดข้อมูลไม่สำเร็จ', '')}</td></tr>`;
      UI.alertError('โหลดข้อมูลไม่สำเร็จ', err.message);
    }
  }

  $('btnRefresh').addEventListener('click', async () => {
    const btn = $('btnRefresh');
    UI.setBtnLoading(btn, true, 'กำลังโหลด...');
    await loadDashboard(true);
    UI.setBtnLoading(btn, false);
  });

  // วาดกราฟใหม่ด้วยสีของธีมเมื่อผู้ใช้สลับ Light / Dark
  window.addEventListener('bookora:themechange', () => {
    if (lastData) renderCharts(lastData);
  });

  await loadDashboard();
})();
