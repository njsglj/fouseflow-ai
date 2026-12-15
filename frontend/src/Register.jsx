
import React, { useState } from 'react';
import { supabase } from './supabase';

export default function Register({ mode }) {
  const teacherRegistration = mode === 'teacher';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function handleRegister(e) {
    e.preventDefault();
    setMessage('');

    if (!fullName.trim()) {
      setMessage('請輸入姓名');
      return;
    }

    if (password.length < 8) {
      setMessage('密碼至少需要 8 個字元');
      return;
    }

    if (password !== confirmPassword) {
      setMessage('兩次輸入的密碼不一致');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin + '/',
          data: {
            full_name: fullName.trim(),
            ...(teacherRegistration && { teacher_registration: true })
          }
        }
      });

      if (error) throw error;

      if (data.session) {
        setMessage('註冊成功，已登入系統！');
      } else {
        setMessage(teacherRegistration
          ? '請先確認電子郵件驗證信，回到平台後即可送出教師資格申請。'
          : '註冊申請已送出，請至電子郵件信箱確認驗證信。');
      }

      setPassword('');
      setConfirmPassword('');

    } catch (error) {
      setMessage('註冊失敗：' + error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>{teacherRegistration ? '教師註冊' : '會員註冊'}</h2>
        <p>{teacherRegistration
          ? '先建立帳號並驗證電子郵件，再送出教師資格申請。管理員審核通過後即可使用教師功能。'
          : '建立您的智慧學習帳號'}</p>

        <form onSubmit={handleRegister}>
          <label htmlFor="register-name">姓名</label>
          <input
            id="register-name"
            type="text"
            placeholder="請輸入姓名"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            autoComplete="name"
            required
          />

          <label htmlFor="register-email">電子郵件</label>
          <input
            id="register-email"
            type="email"
            placeholder="請輸入電子郵件"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />

          <label htmlFor="register-password">密碼</label>
          <input
            id="register-password"
            type="password"
            placeholder="至少 8 個字元"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />

          <label htmlFor="register-confirm-password">確認密碼</label>
          <input
            id="register-confirm-password"
            type="password"
            placeholder="請再次輸入密碼"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            required
          />

          <button type="submit" disabled={loading}>
            {loading ? '註冊中...' : '建立帳號'}
          </button>
        </form>

        {message && <p role="status">{message}</p>}
      </div>
    </div>
  );
}
