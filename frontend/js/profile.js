/* profile.js — หน้าโปรไฟล์: ข้อมูลส่วนตัว, เปลี่ยนรหัสผ่าน, หนังสือกำลังยืม, การแจ้งเตือน */
(async function () {
  const session = await UI.init('profile');
  if (!session) return;
  let user = session.user;
  let stats = session.stats || { active_books: 0, active_transactions: 0, unread_notifications: 0 };

  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;

  function clearErrors(form) {
    form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    form.querySelectorAll('.form-error').forEach((el) => { el.textContent = ''; el.classList.remove('show'); });
  }
  function showErrors(form, errors) {
    Object.entries(errors || {}).forEach(([key, msg]) => {
      const fb = form.querySelector(`[data-error="${key}"]`);
      if (fb) { fb.textContent = msg; fb.classList.add('show'); }
      const input = form.querySelector(`[name="${key}"]`);
      if (input) input.classList.add('is-invalid');
    });
  }
  document.querySelectorAll('form').forEach((form) => {
    form.addEventListener('input', (e) => {
      if (e.target.classList) e.target.classList.remove('is-invalid');
      const group = e.target.closest('.form-group');
      if (group) {
        const fb = group.querySelector('.form-error');
        if (fb) { fb.textContent = ''; fb.classList.remove('show'); }
      }
    });
  });

  // ---------- การ์ดโปรไฟล์ ----------
  function renderProfile() {
    const rolePill = user.role === 'admin' ? 'pill-orange' : user.role === 'librarian' ? 'pill-blue' : 'pill-green';
    const statusPill = user.status === 'active' ? '<span class="pill pill-green">ใช้งานได้</span>' : '<span class="pill pill-red">ถูกระงับสิทธิ์การยืม</span>';
    $('profileCard').innerHTML = `
      <div class="pc-head">
        <span class="avatar avatar-lg">${esc(UI.initials(user.full_name))}</span>
        <div>
          <div class="pc-name">${esc(user.full_name)}</div>
          <div class="pc-role">
            <span class="pill ${rolePill}">${esc(UI.ROLE_LABEL[user.role] || user.role)}</span>
            ${user.role === 'member' ? statusPill : ''}
          </div>
        </div>
      </div>
      <div class="profile-details">
        ${user.member_code ? `<div class="row"><span class="k">รหัสสมาชิก</span><span class="v">${esc(user.member_code)}</span></div>` : ''}
        <div class="row"><span class="k">ชื่อผู้ใช้</span><span class="v">${esc(user.username)}</span></div>
        <div class="row"><span class="k">อีเมล</span><span class="v">${esc(user.email)}</span></div>
        <div class="row"><span class="k">เบอร์โทรศัพท์</span><span class="v">${esc(user.phone || '-')}</span></div>
        <div class="row"><span class="k">ห้องเรียน / หน่วยงาน</span><span class="v">${esc(user.classroom || '-')}</span></div>
        ${user.role === 'member' ? `<div class="row"><span class="k">จำนวนหนังสือที่ยืมได้สูงสุด</span><span class="v">${Number(user.max_books)} เล่ม</span></div>
        <div class="row"><span class="k">กำลังยืมอยู่</span><span class="v">${Number(stats.active_books)} เล่ม (${Number(stats.active_transactions)} ใบยืม)</span></div>` : ''}
        <div class="row"><span class="k">สมาชิกตั้งแต่</span><span class="v">${UI.formatDate(user.created_at)}</span></div>
      </div>`;

    $('pfFullName').value = user.full_name || '';
    $('pfEmail').value = user.email || '';
    $('pfPhone').value = user.phone || '';
    $('pfClassroom').value = user.classroom || '';
  }

  // ---------- หนังสือที่กำลังยืม ----------
  async function loadActiveLoans() {
    const box = $('activeLoans');
    $('quotaInfo').textContent = user.role === 'member' ? `โควตา ${Number(stats.active_books)} / ${Number(user.max_books)} เล่ม` : '';
    try {
      const res = await Api.get('/borrows?status=active&limit=50');
      const rows = res.data;
      if (!rows.length) {
        box.innerHTML = UI.emptyState('fa-mug-hot', 'ยังไม่มีหนังสือที่กำลังยืม', user.role === 'member' ? 'ไปที่หน้าสำรวจหนังสือเพื่อเลือกหนังสือที่คุณสนใจได้เลย' : 'ไม่มีรายการค้างยืมในขณะนี้');
        return;
      }
      box.innerHTML = rows.map((t) => `
        <div class="cart-item">
          <div class="ci-main">
            <div class="ci-title">${esc(t.items_text || '-')}</div>
            <div class="ci-sub">
              <span><i class="fa-solid fa-hashtag"></i> ${esc(t.borrow_code)}</span>
              <span><i class="fa-regular fa-calendar"></i> ยืม ${UI.formatDate(t.borrow_date)}</span>
              <span><i class="fa-solid fa-flag"></i> กำหนดคืน <b style="color:var(--navy)">${UI.formatDate(t.due_date)}</b></span>
            </div>
            <div class="mt-1">${UI.borrowBadge(t)}</div>
          </div>
          ${user.role === 'member' ? `<button type="button" class="btn btn-soft btn-sm" data-return="${t.id}"><i class="fa-solid fa-rotate-left"></i> คืนหนังสือ</button>` : ''}
        </div>`).join('');
    } catch (err) {
      box.innerHTML = UI.emptyState('fa-circle-exclamation', 'โหลดรายการยืมไม่สำเร็จ', err.message);
    }
  }

  $('activeLoans').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-return]');
    if (!btn) return;
    const id = btn.dataset.return;
    const ok = await UI.confirm({
      title: 'ยืนยันการคืนหนังสือ?',
      text: 'ระบบจะบันทึกวันที่คืนจริง อัปเดตจำนวนหนังสือคงเหลือ และคำนวณค่าปรับ (ถ้าเกินกำหนด) ให้อัตโนมัติ',
      icon: 'question',
      confirmText: 'คืนหนังสือ',
    });
    if (!ok) return;
    UI.setBtnLoading(btn, true, 'กำลังบันทึก...');
    try {
      const res = await Api.post(`/borrows/${id}/return`);
      await UI.alertSuccess('คืนหนังสือสำเร็จ', res.message || '');
      await refreshAll();
    } catch (err) {
      UI.setBtnLoading(btn, false);
      UI.alertError('คืนหนังสือไม่สำเร็จ', err.message);
    }
  });

  // ---------- การแจ้งเตือน ----------
  async function loadNotifications() {
    const box = $('notifList');
    try {
      const res = await Api.get('/notifications?limit=50');
      const rows = res.data;
      UI.updateBell(res.unread);
      $('unreadPill').textContent = `ยังไม่อ่าน ${res.unread}`;
      $('unreadPill').classList.toggle('hidden', !res.unread);
      $('btnReadAll').disabled = !res.unread;

      if (!rows.length) {
        box.innerHTML = UI.emptyState('fa-bell-slash', 'ยังไม่มีการแจ้งเตือน', 'เมื่อมีการยืม คืน หรือหนังสือใกล้ครบกำหนด ระบบจะแจ้งให้คุณทราบที่นี่');
        return;
      }
      const icons = { due_soon: 'fa-clock', overdue: 'fa-triangle-exclamation', borrow_success: 'fa-book-open-reader', return_success: 'fa-circle-check', system: 'fa-circle-info' };
      box.innerHTML = `<div class="notif-list">${rows.map((n) => `
        <div class="notif-item ${n.is_read ? '' : 'unread'}">
          <span class="notif-icon ni-${esc(n.type)}"><i class="fa-solid ${icons[n.type] || 'fa-bell'}"></i></span>
          <div class="notif-body">
            <div class="n-title">${esc(n.title)} ${n.is_read ? '' : '<span class="pill pill-orange">ใหม่</span>'}</div>
            <div class="n-msg">${esc(n.message)}</div>
            <div class="n-time"><i class="fa-regular fa-clock"></i> ${UI.formatDateTime(n.created_at)}</div>
          </div>
          ${n.is_read ? '' : `<button type="button" class="notif-mark" data-read="${n.id}">อ่านแล้ว</button>`}
        </div>`).join('')}</div>`;
    } catch (err) {
      box.innerHTML = UI.emptyState('fa-circle-exclamation', 'โหลดการแจ้งเตือนไม่สำเร็จ', err.message);
    }
  }

  $('notifList').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-read]');
    if (!btn) return;
    btn.disabled = true;
    try {
      await Api.patch(`/notifications/${btn.dataset.read}/read`);
      await loadNotifications();
    } catch (err) {
      btn.disabled = false;
      UI.toast('error', err.message);
    }
  });

  $('btnReadAll').addEventListener('click', async () => {
    UI.setBtnLoading($('btnReadAll'), true, 'กำลังบันทึก...');
    try {
      await Api.post('/notifications/read-all');
      await loadNotifications();
      UI.toast('success', 'อ่านการแจ้งเตือนทั้งหมดแล้ว');
    } catch (err) {
      UI.alertError('ไม่สำเร็จ', err.message);
    } finally {
      UI.setBtnLoading($('btnReadAll'), false);
    }
  });

  // ---------- ฟอร์มแก้ไขข้อมูลส่วนตัว ----------
  $('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors(e.target);
    const btn = $('btnSaveProfile');
    UI.setBtnLoading(btn, true, 'กำลังบันทึก...');
    try {
      const res = await Api.put('/auth/profile', {
        full_name: $('pfFullName').value.trim(),
        email: $('pfEmail').value.trim(),
        phone: $('pfPhone').value.trim(),
        classroom: $('pfClassroom').value.trim(),
      });
      user = res.data;
      renderProfile();
      UI.toast('success', res.message || 'บันทึกข้อมูลส่วนตัวสำเร็จ');
    } catch (err) {
      if (err.errors) showErrors(e.target, err.errors);
      UI.alertError('บันทึกไม่สำเร็จ', err.message);
    } finally {
      UI.setBtnLoading(btn, false);
    }
  });

  // ---------- ฟอร์มเปลี่ยนรหัสผ่าน ----------
  $('passwordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors(e.target);
    const btn = $('btnSavePassword');
    UI.setBtnLoading(btn, true, 'กำลังเปลี่ยนรหัสผ่าน...');
    try {
      const res = await Api.put('/auth/password', {
        current_password: $('pwCurrent').value,
        new_password: $('pwNew').value,
        confirm_password: $('pwConfirm').value,
      });
      e.target.reset();
      UI.alertSuccess('เปลี่ยนรหัสผ่านสำเร็จ', res.message || 'กรุณาใช้รหัสผ่านใหม่ในการเข้าสู่ระบบครั้งถัดไป');
    } catch (err) {
      if (err.errors) showErrors(e.target, err.errors);
      UI.alertError('เปลี่ยนรหัสผ่านไม่สำเร็จ', err.message);
    } finally {
      UI.setBtnLoading(btn, false);
    }
  });

  // ---------- โหลดข้อมูลทั้งหมด ----------
  async function refreshStats() {
    try {
      const res = await Api.get('/auth/me');
      user = res.data.user;
      stats = res.data.stats;
      renderProfile();
    } catch (err) { /* ใช้ข้อมูลเดิม */ }
  }

  async function refreshAll() {
    await refreshStats();
    await Promise.all([loadActiveLoans(), loadNotifications()]);
  }

  renderProfile();
  await Promise.all([loadActiveLoans(), loadNotifications()]);
  if (window.location.hash === '#notifications') {
    setTimeout(() => $('notifications').scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }
})();
