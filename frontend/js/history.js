/* history.js — ประวัติการยืม-คืน (ค้นหา/กรอง/แบ่งหน้า/รายละเอียด) staff เห็นทั้งหมด member เห็นของตัวเอง */
(async function () {
  const session = await UI.init('history');
  if (!session) return;
  const user = session.user;

  const $ = (id) => document.getElementById(id);
  const esc = UI.escapeHtml;
  const state = { page: 1, search: '', status: 'all', limit: 10, items: new Map(), settings: null };

  if (user.role === 'member') {
    $('pageTitle').textContent = 'ประวัติการยืมของฉัน';
    $('pageSubtitle').textContent = 'รายการหนังสือที่คุณยืมและคืนทั้งหมด พร้อมวันที่กำหนดคืนและค่าปรับ';
    $('memberNote').classList.remove('hidden');
  }

  // ---------- Modal ----------
  function openModal() { $('txModal').classList.add('open'); document.body.style.overflow = 'hidden'; }
  function closeModal() { $('txModal').classList.remove('open'); document.body.style.overflow = ''; }
  document.querySelectorAll('[data-close="txModal"]').forEach((btn) => btn.addEventListener('click', closeModal));
  $('txModal').addEventListener('click', (e) => { if (e.target === $('txModal')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // ---------- รายการ ----------
  async function loadHistory() {
    const tbody = $('historyBody');
    tbody.innerHTML = '<tr><td colspan="8" class="loading-row"><span class="spinner"></span> กำลังโหลดข้อมูล...</td></tr>';

    const q = new URLSearchParams();
    q.set('status', state.status);
    q.set('page', state.page);
    q.set('limit', state.limit);
    if (state.search) q.set('search', state.search);

    try {
      const res = await Api.get('/borrows?' + q.toString());
      state.items = new Map(res.data.map((t) => [t.id, t]));

      if (!res.data.length) {
        tbody.innerHTML = `<tr><td colspan="8">${UI.emptyState('fa-clock-rotate-left', 'ไม่พบประวัติการยืม-คืน', state.search || state.status !== 'all' ? 'ลองปรับคำค้นหาหรือตัวกรองสถานะ' : 'ยังไม่มีรายการยืมในระบบ')}</td></tr>`;
      } else {
        tbody.innerHTML = res.data.map((r) => {
          let fineCell = '<span class="muted">-</span>';
          if (r.status === 'returned') {
            const fine = Number(r.fine_amount) || 0;
            fineCell = fine > 0
              ? `<span style="color:var(--red);font-weight:600">${UI.money(fine)} บาท</span>`
              : '<span style="color:var(--green)">0.00 บาท</span>';
          } else if (r.status === 'overdue') {
            fineCell = '<span class="cell-sub">มีค่าปรับ (ยังไม่คืน)</span>';
          }
          return `<tr>
            <td>
              <div class="cell-title">${esc(r.borrow_code)}</div>
              <div class="cell-sub">${esc(r.member_name)} · ${esc(r.member_code || '-')}</div>
            </td>
            <td><div style="max-width:260px;font-size:.82rem;color:var(--ink-soft)">${esc(r.items_text || '-')}</div><div class="cell-sub">${Number(r.total_items)} เล่ม</div></td>
            <td>${UI.formatDate(r.borrow_date)}</td>
            <td style="${r.status === 'overdue' ? 'color:var(--red);font-weight:600' : ''}">${UI.formatDate(r.due_date)}</td>
            <td>${r.return_date ? UI.formatDate(r.return_date) : '<span class="muted">-</span>'}</td>
            <td>${UI.borrowBadge(r)}</td>
            <td class="text-end">${fineCell}</td>
            <td class="text-end">
              <button type="button" class="btn btn-soft btn-sm" data-view="${r.id}"><i class="fa-regular fa-eye"></i> ดู</button>
            </td>
          </tr>`;
        }).join('');
      }

      $('tableInfo').textContent = UI.pagerInfo(res.pagination, 'รายการ');
      $('footInfo').textContent = UI.pagerInfo(res.pagination, 'รายการ');
      UI.renderPager($('pager'), res.pagination, (p) => { state.page = p; loadHistory(); });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="8">${UI.emptyState('fa-plug-circle-xmark', 'โหลดข้อมูลไม่สำเร็จ', err.message)}</td></tr>`;
      $('tableInfo').textContent = '';
      $('footInfo').textContent = '';
      $('pager').innerHTML = '';
    }
  }

  // ---------- รายละเอียด ----------
  async function openTx(id) {
    const body = $('txBody');
    body.innerHTML = UI.loadingBlock('กำลังโหลดรายละเอียด...');
    openModal();
    try {
      const res = await Api.get('/borrows/' + id);
      const tx = res.data;
      const fine = Number(tx.fine_amount) || 0;
      const canPrint = tx.status === 'returned';
      body.innerHTML = `
        <div class="sp-row"><span class="k">รหัสใบยืม</span><span class="v">${esc(tx.borrow_code)}</span></div>
        <div class="sp-row"><span class="k">ผู้ยืม</span><span class="v">${esc(tx.member_name)} (${esc(tx.member_code || '-')})</span></div>
        <div class="sp-row"><span class="k">วันที่ยืม</span><span class="v">${UI.formatDateLong(tx.borrow_date)}</span></div>
        <div class="sp-row"><span class="k">กำหนดคืน</span><span class="v">${UI.formatDateLong(tx.due_date)}</span></div>
        <div class="sp-row"><span class="k">วันที่คืนจริง</span><span class="v">${tx.return_date ? UI.formatDateLong(tx.return_date) : 'ยังไม่คืน'}</span></div>
        <div class="sp-row"><span class="k">สถานะ</span><span class="v">${UI.borrowBadge(tx)}</span></div>
        <div class="sp-row"><span class="k">ค่าปรับ</span><span class="v">${tx.status === 'returned' ? `${UI.money(fine)} บาท` : (tx.status === 'overdue' ? `ยังไม่คืน (เกินกำหนด ${tx.days_late} วัน)` : '-')}</span></div>
        ${tx.fine_detail ? `<div class="sp-row"><span class="k">รายละเอียดค่าปรับ</span><span class="v">${tx.fine_detail.days_late} วัน × ${UI.money(tx.fine_detail.fine_per_day)} บาท/วัน</span></div>` : ''}
        <div class="mt-3">
          <table class="data-table" style="min-width:0;border:1px solid var(--line);border-radius:12px;overflow:hidden">
            <thead><tr><th>รายการหนังสือ</th><th>ผู้แต่ง</th><th class="text-center">จำนวน</th></tr></thead>
            <tbody>${(tx.items || []).map((it) => `<tr><td><div class="cell-title">${esc(it.book_title)}</div><div class="cell-sub">ISBN ${esc(it.isbn)}</div></td><td>${esc(it.book_author)}</td><td class="text-center">${Number(it.quantity)} เล่ม</td></tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="modal-foot">
          ${canPrint ? `<button type="button" class="btn btn-ghost" id="btnPrintHist"><i class="fa-solid fa-print"></i> พิมพ์ใบคืนหนังสือ</button>` : ''}
          <button type="button" class="btn btn-primary" data-close="txModal">ปิด</button>
        </div>`;

      const closeBtn = body.querySelector('[data-close="txModal"]');
      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      const printBtn = $('btnPrintHist');
      if (printBtn) printBtn.addEventListener('click', () => UI.printSlip('return', tx, state.settings || { library_name: 'BOOKORA' }));
    } catch (err) {
      body.innerHTML = UI.emptyState('fa-circle-exclamation', 'โหลดรายละเอียดไม่สำเร็จ', err.message);
    }
  }

  $('historyBody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-view]');
    if (btn) openTx(btn.dataset.view);
  });

  // ---------- ตัวกรอง ----------
  $('searchInput').addEventListener('input', UI.debounce(() => {
    state.search = $('searchInput').value.trim();
    state.page = 1;
    loadHistory();
  }, 350));

  $('statusFilter').addEventListener('change', () => {
    state.status = $('statusFilter').value;
    state.page = 1;
    loadHistory();
  });

  $('limitSelect').addEventListener('change', () => {
    state.limit = Number($('limitSelect').value) || 10;
    state.page = 1;
    loadHistory();
  });

  $('btnReset').addEventListener('click', () => {
    $('searchInput').value = '';
    $('statusFilter').value = 'all';
    $('limitSelect').value = '10';
    state.search = '';
    state.status = 'all';
    state.limit = 10;
    state.page = 1;
    loadHistory();
  });

  // ---------- เริ่มต้น ----------
  try {
    const res = await Api.get('/settings');
    state.settings = res.data;
  } catch (err) { /* ใช้ค่าเริ่มต้นสำหรับพิมพ์ */ }
  await loadHistory();
})();
