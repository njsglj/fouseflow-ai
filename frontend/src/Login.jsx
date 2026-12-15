
import React, { useState } from 'react';
import { supabase } from './supabase';

export default function Login({ mode, onModeChange, onLoginAttempt, onRegister, onForgotPassword }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    if (loading) return;
    onLoginAttempt(mode);
    setLoading(true);
    setMessage('');

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });

      if (error) throw error;

      setMessage('登入成功！');
    } catch (error) {
      setMessage('登入失敗：' + error.message);
    } finally {
      setLoading(false);
    }
  }

  function changeMode(nextMode) {
    if (nextMode === mode) return;
    setMessage('');
    setPassword('');
    onModeChange(nextMode);
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="login-mode" role="group" aria-label="選擇登入身分">
          <button
            type="button"
            aria-pressed={mode === 'student'}
            onClick={() => changeMode('student')}
            disabled={loading}
          >
            學生登入
          </button>
          <button
            type="button"
            aria-pressed={mode === 'teacher'}
            onClick={() => changeMode('teacher')}
            disabled={loading}
          >
            教師登入
          </button>
        </div>
        <h2>{mode === 'student' ? '學生登入' : '教師登入'}</h2>
        <p>{mode === 'student' ? '登入後即可選修課程與複習教材。' : '教師與管理員請使用現有帳號登入。'}</p>

        <form onSubmit={handleLogin}>
          <label htmlFor="login-email">電子郵件</label>
          <input
            id="login-email"
            type="email"
            placeholder="請輸入電子郵件"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />

          <label htmlFor="login-password">密碼</label>
          <input
            id="login-password"
            type="password"
            placeholder="請輸入密碼"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />

          <button type="submit" disabled={loading}>
            {loading ? '登入中...' : '登入'}
          </button>
        </form>

        {message && <p role="status">{message}</p>}

        <div className="login-actions">
          {mode === 'student' && (
            <button type="button" className="secondary" onClick={onRegister} disabled={loading}>
              註冊學生帳號
            </button>
          )}
          <button type="button" className="secondary" onClick={onForgotPassword} disabled={loading}>
            忘記密碼
          </button>
        </div>
      </div>
    </div>
  );
}
