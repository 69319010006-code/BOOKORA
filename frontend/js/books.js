/* books.js — จัดการหนังสือ (CRUD + ค้นหา/กรอง + อัปโหลดรูปปก) สำหรับ Admin / Librarian */
(async function () {
  const session = await UI.init('books');
  if (!session) return;

  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;
  const state = { page: 1, search: '', category: '', status: '', items: new Map(), limit: 8 };
  let previewUrl = null;

  // ---------- Modal ----------
  function openModal() {
    $('bookModal').classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    $('bookModal').classList.remove('open');
    document.body.style.overflow = '';
  }
  document.querySelectorAll('[data-close="bookModal"]').forEach((btn) => btn.addEventListener('click', closeModal));
  $('bookModal').addEventListener('click', (e) => { if (e.target === $('bookModal')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // ---------- ฟอร์ม ----------
  function clearErrors() {
    const form = $('bookForm');
    form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    form.querySelectorAll('.form-error').forEach((el) => { el.textContent = ''; el.classList.remove('show'); });
  }
  function showErrors(errors) {
    Object.entries(errors || {}).forEach(([key, msg]) => {
      const field = key === 'cover' ? $('coverError') : $('bookForm').querySelector(`[data-error="${key}"]`);
      if (field) { field.textContent = msg; field.classList.add('show'); }
      const input = $('bookForm').querySelector(`[name="${key}"]`);
      if (input) input.classList.add('is-invalid');
    });
  }
  $('bookForm').addEventListener('input', (e) => {
    if (e.target.classList) e.target.classList.remove('is-invalid');
    const group = e.target.closest('.form-group');
    if (group) {
      const fb = group.querySelector('.form-error');
      if (fb) { fb.textContent = ''; fb.classList.remove('show'); }
    }
  });

  function setPreview(book) {
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
    if (book && book.cover_image) {
      $('coverPreview').innerHTML = `<img src="${API_ORIGIN + book.cover_image}" alt="รูปปก" style="width:56px;aspect-ratio:2/3;object-fit:cover;border-radius:6px;display:block">`;
    } else if (book && book._previewUrl) {
      $('coverPreview').innerHTML = `<img src="${book._previewUrl}" alt="ตัวอย่างรูปปก" style="width:56px;aspect-ratio:2/3;object-fit:cover;border-radius:6px;display:block">`;
    } else {
      $('coverPreview').innerHTML = '<i class="fa-regular fa-image fa-2x" style="color:var(--blue-deep)"></i>';
    }
  }

  // ---------- หมวดหมู่ ----------
  async function loadCategories() {
    try {
      const res = await Api.get('/categories');
      const options = res.data.map((c) => `<option value="${c.id}">${esc(c.ddc_code)} · ${esc(c.name)}</option>`).join('');
      const filterVal = $('filterCategory').value;
      $('filterCategory').innerHTML = '<option value="">ทุกหมวดหมู่</option>' + options;
      if (filterVal) $('filterCategory').value = filterVal;
      $('bookCategory').innerHTML = '<option value="">-- เลือกหมวดหมู่ --</option>' + options;
    } catch (err) {
      UI.toast('error', 'โหลดหมวดหมู่ไม่สำเร็จ: ' + err.message);
    }
  }

  // ---------- รายการหนังสือ ----------
  async function loadBooks() {
    const tbody = $('bookBody');
    tbody.innerHTML = '<tr><td colspan="8" class="loading-row"><span class="spinner"></span> กำลังโหลดข้อมูล...</td></tr>';

    const q = new URLSearchParams();
    q.set('page', state.page);
    q.set('limit', state.limit);
    q.set('sort', 'newest');
    if (state.search) q.set('search', state.search);
    if (state.category) q.set('category', state.category);
    if (state.status) q.set('status', state.status);

    try {
      const res = await Api.get('/books?' + q.toString());
      state.items = new Map(res.data.map((b) => [b.id, b]));

      if (!res.data.length) {
        tbody.innerHTML = `<tr><td colspan="8">${UI.emptyState('fa-book-open', 'ไม่พบหนังสือ', state.search || state.category || state.status ? 'ลองปรับคำค้นหาหรือตัวกรองใหม่' : 'เริ่มต้นด้วยการเพิ่มหนังสือเล่มแรกเข้าคลัง')}</td></tr>`;
      } else {
        tbody.innerHTML = res.data.map((b) => {
          const avail = Number(b.available_copies);
          const total = Number(b.total_copies);
          return `<tr>
            <td>
              <div class="cell-flex">
                ${UI.cover(b, 'cover-xs')}
                <div style="min-width:0;max-width:260px">
                  <div class="cell-title">${esc(b.title)}</div>
                  <div class="cell-sub">${esc(b.author)}</div>
                </div>
              </div>
            </td>
            <td>
              <span class="pill pill-blue">${esc(b.ddc_code)}</span>
              <div class="cell-sub" style="max-width:150px">${esc(b.category_name)}</div>
            </td>
            <td style="max-width:150px">${esc(b.publisher || '-')}</td>
            <td><span class="cell-sub">${esc(b.isbn)}</span></td>
            <td>${esc(b.location || '-')}</td>
            <td class="text-center">
              <span class="pill ${avail > 0 ? 'pill-green' : 'pill-red'}">${avail} / ${total} เล่ม</span>
              <div class="cell-sub">ยืมแล้ว ${Number(b.borrow_count)} ครั้ง</div>
            </td>
            <td>${UI.bookBadge(b)}</td>
            <td class="text-end">
              <div class="cell-actions">
                <button type="button" class="btn btn-soft btn-sm btn-icon-only" data-action="edit" data-id="${b.id}" title="แก้ไข"><i class="fa-solid fa-pen"></i></button>
                <button type="button" class="btn btn-danger btn-sm btn-icon-only" data-action="delete" data-id="${b.id}" title="ลบ"><i class="fa-solid fa-trash-can"></i></button>
              </div>
            </td>
          </tr>`;
        }).join('');
      }

      $('tableInfo').textContent = UI.pagerInfo(res.pagination, 'ชื่อเรื่อง');
      $('footInfo').textContent = UI.pagerInfo(res.pagination, 'ชื่อเรื่อง');
      UI.renderPager($('pager'), res.pagination, (p) => { state.page = p; loadBooks(); });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="8">${UI.emptyState('fa-plug-circle-xmark', 'โหลดข้อมูลไม่สำเร็จ', err.message)}</td></tr>`;
      $('tableInfo').textContent = '';
      $('footInfo').textContent = '';
      $('pager').innerHTML = '';
    }
  }

  // ---------- เพิ่ม / แก้ไข ----------
  function openAdd() {
    $('bookForm').reset();
    clearErrors();
    $('bookId').value = '';
    $('bookTotal').value = 1;
    $('bookModalTitle').textContent = 'เพิ่มหนังสือ';
    $('btnSaveBook').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> บันทึกข้อมูล';
    setPreview(null);
    openModal();
    setTimeout(() => $('bookTitle').focus(), 150);
  }

  function openEdit(book) {
    $('bookForm').reset();
    clearErrors();
    $('bookId').value = book.id;
    $('bookTitle').value = book.title;
    $('bookAuthor').value = book.author;
    $('bookPublisher').value = book.publisher || '';
    $('bookIsbn').value = book.isbn;
    $('bookCategory').value = book.category_id;
    $('bookLocation').value = book.location || '';
    $('bookTotal').value = book.total_copies;
    $('bookDescription').value = book.description || '';
    $('bookModalTitle').textContent = 'แก้ไขข้อมูลหนังสือ';
    $('btnSaveBook').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> บันทึกการแก้ไข';
    setPreview(book);
    openModal();
  }

  async function deleteBook(book) {
    const ok = await UI.confirm({
      title: 'ลบหนังสือเล่มนี้?',
      html: `<div style="text-align:center">
        <div style="width:90px;margin:0 auto 10px">${UI.cover(book, 'cover-sm')}</div>
        <div style="font-weight:600;color:var(--navy)">${esc(book.title)}</div>
        <div class="small muted mt-1">ลบแล้วไม่สามารถกู้คืนได้<br>ระบบจะไม่ยอมให้ลบหากยังมีรายการยืมค้างอยู่</div>
      </div>`,
      icon: 'warning',
      confirmText: 'ลบหนังสือ',
      confirmColor: '#bf3a2b',
    });
    if (!ok) return;
    try {
      const res = await Api.del('/books/' + book.id);
      UI.toast('success', res.message || 'ลบหนังสือสำเร็จ');
      if (state.items.size === 1 && state.page > 1) state.page -= 1;
      await Promise.all([loadBooks(), loadCategories()]);
    } catch (err) {
      UI.alertError('ลบหนังสือไม่สำเร็จ', err.message);
    }
  }

  $('btnAddBook').addEventListener('click', openAdd);

  $('bookBody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const book = state.items.get(Number(btn.dataset.id));
    if (!book) return;
    if (btn.dataset.action === 'edit') openEdit(book);
    if (btn.dataset.action === 'delete') deleteBook(book);
  });

  // ---------- รูปปก ----------
  $('bookCover').addEventListener('change', () => {
    $('coverError').textContent = '';
    $('coverError').classList.remove('show');
    const file = $('bookCover').files[0];
    if (!file) { setPreview(state.editingCover || null); return; }
    if (!file.type.startsWith('image/')) {
      $('coverError').textContent = 'กรุณาเลือกไฟล์รูปภาพเท่านั้น (JPG, PNG, WEBP, GIF)';
      $('coverError').classList.add('show');
      $('bookCover').value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      $('coverError').textContent = 'ไฟล์รูปภาพต้องมีขนาดไม่เกิน 2 MB';
      $('coverError').classList.add('show');
      $('bookCover').value = '';
      return;
    }
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
    previewUrl = URL.createObjectURL(file);
    setPreview({ _previewUrl: previewUrl });
  });

  // ---------- บันทึกฟอร์ม ----------
  $('bookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();

    const id = $('bookId').value;
    const fd = new FormData();
    fd.append('title', $('bookTitle').value.trim());
    fd.append('author', $('bookAuthor').value.trim());
    fd.append('publisher', $('bookPublisher').value.trim());
    fd.append('isbn', $('bookIsbn').value.trim());
    fd.append('category_id', $('bookCategory').value);
    fd.append('location', $('bookLocation').value.trim());
    fd.append('total_copies', $('bookTotal').value);
    fd.append('description', $('bookDescription').value.trim());
    const file = $('bookCover').files[0];
    if (file) fd.append('cover', file);

    const btn = $('btnSaveBook');
    UI.setBtnLoading(btn, true, 'กำลังบันทึก...');
    try {
      const res = id ? await Api.put('/books/' + id, fd, true) : await Api.post('/books', fd, true);
      closeModal();
      UI.toast('success', res.message || 'บันทึกข้อมูลหนังสือเรียบร้อยแล้ว');
      await Promise.all([loadBooks(), loadCategories()]);
    } catch (err) {
      if (err.errors) {
        showErrors(err.errors);
        UI.toast('error', err.message);
      } else {
        UI.alertError('บันทึกไม่สำเร็จ', err.message);
      }
    } finally {
      UI.setBtnLoading(btn, false);
    }
  });

  // ---------- ตัวกรอง ----------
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

  $('btnReset').addEventListener('click', () => {
    $('searchInput').value = '';
    $('filterCategory').value = '';
    $('filterStatus').value = '';
    state.search = '';
    state.category = '';
    state.status = '';
    state.page = 1;
    loadBooks();
  });

  await loadCategories();
  await loadBooks();
})();
