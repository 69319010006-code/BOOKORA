const fs = require('fs');
const path = require('path');
const ApiError = require('../utils/ApiError');
const bookModel = require('../models/bookModel');
const categoryModel = require('../models/categoryModel');
const { COVER_DIR } = require('../middleware/upload');
const audit = require('../services/auditService');
const { clean } = require('../utils/helpers');

function removeUploadedFile(file) {
  if (file && file.path) fs.unlink(file.path, () => {});
}

function removeCoverFile(coverPath) {
  if (!coverPath || !coverPath.startsWith('/uploads/covers/')) return;
  const full = path.join(COVER_DIR, path.basename(coverPath));
  fs.unlink(full, (err) => {
    if (err && err.code !== 'ENOENT') console.error('ลบไฟล์ปกไม่สำเร็จ:', err.message);
  });
}

function validateBook(body) {
  const data = {
    title: clean(body.title, 255),
    author: clean(body.author, 150),
    publisher: clean(body.publisher, 150),
    isbn: clean(body.isbn, 30),
    category_id: Number(body.category_id),
    description: clean(body.description, 3000),
    total_copies: Number(body.total_copies),
    location: clean(body.location, 60),
  };

  const errors = {};
  if (!data.title) errors.title = 'กรุณากรอกชื่อหนังสือ';
  if (!data.author) errors.author = 'กรุณากรอกชื่อผู้แต่ง';
  if (!data.publisher) errors.publisher = 'กรุณากรอกสำนักพิมพ์';
  if (!data.isbn) errors.isbn = 'กรุณากรอก ISBN';
  else if (!/^[0-9Xx\- ]{10,17}$/.test(data.isbn.replace(/\s/g, ''))) {
    errors.isbn = 'ISBN ต้องเป็นตัวเลข ตัว X หรือเครื่องหมาย - จำนวน 10-17 ตัวอักษร';
  }
  if (!Number.isInteger(data.category_id) || data.category_id < 1) errors.category_id = 'กรุณาเลือกหมวดหมู่หนังสือ';
  if (!data.location) errors.location = 'กรุณากรอกตำแหน่งชั้นจัดเก็บ';
  if (!Number.isInteger(data.total_copies) || data.total_copies < 1) errors.total_copies = 'จำนวนหนังสือต้องเป็นจำนวนเต็มตั้งแต่ 1 เล่มขึ้นไป';
  else if (data.total_copies > 10000) errors.total_copies = 'จำนวนหนังสือต้องไม่เกิน 10,000 เล่ม';

  return { errors, data };
}

async function ensureCategory(file, categoryId) {
  const category = await categoryModel.findById(categoryId);
  if (!category) {
    removeUploadedFile(file);
    throw new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', { category_id: 'ไม่พบหมวดหมู่ที่เลือกในระบบ' });
  }
  return category;
}

// GET /api/books?search=&category=&status=&sort=&page=&limit= (เปิดดูได้ทั้งสาธารณะและสมาชิก)
async function list(req, res, next) {
  try {
    const result = await bookModel.findAll({
      search: clean(req.query.search, 100),
      category: Number(req.query.category) || '',
      status: clean(req.query.status, 20),
      sort: clean(req.query.sort, 20),
      page: req.query.page,
      limit: req.query.limit || 12,
    });
    res.json({
      success: true,
      data: result.rows,
      pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/books/:id
async function getOne(req, res, next) {
  try {
    const book = await bookModel.findById(Number(req.params.id));
    if (!book) throw new ApiError(404, 'ไม่พบหนังสือเล่มนี้');
    res.json({ success: true, data: book });
  } catch (err) {
    next(err);
  }
}

// POST /api/books (admin, librarian)
async function create(req, res, next) {
  try {
    const { errors, data } = validateBook(req.body);
    if (Object.keys(errors).length) {
      removeUploadedFile(req.file);
      throw new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', errors);
    }

    await ensureCategory(req.file, data.category_id);

    const duplicate = await bookModel.findByIsbn(data.isbn);
    if (duplicate) {
      removeUploadedFile(req.file);
      throw new ApiError(409, 'ISBN นี้มีอยู่ในระบบแล้ว', { isbn: 'ISBN นี้มีอยู่ในระบบแล้ว' });
    }

    const cover = req.file ? `/uploads/covers/${req.file.filename}` : null;
    const id = await bookModel.create({ ...data, cover_image: cover });
    const book = await bookModel.findById(id);
    audit.record(req, {
      eventType: 'book_create',
      result: 'success',
      severity: 'info',
      details: { book_id: id, title: data.title, isbn: data.isbn, total_copies: data.total_copies },
      statusCode: 201,
    });
    res.status(201).json({ success: true, message: 'เพิ่มหนังสือสำเร็จ', data: book });
  } catch (err) {
    if (err && err.isApiError && ![401, 403].includes(err.status)) {
      audit.record(req, {
        eventType: 'book_create',
        result: 'failure',
        severity: 'low',
        details: { reason: String(err.message || '').slice(0, 160) },
        statusCode: err.status,
      });
    }
    next(err);
  }
}

// PUT /api/books/:id (admin, librarian)
async function update(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await bookModel.findById(id);
    if (!existing) {
      removeUploadedFile(req.file);
      throw new ApiError(404, 'ไม่พบหนังสือเล่มนี้');
    }

    const { errors, data } = validateBook(req.body);
    if (Object.keys(errors).length) {
      removeUploadedFile(req.file);
      throw new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', errors);
    }

    await ensureCategory(req.file, data.category_id);

    const duplicate = await bookModel.findByIsbn(data.isbn, id);
    if (duplicate) {
      removeUploadedFile(req.file);
      throw new ApiError(409, 'ISBN นี้มีอยู่ในระบบแล้ว', { isbn: 'ISBN นี้มีอยู่ในระบบแล้ว' });
    }

    const active = await bookModel.countActiveBorrowed(require('../config/db'), id);
    if (data.total_copies < active) {
      removeUploadedFile(req.file);
      throw new ApiError(400, `ไม่สามารถกำหนดจำนวนได้ ต่ำกว่าจำนวนที่กำลังถูกยืมอยู่ (${active} เล่ม)`, {
        total_copies: `ต้องไม่น้อยกว่าจำนวนที่กำลังถูกยืมอยู่ (${active} เล่ม)`,
      });
    }

    let cover = existing.cover_image;
    if (req.file) {
      cover = `/uploads/covers/${req.file.filename}`;
      if (existing.cover_image) removeCoverFile(existing.cover_image);
    }

    await bookModel.update(id, {
      ...data,
      cover_image: cover,
      available_copies: data.total_copies - active,
    });

    const updated = await bookModel.findById(id);
    audit.record(req, {
      eventType: 'book_update',
      result: 'success',
      severity: 'info',
      details: {
        book_id: id,
        title: data.title,
        total_copies: data.total_copies,
        available_copies: data.total_copies - active,
        cover_changed: !!req.file,
      },
      statusCode: 200,
    });
    res.json({ success: true, message: 'แก้ไขข้อมูลหนังสือสำเร็จ', data: updated });
  } catch (err) {
    if (err && err.isApiError && ![401, 403].includes(err.status)) {
      audit.record(req, {
        eventType: 'book_update',
        result: 'failure',
        severity: 'low',
        details: { book_id: Number(req.params.id) || null, reason: String(err.message || '').slice(0, 160) },
        statusCode: err.status,
      });
    }
    next(err);
  }
}

// DELETE /api/books/:id (admin, librarian)
async function remove(req, res, next) {
  try {
    const id = Number(req.params.id);
    const book = await bookModel.findById(id);
    if (!book) throw new ApiError(404, 'ไม่พบหนังสือเล่มนี้');

    const active = await bookModel.countActiveBorrowed(require('../config/db'), id);
    if (active > 0) {
      throw new ApiError(400, `ไม่สามารถลบหนังสือได้ เนื่องจากยังมีรายการยืมค้างอยู่ ${active} เล่ม`);
    }

    await bookModel.remove(id);
    if (book.cover_image) removeCoverFile(book.cover_image);
    audit.record(req, {
      eventType: 'book_delete',
      result: 'success',
      severity: 'medium',
      details: { book_id: id, title: book.title, isbn: book.isbn },
      statusCode: 200,
    });
    res.json({ success: true, message: 'ลบหนังสือสำเร็จ' });
  } catch (err) {
    if (err && err.isApiError && ![401, 403].includes(err.status)) {
      audit.record(req, {
        eventType: 'book_delete',
        result: 'failure',
        severity: 'medium',
        details: { book_id: Number(req.params.id) || null, reason: String(err.message || '').slice(0, 160) },
        statusCode: err.status,
      });
    }
    next(err);
  }
}

module.exports = { list, getOne, create, update, remove };
