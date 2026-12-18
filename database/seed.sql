-- =====================================================================
--  BOOKORA — ข้อมูลตัวอย่างสำหรับทดสอบ (Seed Data)
--  ให้รัน database/library.sql ก่อน แล้วจึงรันไฟล์นี้กับฐานข้อมูล bookora_db
--  ข้อมูลการยืมใช้ CURDATE() เป็นฐาน สถานะกำลังยืม/เกินกำหนด/คืนแล้ว
--  จึงถูกต้องเสมอไม่ว่าจะนำเข้าในวันใด
--
--  บัญชีทดลอง
--    Admin     : admin     / admin123
--    Librarian : librarian / librarian123
--    Member    : M001..M008 / member123
-- =====================================================================

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- ตั้งค่าระบบ: ค่าปรับ 5 บาท/วัน, ยืม 14 วัน, แจ้งเตือนล่วงหน้า 3 วัน, โควตา 3 เล่ม
-- ---------------------------------------------------------------------
INSERT INTO system_settings (id, library_name, fine_per_day, loan_days, due_soon_days, max_books_default)
VALUES (1, 'BOOKORA', 5.00, 14, 3, 3);

-- ---------------------------------------------------------------------
-- หมวดหมู่หนังสือ ตามระบบทศนิยมดิวอี้ (DDC) 10 หมวดหลัก
-- ---------------------------------------------------------------------
INSERT INTO categories (id, ddc_code, name, detail, note) VALUES
(1,  '000', 'ความรู้ทั่วไป และระบบสารสนเทศศาสตร์', 'ความรู้ทั่วไป และระบบสารสนเทศศาสตร์', 'General works, information & computer science'),
(2,  '100', 'ปรัชญา และจิตวิทยา', 'ปรัชญา และจิตวิทยา (ปรัชญา, จิตวิทยา, โหราศาสตร์)', 'Philosophy & psychology'),
(3,  '200', 'ศาสนา', 'ศาสนา (ศาสนาพุทธ, คริสต์, อิสลาม และประวัติศาสตร์ศาสนา)', 'Religion'),
(4,  '300', 'สังคมศาสตร์', 'สังคมศาสตร์, การเมือง, เศรษฐศาสตร์, กฎหมาย, การศึกษา, ประเพณี', 'Social sciences'),
(5,  '400', 'ภาษาศาสตร์', 'ภาษาศาสตร์ (ภาษาไทย, ภาษาอังกฤษ, พจนานุกรม, ไวยากรณ์)', 'Language'),
(6,  '500', 'วิทยาศาสตร์', 'วิทยาศาสตร์ (คณิตศาสตร์, ฟิสิกส์, เคมี, ชีววิทยา, ดาราศาสตร์)', 'Science'),
(7,  '600', 'เทคโนโลยี วิทยาศาสตร์ประยุกต์', 'เทคโนโลยี วิทยาศาสตร์ประยุกต์ (แพทยศาสตร์, วิศวกรรม, เกษตร, อาหาร)', 'Technology (applied sciences)'),
(8,  '700', 'ศิลปะ และนันทนาการ', 'ศิลปะ และนันทนาการ (ศิลปะการวาดภาพ, ดนตรี, การกีฬา, การถ่ายภาพ)', 'Arts & recreation'),
(9,  '800', 'วรรณคดี', 'วรรณคดี (นวนิยาย, เรื่องสั้น, บทกวีของชาติต่างๆ)', 'Literature'),
(10, '900', 'ภูมิศาสตร์ และประวัติศาสตร์', 'ภูมิศาสตร์ และประวัติศาสตร์ (ประวัติศาสตร์ท้องถิ่น, ชีวประวัติ)', 'History & geography');

-- ---------------------------------------------------------------------
-- ผู้ใช้งาน: admin (admin123), librarian (librarian123), สมาชิก M001-M008 (member123)
-- รหัสผ่านทุกบัญชีเป็น bcrypt hash (cost 10)
-- ---------------------------------------------------------------------
INSERT INTO users (id, member_code, username, password, full_name, email, phone, classroom, role, status, max_books) VALUES
(1, NULL,   'admin',     '$2a$10$8/gz9IUwR2Um8HhYsFzll.5p/ncOM26GHran8YEHirm43dGIAtaD6', 'ผู้ดูแลระบบ BOOKORA',     'admin@bookora.local',     '020000001', 'สำนักงาน', 'admin',     'active', 99),
(2, NULL,   'librarian', '$2a$10$jX0LYuNVOu3NaLgi1ViRP.MXUE8KlIKNt.sZaNpN7LbpOqgHhH3mS', 'นิภาภรณ์ บรรณรักษ์',      'librarian@bookora.local', '020000002', 'ห้องสมุด', 'librarian', 'active', 99),
(3, 'M001', 'M001',      '$2a$10$9lOHTmwoFgNFcwOytB3ebOqDNJsF.2LYV1uIo9VhJFBkDzwymSzcy', 'สมชาย ใจดี',             'somchai.j@student.ac.th', '0812345678', 'IT-2/1', 'member', 'active', 3),
(4, 'M002', 'M002',      '$2a$10$9lOHTmwoFgNFcwOytB3ebOqDNJsF.2LYV1uIo9VhJFBkDzwymSzcy', 'สุดา รักเรียน',           'suda.r@student.ac.th',    '0891112222', 'IT-2/1', 'member', 'active', 3),
(5, 'M003', 'M003',      '$2a$10$9lOHTmwoFgNFcwOytB3ebOqDNJsF.2LYV1uIo9VhJFBkDzwymSzcy', 'ธนกร วงศ์ไทย',            'thanakorn.w@student.ac.th','0863334444', 'IT-2/2', 'member', 'active', 3),
(6, 'M004', 'M004',      '$2a$10$9lOHTmwoFgNFcwOytB3ebOqDNJsF.2LYV1uIo9VhJFBkDzwymSzcy', 'ปิยะดา แสงทอง',           'piyada.s@student.ac.th',  '0875556666', 'IT-3/1', 'member', 'active', 3),
(7, 'M005', 'M005',      '$2a$10$9lOHTmwoFgNFcwOytB3ebOqDNJsF.2LYV1uIo9VhJFBkDzwymSzcy', 'ณัฐพล ขยันดี',            'nattapon.k@student.ac.th','0827778888', 'IT-3/1', 'member', 'active', 4),
(8, 'M006', 'M006',      '$2a$10$9lOHTmwoFgNFcwOytB3ebOqDNJsF.2LYV1uIo9VhJFBkDzwymSzcy', 'วรรณา พากเพียร',          'wanna.p@student.ac.th',   '0839990000', 'IT-3/2', 'member', 'active', 3),
(9, 'M007', 'M007',      '$2a$10$9lOHTmwoFgNFcwOytB3ebOqDNJsF.2LYV1uIo9VhJFBkDzwymSzcy', 'กิตติพงษ์ มีสุข',          'kittipong.m@student.ac.th','0841212121', 'CS-2/1', 'member', 'active', 3),
(10,'M008', 'M008',      '$2a$10$9lOHTmwoFgNFcwOytB3ebOqDNJsF.2LYV1uIo9VhJFBkDzwymSzcy', 'อารยา สุขสันต์',           'araya.s@student.ac.th',   '0853434343', 'CS-2/1', 'member', 'active', 3);

-- ---------------------------------------------------------------------
-- หนังสือตัวอย่าง 12 ชื่อเรื่อง
-- ---------------------------------------------------------------------
INSERT INTO books (id, isbn, title, author, publisher, category_id, description, cover_image, total_copies, available_copies, location) VALUES
(1,  '9786161826101', 'การเขียนโปรแกรมด้วยภาษาไพธอน', 'กิตติ์ชนม์ พงษ์พานิช', 'สำนักพิมพ์ซีเอ็ด', 1,
 'ปูพื้นฐานการเขียนโปรแกรมด้วยภาษา Python ตั้งแต่ตัวแปร เงื่อนไข ลูป ฟังก์ชัน ไปจนถึงการจัดการไฟล์และงานจริง พร้อมแบบฝึกหัดท้ายบทสำหรับผู้เริ่มต้น',
 NULL, 5, 5, 'A1-01'),
(2,  '9789746522474', 'คู่มือเริ่มต้นพัฒนาเว็บด้วย HTML5 และ CSS3', 'สุชาติ สุขสมัย', 'โปรวิชชั่น', 7,
 'เรียนการสร้างเว็บไซต์ตั้งแต่ศูนย์ด้วย HTML5 และ CSS3 ครอบคลุมโครงสร้างหน้าเว็บ การจัดเลย์เอาต์แบบ Responsive และเทคนิคการตกแต่งที่ใช้ได้จริงในงาน',
 NULL, 3, 3, 'B2-03'),
(3,  '9786160824756', 'ระบบฐานข้อมูลและภาษา SQL สำหรับผู้เริ่มต้น', 'ดร.ลาภิสรา วัฒนานุรักษ์', 'ทรูไลฟ์', 1,
 'อธิบายหลักการออกแบบฐานข้อมูลเชิงสัมพันธ์ ตั้งแต่ ER Diagram, Normalization ไปจนถึงการเขียนคำสั่ง SQL สำหรับสร้างและจัดการข้อมูลจริง',
 NULL, 4, 4, 'A1-02'),
(4,  '9786163394882', 'JavaScript สมบูรณ์แบบ', 'ฉัตรชัย ชาวไร่', 'เน็ตดีไซน์', 1,
 'เจาะลึกภาษา JavaScript ตั้งแต่พื้นฐานจนถึง ES6+ การจัดการ DOM, Event, Fetch API และการเขียนโปรแกรมแบบอะซิงโครนัส',
 NULL, 2, 2, 'A1-03'),
(5,  '9786164491726', 'โครงสร้างข้อมูลและอัลกอริทึม', 'ธีรวัฒน์ ประกอบผล', 'สำนักพิมพ์แห่งจุฬาลงกรณ์มหาวิทยาลัย', 1,
 'ศึกษาอาร์เรย์ ลิงก์ลิสต์ สแตก คิว ทรี แฮชเทเบิล และอัลกอริทึมการเรียงลำดับ/ค้นหา พร้อมวิเคราะห์ความซับซ้อนของเวลา',
 NULL, 3, 3, 'A2-01'),
(6,  '9789744433680', 'หลักการออกแบบ UX/UI สำหรับเว็บและแอปพลิเคชัน', 'ศิริพร สุขเกษม', 'ดีไซน์บุ๊ค', 8,
 'แนวคิดการออกแบบประสบการณ์ผู้ใช้ตั้งแต่การวิจัยผู้ใช้ การออกแบบโครงร่าง การสร้างต้นแบบ ไปจนถึงการทดสอบการใช้งานจริง',
 NULL, 2, 2, 'C1-04'),
(7,  '9786165100123', 'เครือข่ายคอมพิวเตอร์เบื้องต้น', 'เอกชัย สุขเจริญ', 'เทคพับลิช', 7,
 'อธิบายโมเดล OSI/TCP-IP, หมายเลข IP, การกำหนดเส้นทาง และความปลอดภัยเครือข่าย พร้อมกรณีศึกษาการวางระบบเครือข่ายในสถานศึกษา',
 NULL, 3, 3, 'B2-04'),
(8,  '9786166020303', 'คณิตศาสตร์สำหรับคอมพิวเตอร์', 'ชัยวัฒน์ นาคเกษม', 'วิทย์บุ๊ค', 6,
 'รวบรวมคณิตศาสตร์ไม่ต่อเนื่องที่จำเป็นสำหรับวิทยาการคอมพิวเตอร์ ทั้งตรรกศาสตร์ เซต ความสัมพันธ์ กราฟ และการนับ',
 NULL, 2, 2, 'B1-02'),
(9,  '9789749335850', 'ภาษาอังกฤษสำหรับนักเทคโนโลยีสารสนเทศ', 'Sarah Johnson', 'Language House', 5,
 'ฝึกทักษะภาษาอังกฤษที่ใช้ในสายงานไอที ทั้งการอ่านเอกสารเทคนิค การเขียนอีเมล และคำศัพท์เฉพาะทางคอมพิวเตอร์',
 NULL, 4, 4, 'D1-01'),
(10, '9786161826132', 'ปัญญาประดิษฐ์และแมชชีนเลิร์นนิงเบื้องต้น', 'ดร.ปวีณา สมบูรณ์', 'ดาต้าไซน์', 7,
 'แนะนำแนวคิดปัญญาประดิษฐ์ การเรียนรู้ของเครื่อง การเตรียมข้อมูล และการประเมินแบบจำลอง พร้อมตัวอย่างการประยุกต์ใช้ในชีวิตจริง',
 NULL, 2, 2, 'B2-05'),
(11, '9786167770011', 'ปรัชญาจิตใจมนุษย์', 'ธนวัฒน์ ศรีสุข', 'สำนักพิมพ์ธรรมดา', 2,
 'หนังสือที่พาผู้อ่านสำรวจคำถามพื้นฐานเกี่ยวกับจิตใจ ความคิด และการดำเนินชีวิต ผ่านมุมมองปรัชญาและจิตวิทยาร่วมสมัย',
 NULL, 3, 3, 'E1-01'),
(12, '9786167770028', 'เรื่องสั้นคัดสรรจากทั่วโลก', 'ปิยะดา แสงทอง (บรรณาธิการ)', 'เรื่องเล่าสำนักพิมพ์', 9,
 'รวมเรื่องสั้นร่วมสมัยจากนักเขียนหลากหลายประเทศ คัดสรรผลงานที่สะท้อนวัฒนธรรมและมุมมองชีวิตที่แตกต่างกัน',
 NULL, 3, 3, 'E2-02');

-- ---------------------------------------------------------------------
-- รายการยืม-คืนตัวอย่าง
-- ---------------------------------------------------------------------
-- ใบยืมที่ยังไม่คืน (กำลังยืม + เกินกำหนด)
INSERT INTO borrow_transactions (id, borrow_code, user_id, borrow_date, due_date, return_date, status, fine_amount, created_by) VALUES
(1, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 5 DAY),  '%Y%m%d'), '-0001'), 3,  DATE_SUB(CURDATE(), INTERVAL 5 DAY),  DATE_ADD(CURDATE(), INTERVAL 9 DAY),  NULL, 'borrowed', 0.00, 2),
(2, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 20 DAY), '%Y%m%d'), '-0002'), 4,  DATE_SUB(CURDATE(), INTERVAL 20 DAY), DATE_SUB(CURDATE(), INTERVAL 6 DAY),  NULL, 'borrowed', 0.00, 2),
(3, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 12 DAY), '%Y%m%d'), '-0003'), 5,  DATE_SUB(CURDATE(), INTERVAL 12 DAY), DATE_ADD(CURDATE(), INTERVAL 2 DAY),  NULL, 'borrowed', 0.00, 2),
(4, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 15 DAY), '%Y%m%d'), '-0004'), 6,  DATE_SUB(CURDATE(), INTERVAL 15 DAY), DATE_SUB(CURDATE(), INTERVAL 1 DAY),  NULL, 'borrowed', 0.00, 2),
(5, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 3 DAY),  '%Y%m%d'), '-0005'), 8,  DATE_SUB(CURDATE(), INTERVAL 3 DAY),  DATE_ADD(CURDATE(), INTERVAL 11 DAY), NULL, 'borrowed', 0.00, 2),
(6, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 4 DAY),  '%Y%m%d'), '-0006'), 9,  DATE_SUB(CURDATE(), INTERVAL 4 DAY),  DATE_ADD(CURDATE(), INTERVAL 10 DAY), NULL, 'borrowed', 0.00, 2),
(7, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY),  '%Y%m%d'), '-0007'), 10, DATE_SUB(CURDATE(), INTERVAL 1 DAY),  DATE_ADD(CURDATE(), INTERVAL 13 DAY), NULL, 'borrowed', 0.00, 2),
(8, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY),  '%Y%m%d'), '-0008'), 7,  DATE_SUB(CURDATE(), INTERVAL 2 DAY),  DATE_ADD(CURDATE(), INTERVAL 12 DAY), NULL, 'borrowed', 0.00, 2);

INSERT INTO borrow_items (id, transaction_id, book_id, book_title, book_author, isbn, quantity) VALUES
(1, 1, 2,  'คู่มือเริ่มต้นพัฒนาเว็บด้วย HTML5 และ CSS3', 'สุชาติ สุขสมัย', '9789746522474', 1),
(2, 1, 1,  'การเขียนโปรแกรมด้วยภาษาไพธอน', 'กิตติ์ชนม์ พงษ์พานิช', '9786161826101', 1),
(3, 2, 5,  'โครงสร้างข้อมูลและอัลกอริทึม', 'ธีรวัฒน์ ประกอบผล', '9786164491726', 1),
(4, 3, 3,  'ระบบฐานข้อมูลและภาษา SQL สำหรับผู้เริ่มต้น', 'ดร.ลาภิสรา วัฒนานุรักษ์', '9786160824756', 1),
(5, 4, 10, 'ปัญญาประดิษฐ์และแมชชีนเลิร์นนิงเบื้องต้น', 'ดร.ปวีณา สมบูรณ์', '9786161826132', 1),
(6, 5, 6,  'หลักการออกแบบ UX/UI สำหรับเว็บและแอปพลิเคชัน', 'ศิริพร สุขเกษม', '9789744433680', 1),
(7, 5, 8,  'คณิตศาสตร์สำหรับคอมพิวเตอร์', 'ชัยวัฒน์ นาคเกษม', '9786166020303', 1),
(8, 6, 4,  'JavaScript สมบูรณ์แบบ', 'ฉัตรชัย ชาวไร่', '9786163394882', 1),
(9, 7, 4,  'JavaScript สมบูรณ์แบบ', 'ฉัตรชัย ชาวไร่', '9786163394882', 1),
(10, 8, 11, 'ปรัชญาจิตใจมนุษย์', 'ธนวัฒน์ ศรีสุข', '9786167770011', 1);

-- ใบยืมที่คืนแล้ว (เดือนปัจจุบัน)
INSERT INTO borrow_transactions (id, borrow_code, user_id, borrow_date, due_date, return_date, status, fine_amount, created_by) VALUES
(9,  CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 30 DAY), '%Y%m%d'), '-0009'), 3, DATE_SUB(CURDATE(), INTERVAL 30 DAY), DATE_SUB(CURDATE(), INTERVAL 16 DAY), DATE_SUB(CURDATE(), INTERVAL 18 DAY), 'returned', 0.00, 2),
(10, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 25 DAY), '%Y%m%d'), '-0010'), 7, DATE_SUB(CURDATE(), INTERVAL 25 DAY), DATE_SUB(CURDATE(), INTERVAL 11 DAY), DATE_SUB(CURDATE(), INTERVAL 8 DAY),  'returned', 15.00, 2),
(11, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 12 DAY), '%Y%m%d'), '-0011'), 8, DATE_SUB(CURDATE(), INTERVAL 12 DAY), DATE_ADD(CURDATE(), INTERVAL 2 DAY),  DATE_SUB(CURDATE(), INTERVAL 3 DAY),  'returned', 0.00, 2),
(12, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 9 DAY),  '%Y%m%d'), '-0012'), 5, DATE_SUB(CURDATE(), INTERVAL 9 DAY),  DATE_ADD(CURDATE(), INTERVAL 5 DAY),  DATE_SUB(CURDATE(), INTERVAL 1 DAY),  'returned', 0.00, 2),
(13, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 8 DAY),  '%Y%m%d'), '-0013'), 4, DATE_SUB(CURDATE(), INTERVAL 8 DAY),  DATE_ADD(CURDATE(), INTERVAL 6 DAY),  DATE_SUB(CURDATE(), INTERVAL 2 DAY),  'returned', 0.00, 2),
(14, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 10 DAY), '%Y%m%d'), '-0014'), 6, DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_ADD(CURDATE(), INTERVAL 4 DAY),  DATE_SUB(CURDATE(), INTERVAL 2 DAY),  'returned', 0.00, 2),
(15, CONCAT('BR-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 6 DAY),  '%Y%m%d'), '-0015'), 9, DATE_SUB(CURDATE(), INTERVAL 6 DAY),  DATE_ADD(CURDATE(), INTERVAL 8 DAY),  DATE_SUB(CURDATE(), INTERVAL 4 DAY),  'returned', 0.00, 2);

INSERT INTO borrow_items (id, transaction_id, book_id, book_title, book_author, isbn, quantity) VALUES
(11, 9,  9,  'ภาษาอังกฤษสำหรับนักเทคโนโลยีสารสนเทศ', 'Sarah Johnson', '9789749335850', 1),
(12, 10, 8,  'คณิตศาสตร์สำหรับคอมพิวเตอร์', 'ชัยวัฒน์ นาคเกษม', '9786166020303', 1),
(13, 11, 9,  'ภาษาอังกฤษสำหรับนักเทคโนโลยีสารสนเทศ', 'Sarah Johnson', '9789749335850', 1),
(14, 12, 1,  'การเขียนโปรแกรมด้วยภาษาไพธอน', 'กิตติ์ชนม์ พงษ์พานิช', '9786161826101', 1),
(15, 13, 7,  'เครือข่ายคอมพิวเตอร์เบื้องต้น', 'เอกชัย สุขเจริญ', '9786165100123', 1),
(16, 14, 12, 'เรื่องสั้นคัดสรรจากทั่วโลก', 'ปิยะดา แสงทอง (บรรณาธิการ)', '9786167770028', 1),
(17, 15, 11, 'ปรัชญาจิตใจมนุษย์', 'ธนวัฒน์ ศรีสุข', '9786167770011', 1);

-- ใบยืมย้อนหลัง 1-5 เดือน (สำหรับกราฟสถิติรายเดือน)
INSERT INTO borrow_transactions (id, borrow_code, user_id, borrow_date, due_date, return_date, status, fine_amount, created_by) VALUES
(16, 'BR-HIST-01', 3, DATE_SUB(CURDATE(), INTERVAL 5 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), INTERVAL 10 DAY), 'returned', 0.00, 2),
(17, 'BR-HIST-02', 4, DATE_SUB(CURDATE(), INTERVAL 5 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), INTERVAL 13 DAY), 'returned', 0.00, 2),
(18, 'BR-HIST-03', 5, DATE_SUB(CURDATE(), INTERVAL 5 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), INTERVAL 16 DAY), 'returned', 10.00, 2),
(19, 'BR-HIST-04', 6, DATE_SUB(CURDATE(), INTERVAL 5 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), INTERVAL 9 DAY),  'returned', 0.00, 2),
(20, 'BR-HIST-05', 7, DATE_SUB(CURDATE(), INTERVAL 4 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 4 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 4 MONTH), INTERVAL 12 DAY), 'returned', 0.00, 2),
(21, 'BR-HIST-06', 8, DATE_SUB(CURDATE(), INTERVAL 4 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 4 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 4 MONTH), INTERVAL 14 DAY), 'returned', 0.00, 2),
(22, 'BR-HIST-07', 9, DATE_SUB(CURDATE(), INTERVAL 4 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 4 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 4 MONTH), INTERVAL 11 DAY), 'returned', 0.00, 2),
(23, 'BR-HIST-08', 10, DATE_SUB(CURDATE(), INTERVAL 4 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 4 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 4 MONTH), INTERVAL 9 DAY), 'returned', 0.00, 2),
(24, 'BR-HIST-09', 3, DATE_SUB(CURDATE(), INTERVAL 3 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 13 DAY), 'returned', 0.00, 2),
(25, 'BR-HIST-10', 4, DATE_SUB(CURDATE(), INTERVAL 3 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 10 DAY), 'returned', 0.00, 2),
(26, 'BR-HIST-11', 5, DATE_SUB(CURDATE(), INTERVAL 3 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 14 DAY), 'returned', 0.00, 2),
(27, 'BR-HIST-12', 6, DATE_SUB(CURDATE(), INTERVAL 3 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 12 DAY), 'returned', 0.00, 2),
(28, 'BR-HIST-13', 7, DATE_SUB(CURDATE(), INTERVAL 3 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 3 MONTH), INTERVAL 15 DAY), 'returned', 5.00, 2),
(29, 'BR-HIST-14', 8, DATE_SUB(CURDATE(), INTERVAL 2 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), INTERVAL 9 DAY),  'returned', 0.00, 2),
(30, 'BR-HIST-15', 9, DATE_SUB(CURDATE(), INTERVAL 2 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), INTERVAL 14 DAY), 'returned', 0.00, 2),
(31, 'BR-HIST-16', 10, DATE_SUB(CURDATE(), INTERVAL 2 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), INTERVAL 8 DAY), 'returned', 0.00, 2),
(32, 'BR-HIST-17', 3, DATE_SUB(CURDATE(), INTERVAL 1 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), INTERVAL 12 DAY), 'returned', 0.00, 2),
(33, 'BR-HIST-18', 4, DATE_SUB(CURDATE(), INTERVAL 1 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), INTERVAL 14 DAY), 'returned', 0.00, 2),
(34, 'BR-HIST-19', 5, DATE_SUB(CURDATE(), INTERVAL 1 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), INTERVAL 10 DAY), 'returned', 0.00, 2),
(35, 'BR-HIST-20', 6, DATE_SUB(CURDATE(), INTERVAL 1 MONTH), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), INTERVAL 13 DAY), 'returned', 0.00, 2);

INSERT INTO borrow_items (id, transaction_id, book_id, book_title, book_author, isbn, quantity) VALUES
(18, 16, 1,  'การเขียนโปรแกรมด้วยภาษาไพธอน', 'กิตติ์ชนม์ พงษ์พานิช', '9786161826101', 1),
(19, 17, 3,  'ระบบฐานข้อมูลและภาษา SQL สำหรับผู้เริ่มต้น', 'ดร.ลาภิสรา วัฒนานุรักษ์', '9786160824756', 1),
(20, 18, 5,  'โครงสร้างข้อมูลและอัลกอริทึม', 'ธีรวัฒน์ ประกอบผล', '9786164491726', 1),
(21, 19, 9,  'ภาษาอังกฤษสำหรับนักเทคโนโลยีสารสนเทศ', 'Sarah Johnson', '9789749335850', 1),
(22, 20, 2,  'คู่มือเริ่มต้นพัฒนาเว็บด้วย HTML5 และ CSS3', 'สุชาติ สุขสมัย', '9789746522474', 1),
(23, 21, 6,  'หลักการออกแบบ UX/UI สำหรับเว็บและแอปพลิเคชัน', 'ศิริพร สุขเกษม', '9789744433680', 1),
(24, 22, 7,  'เครือข่ายคอมพิวเตอร์เบื้องต้น', 'เอกชัย สุขเจริญ', '9786165100123', 1),
(25, 23, 10, 'ปัญญาประดิษฐ์และแมชชีนเลิร์นนิงเบื้องต้น', 'ดร.ปวีณา สมบูรณ์', '9786161826132', 1),
(26, 24, 4,  'JavaScript สมบูรณ์แบบ', 'ฉัตรชัย ชาวไร่', '9786163394882', 1),
(27, 25, 8,  'คณิตศาสตร์สำหรับคอมพิวเตอร์', 'ชัยวัฒน์ นาคเกษม', '9786166020303', 1),
(28, 26, 1,  'การเขียนโปรแกรมด้วยภาษาไพธอน', 'กิตติ์ชนม์ พงษ์พานิช', '9786161826101', 1),
(29, 27, 9,  'ภาษาอังกฤษสำหรับนักเทคโนโลยีสารสนเทศ', 'Sarah Johnson', '9789749335850', 1),
(30, 28, 3,  'ระบบฐานข้อมูลและภาษา SQL สำหรับผู้เริ่มต้น', 'ดร.ลาภิสรา วัฒนานุรักษ์', '9786160824756', 1),
(31, 29, 5,  'โครงสร้างข้อมูลและอัลกอริทึม', 'ธีรวัฒน์ ประกอบผล', '9786164491726', 1),
(32, 30, 6,  'หลักการออกแบบ UX/UI สำหรับเว็บและแอปพลิเคชัน', 'ศิริพร สุขเกษม', '9789744433680', 1),
(33, 31, 12, 'เรื่องสั้นคัดสรรจากทั่วโลก', 'ปิยะดา แสงทอง (บรรณาธิการ)', '9786167770028', 1),
(34, 32, 1,  'การเขียนโปรแกรมด้วยภาษาไพธอน', 'กิตติ์ชนม์ พงษ์พานิช', '9786161826101', 1),
(35, 33, 2,  'คู่มือเริ่มต้นพัฒนาเว็บด้วย HTML5 และ CSS3', 'สุชาติ สุขสมัย', '9789746522474', 1),
(36, 34, 7,  'เครือข่ายคอมพิวเตอร์เบื้องต้น', 'เอกชัย สุขเจริญ', '9786165100123', 1),
(37, 35, 11, 'ปรัชญาจิตใจมนุษย์', 'ธนวัฒน์ ศรีสุข', '9786167770011', 1);

-- ค่าปรับของใบยืมที่คืนเกินกำหนด
INSERT INTO fines (transaction_id, user_id, days_late, fine_per_day, amount, status) VALUES
(10, 7,  3, 5.00, 15.00, 'paid'),
(18, 5,  2, 5.00, 10.00, 'paid'),
(28, 7,  1, 5.00, 5.00,  'paid');

-- การแจ้งเตือนตัวอย่าง
INSERT INTO notifications (user_id, type, title, message, ref_id, is_read, created_at) VALUES
(3, 'borrow_success', 'ยืมหนังสือสำเร็จ', 'คุณยืมหนังสือ 2 เล่ม รหัสใบยืมของคุณพร้อมใช้งานแล้ว', 1, 1, DATE_SUB(NOW(), INTERVAL 5 DAY)),
(5, 'return_success', 'คืนหนังสือสำเร็จ', 'ระบบบันทึกการคืนหนังสือเรียบร้อยแล้ว ไม่มีค่าปรับ', 12, 0, DATE_SUB(NOW(), INTERVAL 1 DAY));

-- ---------------------------------------------------------------------
-- คำนวณจำนวนเล่มคงเหลือจากรายการยืมจริง
-- ---------------------------------------------------------------------
UPDATE books b
SET b.available_copies = GREATEST(
  b.total_copies - COALESCE((
    SELECT SUM(bi.quantity)
    FROM borrow_items bi
    JOIN borrow_transactions bt ON bt.id = bi.transaction_id
    WHERE bi.book_id = b.id AND bt.status = 'borrowed'
  ), 0),
  0
);

-- สรุปข้อมูลหลังนำเข้า
SELECT 'นำเข้าข้อมูลตัวอย่างสำเร็จ' AS result,
  (SELECT COUNT(*) FROM categories)          AS categories,
  (SELECT COUNT(*) FROM users)               AS users,
  (SELECT COUNT(*) FROM books)               AS books,
  (SELECT COUNT(*) FROM borrow_transactions) AS transactions,
  (SELECT COUNT(*) FROM borrow_items)        AS items;
