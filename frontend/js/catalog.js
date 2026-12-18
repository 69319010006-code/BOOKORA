/* catalog.js — หน้ารายการหนังสือ (Grid/List View, ค้นหา, ตัวกรอง, เรียงลำดับ, แบ่งหน้า, รายละเอียด) */
(async function () {
  const session = await UI.init('catalog', { isPublic: true });
  const user = session ? session.user : null;
  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;

  const params = new URLSearchParams(window.location.search);
  const state = {
    page: 1,
    search: params.get('search') || '',
    category: params.get('category') || '',
    status: params.get('status') || '',
    sort: params.get('sort') || 'newest',
    view: 'grid',
    limit: 12,
  };

  $('searchInput').value = state.search;
  $('filterStatus').value = state.status;
  $('sortSelect').value = state.sort;

  // โหมดผู้เยี่ยมชม: ดูได้อย่างเดียว (อ่านหนังสือ/รายละเอียด) ไม่สามารถยืมได้จนกว่าจะเข้าสู่ระบบ
  if (!user) {
    const notice = $('guestNotice');
    if (notice) notice.hidden = false;
  }

  // ---------- Modal ----------
  function openModal(id) {
    $(id).classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(id) {
    $(id).classList.remove('open');
    document.body.style.overflow = '';
  }
  document.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => closeModal(btn.dataset.close)));
  $('detailModal').addEventListener('click', (e) => {
    if (e.target === $('detailModal')) closeModal('detailModal');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal('detailModal');
  });

  // ---------- หมวดหมู่ ----------
  async function loadCategories() {
    try {
      const res = await Api.get('/categories');
      $('filterCategory').innerHTML = '<option value="">ทุกหมวดหมู่</option>' + res.data.map((c) =>
        `<option value="${c.id}">${esc(c.ddc_code)} · ${esc(c.name)} (${c.total_titles})</option>`).join('');
      if (state.category && res.data.some((c) => String(c.id) === String(state.category))) {
        $('filterCategory').value = state.category;
      } else if (state.category) {
        state.category = '';
      }
    } catch (err) {
      /* ตัวกรองไม่ทำงาน แต่ยังค้นหาได้ */
    }
  }

  // ---------- แสดงผล ----------
  function cardHtml(b) {
    return `<div class="book-card" data-id="${b.id}" tabindex="0" role="button" aria-label="ดูรายละเอียด ${esc(b.title)}">
      ${UI.cover(b)}
      <div class="book-card-info">
        <div class="book-title">${esc(b.title)}</div>
        <div class="book-author">${esc(b.author)}</div>
        <div class="book-meta">${UI.bookBadge(b)}<span class="avail-text">เหลือ ${Number(b.available_copies)}/${Number(b.total_copies)}</span></div>
      </div>
    </div>`;
  }

  function rowHtml(b) {
    return `<div class="book-row" data-id="${b.id}" tabindex="0" role="button" aria-label="ดูรายละเอียด ${esc(b.title)}">
      ${UI.cover(b, 'cover-sm')}
      <div>
        <div class="br-title">${esc(b.title)}</div>
        <div class="br-sub">${esc(b.author)} · ${esc(b.publisher)} · DDC ${esc(b.ddc_code)} ${esc(b.category_name)} · ISBN ${esc(b.isbn)}</div>
        <div class="br-desc">${esc(b.description || '')}</div>
      </div>
      <div class="br-right">
        ${UI.bookBadge(b)}
        <span class="cell-sub">เหลือ ${Number(b.available_copies)} / ${Number(b.total_copies)} เล่ม${b.borrow_count > 0 ? ` · ยืมแล้ว ${b.borrow_count} ครั้ง` : ''}</span>
        <span class="link-more">ดูรายละเอียด <i class="fa-solid fa-arrow-right"></i></span>
      </div>
    </div>`;
  }

  function renderBooks(rows) {
    if (!rows.length) {
      $('catalogBody').innerHTML = UI.emptyState('fa-book-open', 'ไม่พบหนังสือที่ค้นหา', 'ลองปรับคำค้นหาหรือล้างตัวกรองเพื่อดูหนังสือทั้งหมด');
      return;
    }
    if (state.view === 'grid') {
      $('catalogBody').innerHTML = `<div class="book-grid">${rows.map(cardHtml).join('')}</div>`;
    } else {
      $('catalogBody').innerHTML = `<div class="book-list">${rows.map(rowHtml).join('')}</div>`;
    }
  }

  async function loadBooks() {
    $('catalogBody').innerHTML = UI.loadingBlock('กำลังค้นหาหนังสือ...');
    const q = new URLSearchParams();
    q.set('page', state.page);
    q.set('limit', state.limit);
    q.set('sort', state.sort);
    if (state.search) q.set('search', state.search);
    if (state.category) q.set('category', state.category);
    if (state.status) q.set('status', state.status);

    try {
      const res = await Api.get('/books?' + q.toString());
      renderBooks(res.data);
      $('resultInfo').textContent = res.pagination.total
        ? `พบหนังสือ ${res.pagination.total} รายการ`
        : 'ไม่พบหนังสือ';
      UI.renderPager($('pager'), res.pagination, (p) => {
        state.page = p;
        loadBooks();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    } catch (err) {
      $('catalogBody').innerHTML = UI.emptyState('fa-plug-circle-xmark', 'โหลดข้อมูลไม่สำเร็จ', err.message);
      $('resultInfo').textContent = '';
      $('pager').innerHTML = '';
    }
  }

  // ---------- รายละเอียดหนังสือ ----------
  async function openDetail(id) {
    const body = $('detailBody');
    body.innerHTML = UI.loadingBlock('กำลังโหลดรายละเอียดหนังสือ...');
    openModal('detailModal');

    try {
      const res = await Api.get('/books/' + id);
      const b = res.data;
      const avail = Number(b.available_copies);

      let actionHtml;
      if (!user) {
        actionHtml = `<a class="btn btn-primary" href="login.html"><i class="fa-solid fa-right-to-bracket"></i> เข้าสู่ระบบเพื่อยืมหนังสือ</a>
          <span class="small muted">ยังไม่มีบัญชี? <a href="register.html" style="color:var(--navy);font-weight:600">สมัครสมาชิกฟรี</a></span>`;
      } else if (avail <= 0) {
        actionHtml = `<span class="notice notice-red mb-0" style="padding:10px 14px"><i class="fa-solid fa-ban"></i> หนังสือเล่มนี้ถูกยืมครบทุกเล่มในขณะนี้</span>`;
      } else {
        actionHtml = `<a class="btn btn-primary" href="borrow.html?book=${b.id}"><i class="fa-solid fa-book-open-reader"></i> ยืมหนังสือเล่มนี้</a>
          <span class="small muted">พร้อมให้ยืม ${avail} จาก ${Number(b.total_copies)} เล่ม</span>`;
      }

      body.innerHTML = `
        <div class="book-detail">
          <div class="bd-cover">${UI.cover(b, 'cover-lg')}</div>
          <div class="bd-info">
            <div class="d-flex gap-1 flex-wrap mb-1">
              <span class="pill pill-blue">DDC ${esc(b.ddc_code)} · ${esc(b.category_name)}</span>
              ${UI.bookBadge(b)}
            </div>
            <h3>${esc(b.title)}</h3>
            <div class="bd-author"><i class="fa-solid fa-pen-nib"></i> ${esc(b.author)}</div>
            <div class="bd-meta">
              <div class="m">สำนักพิมพ์<b>${esc(b.publisher || '-')}</b></div>
              <div class="m">ISBN<b>${esc(b.isbn)}</b></div>
              <div class="m">ชั้นจัดเก็บ<b><i class="fa-solid fa-location-dot"></i> ${esc(b.location || '-')}</b></div>
              <div class="m">จำนวนคงเหลือ<b>${avail} / ${Number(b.total_copies)} เล่ม · ยืมแล้ว ${Number(b.borrow_count)} ครั้ง</b></div>
            </div>
            <div class="bd-desc">${esc(b.description || 'ยังไม่มีคำอธิบายสำหรับหนังสือเล่มนี้')}</div>
            <div class="bd-actions">${actionHtml}</div>
          </div>
        </div>`;
    } catch (err) {
      body.innerHTML = UI.emptyState('fa-circle-exclamation', 'ไม่พบหนังสือเล่มนี้', err.message);
    }
  }

  // ---------- เหตุการณ์ ----------
  $('catalogBody').addEventListener('click', (e) => {
    const card = e.target.closest('[data-id]');
    if (card) openDetail(card.dataset.id);
  });
  $('catalogBody').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const card = e.target.closest('[data-id]');
      if (card) openDetail(card.dataset.id);
    }
  });

  $('searchInput').addEventListener('input', UI.debounce(() => {
    state.search = $('searchInput').value.trim();
    state.page = 1;
    loadBooks();
  }, 350));

  $('filterCategory').addEventListener('change', () => {
    state.category = $('filterCategory').value;
    state.page = 1;
    loadBooks();
  });
  $('filterStatus').addEventListener('change', () => {
    state.status = $('filterStatus').value;
    state.page = 1;
    loadBooks();
  });
  $('sortSelect').addEventListener('change', () => {
    state.sort = $('sortSelect').value;
    state.page = 1;
    loadBooks();
  });

  function setView(view) {
    state.view = view;
    $('viewGrid').classList.toggle('active', view === 'grid');
    $('viewList').classList.toggle('active', view === 'list');
  }
  $('viewGrid').addEventListener('click', () => { setView('grid'); loadBooks(); });
  $('viewList').addEventListener('click', () => { setView('list'); loadBooks(); });

  $('btnReset').addEventListener('click', () => {
    $('searchInput').value = '';
    $('filterCategory').value = '';
    $('filterStatus').value = '';
    $('sortSelect').value = 'newest';
    state.search = '';
    state.category = '';
    state.status = '';
    state.sort = 'newest';
    state.page = 1;
    loadBooks();
  });

  // ---------- เริ่มต้น ----------
  await loadCategories();
  await loadBooks();
  const bookParam = params.get('book');
  if (bookParam) openDetail(bookParam);
})();
