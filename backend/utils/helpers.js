// ฟังก์ชันช่วยเหลือที่ใช้ร่วมกันใน Backend

// ทำความสะอาดข้อความ: ตัดอักขระควบคุม, ตัดแท็ก HTML (Input Sanitization)
// ฝั่ง Frontend ยังคง Output Encoding (escapeHtml) ทุกจุดเป็นชั้นป้องกันซ้ำ
function clean(value, max = 255) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, max);
}

function toInt(value, fallback = null) {
  const n = Number(value);
  return Number.isInteger(n) ? n : fallback;
}

function todayStr(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

// วันที่แบบไทย เช่น "25 ธันวาคม 2569" (ใช้ในข้อความแจ้งเตือน)
function thaiDate(value) {
  if (!value) return '-';
  const d = new Date(String(value).slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

function isPhone(value) {
  return /^[0-9+\-\s]{9,15}$/.test(String(value || '').trim());
}

function isUsername(value) {
  return /^[A-Za-z0-9_.]{4,30}$/.test(String(value || '').trim());
}

// อ่านค่า page/limit จาก query string แบบปลอดภัย
function paginate(query, defaultLimit = 12) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const rawLimit = parseInt(query.limit, 10) || defaultLimit;
  const limit = Math.min(Math.max(rawLimit, 1), 100);
  return { page, limit, offset: (page - 1) * limit };
}

function money(value) {
  return (Number(value) || 0).toFixed(2);
}

module.exports = { clean, toInt, todayStr, thaiDate, isEmail, isPhone, isUsername, paginate, money };
