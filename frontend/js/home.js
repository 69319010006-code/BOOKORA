/* home.js — หน้าแรก BOOKORA (Hero, ค้นหา, หนังสือใหม่/ยอดนิยม, หมวดหมู่, My Reading Activity) */
(async function () {
  const session = await UI.init('index', { isPublic: true });
  const user = session ? session.user : null;
  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;

  $('yearNow').textContent = new Date().getFullYear() + 543;

  // ---------- ฟอร์มค้นหา ----------
  $('heroSearchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('heroSearchInput').value.trim();
    window.location.href = 'catalog.html' + (q ? '?search=' + encodeURIComponent(q) : '');
  });

  function bookCard(b) {
    return `<a class="book-card" href="catalog.html?book=${b.id}" aria-label="${esc(b.title)}">
      ${UI.cover(b)}
      <div class="book-card-info">
        <div class="book-title">${esc(b.title)}</div>
        <div class="book-author">${esc(b.author)}</div>
        <div class="book-meta">${UI.bookBadge(b)}<span class="avail-text">เหลือ ${Number(b.available_copies)}/${Number(b.total_copies)}</span></div>
      </div>
    </a>`;
  }

  function renderHero(data) {
    const featured = data.featured;
    if (!featured) {
      $('heroVisual').innerHTML = '';
      return;
    }
    $('heroVisual').innerHTML = `
      <div class="hero-blob" aria-hidden="true"></div>
      <a class="hero-book" href="catalog.html?book=${featured.id}" title="ดูรายละเอียดหนังสือ">${UI.cover(featured, 'cover-lg')}</a>
      <div class="float-card fc-1">
        <i class="fa-solid fa-book-open-reader"></i>
        <span><b>พร้อมให้ยืม ${Number(featured.available_copies)} เล่ม</b><small>${esc(featured.title.length > 28 ? featured.title.slice(0, 28) + '…' : featured.title)}</small></span>
      </div>
      <div class="float-card fc-2">
        <i class="fa-solid fa-clock-rotate-left"></i>
        <span><b>ยืมได้นาน ${Number(data.settings.loan_days)} วัน</b><small>ค่าปรับ ${UI.money(data.settings.fine_per_day)} บาท/วัน (ถ้าเกินกำหนด)</small></span>
      </div>`;
  }

  function renderStats(data) {
    const s = data.stats;
    $('statsStrip').innerHTML = `
      <div class="stat-mini"><b>${s.total_titles.toLocaleString('th-TH')}</b><span>ชื่อเรื่องในคลัง</span></div>
      <div class="stat-mini"><b>${s.total_copies.toLocaleString('th-TH')}</b><span>เล่มทั้งหมด</span></div>
      <div class="stat-mini"><b>${s.available_copies.toLocaleString('th-TH')}</b><span>เล่มพร้อมให้ยืม</span></div>
      <div class="stat-mini"><b>${s.total_members.toLocaleString('th-TH')}</b><span>สมาชิกของห้องสมุด</span></div>`;
  }

  function renderTags(data) {
    const cats = data.categories.filter((c) => c.total_titles > 0).slice(0, 4);
    $('searchTags').innerHTML = '<span>ลองค้นหา:</span>' + cats.map((c) =>
      `<a href="catalog.html?category=${c.id}">${esc(c.ddc_code)} ${esc(c.name)}</a>`).join('');
  }

  function renderActivity(data) {
    const box = $('activitySection');
    const act = data.activity;

    // ผู้ใช้ทั่วไป (ยังไม่ Login)
    if (!user) {
      box.innerHTML = `
        <div class="cta-strip">
          <div>
            <h3>เป็นสมาชิก BOOKORA เพื่อเริ่มต้นบทถัดไปของคุณ</h3>
            <p>สมัครฟรี ใช้บริการยืม-คืนหนังสือ ติดตามกำหนดคืน และรับการแจ้งเตือนก่อนถึงกำหนด</p>
          </div>
          <div class="d-flex gap-1 flex-wrap">
            <a class="btn btn-primary" href="register.html"><i class="fa-solid fa-user-plus"></i> สมัครสมาชิก</a>
            <a class="btn btn-ghost" href="login.html">เข้าสู่ระบบ</a>
          </div>
        </div>`;
      return;
    }

    // เจ้าหน้าที่ (admin / librarian)
    if (user.role !== 'member') {
      box.innerHTML = `
        <div class="cta-strip">
          <div>
            <h3>สวัสดี ${esc(user.full_name)} · ${UI.ROLE_LABEL[user.role]}</h3>
            <p>จัดการหนังสือ สมาชิก รายการยืม-คืน และดูสถิติของห้องสมุดได้จากแดชบอร์ด</p>
          </div>
          <div class="d-flex gap-1 flex-wrap">
            <a class="btn btn-primary" href="dashboard.html"><i class="fa-solid fa-chart-pie"></i> ไปแดชบอร์ด</a>
            <a class="btn btn-ghost" href="borrow.html">ยืมหนังสือให้สมาชิก</a>
          </div>
        </div>`;
      return;
    }

    // สมาชิก (Member) → My Reading Activity
    const loans = act.active_loans || [];
    const maxBooks = Number(act.max_books) || 1;
    const activeBooks = Number(act.active_books) || 0;
    const pct = Math.min(Math.round((activeBooks / maxBooks) * 100), 100);

    let alerts = '';
    (act.overdue || []).forEach((l) => {
      alerts += `<div class="activity-alert red"><i class="fa-solid fa-triangle-exclamation"></i><span>“${esc(l.items_text || '')}” เกินกำหนดคืน ${l.days_late} วัน (${esc(l.borrow_code)}) กรุณานำมาคืนโดยเร็ว</span></div>`;
    });
    (act.due_soon || []).forEach((l) => {
      const when = Number(l.days_left) === 0 ? 'ครบกำหนดคืนวันนี้' : `อีก ${l.days_left} วันจะครบกำหนดคืน`;
      alerts += `<div class="activity-alert amber"><i class="fa-regular fa-bell"></i><span>“${esc(l.items_text || '')}” ${when} (${UI.formatDate(l.due_date)})</span></div>`;
    });

    let listHtml = '';
    if (!loans.length) {
      listHtml = `<div class="activity-empty">
        <i class="fa-solid fa-mug-hot"></i>
        <div>ยังไม่มีหนังสือที่กำลังยืม — เริ่มต้นด้วยการเลือกหนังสือที่คุณสนใจ</div>
        <div class="activity-links" style="justify-content:center">
          <a class="btn btn-accent btn-sm" href="catalog.html"><i class="fa-solid fa-compass"></i> ไปสำรวจหนังสือ</a>
        </div>
      </div>`;
    } else {
      listHtml = loans.map((l) => `
        <div class="loan-row ${l.status === 'overdue' ? 'due' : ''}">
          <span class="loan-dot"></span>
          <div class="loan-main">
            <div class="loan-title">${esc(l.items_text || '-')}</div>
            <div class="loan-sub">${esc(l.borrow_code)} · ยืมเมื่อ ${UI.formatDate(l.borrow_date)}</div>
          </div>
          <div class="loan-right">
            <b>${UI.formatDate(l.due_date)}</b>
            ${l.status === 'overdue' ? `เกินกำหนด ${l.days_late} วัน` : l.days_left <= 3 ? `อีก ${l.days_left} วัน` : 'กำหนดคืน'}
          </div>
        </div>`).join('');
    }

    box.innerHTML = `
      <div class="activity-panel mt-4">
        <div class="activity-head">
          <div>
            <div class="eyebrow">My Reading Activity</div>
            <h2>สวัสดี, ${esc(String(user.full_name || '').split(/\s+/)[0])} · กิจกรรมการอ่านของคุณ</h2>
          </div>
          <div class="quota-box">
            <div class="q-label"><span>โควตาการยืม</span><span><b>${activeBooks}</b> / ${maxBooks} เล่ม</span></div>
            <div class="quota-bar"><i style="width:${pct}%"></i></div>
          </div>
        </div>
        ${alerts ? `<div class="activity-alerts">${alerts}</div>` : ''}
        ${listHtml}
        <div class="activity-links">
          <a class="btn btn-on-dark btn-sm" href="borrow.html"><i class="fa-solid fa-plus"></i> ยืมหนังสือ</a>
          <a class="btn btn-on-dark btn-sm" href="history.html"><i class="fa-solid fa-clock-rotate-left"></i> ประวัติการยืมของฉัน</a>
          <a class="btn btn-on-dark btn-sm" href="profile.html#notifications"><i class="fa-regular fa-bell"></i> การแจ้งเตือน${act.unread_notifications > 0 ? ` (${act.unread_notifications})` : ''}</a>
        </div>
      </div>`;
  }

  function renderLists(data) {
    $('newBooks').innerHTML = data.new_books.length
      ? `<div class="book-grid">${data.new_books.map(bookCard).join('')}</div>`
      : UI.emptyState('fa-book-open', 'ยังไม่มีหนังสือในคลัง', 'เพิ่มหนังสือเล่มแรกได้ที่หน้าจัดการหนังสือ');

    $('popularBooks').innerHTML = data.popular.length
      ? data.popular.map((b, i) => `
        <a class="pop-card" href="catalog.html?book=${b.id}">
          <span class="pop-rank">${String(i + 1).padStart(2, '0')}</span>
          ${UI.cover(b, 'cover-sm')}
          <span class="pop-info">
            <span class="t">${esc(b.title)}</span>
            <span class="s">${esc(b.author)} · ยืมแล้ว ${Number(b.borrow_count)} ครั้ง</span>
            <span class="mt-1" style="display:block">${UI.bookBadge(b)}</span>
          </span>
        </a>`).join('')
      : UI.emptyState('fa-fire', 'ยังไม่มีข้อมูลการยืม', '');

    $('catGrid').innerHTML = data.categories.map((c) => `
      <a class="cat-chip" href="catalog.html?category=${c.id}">
        <span class="code">${esc(c.ddc_code)}</span>
        <span class="name">${esc(c.name)}</span>
        <span class="cnt">${Number(c.total_titles)} ชื่อเรื่อง · ${Number(c.total_copies)} เล่ม</span>
      </a>`).join('');
  }

  // ---------- โหลดข้อมูล ----------
  try {
    const res = await Api.get('/home');
    const data = res.data;

    if (user) {
      const first = String(user.full_name || '').trim().split(/\s+/)[0] || user.username;
      $('heroTitle').innerHTML = user.role === 'member'
        ? `สวัสดี, <span class="hl">${esc(first)}</span><br>วันนี้อยากอ่านเล่มไหนดี?`
        : `ยินดีต้อนรับ, <span class="hl">${esc(first)}</span><br>มาดูแลห้องสมุดด้วยกัน`;
      $('heroLead').textContent = user.role === 'member'
        ? 'ค้นหาหนังสือที่คุณสนใจจากคลังของห้องสมุด ตรวจสอบกำหนดคืน และติดตามกิจกรรมการอ่านของคุณได้จากที่นี่'
        : 'ค้นหาและแนะนำหนังสือให้สมาชิก ตรวจสอบสถานะหนังสือและรายการยืม-คืนล่าสุดได้จากหน้าแดชบอร์ด';
    }

    renderHero(data);
    renderStats(data);
    renderTags(data);
    renderLists(data);
    renderActivity(data);

    // ถ้าผู้ใช้พิมพ์ค้นหาในช่อง hero แล้วส่งฟอร์ม (ไม่ต้องรอโหลด)
    $('heroSearchInput').focus({ preventScroll: true });
  } catch (err) {
    $('newBooks').innerHTML = UI.emptyState('fa-plug-circle-xmark', 'โหลดข้อมูลไม่สำเร็จ', err.message);
    $('popularBooks').innerHTML = '';
    $('catGrid').innerHTML = '';
    $('heroVisual').innerHTML = '';
  }
})();
