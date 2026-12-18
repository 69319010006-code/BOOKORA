/* theme-preload.js — โหลดธีมที่ผู้ใช้เลือกไว้จาก LocalStorage ก่อนวาดหน้า (กันจอกะพริบ)
   แยกเป็นไฟล์ภายนอกเพื่อให้ทำงานได้กับ Content Security Policy ที่ไม่允許 inline script */
(function () {
  try {
    var t = localStorage.getItem('bookora_theme');
    if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t);
  } catch (e) { /* ignore */ }
})();
