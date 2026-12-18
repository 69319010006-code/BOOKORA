/* borrow.js — หน้ายืมหนังสือ (เลือกสมาชิก + หนังสือหลายรายการ + โควตา + พิมพ์ใบยืม) */
(async function () {
  const session = await UI.init('borrow');
  if (!session) return;
  const user = session.user;
  const isStaff = user.role === 'admin' || user.role === 'librarian';
  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;

  const state = {
    settings: { fine_per_day: 5, loan_days: 14, library_name: 'BOOKORA', max_books_default: 3 },
    members: [],
    member: null,
    books: [],
    cart: new Map(), // bookId -> { book, qty }
    dueDate: null,
    submitting: false,
  };

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  // ---------- คำนวณวันกำหนดคืนอัตโนมัติ ----------
  function computeDueDate() {
    const d = new Date();
    d.setDate(d.getDate() + Number(state.settings.loan_days || 14));
    state.dueDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ---------- สมาชิก ----------
  function currentActiveBooks() {
    return state.member ? Number(state.member.active_books) || 0 : 0;
  }
  function currentMaxBooks() {
    return state.member ? Number(state.member.max_books) || 0 : 0;
  }
  function cartTotalQty() {
    let total = 0;
    state.cart.forEach((item) => { total += item.qty; });
    return total;
  }
  function renderCartTotal() {
    const ids = state.cart.keys();
    if (ids.next().done) {
      $('cartList').innerHTML = `<div class="empty-state" style="padding:22px 8px"><i class="fa-solid fa-cart-plus"></i><div class="t">ยังไม่มีหนังสือในรายการ</div><div class="small">เลือกหนังสือจากด้านซ้ายเพื่อเพิ่มลงในรายการยืม</div></div>`;
    } else {
      $('cartList').innerHTML = [...state.cart.values()].map(({ book, qty }) => `
        <div class="cart-item">
          <div class="ci-main">
            <div class="ci-title">${esc(book.title)}</div>
            <div class="ci-sub"><span>DDC ${esc(book.ddc_code)}</span><span>จำนวน ${qty} เล่ม</span><span>คงเหลือ ${Number(book.available_copies)} เล่ม</span></div>
          </div>
          <button type="button" class="btn-remove" data-remove="${book.id}" title="นำออกจากรายการ" aria-label="นำออกจากรายการ"><i class="fa-solid fa-trash-can"></i></button>
        </div>`).join('');
    }
    const totalQty = cartTotalQty();
    $('sumItems').textContent = `${state.cart.size} รายการ · ${totalQty} เล่ม`;
    updateSummary();
  }

  function renderMemberInfo() {
    const box = $('memberInfo');
    const m = state.member;
    if (!m) {
      box.classList.add('hidden');
      updateSummary();
      renderBooks();
      return;
    }
    box.classList.remove('hidden');
    const active = currentActiveBooks();
    const max = currentMaxBooks();
    const statusPill = m.status === 'suspended'
      ? '<span class="pill pill-red"><i class="fa-solid fa-ban"></i> ถูกระงับสิทธิ์การยืม</span>'
      : '<span class="pill pill-green"><i class="fa-solid fa-circle-check"></i> ใช้งานได้</span>';
    box.innerHTML = `
      <span class="avatar">${esc(UI.initials(m.full_name))}</span>
      <div class="mi-main">
        <div class="cell-title">${esc(m.full_name)}</div>
        <div class="cell-sub">${esc(m.member_code || m.username)} · ${esc(m.classroom || '-')}</div>
      </div>
      <div style="text-align:right">
        ${statusPill}
        <div class="cell-sub mt-1">กำลังยืม <b style="color:var(--navy)">${active}</b> / ${max} เล่ม (ยืมเพิ่มได้อีก ${Math.max(max - active, 0)} เล่ม)</div>
      </div>`;
    updateSummary();
    renderBooks();
  }

  function fillMemberSelect(keyword = '') {
    const select = $('memberSelect');
    const q = keyword.trim().toLowerCase();
    const list = state.members.filter((m) =>
      !q || `${m.member_code || ''} ${m.username} ${m.full_name} ${m.classroom || ''}`.toLowerCase().includes(q));
    const currentId = state.member ? state.member.id : '';
    if (!list.length) {
      select.innerHTML = '<option value="">ไม่พบสมาชิกที่ค้นหา</option>';
      return;
    }
    select.innerHTML = '<option value="">-- กรุณาเลือกสมาชิก --</option>' + list.map((m) =>
      `<option value="${m.id}">${esc(m.member_code || m.username)} · ${esc(m.full_name)} (${esc(m.classroom || '-')})${m.status === 'suspended' ? ' · ถูกระงับสิทธิ์' : ''} · ยืมแล้ว ${Number(m.active_books)}/${Number(m.max_books)}</option>`).join('');
    if (state.member && list.some((m) => m.id === state.member.id)) select.value = String(currentId);
  }

  async function loadMembers() {
    try {
      const res = await Api.get('/members/options');
      state.members = res.data;
      if (isStaff) fillMemberSelect($('memberSearch').value);
    } catch (err) {
      UI.toast('error', err.message);
    }
  }

  function selectMember(id) {
    const m = state.members.find((x) => x.id === Number(id)) || null;
    state.member = m;
    renderMemberInfo();
  }

  function renderMemberArea() {
    if (!isStaff) {
      // Member: ยืมให้ตัวเองเท่านั้น (Server บังคับใช้ Session ผู้ใช้ปัจจุบัน)
      state.member = {
        id: user.id,
        member_code: user.member_code,
        username: user.username,
        full_name: user.full_name,
        classroom: user.classroom,
        status: user.status,
        max_books: user.max_books,
        active_books: session.stats ? Number(session.stats.active_books) : 0,
      };
      $('memberArea').innerHTML = `<div class="notice notice-blue" style="padding:12px 14px"><i class="fa-solid fa-circle-info"></i><span>คุณเข้าสู่ระบบในฐานะสมาชิก ระบบบันทึกการยืมในชื่อของคุณ (${esc(user.full_name)}) โดยอัตโนมัติ</span></div>`;
      renderMemberInfo();
      return;
    }
    $('memberArea').innerHTML = `
      <div class="filter-bar" style="margin-bottom:0">
        <div class="input-icon">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" id="memberSearch" class="input" placeholder="ค้นหารหัส หรือชื่อสมาชิก..." autocomplete="off" aria-label="ค้นหาสมาชิก">
        </div>
        <select id="memberSelect" class="select" style="flex:1;min-width:260px" aria-label="เลือกสมาชิก">
          <option value="">กำลังโหลดรายชื่อสมาชิก...</option>
        </select>
      </div>`;
    fillMemberSelect('');
    $('memberSearch').addEventListener('input', UI.debounce(() => fillMemberSelect($('memberSearch').value), 200));
    $('memberSelect').addEventListener('change', (e) => selectMember(e.target.value));
  }

  // ---------- หนังสือ ----------
  function renderBooks() {
    const box = $('bookList');
    if (!state.books.length) {
      box.innerHTML = UI.emptyState('fa-book-open', 'ไม่พบหนังสือ', 'ลองค้นหาด้วยคำอื่นหรือเปลี่ยนหมวดหมู่');
      return;
    }
    box.innerHTML = state.books.map((b) => {
      const avail = Number(b.available_copies);
      const total = Number(b.total_copies);
      const inCart = state.cart.get(b.id);
      const selected = !!inCart;
      const remaining = avail - (inCart ? inCart.qty : 0);
      return `<div class="pick-row ${selected ? 'selected' : ''}">
        ${UI.cover(b, 'cover-xs')}
        <div class="pick-info">
          <div class="t">${esc(b.title)}</div>
          <div class="s">${esc(b.author)} · DDC ${esc(b.ddc_code)} ${esc(b.category_name)} · ISBN ${esc(b.isbn)}</div>
          <div class="mt-1">
            ${avail > 0 ? `<span class="pill pill-green">เหลือ ${avail} / ${total} เล่ม</span>` : '<span class="pill pill-red">ไม่มีเล่มว่าง</span>'}
            ${inCart ? `<span class="pill pill-orange">ในรายการ ${inCart.qty} เล่ม</span>` : ''}
          </div>
        </div>
        <div class="pick-action">
          <div class="qty-box" data-qty-box="${b.id}">
            <button type="button" data-step="-1" data-id="${b.id}" ${avail <= 0 ? 'disabled' : ''} aria-label="ลดจำนวน"><i class="fa-solid fa-minus"></i></button>
            <input type="number" class="qty-input" data-id="${b.id}" value="1" min="1" max="${Math.max(avail, 1)}" aria-label="จำนวนเล่ม" ${avail <= 0 ? 'disabled' : ''}>
            <button type="button" data-step="1" data-id="${b.id}" ${avail <= 0 ? 'disabled' : ''} aria-label="เพิ่มจำนวน"><i class="fa-solid fa-plus"></i></button>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-add="${b.id}" ${avail <= 0 || remaining <= 0 ? 'disabled' : ''}>
            <i class="fa-solid fa-plus"></i> ${selected ? 'อัปเดต' : 'เพิ่ม'}
          </button>
        </div>
      </div>`;
    }).join('');
  }

  async function loadBooks() {
    const box = $('bookList');
    box.innerHTML = UI.loadingBlock('กำลังโหลดหนังสือ...');
    const q = new URLSearchParams();
    q.set('limit', 100);
    q.set('sort', 'title');
    const search = $('bookSearch').value.trim();
    const category = $('bookCategory').value;
    if (search) q.set('search', search);
    if (category) q.set('category', category);
    try {
      const res = await Api.get('/books?' + q.toString());
      state.books = res.data;
      renderBooks();
    } catch (err) {
      box.innerHTML = UI.emptyState('fa-plug-circle-xmark', 'โหลดหนังสือไม่สำเร็จ', err.message);
    }
  }

  async function loadCategories() {
    try {
      const res = await Api.get('/categories');
      $('bookCategory').innerHTML = '<option value="">ทุกหมวดหมู่</option>' + res.data.map((c) =>
        `<option value="${c.id}">${esc(c.ddc_code)} · ${esc(c.name)}</option>`).join('');
    } catch (err) { /* ไม่ขัดขวางการทำงานหลัก */ }
  }

  // ---------- ตะกร้ายืม ----------
  function addToCart(bookId, qty) {
    const book = state.books.find((b) => b.id === Number(bookId));
    if (!book) return;
    const avail = Number(book.available_copies);
    if (avail <= 0) { UI.toast('warning', 'หนังสือเล่มนี้ไม่มีเล่มว่างให้ยืม'); return; }
    if (!Number.isInteger(qty) || qty < 1) { UI.toast('warning', 'จำนวนเล่มต้องเป็นจำนวนเต็มตั้งแต่ 1 เล่มขึ้นไป'); return; }
    if (qty > avail) { UI.toast('warning', `หนังสือเล่มนี้มีเล่มว่างเพียง ${avail} เล่ม`); return; }

    state.cart.set(book.id, { book, qty });
    renderCartTotal();
    renderBooks();
  }

  $('bookList').addEventListener('click', (e) => {
    const stepBtn = e.target.closest('button[data-step]');
    if (stepBtn) {
      const box = stepBtn.closest('.qty-box');
      const input = box.querySelector('.qty-input');
      const max = Number(input.max) || 1;
      const next = Math.min(Math.max((Number(input.value) || 1) + Number(stepBtn.dataset.step), 1), max);
      input.value = next;
      return;
    }
    const addBtn = e.target.closest('button[data-add]');
    if (addBtn && !addBtn.disabled) {
      const id = Number(addBtn.dataset.add);
      const input = $('bookList').querySelector(`.qty-input[data-id="${id}"]`);
      addToCart(id, Number(input ? input.value : 1));
    }
  });

  $('cartList').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-remove]');
    if (!btn) return;
    state.cart.delete(Number(btn.dataset.remove));
    renderCartTotal();
    renderBooks();
  });

  // ---------- สรุป ----------
  function updateSummary() {
    const m = state.member;
    $('sumMember').textContent = m ? `${m.full_name}${m.member_code ? ` (${m.member_code})` : ''}` : '-';
    $('sumBorrowDate').textContent = UI.formatDateLong(todayStr);
    $('sumDueDate').textContent = state.dueDate ? UI.formatDateLong(state.dueDate) : '-';
    $('sumFineRate').textContent = `${UI.money(state.settings.fine_per_day)} บาท/วัน`;

    const totalQty = cartTotalQty();
    const remaining = Math.max(currentMaxBooks() - currentActiveBooks(), 0);
    const notice = $('quotaNotice');
    if (m && state.cart.size) {
      if (m.status === 'suspended') {
        notice.className = 'notice notice-red mt-2';
        notice.innerHTML = '<i class="fa-solid fa-ban"></i><span>สมาชิกนี้ถูกระงับสิทธิ์การยืม ไม่สามารถทำรายการได้</span>';
      } else if (totalQty > remaining) {
        notice.className = 'notice notice-red mt-2';
        notice.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i><span>เกินโควตาการยืม: ยืมเพิ่มได้อีก ${remaining} เล่ม แต่ในรายการมี ${totalQty} เล่ม</span>`;
      } else {
        notice.className = 'notice notice-blue mt-2';
        notice.innerHTML = `<i class="fa-solid fa-circle-info"></i><span>หลังยืมรายการนี้ สมาชิกจะใช้โควตา ${currentActiveBooks() + totalQty} / ${currentMaxBooks()} เล่ม · ครบกำหนดคืนวันที่ ${UI.formatDateLong(state.dueDate)}</span>`;
      }
    } else {
      notice.className = 'notice notice-blue mt-2';
      notice.innerHTML = '<i class="fa-solid fa-circle-info"></i><span>กำหนดวันคืนคำนวณอัตโนมัติจากจำนวนวันยืมของห้องสมุด</span>';
    }

    const ready = !!(m && state.cart.size && m.status !== 'suspended' && totalQty <= remaining && !state.submitting);
    $('btnBorrow').disabled = !ready;
  }

  // ---------- ยืนยันการยืม ----------
  $('btnBorrow').addEventListener('click', async () => {
    if (!state.member || !state.cart.size || state.submitting) return;
    const payload = {
      items: [...state.cart.values()].map(({ book, qty }) => ({ book_id: book.id, qty })),
    };
    if (isStaff) payload.member_id = state.member.id;

    const btn = $('btnBorrow');
    state.submitting = true;
    UI.setBtnLoading(btn, true, 'กำลังบันทึกการยืม...');

    try {
      const res = await Api.post('/borrows', payload);
      const tx = res.data;

      const swal = await Swal.fire({
        icon: 'success',
        title: 'ยืมหนังสือสำเร็จ',
        html: `<div style="text-align:left;font-size:.88rem;line-height:1.9">
            <div><b>รหัสรายการยืม:</b> ${esc(tx.borrow_code)}</div>
            <div><b>ผู้ยืม:</b> ${esc(tx.member_name)} (${esc(tx.member_code || '-')})</div>
            <div><b>รายการ:</b> ${esc(tx.items_text || '-')}</div>
            <div><b>วันที่ยืม:</b> ${UI.formatDateLong(tx.borrow_date)}</div>
            <div><b>กำหนดคืน:</b> <span style="color:var(--red);font-weight:600">${UI.formatDateLong(tx.due_date)}</span></div>
          </div>`,
        confirmButtonText: '<i class="fa-solid fa-print"></i> พิมพ์ใบยืม',
        confirmButtonColor: '#172554',
        showCancelButton: true,
        cancelButtonText: 'เสร็จสิ้น',
        cancelButtonColor: '#94a3b8',
      });

      if (swal.isConfirmed) UI.printSlip('borrow', tx, state.settings);

      // รีเซ็ตรายการและข้อมูลสมาชิกให้เป็นล่าสุด
      state.cart.clear();
      state.submitting = false;
      UI.setBtnLoading(btn, false);
      renderCartTotal();
      await loadMembers();
      if (isStaff) {
        if (state.member) {
          const fresh = state.members.find((m) => m.id === state.member.id);
          if (fresh) state.member = fresh;
          $('memberSelect').value = state.member ? String(state.member.id) : '';
        }
      } else {
        state.member.active_books = currentActiveBooks() + 0; // รีเฟรชด้านล่าง
        try {
          const me = await Api.get('/auth/me');
          state.member.active_books = Number(me.data.stats.active_books) || 0;
          state.member.max_books = Number(me.data.user.max_books) || state.member.max_books;
        } catch (err) { /* ใช้ค่าเดิม */ }
      }
      renderMemberInfo();
      await loadBooks();
      UI.refreshUnread();
    } catch (err) {
      state.submitting = false;
      UI.setBtnLoading(btn, false);
      updateSummary();
      UI.alertError('ไม่สามารถยืมหนังสือได้', err.message);
    }
  });

  // ---------- เริ่มต้น ----------
  try {
    const res = await Api.get('/settings');
    state.settings = {
      fine_per_day: Number(res.data.fine_per_day),
      loan_days: Number(res.data.loan_days),
      max_books_default: Number(res.data.max_books_default) || 3,
      library_name: res.data.library_name || 'BOOKORA',
    };
  } catch (err) { /* ใช้ค่าเริ่มต้น */ }
  computeDueDate();

  if (!isStaff) {
    $('borrowTitle').textContent = 'ยืมหนังสือสำหรับฉัน';
    $('borrowSubtitle').textContent = 'เลือกหนังสือที่ต้องการยืม ระบบจะตรวจสอบจำนวนคงเหลือและโควตาของคุณก่อนบันทึกจริง';
  }

  renderMemberArea();
  renderCartTotal();
  await Promise.all([loadCategories(), isStaff ? loadMembers() : Promise.resolve()]);
  await loadBooks();

  $('bookSearch').addEventListener('input', UI.debounce(loadBooks, 350));
  $('bookCategory').addEventListener('change', loadBooks);

  // เปิดจากหน้ารายละเอียดหนังสือ (?book=ID) → เพิ่มหนังสือลงรายการทันที
  const bookParam = Number(new URLSearchParams(window.location.search).get('book'));
  if (bookParam) {
    const res = await Promise.resolve(state.books.find((b) => b.id === bookParam));
    if (res) addToCart(bookParam, 1);
    if (!isStaff && state.member && state.cart.size) $('btnBorrow').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
})();
