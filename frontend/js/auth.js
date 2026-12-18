/* auth.js — หน้าเข้าสู่ระบบ และหน้าสมัครสมาชิก */
(async function () {
  // ถ้า Login อยู่แล้วให้พาไปหน้าแรกตามบทบาท
  if (await UI.redirectIfLoggedIn()) return;

  function clearErrors(form) {
    form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    form.querySelectorAll('.form-error').forEach((el) => { el.textContent = ''; el.classList.remove('show'); });
  }

  function showErrors(form, errors) {
    Object.entries(errors || {}).forEach(([key, msg]) => {
      const feedback = form.querySelector(`[data-error="${key}"]`);
      if (feedback) { feedback.textContent = msg; feedback.classList.add('show'); }
      const input = form.querySelector(`[name="${key}"]`);
      if (input) input.classList.add('is-invalid');
    });
  }

  // ล้าง error เมื่อผู้ใช้เริ่มแก้ไข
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

  // ---------- Login ----------
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors(loginForm);

      const username = document.getElementById('username').value.trim();
      const password = document.getElementById('password').value;
      const localErrors = {};
      if (!username) localErrors.username = 'กรุณากรอกชื่อผู้ใช้';
      if (!password) localErrors.password = 'กรุณากรอกรหัสผ่าน';
      if (Object.keys(localErrors).length) return showErrors(loginForm, localErrors);

      const btn = document.getElementById('btnLogin');
      UI.setBtnLoading(btn, true, 'กำลังเข้าสู่ระบบ...');
      try {
        const res = await Api.post('/auth/login', { username, password });
        UI.toast('success', res.message || 'เข้าสู่ระบบสำเร็จ');
        setTimeout(() => window.location.replace(UI.homeFor(res.data.role)), 350);
      } catch (err) {
        UI.setBtnLoading(btn, false);
        if (err.errors) showErrors(loginForm, err.errors);
        UI.alertError('เข้าสู่ระบบไม่สำเร็จ', err.message);
      }
    });
  }

  // ---------- Register ----------
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors(registerForm);

      const payload = {
        full_name: document.getElementById('regFullName').value.trim(),
        username: document.getElementById('regUsername').value.trim(),
        classroom: document.getElementById('regClassroom').value.trim(),
        email: document.getElementById('regEmail').value.trim(),
        phone: document.getElementById('regPhone').value.trim(),
        password: document.getElementById('regPassword').value,
        confirm_password: document.getElementById('regConfirm').value,
      };

      const localErrors = {};
      if (!payload.full_name) localErrors.full_name = 'กรุณากรอกชื่อ-นามสกุล';
      if (!payload.username) localErrors.username = 'กรุณากรอกชื่อผู้ใช้';
      if (!payload.classroom) localErrors.classroom = 'กรุณากรอกห้องเรียน';
      if (!payload.email) localErrors.email = 'กรุณากรอกอีเมล';
      if (!payload.phone) localErrors.phone = 'กรุณากรอกเบอร์โทรศัพท์';
      if (!payload.password) localErrors.password = 'กรุณากรอกรหัสผ่าน';
      else if (payload.password.length < 6) localErrors.password = 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
      if (!payload.confirm_password) localErrors.confirm_password = 'กรุณายืนยันรหัสผ่าน';
      else if (payload.confirm_password !== payload.password) localErrors.confirm_password = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน';
      if (Object.keys(localErrors).length) return showErrors(registerForm, localErrors);

      const btn = document.getElementById('btnRegister');
      UI.setBtnLoading(btn, true, 'กำลังสมัครสมาชิก...');
      try {
        const res = await Api.post('/auth/register', payload);
        await UI.alertSuccess('สมัครสมาชิกสำเร็จ', `รหัสสมาชิกของคุณคือ ${res.data.member_code} · ยินดีต้อนรับสู่ BOOKORA`);
        window.location.replace('index.html');
      } catch (err) {
        UI.setBtnLoading(btn, false);
        if (err.errors) showErrors(registerForm, err.errors);
        UI.alertError('สมัครสมาชิกไม่สำเร็จ', err.message);
      }
    });
  }
})();
