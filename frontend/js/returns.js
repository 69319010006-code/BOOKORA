/* returns.js — หน้าคืนหนังสือ (ค้นหา, บันทึกการคืน, ค่าปรับอัตโนมัติ, ตั้งค่าระบบ, พิมพ์ใบคืน) */
(async function () {
  const session = await UI.init('returns');
  if (!session) return;
  const user = session.user;

  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;
  const state = { page: 1, search: '', status: 'active', items: new Map(), limit: 10, settings: null };

  // ---------- Modal ตั้งค่า ----------
  function openModal() { $('settingsModal').classList.add('open'); document.body.style.overflow = 'hidden'; }
  function closeModal() { $('settingsModal').classList.remove('open'); document.body.style.overflow = ''; }
  document.querySelectorAll('[data-close="settingsModal"]').forEach((btn) => btn.addEventListener('click', closeModal));
  $('settingsModal').addEventListener('click', (e) => { if (e.target === $('settingsModal')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  function clearErrors() {
    const form = $('settingsForm');
    form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    form.querySelectorAll('.form-error').forEach((el) => { el.textContent = ''; el.classList.remove('show'); });
  }
  function showErrors(errors) {
    Object.entries(errors || {}).forEach(([key, msg]) => {
      const field = $('settingsForm').querySelector(`[data-error="${key}"]`);
      if (field) { field.textContent = msg; field.classList.add('show'); }
      const input = $('settingsForm').querySelector(`[name="${key}"]`);
      if (input) input.classList.add('is-invalid');
    });
  }
  $('settingsForm').addEventListener('input', (e) => {
    if (e.target.classList) e.target.classList.remove('is-invalid');
    const group = e.target.closest('.form-group');
    if (group) {
      const fb = group.querySelector('.form-error');
      if (fb) { fb.textContent = ''; fb.classList.remove('show'); }
    }
  });

  function renderSettingSummary() {
    if (!state.settings) return;
    const s = state.settings;
    $('settingSummary').innerHTML = `
      <div class="notice notice-blue mb-3" style="flex-wrap:wrap;justify-content:space-between">
        <span><i class="fa-solid fa-circle-info"></i> ค่าปรับ <b>${UI.money(s.fine_per_day)} บาท/วัน</b> · ยืมได้ <b>${s.loan_days} วัน</b> · แจ้งเตือนล่วงหน้า <b>${s.due_soon_days} วัน</b> · โควตาเริ่มต้น <b>${s.max_books_default} เล่ม</b></span>
        <span class="small">${user.role === 'admin' ? 'แก้ไขได้จากปุ่ม "ตั้งค่าค่าปรับ / ระบบ"' : 'เฉพาะผู้ดูแลระบบ (Admin) แก้ไขการตั้งค่าได้'}</span>
      </div>`;
  }

  async function loadSettings() {
    try {
      const res = await Api.get('/settings');
      state.settings = res.data;
      renderSettingSummary();
      return res.data;
    } catch (err) {
      return null;
    }
  }

  if (user.role === 'admin') $('btnSettings').classList.remove('hidden');

  $('btnSettings').addEventListener('click', async () => {
    const s = state.settings || await loadSettings();
    if (!s) return UI.alertError('โหลดการตั้งค่าไม่สำเร็จ', '');
    clearErrors();
    $('setLibrary').value = s.library_name || 'BOOKORA';
    $('setFine').value = s.fine_per_day;
    $('setLoanDays').value = s.loan_days;
    $('setDueSoon').value = s.due_soon_days;
    $('setMaxBooks').value = s.max_books_default;
    openModal();
  });

  $('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const btn = $('btnSaveSettings');
    UI.setBtnLoading(btn, true, 'กำลังบันทึก...');
    try {
      const res = await Api.put('/settings', {
        library_name: $('setLibrary').value.trim(),
        fine_per_day: Number($('setFine').value),
        loan_days: Number($('setLoanDays').value),
        due_soon_days: Number($('setDueSoon').value),
        max_books_default: Number($('setMaxBooks').value),
      });
      state.settings = res.data;
      renderSettingSummary();
      closeModal();
      UI.toast('success', res.message || 'บันทึกการตั้งค่าแล้ว');
      await loadReturns();
    } catch (err) {
      if (err.errors) {
        showErrors(err.errors);
        UI.toast('error', err.message);
      } else {
        UI.alertError('บันทึกการตั้งค่าไม่สำเร็จ', err.message);
      }
    } finally {
      UI.setBtnLoading(btn, false);
    }
  });

  // ---------- รายการรอคืน ----------
  async function loadReturns() {
    const tbody = $('returnBody');
    tbody.innerHTML = '<tr><td colspan="7" class="loading-row"><span class="spinner"></span> กำลังโหลดข้อมูล...</td></tr>';

    const q = new URLSearchParams();
    q.set('page', state.page);
    q.set('limit', state.limit);
    q.set('status', state.status);
    if (state.search) q.set('search', state.search);

    try {
      const res = await Api.get('/borrows?' + q.toString());
      state.items = new Map(res.data.map((t) => [t.id, t]));
      const finePerDay = state.settings ? Number(state.settings.fine_per_day) : 0;

      if (!res.data.length) {
        tbody.innerHTML = `<tr><td colspan="7">${UI.emptyState(
          state.status === 'overdue' ? 'fa-circle-check' : 'fa-book-open',
          state.status === 'overdue' ? 'ไม่มีหนังสือเกินกำหนดคืน' : 'ไม่มีรายการที่ยังไม่คืน',
          state.search ? 'ลองปรับคำค้นหาใหม่' : 'สมาชิกทุกคนคืนหนังสือครบแล้วในขณะนี้'
        )}</td></tr>`;
      } else {
        tbody.innerHTML = res.data.map((t) => {
          const estFine = t.status === 'overdue' ? Number(t.days_late) * finePerDay : 0;
          return `<tr>
            <td>
              <div class="cell-title">${esc(t.borrow_code)}</div>
              <div class="cell-sub">${esc(t.member_name)} · ${esc(t.member_code || '-')} · ${esc(t.member_classroom || '-')}</div>
            </td>
            <td><div style="max-width:280px;font-size:.82rem;color:var(--ink-soft)">${esc(t.items_text || '-')}</div><div class="cell-sub">${Number(t.total_items)} เล่ม</div></td>
            <td>${UI.formatDate(t.borrow_date)}</td>
            <td class="${t.status === 'overdue' ? 'fw-semibold' : ''}" style="${t.status === 'overdue' ? 'color:var(--red);font-weight:600' : ''}">${UI.formatDate(t.due_date)}</td>
            <td>${UI.borrowBadge(t)}</td>
            <td>${t.status === 'overdue'
              ? `<span class="pill pill-red">${UI.money(estFine)} บาท</span><div class="cell-sub">${t.days_late} วัน × ${UI.money(finePerDay)} บาท</div>`
              : '<span class="pill pill-gray">ไม่มีค่าปรับ</span>'}</td>
            <td class="text-end">
              <button type="button" class="btn btn-primary btn-sm" data-return="${t.id}"><i class="fa-solid fa-rotate-left"></i> คืนหนังสือ</button>
            </td>
          </tr>`;
        }).join('');
      }

      $('tableInfo').textContent = UI.pagerInfo(res.pagination, 'รายการ');
      $('footInfo').textContent = UI.pagerInfo(res.pagination, 'รายการ');
      UI.renderPager($('pager'), res.pagination, (p) => { state.page = p; loadReturns(); });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="7">${UI.emptyState('fa-plug-circle-xmark', 'โหลดข้อมูลไม่สำเร็จ', err.message)}</td></tr>`;
      $('tableInfo').textContent = '';
      $('footInfo').textContent = '';
      $('pager').innerHTML = '';
    }
  }

  // ---------- บันทึกการคืน ----------
  $('returnBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-return]');
    if (!btn) return;
    const tx = state.items.get(Number(btn.dataset.return));
    if (!tx) return;
    const finePerDay = state.settings ? Number(state.settings.fine_per_day) : 5;
    const overdue = tx.status === 'overdue';
    const estFine = overdue ? Number(tx.days_late) * finePerDay : 0;

    const ok = await UI.confirm({
      title: 'ยืนยันการคืนหนังสือ?',
      html: `<div style="text-align:left;font-size:.86rem;line-height:1.9">
          <div><b>รหัสใบยืม:</b> ${esc(tx.borrow_code)}</div>
          <div><b>ผู้ยืม:</b> ${esc(tx.member_name)} (${esc(tx.member_code || '-')})</div>
          <div><b>รายการ:</b> ${esc(tx.items_text || '-')} (${Number(tx.total_items)} เล่ม)</div>
          <div><b>กำหนดคืน:</b> ${UI.formatDate(tx.due_date)}</div>
          ${overdue
            ? `<div style="background:var(--red-bg);border-radius:10px;padding:8px 10px;margin-top:8px;color:var(--red)"><b>เกินกำหนด ${tx.days_late} วัน</b> · ค่าปรับ ${UI.money(estFine)} บาท (${tx.days_late} วัน × ${UI.money(finePerDay)} บาท/วัน)</div>`
            : '<div style="background:var(--green-bg);border-radius:10px;padding:8px 10px;margin-top:8px;color:var(--green)">คืนภายในกำหนด ไม่มีค่าปรับ</div>'}
          <div class="small muted" style="margin-top:6px">ระบบจะบันทึกวันที่คืนจริง อัปเดตจำนวนหนังสือคงเหลือ และป้องกันการคืนซ้ำ</div>
        </div>`,
      icon: 'question',
      confirmText: 'ยืนยันการคืน',
    });
    if (!ok) return;

    UI.setBtnLoading(btn, true, 'กำลังบันทึก...');
    try {
      const res = await Api.post(`/borrows/${tx.id}/return`);
      const returned = res.data;
      const fine = Number(returned.fine_amount) || 0;

      const swal = await Swal.fire({
        icon: 'success',
        title: 'คืนหนังสือสำเร็จ',
        html: `<div style="text-align:left;font-size:.88rem;line-height:1.9">
            <div><b>รหัสใบยืม:</b> ${esc(returned.borrow_code)}</div>
            <div><b>ผู้ยืม:</b> ${esc(returned.member_name)} (${esc(returned.member_code || '-')})</div>
            <div><b>วันที่คืนจริง:</b> ${UI.formatDateLong(returned.return_date)}</div>
            <div><b>รายการ:</b> ${esc(returned.items_text || '-')}</div>
            <div><b>ค่าปรับ:</b> <span style="font-weight:600;color:${fine > 0 ? 'var(--red)' : 'var(--green)'}">${UI.money(fine)} บาท</span></div>
          </div>`,
        confirmButtonText: '<i class="fa-solid fa-print"></i> พิมพ์ใบคืนหนังสือ',
        confirmButtonColor: '#172554',
        showCancelButton: true,
        cancelButtonText: 'เสร็จสิ้น',
        cancelButtonColor: '#94a3b8',
      });

      if (swal.isConfirmed) UI.printSlip('return', returned, state.settings || { library_name: 'BOOKORA' });
      await loadReturns();
    } catch (err) {
      UI.setBtnLoading(btn, false);
      UI.alertError('คืนหนังสือไม่สำเร็จ', err.message);
    }
  });

  // ---------- ตัวกรอง ----------
  $('searchInput').addEventListener('input', UI.debounce(() => {
    state.search = $('searchInput').value.trim();
    state.page = 1;
    loadReturns();
  }, 350));

  document.querySelectorAll('.tabs button[data-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tabs button[data-status]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.status = btn.dataset.status;
      state.page = 1;
      loadReturns();
    });
  });

  // ---------- เริ่มต้น ----------
  await loadSettings();
  if (user.role === 'admin') $('btnSettings').classList.remove('hidden');
  await loadReturns();
})();
