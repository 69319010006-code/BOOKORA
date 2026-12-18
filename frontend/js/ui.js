/* =====================================================================
   ui.js — Layout (Header/Nav), Authentication guard และ Helper กลาง
   ===================================================================== */

const UI = (() => {
  const NAV = [
    { key: 'dashboard', label: 'แดชบอร์ด', href: 'dashboard.html', roles: ['admin', 'librarian'] },
    { key: 'catalog', label: 'สำรวจหนังสือ', href: 'catalog.html', roles: ['admin', 'librarian', 'member', 'guest'] },
    { key: 'books', label: 'จัดการหนังสือ', href: 'books.html', roles: ['admin', 'librarian'] },
    { key: 'members', label: 'สมาชิก', href: 'members.html', roles: ['admin', 'librarian'] },
    { key: 'borrow', label: 'ยืมหนังสือ', href: 'borrow.html', roles: ['admin', 'librarian', 'member'] },
    { key: 'returns', label: 'คืนหนังสือ', href: 'returns.html', roles: ['admin', 'librarian'] },
    { key: 'history', label: 'ประวัติยืม-คืน', href: 'history.html', roles: ['admin', 'librarian', 'member'] },
    { key: 'security', label: 'ความปลอดภัย', href: 'security.html', roles: ['admin'] },
  ];

  const ROLE_LABEL = { admin: 'ผู้ดูแลระบบ', librarian: 'บรรณารักษ์', member: 'สมาชิก' };

  // จัดการรูปปกที่โหลดไม่สำเร็จโดยไม่ใช้ inline event handler (รองรับ CSP script-src-attr 'none')
  if (typeof document !== 'undefined') {
    document.addEventListener('error', (e) => {
      const img = e.target;
      if (img && img.tagName === 'IMG' && img.closest && img.closest('.book-cover')) img.style.display = 'none';
    }, true);
  }

  function homeFor(role) {
    return role === 'member' ? 'index.html' : 'dashboard.html';
  }

  // ---------- Helpers ----------
  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseDate(value) {
    if (!value) return null;
    const str = String(value).replace(' ', 'T');
    const d = new Date(str.length === 10 ? str + 'T00:00:00' : str);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function formatDate(value) {
    if (!value) return '-';
    const d = parseDate(value);
    if (!d) return escapeHtml(value);
    return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatDateLong(value) {
    if (!value) return '-';
    const d = parseDate(value);
    if (!d) return escapeHtml(value);
    return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function formatDateTime(value) {
    if (!value) return '-';
    const d = parseDate(value);
    if (!d) return escapeHtml(value);
    return d.toLocaleString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function money(value) {
    return (Number(value) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return parts[0].charAt(0).toUpperCase();
  }

  function debounce(fn, delay = 350) {
    let timer = null;
    return function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function setBtnLoading(btn, loading, loadingText = 'กำลังดำเนินการ...') {
    if (!btn) return;
    if (loading) {
      if (!btn.dataset.originalHtml) btn.dataset.originalHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner spinner-sm"></span> ${escapeHtml(loadingText)}`;
    } else {
      btn.disabled = false;
      if (btn.dataset.originalHtml) {
        btn.innerHTML = btn.dataset.originalHtml;
        delete btn.dataset.originalHtml;
      }
    }
  }

  // ---------- Book cover (รูปปกจริง หรือปกสร้างจากชื่อเรื่อง) ----------
  const TONES = ['000', '100', '200', '300', '400', '500', '600', '700', '800', '900'];

  function cover(book, extraClass = '') {
    const b = book || {};
    if (b.cover_image) {
      return `<div class="book-cover ${extraClass}"><img src="${API_ORIGIN + b.cover_image}" alt="ปกหนังสือ ${escapeHtml(b.title)}" loading="lazy"></div>`;
    }
    const idx = TONES.indexOf(b.ddc_code);
    const tone = idx >= 0 ? idx + 1 : 1;
    return `<div class="book-cover book-cover-gen tone-${tone} ${extraClass}">
      <span class="bc-ddc">${escapeHtml(b.ddc_code || '000')}</span>
      <span class="bc-title"><span>${escapeHtml(b.title || '')}</span></span>
      <span class="bc-author">${escapeHtml(b.author || '')}</span>
      <span class="bc-brand">BOOKORA</span>
    </div>`;
  }

  function borrowBadge(tx) {
    if (!tx) return '';
    if (tx.status === 'returned') {
      return '<span class="pill pill-green"><i class="fa-solid fa-check"></i> คืนแล้ว</span>';
    }
    if (tx.status === 'overdue') {
      return `<span class="pill pill-red"><i class="fa-solid fa-triangle-exclamation"></i> เกินกำหนด ${Number(tx.days_late) || 0} วัน</span>`;
    }
    const left = Number(tx.days_left);
    if (Number.isFinite(left) && left <= 3) {
      return `<span class="pill pill-amber"><i class="fa-regular fa-clock"></i> ใกล้ครบกำหนด${left === 0 ? ' (วันนี้)' : ` (อีก ${left} วัน)`}</span>`;
    }
    return '<span class="pill pill-blue"><i class="fa-solid fa-hourglass-half"></i> กำลังยืม</span>';
  }

  function bookBadge(book) {
    if (Number(book.available_copies) > 0) {
      return '<span class="pill pill-green"><i class="fa-solid fa-circle-check"></i> พร้อมให้ยืม</span>';
    }
    return '<span class="pill pill-red"><i class="fa-solid fa-ban"></i> ถูกยืมครบ</span>';
  }

  function emptyState(icon, title, sub = '') {
    return `<div class="empty-state"><i class="fa-solid ${icon}"></i><div class="t">${escapeHtml(title)}</div><div class="small">${escapeHtml(sub)}</div></div>`;
  }

  function loadingBlock(text = 'กำลังโหลดข้อมูล...') {
    return `<div class="loading-block"><span class="spinner"></span><span>${escapeHtml(text)}</span></div>`;
  }

  // ---------- SweetAlert2 ----------
  function toast(icon, title) {
    if (typeof Swal === 'undefined') return;
    Swal.fire({ toast: true, position: 'top-end', icon, title, showConfirmButton: false, timer: 2600, timerProgressBar: true });
  }

  function alertSuccess(title, text = '') {
    return Swal.fire({ icon: 'success', title, text, confirmButtonText: 'ตกลง', confirmButtonColor: '#172554' });
  }

  function alertError(title, text = '') {
    return Swal.fire({ icon: 'error', title, text, confirmButtonText: 'ตกลง', confirmButtonColor: '#172554' });
  }

  function confirm({ title = 'ยืนยันการทำรายการ?', html = '', text = '', icon = 'warning', confirmText = 'ยืนยัน', cancelText = 'ยกเลิก', confirmColor = '#172554' }) {
    return Swal.fire({
      title,
      html: html || undefined,
      text: html ? undefined : text,
      icon,
      showCancelButton: true,
      confirmButtonText: confirmText,
      cancelButtonText: cancelText,
      confirmButtonColor: confirmColor,
      cancelButtonColor: '#94a3b8',
      reverseButtons: true,
      focusCancel: true,
    }).then((res) => res.isConfirmed);
  }

  // ---------- Pagination ----------
  function renderPager(container, pagination, onPageChange) {
    if (!container) return;
    const { page, totalPages } = pagination || {};
    if (!totalPages || totalPages <= 1) {
      container.innerHTML = '';
      return;
    }
    const buttons = [];
    const push = (p, label, opts = {}) => {
      buttons.push(`<button type="button" class="${opts.active ? 'active' : ''}" data-page="${p}" ${opts.disabled ? 'disabled' : ''}>${label}</button>`);
    };
    push(page - 1, '<i class="fa-solid fa-chevron-left"></i>', { disabled: page <= 1 });
    let start = Math.max(1, page - 2);
    let end = Math.min(totalPages, start + 4);
    start = Math.max(1, end - 4);
    if (start > 1) {
      push(1, '1');
      if (start > 2) buttons.push('<button type="button" disabled>…</button>');
    }
    for (let p = start; p <= end; p += 1) push(p, String(p), { active: p === page });
    if (end < totalPages) {
      if (end < totalPages - 1) buttons.push('<button type="button" disabled>…</button>');
      push(totalPages, String(totalPages));
    }
    push(page + 1, '<i class="fa-solid fa-chevron-right"></i>', { disabled: page >= totalPages });

    container.innerHTML = buttons.join('');
    container.querySelectorAll('button[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = Number(btn.dataset.page);
        if (p >= 1 && p <= totalPages && p !== page) onPageChange(p);
      });
    });
  }

  function pagerInfo(pagination, unit = 'รายการ') {
    if (!pagination) return '';
    const { page, limit, total } = pagination;
    if (!total) return `ทั้งหมด 0 ${unit}`;
    const from = (page - 1) * limit + 1;
    const to = Math.min(page * limit, total);
    return `แสดง ${from}–${to} จากทั้งหมด ${total} ${unit}`;
  }

  // ---------- Header / Nav ----------
  let unreadCount = 0;

  function updateBell(unread) {
    unreadCount = Number(unread) || 0;
    const dot = document.getElementById('navBellDot');
    if (dot) dot.classList.toggle('d-none', unreadCount <= 0);
  }

  async function refreshUnread() {
    try {
      const res = await Api.get('/notifications?limit=1');
      updateBell(res.unread);
    } catch (err) {
      /* ไม่ขัดขวางการทำงานของหน้า */
    }
  }

  function renderNav(container, user, pageKey) {
    const role = user ? user.role : 'guest';
    const links = NAV.filter((m) => m.roles.includes(role)).map((m) =>
      `<a href="${m.href}" class="${m.key === pageKey ? 'active' : ''}">${escapeHtml(m.label)}</a>`
    ).join('');
    const authMobile = user ? '' : `
      <div class="nav-mobile-auth">
        <a href="login.html" class="btn btn-ghost btn-sm">เข้าสู่ระบบ</a>
        <a href="register.html" class="btn btn-primary btn-sm">สมัครสมาชิก</a>
      </div>`;

    let actions = '';
    if (user) {
      const first = String(user.full_name || user.username || '').trim().split(/\s+/)[0] || user.username;
      actions = `
        <button type="button" class="icon-btn" id="navBell" title="การแจ้งเตือน" aria-label="การแจ้งเตือน">
          <i class="fa-regular fa-bell"></i><span class="bell-dot d-none" id="navBellDot"></span>
        </button>
        <a class="user-chip" href="profile.html" title="โปรไฟล์ของฉัน">
          <span class="avatar">${escapeHtml(initials(user.full_name))}</span>
          <span class="user-chip-text"><b>${escapeHtml(first)}</b><small>${ROLE_LABEL[user.role] || user.role}</small></span>
        </a>
        <button type="button" class="icon-btn" id="navLogout" title="ออกจากระบบ" aria-label="ออกจากระบบ">
          <i class="fa-solid fa-arrow-right-from-bracket"></i>
        </button>`;
    } else {
      actions = `
        <a class="btn btn-ghost btn-sm" href="login.html">เข้าสู่ระบบ</a>
        <a class="btn btn-primary btn-sm" href="register.html">สมัครสมาชิก</a>`;
    }

    container.innerHTML = `
      <header class="site-header">
        <div class="nav-wrap container">
          <a class="brand" href="index.html" aria-label="BOOKORA หน้าแรก">
            <span class="brand-mark"><i class="fa-solid fa-book-open"></i></span>
            <span class="brand-text">BOOKORA<span class="brand-dot">.</span></span>
          </a>
          <nav class="main-nav" id="mainNav" aria-label="เมนูหลัก">${links}${authMobile}</nav>
          <div class="nav-actions">
            <span id="navThemeSlot">${typeof Theme !== 'undefined' ? Theme.buttonHtml() : ''}</span>
            ${actions}
            <button type="button" class="icon-btn menu-toggle" id="navToggle" aria-label="เปิดเมนู"><i class="fa-solid fa-bars"></i></button>
          </div>
        </div>
      </header>`;

    if (typeof Theme !== 'undefined') { Theme.bind(); Theme.syncButtons(); }

    const nav = document.getElementById('mainNav');
    const toggle = document.getElementById('navToggle');
    if (toggle && nav) {
      toggle.addEventListener('click', () => nav.classList.toggle('open'));
      nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => nav.classList.remove('open')));
      document.addEventListener('click', (e) => {
        if (!nav.contains(e.target) && !toggle.contains(e.target)) nav.classList.remove('open');
      });
    }

    const bell = document.getElementById('navBell');
    if (bell) bell.addEventListener('click', () => { window.location.href = 'profile.html#notifications'; });

    const logout = document.getElementById('navLogout');
    if (logout) {
      logout.addEventListener('click', async () => {
        const ok = await confirm({ title: 'ออกจากระบบ?', text: 'คุณต้องการออกจากระบบใช่หรือไม่', icon: 'question', confirmText: 'ออกจากระบบ' });
        if (!ok) return;
        try { await Api.post('/auth/logout'); } catch (err) { /* ออกจากระบบฝั่งหน้าเว็บต่อ */ }
        window.location.replace('login.html');
      });
    }
  }

  async function redirectIfLoggedIn() {
    try {
      const res = await Api.get('/auth/me');
      if (res && res.data && res.data.user) {
        window.location.replace(homeFor(res.data.user.role));
        return true;
      }
    } catch (err) { /* ยังไม่เข้าสู่ระบบ */ }
    return false;
  }

  /**
   * ตรวจสอบสิทธิ์ + สร้าง Header
   * @param {string} pageKey  ชื่อหน้าปัจจุบัน (dashboard/catalog/books/members/borrow/returns/history/profile)
   * @param {{isPublic?: boolean}} options  หน้าที่เปิดดูได้โดยไม่ต้อง Login (index, catalog)
   * @returns {{user: object|null, stats: object|null}|null}
   */
  async function init(pageKey, { isPublic = false } = {}) {
    const navEl = document.getElementById('siteNav');
    let user = null;
    let stats = null;
    try {
      const res = await Api.get('/auth/me');
      user = res.data.user;
      stats = res.data.stats;
    } catch (err) {
      user = null;
    }

    if (!user && !isPublic) {
      window.location.replace('login.html');
      return null;
    }

    if (user && pageKey && !['index', 'login', 'register'].includes(pageKey)) {
      const item = NAV.find((m) => m.key === pageKey);
      if (item && !item.roles.includes(user.role)) {
        window.location.replace(homeFor(user.role));
        return null;
      }
    }

    if (navEl) renderNav(navEl, user, pageKey);
    if (user) refreshUnread();
    return { user, stats };
  }

  // ---------- พิมพ์ใบยืม / ใบคืน ----------
  function printSlip(type, tx, opts = {}) {
    if (!tx) return;
    const isBorrow = type === 'borrow';
    const docTitle = isBorrow ? 'ใบยืมหนังสือ' : 'ใบคืนหนังสือ';
    const libraryName = opts.library_name || 'BOOKORA';
    const items = tx.items || [];
    const rows = items.map((it, i) => `
      <tr><td class="c">${i + 1}</td><td>${escapeHtml(it.book_title)}</td><td class="c">${it.quantity}</td></tr>`).join('');
    const fine = Number(tx.fine_amount) || 0;

    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><title>${docTitle} ${escapeHtml(tx.borrow_code)}</title>
    <style>
      *{box-sizing:border-box} body{font-family:'Prompt','Tahoma',sans-serif;margin:0;padding:22px;color:#172554;font-size:12.5px}
      .brand{text-align:center;font-size:20px;font-weight:700;letter-spacing:1px}
      .brand span{color:#dd851f} .lib{text-align:center;font-size:11px;color:#555;margin-top:2px}
      h1{font-size:15px;text-align:center;margin:14px 0 4px} .code{text-align:center;font-size:11.5px;color:#555;margin-bottom:14px}
      .meta{border-top:1.5px dashed #172554;border-bottom:1.5px dashed #172554;padding:10px 0;margin-bottom:12px}
      .meta div{display:flex;justify-content:space-between;gap:10px;padding:3px 0}
      .meta .k{color:#555} .meta .v{font-weight:600;text-align:right}
      table{width:100%;border-collapse:collapse;margin-bottom:12px}
      th{font-size:10.5px;text-align:left;border-bottom:1px solid #172554;padding:6px 4px;text-transform:uppercase;letter-spacing:.4px}
      td{padding:6px 4px;border-bottom:1px dashed #ccc;vertical-align:top}
      .c{text-align:center;width:34px} th.c{text-align:center}
      .fine{display:flex;justify-content:space-between;background:#fdf1dd;border-radius:8px;padding:8px 10px;font-weight:600;margin-bottom:12px}
      .note{font-size:10.5px;color:#666;line-height:1.6;margin-bottom:22px}
      .sign{display:flex;justify-content:space-between;gap:18px;margin-top:26px;font-size:11px;text-align:center}
      .sign div{flex:1} .sign .line{border-bottom:1px dotted #172554;height:44px;margin-bottom:5px}
      @media print{body{padding:8px}}
    </style></head><body>
      <div class="brand">BOOKORA<span>.</span></div>
      <div class="lib">${escapeHtml(libraryName)} · ระบบยืม-คืนหนังสือห้องสมุด</div>
      <h1>${docTitle}</h1>
      <div class="code">รหัสรายการ: ${escapeHtml(tx.borrow_code)}</div>
      <div class="meta">
        <div><span class="k">ผู้ยืม</span><span class="v">${escapeHtml(tx.member_name || '-')}</span></div>
        <div><span class="k">รหัสสมาชิก</span><span class="v">${escapeHtml(tx.member_code || '-')}</span></div>
        <div><span class="k">วันที่ยืม</span><span class="v">${formatDateLong(tx.borrow_date)}</span></div>
        <div><span class="k">กำหนดคืน</span><span class="v">${formatDateLong(tx.due_date)}</span></div>
        ${isBorrow ? '' : `<div><span class="k">วันที่คืนจริง</span><span class="v">${formatDateLong(tx.return_date)}</span></div>`}
      </div>
      <table><thead><tr><th class="c">ลำดับ</th><th>รายการหนังสือ</th><th class="c">จำนวน</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="3" class="c">-</td></tr>'}</tbody></table>
      ${isBorrow ? '' : `<div class="fine"><span>ค่าปรับ${fine > 0 && tx.fine_detail ? ` (เกินกำหนด ${tx.fine_detail.days_late} วัน × ${money(tx.fine_detail.fine_per_day)} บาท)` : ''}</span><span>${money(fine)} บาท</span></div>`}
      <div class="note">${isBorrow
        ? 'กรุณานำใบยืมนี้มาคืนหนังสือภายในวันที่กำหนด หากเกินกำหนดจะต้องชำระค่าปรับตามอัตราที่ห้องสมุดกำหนด'
        : 'หนังสือที่คืนได้รับเรียบร้อยแล้ว ขอบคุณที่ใช้บริการห้องสมุด'}</div>
      <div class="sign">
        <div><div class="line"></div>ผู้ยืม / ผู้รับหนังสือ</div>
        <div><div class="line"></div>เจ้าหน้าที่ห้องสมุด</div>
      </div>
    </body></html>`;

    const win = window.open('', '_blank', 'width=460,height=700');
    if (!win) {
      alert('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาตป๊อปอัปสำหรับเว็บนี้แล้วลองใหม่');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
  }

  return {
    NAV,
    ROLE_LABEL,
    homeFor,
    init,
    redirectIfLoggedIn,
    escapeHtml,
    formatDate,
    formatDateLong,
    formatDateTime,
    money,
    initials,
    debounce,
    setBtnLoading,
    cover,
    borrowBadge,
    bookBadge,
    emptyState,
    loadingBlock,
    toast,
    alertSuccess,
    alertError,
    confirm,
    renderPager,
    pagerInfo,
    updateBell,
    refreshUnread,
    printSlip,
  };
})();
