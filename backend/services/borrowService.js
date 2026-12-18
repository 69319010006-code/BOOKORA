const pool = require('../config/db');
const ApiError = require('../utils/ApiError');
const settingModel = require('../models/settingModel');
const userModel = require('../models/userModel');
const bookModel = require('../models/bookModel');
const borrowModel = require('../models/borrowModel');
const notificationModel = require('../models/notificationModel');
const { thaiDate } = require('../utils/helpers');

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ApiError(400, 'กรุณาเลือกหนังสืออย่างน้อย 1 รายการ');
  }
  if (rawItems.length > 20) {
    throw new ApiError(400, 'ยืมได้ครั้งละไม่เกิน 20 รายการ');
  }
  const map = new Map();
  for (const raw of rawItems) {
    const bookId = Number(raw && raw.book_id);
    const qty = Number(raw && (raw.qty !== undefined ? raw.qty : raw.quantity));
    if (!Number.isInteger(bookId) || bookId < 1) throw new ApiError(400, 'รหัสหนังสือไม่ถูกต้อง');
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw new ApiError(400, 'จำนวนเล่มที่ยืมต้องเป็นจำนวนเต็มตั้งแต่ 1 เล่มขึ้นไป');
    map.set(bookId, (map.get(bookId) || 0) + qty);
  }
  return [...map.entries()]
    .map(([book_id, qty]) => ({ book_id, qty }))
    .sort((a, b) => a.book_id - b.book_id); // ล็อกแถวหนังสือตามลำดับ id เพื่อลดโอกาส deadlock
}

/**
 * ยืมหนังสือ (รองรับหลายรายการในใบยืมเดียว)
 * ใช้ Database Transaction + SELECT ... FOR UPDATE ป้องกันการยืมเกินจำนวนและการยืมพร้อมกัน
 */
async function borrowBooks({ actor, memberId, items }) {
  const normalized = normalizeItems(items);

  let targetUserId;
  if (actor.role === 'member') {
    targetUserId = actor.id; // สมาชิกยืมให้ตัวเองเท่านั้น (ไม่สนใจค่า member_id ที่ส่งมา)
  } else {
    targetUserId = Number(memberId);
    if (!Number.isInteger(targetUserId) || targetUserId < 1) {
      throw new ApiError(400, 'กรุณาเลือกสมาชิกที่ต้องการยืมหนังสือ', { member_id: 'กรุณาเลือกสมาชิก' });
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const settings = await settingModel.get(conn);
    if (!settings) throw new ApiError(500, 'ไม่พบการตั้งค่าระบบ');

    // ล็อกแถวสมาชิกไว้ก่อน เพื่อให้การยืมของสมาชิกคนเดียวกันทำทีละรายการ
    const [memberRows] = await conn.execute(
      "SELECT id, member_code, full_name, status, max_books FROM users WHERE id = ? AND role = 'member' FOR UPDATE",
      [targetUserId]
    );
    const member = memberRows[0];
    if (!member) throw new ApiError(404, 'ไม่พบสมาชิกที่เลือก');
    if (member.status !== 'active') throw new ApiError(400, `สมาชิก ${member.full_name} ถูกระงับสิทธิ์การยืม ไม่สามารถทำรายการได้`);

    const currentQty = await userModel.countActiveBooks(member.id, conn);
    const activeBookIds = await userModel.getActiveBookIds(member.id, conn);
    const totalNew = normalized.reduce((sum, it) => sum + it.qty, 0);

    if (currentQty + totalNew > Number(member.max_books)) {
      throw new ApiError(
        400,
        `เกินโควตาการยืม: ${member.full_name} ยืมได้สูงสุด ${member.max_books} เล่ม กำลังยืมอยู่ ${currentQty} เล่ม จึงยืมเพิ่มได้อีก ${Math.max(Number(member.max_books) - currentQty, 0)} เล่ม`
      );
    }

    // ตรวจสอบและล็อกหนังสือทุกเล่ม before แก้ไขจำนวน
    const lockedBooks = [];
    for (const item of normalized) {
      const [bookRows] = await conn.execute(
        'SELECT id, title, author, isbn, total_copies, available_copies FROM books WHERE id = ? FOR UPDATE',
        [item.book_id]
      );
      const book = bookRows[0];
      if (!book) throw new ApiError(404, `ไม่พบหนังสือรหัส ${item.book_id} ในระบบ`);
      if (activeBookIds.includes(Number(book.id))) {
        throw new ApiError(400, `หนังสือ "${book.title}" สมาชิกกำลังยืมอยู่แล้ว กรุณาคืนก่อนจึงจะยืมซ้ำได้`);
      }
      if (Number(book.available_copies) <= 0) {
        throw new ApiError(400, `หนังสือ "${book.title}" ไม่มีเล่มว่างให้ยืมในขณะนี้`);
      }
      if (item.qty > Number(book.available_copies)) {
        throw new ApiError(400, `หนังสือ "${book.title}" มีเล่มว่างให้ยืมเพียง ${book.available_copies} เล่ม`);
      }
      lockedBooks.push({ ...book, qty: item.qty });
    }

    // สร้างใบยืม (รหัสชั่วคราวก่อน แล้วอัปเดตเป็น BR-YYYYMMDD-XXXX จาก id จริง)
    const tempCode = `TMP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const [txResult] = await conn.execute(
      `INSERT INTO borrow_transactions (borrow_code, user_id, borrow_date, due_date, status, created_by)
       VALUES (?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? DAY), 'borrowed', ?)`,
      [tempCode, member.id, settings.loan_days, actor.id]
    );
    const txId = txResult.insertId;

    const [dateRows] = await conn.execute('SELECT borrow_date, due_date FROM borrow_transactions WHERE id = ?', [txId]);
    const dates = dateRows[0];
    const borrowCode = `BR-${String(dates.borrow_date).replace(/-/g, '')}-${String(txId).padStart(4, '0')}`;
    await conn.execute('UPDATE borrow_transactions SET borrow_code = ? WHERE id = ?', [borrowCode, txId]);

    for (const book of lockedBooks) {
      await conn.execute(
        'INSERT INTO borrow_items (transaction_id, book_id, book_title, book_author, isbn, quantity) VALUES (?, ?, ?, ?, ?, ?)',
        [txId, book.id, book.title, book.author, book.isbn, book.qty]
      );
      const [updateResult] = await conn.execute(
        'UPDATE books SET available_copies = available_copies - ? WHERE id = ? AND available_copies >= ?',
        [book.qty, book.id, book.qty]
      );
      if (updateResult.affectedRows !== 1) {
        throw new ApiError(409, `จำนวนหนังสือ "${book.title}" เปลี่ยนแปลง กรุณาลองใหม่อีกครั้ง`);
      }
    }

    await notificationModel.create(conn, {
      userId: member.id,
      type: 'borrow_success',
      title: 'ยืมหนังสือสำเร็จ',
      message: `คุณยืมหนังสือ ${totalNew} เล่ม (รหัส ${borrowCode}) กำหนดคืนวันที่ ${thaiDate(dates.due_date)}`,
      refId: txId,
    });

    await conn.commit();
    return borrowModel.findById(txId);
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * คืนหนังสือทั้งใบยืม + คำนวณค่าปรับอัตโนมัติตามจำนวนวันที่เกินกำหนด
 * ใช้ Transaction + FOR UPDATE และกันการคืนซ้ำ
 */
async function returnTransaction({ actor, txId }) {
  const id = Number(txId);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'รหัสรายการยืมไม่ถูกต้อง');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [txRows] = await conn.execute('SELECT * FROM borrow_transactions WHERE id = ? FOR UPDATE', [id]);
    const tx = txRows[0];
    if (!tx) throw new ApiError(404, 'ไม่พบรายการยืมนี้');

    if (actor.role === 'member' && Number(tx.user_id) !== Number(actor.id)) {
      throw new ApiError(403, 'คุณสามารถคืนหนังสือของตนเองได้เท่านั้น');
    }
    if (tx.status === 'returned') {
      throw new ApiError(400, 'รายการนี้คืนหนังสือเรียบร้อยแล้ว ไม่สามารถคืนซ้ำได้');
    }

    const settings = await settingModel.get(conn);
    const [items] = await conn.execute('SELECT book_id, quantity FROM borrow_items WHERE transaction_id = ?', [id]);

    // คืนจำนวนเล่มเข้าคลัง
    for (const item of items) {
      if (item.book_id) {
        await conn.execute(
          'UPDATE books SET available_copies = LEAST(total_copies, available_copies + ?) WHERE id = ?',
          [item.quantity, item.book_id]
        );
      }
    }

    const [calcRows] = await conn.execute('SELECT GREATEST(DATEDIFF(CURDATE(), ?), 0) AS days_late', [tx.due_date]);
    const daysLate = Number(calcRows[0].days_late) || 0;
    const finePerDay = Number(settings.fine_per_day);
    const fineAmount = Math.round(daysLate * finePerDay * 100) / 100;

    await conn.execute(
      "UPDATE borrow_transactions SET status = 'returned', return_date = CURDATE(), fine_amount = ? WHERE id = ?",
      [fineAmount, id]
    );

    if (fineAmount > 0) {
      await conn.execute(
        'INSERT INTO fines (transaction_id, user_id, days_late, fine_per_day, amount, status) VALUES (?, ?, ?, ?, ?, ?)',
        [id, tx.user_id, daysLate, finePerDay, fineAmount, 'paid']
      );
    }

    await notificationModel.create(conn, {
      userId: tx.user_id,
      type: 'return_success',
      title: 'คืนหนังสือสำเร็จ',
      message: fineAmount > 0
        ? `คืนหนังสือรหัส ${tx.borrow_code} เรียบร้อยแล้ว เกินกำหนด ${daysLate} วัน ค่าปรับ ${fineAmount.toFixed(2)} บาท`
        : `คืนหนังสือรหัส ${tx.borrow_code} เรียบร้อยแล้ว ไม่มีค่าปรับ`,
      refId: id,
    });

    await conn.commit();
    return borrowModel.findById(id);
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { borrowBooks, returnTransaction };
