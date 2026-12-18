/* members.js — จัดการสมาชิก (CRUD + ระงับสิทธิ์ + โควตาการยืม) สำหรับ Admin / Librarian */
(async function () {
  const session = await UI.init('members');
  if (!session) return;

  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;
  const state = { page: 1, search: '', status: '', items: new Map(), limit: 8 };
  let defaultQuota = 3;

  // ---------- Modal ----------
  function openModal() { $('memberModal').classList.add('open'); document.body.style.overflow = 'hidden'; }
  function closeModal() { $('memberModal').classList.remove('open'); document.body.style.overflow = ''; }
  document.querySelectorAll('[data-close="memberModal"]').forEach((btn) => btn.addEventListener('click', closeModal));
  $('memberModal').addEventListener('click', (e) => { if (e.target === $('memberModal')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  function clearErrors() {
    const form = $('memberForm');
    form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    form.querySelectorAll('.form-error').forEach((el) => { el.textContent = ''; el.classList.remove('show'); });
  }
  function showErrors(errors) {
    Object.entries(errors || {}).forEach(([key, msg]) => {
      const field = $('memberForm').querySelector(`[data-error="${key}"]`);
      if (field) { field.textContent = msg; field.classList.add('show'); }
      const input = $('memberForm').querySelector(`[name="${key}"]`);
      if (input) input.classList.add('is-invalid');
    });
  }
  $('memberForm').addEventListener('input', (e) => {
    if (e.target.classList) e.target.classList.remove('is-invalid');
    const group = e.target.closest('.form-group');
    if (group) {
      const fb = group.querySelector('.form-error');
      if (fb) { fb.textContent = ''; fb.classList.remove('show'); }
    }
  });

  // ---------- รายการสมาชิก ----------
  async function loadMembers() {
    const tbody = $('memberBody');
    tbody.innerHTML = '<tr><td colspan="7" class="loading-row"><span class="spinner"></span> กำลังโหลดข้อมูล...</td></tr>';

    const q = new URLSearchParams();
    q.set('page', state.page);
    q.set('limit', state.limit);
    if (state.search) q.set('search', state.search);
    if (state.status) q.set('status', state.status);

    try {
      const res = await Api.get('/members?' + q.toString());
      state.items = new Map(res.data.map((m) => [m.id, m]));

      if (!res.data.length) {
        tbody.innerHTML = `<tr><td colspan="7">${UI.emptyState('fa-user-group', 'ไม่พบสมาชิก', state.search || state.status ? 'ลองปรับคำค้นหาหรือตัวกรองใหม่' : 'เริ่มต้นด้วยการเพิ่มสมาชิกคนแรก')}</td></tr>`;
      } else {
        tbody.innerHTML = res.data.map((m) => {
          const active = Number(m.active_books);
          const max = Number(m.max_books);
          return `<tr>
            <td>
              <div class="cell-flex">
                <span class="avatar avatar-sm">${esc(UI.initials(m.full_name))}</span>
                <div>
                  <div class="cell-title">${esc(m.full_name)}</div>
                  <div class="cell-sub">${esc(m.member_code || '-')} · ${esc(m.username)}</div>
                </div>
              </div>
            </td>
            <td>${esc(m.username)}</td>
            <td>
              <div class="cell-sub" style="font-size:.78rem">${esc(m.email)}</div>
              <div class="cell-sub">${esc(m.phone || '-')}</div>
            </td>
            <td>${esc(m.classroom || '-')}</td>
            <td class="text-center">
              <span class="pill ${active >= max ? 'pill-amber' : 'pill-blue'}">${active} / ${max} เล่ม</span>
              <div class="cell-sub">${active > 0 ? `กำลังยืม ${active} เล่ม` : 'ยังไม่มียืมค้าง'}</div>
            </td>
            <td>${m.status === 'active' ? '<span class="pill pill-green"><i class="fa-solid fa-circle-check"></i> ใช้งานได้</span>' : '<span class="pill pill-red"><i class="fa-solid fa-ban"></i> ถูกระงับสิทธิ์</span>'}</td>
            <td class="text-end">
              <div class="cell-actions">
                <button type="button" class="btn btn-soft btn-sm btn-icon-only" data-action="edit" data-id="${m.id}" title="แก้ไข"><i class="fa-solid fa-pen"></i></button>
                <button type="button" class="btn btn-danger btn-sm btn-icon-only" data-action="delete" data-id="${m.id}" title="ลบ"><i class="fa-solid fa-trash-can"></i></button>
              </div>
            </td>
          </tr>`;
        }).join('');
      }

      $('tableInfo').textContent = UI.pagerInfo(res.pagination, 'คน');
      $('footInfo').textContent = UI.pagerInfo(res.pagination, 'คน');
      UI.renderPager($('pager'), res.pagination, (p) => { state.page = p; loadMembers(); });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="7">${UI.emptyState('fa-plug-circle-xmark', 'โหลดข้อมูลไม่สำเร็จ', err.message)}</td></tr>`;
      $('tableInfo').textContent = '';
      $('footInfo').textContent = '';
      $('pager').innerHTML = '';
    }
  }

  // ---------- เพิ่ม / แก้ไข ----------
  function openAdd() {
    $('memberForm').reset();
    clearErrors();
    $('memberId').value = '';
    $('memberModalTitle').textContent = 'เพิ่มสมาชิก';
    $('mUsername').disabled = false;
    $('mUsername').required = true;
    $('usernameHint').textContent = 'ใช้เข้าสู่ระบบแทนรหัสสมาชิก';
    $('mPasswordLabel').innerHTML = 'รหัสผ่าน <span class="req">*</span>';
    $('mPassword').required = true;
    $('mPassword').placeholder = 'อย่างน้อย 6 ตัวอักษร';
    $('passwordHint').textContent = 'ผู้ใช้จะใช้ชื่อผู้ใช้และรหัสผ่านนี้เข้าสู่ระบบ';
    $('mMaxBooks').value = defaultQuota;
    $('mStatus').value = 'active';
    openModal();
    setTimeout(() => $('mFullName').focus(), 150);
  }

  function openEdit(m) {
    $('memberForm').reset();
    clearErrors();
    $('memberId').value = m.id;
    $('memberModalTitle').textContent = 'แก้ไขข้อมูลสมาชิก';
    $('mFullName').value = m.full_name;
    $('mClassroom').value = m.classroom || '';
    $('mUsername').value = m.username;
    $('mUsername').disabled = true;
    $('mUsername').required = false;
    $('usernameHint').textContent = 'ไม่สามารถเปลี่ยนชื่อผู้ใช้ได้';
    $('mEmail').value = m.email;
    $('mPhone').value = m.phone || '';
    $('mMaxBooks').value = m.max_books;
    $('mStatus').value = m.status;
    $('mPasswordLabel').innerHTML = 'ตั้งรหัสผ่านใหม่';
    $('mPassword').required = false;
    $('mPassword').placeholder = 'เว้นว่างไว้ถ้าไม่ต้องการเปลี่ยนรหัสผ่าน';
    $('passwordHint').textContent = 'ถ้ากรอก ระบบจะเปลี่ยนรหัสผ่านของสมาชิกคนนี้ทันที';
    openModal();
  }

  async function deleteMember(m) {
    const ok = await UI.confirm({
      title: 'ลบสมาชิกคนนี้?',
      html: `<div style="text-align:center">
        <div style="font-weight:600;color:var(--navy)">${esc(m.full_name)} (${esc(m.member_code || m.username)})</div>
        <div class="small muted mt-1">ประวัติการยืม-คืนและการแจ้งเตือนของสมาชิกคนนี้จะถูกลบไปด้วย<br>ระบบจะไม่ยอมให้ลบหากยังมีหนังสือค้างยืมอยู่</div>
      </div>`,
      icon: 'warning',
      confirmText: 'ลบสมาชิก',
      confirmColor: '#bf3a2b',
    });
    if (!ok) return;
    try {
      const res = await Api.del('/members/' + m.id);
      UI.toast('success', res.message || 'ลบสมาชิกสำเร็จ');
      if (state.items.size === 1 && state.page > 1) state.page -= 1;
      await loadMembers();
    } catch (err) {
      UI.alertError('ลบสมาชิกไม่สำเร็จ', err.message);
    }
  }

  $('btnAddMember').addEventListener('click', openAdd);

  $('memberBody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const member = state.items.get(Number(btn.dataset.id));
    if (!member) return;
    if (btn.dataset.action === 'edit') openEdit(member);
    if (btn.dataset.action === 'delete') deleteMember(member);
  });

  // ---------- บันทึกฟอร์ม ----------
  $('memberForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();

    const id = $('memberId').value;
    const payload = {
      full_name: $('mFullName').value.trim(),
      email: $('mEmail').value.trim(),
      phone: $('mPhone').value.trim(),
      classroom: $('mClassroom').value.trim(),
      max_books: Number($('mMaxBooks').value),
      status: $('mStatus').value,
      password: $('mPassword').value,
    };
    if (!id) payload.username = $('mUsername').value.trim();

    const btn = $('btnSaveMember');
    UI.setBtnLoading(btn, true, 'กำลังบันทึก...');
    try {
      const res = id ? await Api.put('/members/' + id, payload) : await Api.post('/members', payload);
      closeModal();
      UI.toast('success', res.message || 'บันทึกข้อมูลสมาชิกเรียบร้อยแล้ว');
      await loadMembers();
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
    loadMembers();
  }, 350));

  $('filterStatus').addEventListener('change', () => {
    state.status = $('filterStatus').value;
    state.page = 1;
    loadMembers();
  });

  $('btnReset').addEventListener('click', () => {
    $('searchInput').value = '';
    $('filterStatus').value = '';
    state.search = '';
    state.status = '';
    state.page = 1;
    loadMembers();
  });

  // ค่าโควตาเริ่มต้นจากระบบ (ใช้ตอนเพิ่มสมาชิกใหม่)
  try {
    const res = await Api.get('/settings');
    defaultQuota = Number(res.data.max_books_default) || 3;
  } catch (err) { /* ใช้ค่า 3 */ }

  await loadMembers();
})();
