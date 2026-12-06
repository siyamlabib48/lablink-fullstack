import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { ErrorBanner } from '../ui.jsx';

export default function Register() {
  const { register } = useAuth();
  const [form, setForm] = useState(() => {
    const invited = new URLSearchParams(window.location.search).get('email') || '';
    return { full_name: '', email: invited, password: '', gender: '' };
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        gender: form.gender || undefined,
      });
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="auth-wrap">
        <div className="card auth-card">
          <div className="logo">
            <span className="logo-mark">LS</span>
            <span className="logo-name" style={{ color: 'var(--ink)' }}>
              Labstore
            </span>
          </div>
          <h1>Account created</h1>
          <p className="sub">
            Your account is <b>pending approval</b>. A staff member will place you in a batch and
            lab — after that you can log in and use the app.
          </p>
          <Link to="/login" className="btn btn-dark btn-block">
            Go to login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <div className="logo">
          <span className="logo-mark">LS</span>
          <span className="logo-name" style={{ color: 'var(--ink)' }}>
            Labstore
          </span>
        </div>
        <h1>Create your account</h1>
        <p className="sub">Join your batch community. Staff will approve and place you.</p>

        <ErrorBanner error={error} />
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="full_name">Full name</label>
            <input
              id="full_name"
              className="input"
              required
              value={form.full_name}
              onChange={(e) => set('full_name', e.target.value)}
              placeholder="Your full name"
            />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              className="input"
              type="email"
              required
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              className="input"
              type="password"
              required
              minLength={6}
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
              placeholder="At least 6 characters"
            />
          </div>
          <div className="field">
            <label htmlFor="gender">Gender</label>
            <select
              id="gender"
              className="select"
              value={form.gender}
              onChange={(e) => set('gender', e.target.value)}
            >
              <option value="">Prefer not to say</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>
          <button className="btn btn-dark btn-block" type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Create account'}
          </button>
        </form>

        <p className="small muted mt" style={{ textAlign: 'center' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ fontWeight: 700, color: 'var(--accent)' }}>
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
