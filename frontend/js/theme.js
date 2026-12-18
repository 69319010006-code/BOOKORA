/* =====================================================================
   theme.js — ระบบเปลี่ยนธีม Light / Dark Mode ของ BOOKORA
   - ใช้ CSS Variables + data-theme attribute บน <html>
   - บันทึกธีมที่เลือกไว้ใน LocalStorage (key: bookora_theme)
   - ค่าเริ่มต้น Light Mode, เปลี่ยนธีมได้ทันทีไม่ต้อง Reload
   - ไม่กระทบข้อมูล MySQL หรือระบบ Login
   ===================================================================== */

const Theme = (() => {
  const KEY = 'bookora_theme';
  const root = document.documentElement;
  let transitionTimer = null;

  function readSaved() {
    try {
      const value = localStorage.getItem(KEY);
      return value === 'dark' || value === 'light' ? value : null;
    } catch (err) {
      return null;
    }
  }

  function get() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function syncButtons() {
    const dark = get() === 'dark';
    document.querySelectorAll('.theme-toggle').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(dark));
      btn.setAttribute('aria-label', dark ? 'เปลี่ยนเป็นโหมดสว่าง (Light Mode)' : 'เปลี่ยนเป็นโหมดมืด (Dark Mode)');
      btn.setAttribute('title', dark ? 'โหมดสว่าง (Light Mode)' : 'โหมดมืด (Dark Mode)');
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0d121b' : '#f8f7f2');
  }

  function apply(theme, { animate = false, persist = false } = {}) {
    const next = theme === 'dark' ? 'dark' : 'light';

    if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('theme-transition');
      clearTimeout(transitionTimer);
      transitionTimer = setTimeout(() => root.classList.remove('theme-transition'), 420);
    }

    root.setAttribute('data-theme', next);

    if (persist) {
      try { localStorage.setItem(KEY, next); } catch (err) { /* private mode */ }
    }

    syncButtons();
    window.dispatchEvent(new CustomEvent('bookora:themechange', { detail: { theme: next } }));
    return next;
  }

  function toggle() {
    const next = get() === 'dark' ? 'light' : 'dark';
    apply(next, { animate: true, persist: true });
    const btn = document.querySelector('.theme-toggle');
    if (btn) {
      btn.classList.remove('theme-pop');
      void btn.offsetWidth;
      btn.classList.add('theme-pop');
    }
    return next;
  }

  function buttonHtml() {
    return `<button type="button" class="icon-btn theme-toggle" aria-label="เปลี่ยนเป็นโหมดมืด (Dark Mode)" title="โหมดมืด (Dark Mode)" aria-pressed="false">
      <i class="fa-solid fa-sun theme-ic-sun" aria-hidden="true"></i>
      <i class="fa-solid fa-moon theme-ic-moon" aria-hidden="true"></i>
    </button>`;
  }

  /** ผูก event กับปุ่มธีมทุกปุ่มในหน้า (เรียกซ้ำได้หลัง Header ถูก render) */
  function bind() {
    document.querySelectorAll('.theme-toggle').forEach((btn) => {
      if (btn.dataset.themeBound === '1') return;
      btn.dataset.themeBound = '1';
      btn.addEventListener('click', toggle);
    });
    syncButtons();
  }

  /** เพิ่มปุ่มลอยสำหรับหน้าที่ไม่มี Header (เช่น login / register) */
  function mountFloating() {
    if (document.getElementById('siteNav')) return;
    if (document.querySelector('.theme-fab')) return;
    const fab = document.createElement('div');
    fab.className = 'theme-fab';
    fab.innerHTML = buttonHtml();
    document.body.appendChild(fab);
  }

  async function init() {
    const saved = readSaved();
    apply(saved || 'light', { persist: false });
    mountFloating();
    bind();

    // ซิงก์ธีมข้ามแท็บ/หน้าต่างที่เปิดพร้อมกัน
    window.addEventListener('storage', (e) => {
      if (e.key === KEY) apply(e.newValue === 'dark' ? 'dark' : 'light');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { KEY, get, apply, toggle, bind, syncButtons, buttonHtml, init };
})();
