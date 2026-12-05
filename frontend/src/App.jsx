import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import { useAuth, isStaff, roleLabel } from './auth.jsx';
import { api } from './api';
import { Avatar, Spinner } from './ui.jsx';

import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Home from './pages/Home.jsx';
import Golpo from './pages/Golpo.jsx';
import Gallery from './pages/Gallery.jsx';
import Upload from './pages/Upload.jsx';
import Notices from './pages/Notices.jsx';
import Chats from './pages/Chats.jsx';
import Friends from './pages/Friends.jsx';
import UserProfile from './pages/UserProfile.jsx';
import Profile from './pages/Profile.jsx';
import Progress from './pages/Progress.jsx';
import Admin from './pages/Admin.jsx';

const NAV = [
  { to: '/', label: 'Home', icon: '⌂', end: true },
  { to: '/gallery', label: 'Gallery', icon: '▦' },
  { to: '/golpo', label: 'Golpo', icon: '✎' },
  { to: '/notices', label: 'Notices', icon: '✉' },
  { to: '/chats', label: 'Chats', icon: '☰', chat: true },
  { to: '/upload', label: 'Upload', icon: '⬆' },
  { to: '/progress', label: 'Progress & Ranks', icon: '♛' },
  { to: '/friends', label: 'Friends', icon: '♥' },
];

function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [batchName, setBatchName] = useState('');
  const [chatUnread, setChatUnread] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    if (!user.batch_id) {
      setBatchName('');
      return;
    }
    api
      .get('/api/batches')
      .then((list) => {
        const b = (list.batches || list).find((x) => x.id === user.batch_id);
        if (b) setBatchName(b.name);
      })
      .catch(() => {});
  }, [user.batch_id]);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      try {
        const data = await api.get('/api/chats/rooms');
        const rooms = data.rooms || data;
        if (!cancelled) setChatUnread(rooms.some((r) => (r.unread || 0) > 0));
      } catch {
        /* ignore */
      }
    }
    check();
    const t = setInterval(check, 30000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className={`app-shell${navOpen ? ' nav-open' : ''}`}>
      <div className="mobile-topbar">
        <span className="logo-mark">LS</span>
        <span className="logo-name">Labstore</span>
        <button
          className="topbar-btn"
          aria-label="Toggle menu"
          onClick={() => setNavOpen((o) => !o)}
        >
          {navOpen ? '✕' : '☰'}
        </button>
      </div>
      <aside className="sidebar">
        <div className="logo">
          <span className="logo-mark">LS</span>
          <span>
            <span className="logo-name">Labstore</span>
            <br />
            <span className="logo-sub">Academy cloud</span>
          </span>
        </div>

        <div className="batch-card">
          <div className="bc-label">{user.lab ? `Lab ${user.lab}` : 'Academy'}</div>
          <div className="bc-name">{batchName || 'No batch yet'}</div>
          <span className="badge badge-green">Active</span>
        </div>

        <nav className="nav" onClick={() => setNavOpen(false)}>
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end}>
              <span className="nav-icon">{item.icon}</span>
              {item.label}
              {item.chat && chatUnread && <span className="dot" title="Unread messages" />}
            </NavLink>
          ))}
          {isStaff(user) && (
            <NavLink to="/admin">
              <span className="nav-icon">⚙</span>
              Manage
            </NavLink>
          )}
        </nav>

        <div className="sidebar-foot">
          <div className="user-chip">
            <Avatar name={user.full_name} size={34} />
            <span className="grow" style={{ flex: 1, minWidth: 0 }}>
              <span className="uc-name">{user.full_name}</span>
              <br />
              <span className="uc-role">
                {roleLabel(user.staff_role)}
                {user.lab ? ` · Lab ${user.lab}` : ''}
              </span>
            </span>
          </div>
          <div className="flex mt" style={{ marginTop: 10 }}>
            <NavLink to="/profile" className="btn btn-sm" style={{ flex: 1 }}>
              My profile
            </NavLink>
            <button className="btn btn-sm" style={{ flex: 1 }} onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <Routes>
          <Route index element={<Home />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="golpo" element={<Golpo />} />
          <Route path="notices" element={<Notices />} />
          <Route path="chats" element={<Chats />} />
          <Route path="upload" element={<Upload />} />
          <Route path="progress" element={<Progress />} />
          <Route path="friends" element={<Friends />} />
          <Route path="profile" element={<Profile />} />
          <Route path="u/:id" element={<UserProfile />} />
          <Route
            path="admin"
            element={isStaff(user) ? <Admin /> : <Navigate to="/" replace />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function WaitingScreen() {
  const { user, logout } = useAuth();
  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <div className="logo">
          <span className="logo-mark">LS</span>
          <span className="logo-name" style={{ color: 'var(--ink)' }}>
            Labstore
          </span>
        </div>
        <h1>Waiting for approval</h1>
        <p className="sub">
          Hi {user.full_name} — your account has been created and is waiting for a staff member to
          place you in a batch and lab. Please check back soon.
        </p>
        <span className="badge badge-amber" style={{ display: 'flex', justifyContent: 'center' }}>
          Approval pending
        </span>
        <button className="btn btn-block mt" onClick={logout}>
          Logout
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-wrap">
        <Spinner label="Loading Labstore…" />
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (user.approval_status === 'pending') {
    return <WaitingScreen />;
  }

  return (
    <Routes>
      <Route path="/*" element={<Layout />} />
    </Routes>
  );
}
