import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth, isStaff } from '../auth.jsx';
import { Avatar, ErrorBanner, Spinner, EmptyState, WORK_TYPES, timeAgo } from '../ui.jsx';

export default function Home() {
  const { user } = useAuth();
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState(null);
  const [works, setWorks] = useState([]);
  const [notices, setNotices] = useState([]);
  const [myPercent, setMyPercent] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const results = await Promise.allSettled([
        api.get('/api/users'),
        api.get('/api/works?view=all'),
        api.get('/api/announcements'),
        api.get('/api/progress'),
      ]);
      if (cancelled) return;
      const [usersR, worksR, noticesR, progressR] = results;
      if (usersR.status === 'fulfilled') {
        const list = usersR.value.users || usersR.value;
        setMembers(list.length);
      }
      if (worksR.status === 'fulfilled') {
        const list = worksR.value.works || worksR.value;
        setWorks(list.slice(0, 3));
      }
      if (noticesR.status === 'fulfilled') {
        const list = noticesR.value.announcements || noticesR.value;
        setNotices(list.slice(0, 3));
      }
      if (progressR.status === 'fulfilled') {
        const rows = progressR.value.progress || progressR.value;
        const mine = rows.find((r) => (r.student || r).id === user.id) ||
          rows.find((r) => r.student && r.student.id === user.id);
        if (mine && typeof mine.percent === 'number') setMyPercent(mine.percent);
        else if (!isStaff(user) && rows.length === 1 && typeof rows[0].percent === 'number') {
          setMyPercent(rows[0].percent);
        }
      }
      if (results.every((r) => r.status === 'rejected')) {
        setError(results[0].reason);
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  if (loading) return <Spinner />;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Assalamu alaikum, {user.full_name.split(' ')[0]}</h1>
        <p className="sub">
          {user.lab ? `Lab ${user.lab}` : 'Academy'} · here's what's happening in your community.
        </p>
      </div>

      <ErrorBanner error={error} />

      <div className="stat-grid">
        <div className="card stat-card">
          <div className="stat-num">{members ?? '—'}</div>
          <div className="stat-label">Academy members</div>
        </div>
        <div className="card stat-card">
          <div className="stat-num">{works.length ? works.length + '+' : '0'}</div>
          <div className="stat-label">Latest works shared</div>
        </div>
        <div className="card stat-card">
          <div className="stat-num">{myPercent === null ? '—' : `${myPercent}%`}</div>
          <div className="stat-label">My progress</div>
        </div>
      </div>

      <div className="card">
        <div className="spread">
          <h3>Latest works</h3>
          <Link to="/gallery" className="btn btn-sm">
            Open gallery
          </Link>
        </div>
        {works.length === 0 ? (
          <EmptyState>No works yet. Be the first to upload one.</EmptyState>
        ) : (
          works.map((w) => (
            <div className="row-item" key={w.id}>
              <Avatar name={w.author ? w.author.full_name : '?'} size={36} />
              <div className="grow">
                <div className="row-title">{w.title}</div>
                <div className="row-sub">
                  {w.author ? w.author.full_name : 'Unknown'} · {WORK_TYPES[w.type] || w.type} ·{' '}
                  {timeAgo(w.created_at)}
                </div>
              </div>
              <span className="badge">{WORK_TYPES[w.type] || w.type}</span>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <div className="spread">
          <h3>Latest notices</h3>
          <Link to="/notices" className="btn btn-sm">
            All notices
          </Link>
        </div>
        {notices.length === 0 ? (
          <EmptyState>No announcements yet.</EmptyState>
        ) : (
          notices.map((n) => (
            <div className="row-item" key={n.id}>
              <div className="grow">
                <div className="row-title">
                  {n.title} {!n.read && <span className="badge badge-amber">New</span>}
                </div>
                <div className="row-sub">
                  {n.author ? n.author.full_name : ''} · {n.scope === 'lab' ? `Lab ${n.lab}` : 'Batch'} ·{' '}
                  {timeAgo(n.created_at)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
