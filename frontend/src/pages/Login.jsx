import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { ErrorBanner } from '../ui.jsx';

const DEMO_PASSWORD = 'LabstoreDemo@2026';
const DEMO_ACCOUNTS = [
  { label: 'Owner', email: 'owner@labstore.demo' },
  { label: 'Arif (student)', email: 'arif@labstore.demo' },
  { label: 'Sumi', email: 'sumi@labstore.demo' },
  { label: 'Dedicated Teacher', email: 'dedicated@labstore.demo' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  function fillDemo(account) {
    setEmail(account.email);
    setPassword(DEMO_PASSWORD);
    setError(null);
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
        <h1>Log in to your account</h1>
        <p className="sub">Your academy community — batches, labs, friends and work.</p>

        <ErrorBanner error={error} />
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <button className="btn btn-dark btn-block" type="submit" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="small muted mt" style={{ textAlign: 'center' }}>
          New here? <Link to="/register" style={{ fontWeight: 700, color: 'var(--accent)' }}>Create an account</Link>
        </p>

        <div className="mt">
          <p className="small muted" style={{ textAlign: 'center', marginBottom: 4 }}>
            Demo accounts — click to fill, then Log in
          </p>
          <div className="demo-grid">
            {DEMO_ACCOUNTS.map((a) => (
              <button key={a.email} type="button" className="btn btn-sm" onClick={() => fillDemo(a)}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
