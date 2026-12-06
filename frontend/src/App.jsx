import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth, isStaff, roleLabel } from './auth.jsx';
import { api } from './api';
import { Avatar, Spinner, timeAgo, formatBytes, splitBatchName } from './ui.jsx';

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
  { to: '/gallery', label: 'Gallery', icon: '▦', match: 'gallery' },
  { to: '/golpo', label: 'Golpo', icon: '✎' },
  { to: '/notices', label: 'Notices', icon: '✉' },
  { to: '/chats', label: 'Chats', icon: '☰', chat: true },
  { to: '/upload', label: 'Upload', icon: '⬆' },
  { to: '/gallery?view=mine', label: 'My works', icon: '🗂', match: 'mine' },
  { to: '/progress', label: 'Progress & Ranks', icon: '♛' },
  { to: '/friends', label: 'Friends', icon: '♥' },
];



function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);

  async function refresh() {
    try {
      const data = await api.get('/api/notifications');
      setItems(data.notifications || []);
      setUnread(data.unread_count || 0);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 30000);
    return () => clearInterval(t);
  }, []);

  async function toggle() {
    if (!open) await refresh();
    setOpen((o) => !o);
  }

  async function markAll() {
    try {
      await api.post('/api/notifications/read-all');
      setUnread(0);
      setItems((list) => list.map((n) => ({ ...n, read: true })));
    } catch {
      /* ignore */
    }
  }

  async function openItem(n) {
    try {
      if (!n.read) await api.post(`/api/notifications/${n.id}/read`);
    } catch {
      /* ignore */
    }
    setOpen(false);
    refresh();
    navigate(n.link || '/');
  }

  return (
    <>
      <button className="bell-btn" aria-label="Notifications" onClick={toggle}>
        🔔
        {unread > 0 && <span className="bell-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="notif-panel">
          <div className="spread" style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)' }}>
            <b>Notifications</b>
            {unread > 0 && (
              <button className="btn btn-sm" onClick={markAll}>
                Mark all read
              </button>
            )}
          </div>
          <div className="notif-list">
            {items.length === 0 ? (
              <p className="small muted" style={{ padding: 14 }}>
                No notifications yet.
              </p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  className={`notif-item${n.read ? '' : ' unread'}`}
                  onClick={() => openItem(n)}
                >
                  <span className="notif-text">{n.text}</span>
                  <span className="char-count">{timeAgo(n.created_at)}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [batch, setBatch] = useState(null);
  const [quota, setQuota] = useState(null);
  const [chatUnread, setChatUnread] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    api
      .get('/api/batches')
      .then((list) => {
        const all = list.batches || list;
        const mine = user.batch_id ? all.find((x) => x.id === user.batch_id) : all[0];
        if (mine) setBatch(mine);
      })
      .catch(() => {});
  }, [user.batch_id]);

  useEffect(() => {
    api
      .get('/api/works/quota')
      .then((r) => setQuota(r.quota || r))
      .catch(() => setQuota(null));
  }, []);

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
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
          <NotificationBell />
          <button
            className="topbar-btn"
            aria-label="Toggle menu"
            onClick={() => setNavOpen((o) => !o)}
          >
            {navOpen ? '✕' : '☰'}
          </button>
        </span>
      </div>
      <aside className="sidebar">
        <div className="logo">
          <span className="logo-mark">LS</span>
          <span>
            <span className="logo-name">Labstore</span>
            <br />
            <span className="logo-sub">Academy cloud</span>
          </span>
          <span style={{ marginLeft: 'auto' }}>
            <NotificationBell />
          </span>
        </div>

        {batch &&
          (() => {
            const { course, name } = splitBatchName(batch.name);
            return (
              <div className="batch-card">
                <div className="bc-label">{course || 'Batch'}</div>
                <div className="bc-name">{name}</div>
                <span className={`badge ${batch.status === 'archived' ? 'badge-red' : 'badge-green'}`}>
                  {batch.status || 'active'}
                </span>
              </div>
            );
          })()}

        <nav className="nav" onClick={() => setNavOpen(false)}>
          {NAV.map((item) => {
            // Gallery and My works share /gallery — highlight by ?view= instead.
            const mineActive =
              location.pathname === '/gallery' && location.search.includes('view=mine');
            const forceActive =
              item.match === 'mine'
                ? mineActive
                : item.match === 'gallery'
                  ? !mineActive && location.pathname === '/gallery'
                  : undefined;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  (forceActive !== undefined ? forceActive : isActive) ? 'active' : undefined
                }
              >
                <span className="nav-icon">{item.icon}</span>
                {item.label}
                {item.chat && chatUnread && <span className="dot" title="Unread messages" />}
              </NavLink>
            );
          })}
          {isStaff(user) && (
            <NavLink to="/admin">
              <span className="nav-icon">⚙</span>
              Manage
            </NavLink>
          )}
        </nav>

        <div className="sidebar-foot">
          {quota && (
            <div className="storage-card">
              <div className="sc-head">
                <span>🗄 Storage</span>
                <span>{Math.min(100, Math.round((quota.used_bytes / quota.quota_bytes) * 100))}%</span>
              </div>
              <div className="quota-track">
                <div
                  className="quota-fill"
                  style={{ width: `${Math.min(100, (quota.used_bytes / quota.quota_bytes) * 100)}%` }}
                />
              </div>
              <div className="sc-note">
                {formatBytes(quota.used_bytes)} of {formatBytes(quota.quota_bytes)} used
              </div>
            </div>
          )}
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

function Landing() {
  return (
    <div className="landing-wrap">
      <div className="landing">
        <div className="landing-nav">
          <span className="logo-mark">LS</span>
          <span className="logo-name">Labstore</span>
          <span className="spacer">
            <Link to="/login" style={{ fontWeight: 600, fontSize: 14 }}>
              Log in
            </Link>
            <Link to="/register" className="btn btn-dark">
              Create account
            </Link>
          </span>
        </div>

        <div className="hero-grid">
          <div>
            <span className="hero-badge">For students and lab teams</span>
            <h1 className="hero-title">Your lab's work, all in one calm place.</h1>
            <p className="hero-sub">
              Labstore keeps every project, note and conversation from your labs together — so you
              always know what you shipped and what is next.
            </p>
            <div className="hero-cta">
              <Link to="/login" className="btn btn-dark" style={{ padding: '12px 22px', fontSize: 15 }}>
                Log in to your account →
              </Link>
              <Link to="/register" className="btn" style={{ padding: '12px 22px', fontSize: 15 }}>
                Create an account
              </Link>
            </div>
            <p className="hero-note">
              New here? Signing up creates a pending account — the batch owner approves it and
              assigns your lab group.
            </p>
            <div className="lab-chips">
              <span className="lab-chip chip-a">Lab A</span>
              <span className="lab-chip chip-b">Lab B</span>
              <span className="lab-chip chip-c">Lab C</span>
              <span className="lab-chip chip-ai">Lab Ai</span>
            </div>
          </div>

          <div className="card inside-card">
            <div className="section-label" style={{ marginBottom: 6 }}>
              Inside Labstore
            </div>
            <div className="inside-item">
              <span className="inside-icon">🗂</span>
              <span>
                <b>One home for your work</b>
                <p>
                  Upload documents, designs and live sites into a personal library with 500 MB per
                  student.
                </p>
              </span>
            </div>
            <div className="inside-item">
              <span className="inside-icon">💬</span>
              <span>
                <b>Batch and lab rooms</b>
                <p>Talk with everyone in your batch, or keep the conversation inside your own lab.</p>
              </span>
            </div>
            <div className="inside-item">
              <span className="inside-icon">🏆</span>
              <span>
                <b>See who is shipping</b>
                <p>
                  Lab and academy leaderboards, plus progress milestones your teachers can tick off.
                </p>
              </span>
            </div>
          </div>
        </div>
      </div>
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
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Navigate to="/" replace />} />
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
