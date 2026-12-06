import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth, roleLabel } from '../auth.jsx';
import {
  Avatar,
  ErrorBanner,
  Spinner,
  WORK_TYPES,
  timeAgo,
  splitBatchName,
  labColor,
} from '../ui.jsx';

export default function Home() {
  const { user } = useAuth();
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [batch, setBatch] = useState(null);
  const [members, setMembers] = useState([]);
  const [works, setWorks] = useState([]);
  const [notices, setNotices] = useState([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const results = await Promise.allSettled([
        api.get('/api/batches'),
        api.get('/api/users'),
        api.get('/api/works?view=all'),
        api.get('/api/announcements'),
      ]);
      if (cancelled) return;
      const [batchesR, usersR, worksR, noticesR] = results;
      let contextBatch = null;
      if (batchesR.status === 'fulfilled') {
        const all = batchesR.value.batches || batchesR.value;
        contextBatch = user.batch_id ? all.find((b) => b.id === user.batch_id) : all[0];
        setBatch(contextBatch || null);
      }
      if (usersR.status === 'fulfilled') {
        const list = usersR.value.users || usersR.value;
        setMembers(contextBatch ? list.filter((u) => u.batch_id === contextBatch.id) : list);
      }
      if (worksR.status === 'fulfilled') {
        const list = worksR.value.works || worksR.value;
        setWorks(contextBatch ? list.filter((w) => w.batch_id === contextBatch.id) : list);
      }
      if (noticesR.status === 'fulfilled') {
        const list = noticesR.value.announcements || noticesR.value;
        setNotices(list.slice(0, 2));
      }
      if (results.every((r) => r.status === 'rejected')) setError(results[0].reason);
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [user.id, user.batch_id]);

  if (loading) return <Spinner />;

  const { course, name } = splitBatchName(batch ? batch.name : '');
  const labs = batch ? batch.labs || [] : [];
  const recent = works.slice(0, 3);
  const roleBadgeClass =
    user.staff_role === 'owner'
      ? 'badge-lav'
      : user.staff_role === 'coordinator'
        ? 'badge-blue'
        : '';

  return (
    <div className="page">
      <div className="page-head spread" style={{ alignItems: 'flex-start' }}>
        <div>
          <div className="eyebrow">{course || 'Academy'}</div>
          <h1>{name || 'Welcome'}</h1>
          <div className="flex" style={{ marginTop: 8 }}>
            {batch && (
              <span className={`badge ${batch.status === 'archived' ? 'badge-red' : 'badge-green'}`}>
                {batch.status || 'active'}
              </span>
            )}
            <span className={`badge ${roleBadgeClass}`}>{roleLabel(user.staff_role)}</span>
            {user.lab && <span className="badge">Lab {user.lab}</span>}
          </div>
          <p className="sub">{course ? `${course} cohort` : 'Your academy at a glance.'}</p>
        </div>
        <Link to="/upload" className="btn btn-dark" style={{ flex: '0 0 auto' }}>
          ⬆ Upload work
        </Link>
      </div>

      <ErrorBanner error={error} />

      <div className="stat-grid">
        <div className="card stat-card">
          <div className="stat-icon">👥</div>
          <div className="stat-num">{members.length}</div>
          <div className="stat-label">Members</div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon">🗂</div>
          <div className="stat-num">{works.length}</div>
          <div className="stat-label">Works</div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon">⚗️</div>
          <div className="stat-num">{labs.length}</div>
          <div className="stat-label">Labs</div>
        </div>
      </div>

      <div className="home-grid">
        <div>
          <div className="spread" style={{ marginBottom: 10 }}>
            <span className="section-label">Recent uploads</span>
            <Link to="/gallery" style={{ fontSize: 13.5, fontWeight: 600 }}>
              Open gallery →
            </Link>
          </div>
          {recent.length === 0 ? (
            <div className="dashed-card">
              <b>Nothing uploaded in this batch yet</b>
              <p className="small muted" style={{ margin: '6px auto 16px', maxWidth: 380 }}>
                Post your first project and it will show up here for everyone in {batch ? batch.name : 'your batch'}.
              </p>
              <Link to="/upload" className="btn btn-dark">
                Upload a work
              </Link>
            </div>
          ) : (
            <div className="card">
              {recent.map((w) => (
                <div className="row-item" key={w.id}>
                  <Avatar name={w.author ? w.author.full_name : '?'} size={36} />
                  <div className="grow">
                    <div className="row-title">{w.title}</div>
                    <div className="row-sub">
                      {w.author ? w.author.full_name : 'Unknown'} · {WORK_TYPES[w.type] || w.type} ·{' '}
                      {timeAgo(w.created_at)}
                    </div>
                  </div>
                  {w.lab && (
                    <span className="badge">
                      <span className="lab-dot" style={{ background: labColor(w.lab) }} /> Lab {w.lab}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {notices.length > 0 && (
            <div className="card">
              <div className="spread">
                <h3>Latest notices</h3>
                <Link to="/notices" className="btn btn-sm">
                  All notices
                </Link>
              </div>
              {notices.map((n) => (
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
              ))}
            </div>
          )}
        </div>

        <div>
          <span className="section-label">Labs in this batch</span>
          {labs.map((lab) => (
            <div className="lab-row" key={lab}>
              <span className="lab-dot" style={{ background: labColor(lab) }} />
              Lab {lab}
              <span className="count">
                {members.filter((m) => m.lab === lab).length} members
              </span>
            </div>
          ))}

          <div className="card" style={{ marginTop: 16 }}>
            <div className="section-label" style={{ marginBottom: 4 }}>
              Keep going
            </div>
            <Link to="/progress" className="keep-link">
              Batch leaderboard <span>→</span>
            </Link>
            <Link to="/gallery?view=mine" className="keep-link">
              My works &amp; storage <span>→</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
