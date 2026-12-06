import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth, NOTICE_ROLES, isStaff, roleLabel } from '../auth.jsx';
import { Avatar, ErrorBanner, Spinner, EmptyState, timeAgo } from '../ui.jsx';

export default function Notices() {
  const { user } = useAuth();
  const [notices, setNotices] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [scope, setScope] = useState('batch');
  const [lab, setLab] = useState(user.lab || '');
  const [posting, setPosting] = useState(false);

  const canPublish = NOTICE_ROLES.includes(user.staff_role);
  const labOnly = user.staff_role === 'cr' || user.staff_role === 'acr';
  const myBatch = batches.find((b) => b.id === user.batch_id);
  const labOptions = labOnly
    ? [user.lab].filter(Boolean)
    : myBatch
      ? myBatch.labs || []
      : ['A', 'B', 'C'];

  async function load() {
    try {
      const [n, b] = await Promise.all([
        api.get('/api/announcements'),
        api.get('/api/batches').catch(() => []),
      ]);
      setNotices(n.announcements || n);
      setBatches(b.batches || b);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e) {
    e.preventDefault();
    setPosting(true);
    setError(null);
    try {
      const payload = { title: title.trim(), body: body.trim(), scope: labOnly ? 'lab' : scope };
      if (payload.scope === 'lab') payload.lab = labOnly ? user.lab : lab;
      await api.post('/api/announcements', payload);
      setTitle('');
      setBody('');
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setPosting(false);
    }
  }

  async function openNotice(notice) {
    if (notice.read) return;
    try {
      await api.post(`/api/announcements/${notice.id}/read`);
      setNotices((ns) => ns.map((n) => (n.id === notice.id ? { ...n, read: true } : n)));
    } catch {
      /* non-fatal */
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="eyebrow">Batch Announcements</div>
        <h1>Notices</h1>
        <p className="sub">Everything your coordinators and teachers post for your batch.</p>
      </div>

      <ErrorBanner error={error} />

      {canPublish && (
        <form className="card notice-composer" onSubmit={submit}>
          <div className="section-label" style={{ marginBottom: 12 }}>
            📣 New announcement
          </div>
          <div className="field">
            <input
              className="input"
              placeholder="Title — e.g. Submission deadline moved to Sunday"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <textarea
              className="textarea"
              placeholder="What does your batch need to know?"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </div>
          <div className="flex">
            {labOnly ? (
              <span className="badge badge-amber">Lab {user.lab} only (your lab)</span>
            ) : (
              <>
                <select
                  className="select"
                  style={{ width: 'auto' }}
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                >
                  <option value="batch">Whole batch</option>
                  <option value="lab">One lab</option>
                </select>
                {scope === 'lab' && (
                  <select
                    className="select"
                    style={{ width: 'auto' }}
                    value={lab}
                    onChange={(e) => setLab(e.target.value)}
                  >
                    {labOptions.map((l) => (
                      <option key={l} value={l}>
                        Lab {l}
                      </option>
                    ))}
                  </select>
                )}
              </>
            )}
            <button
              className="btn btn-dark"
              type="submit"
              disabled={posting || !title.trim() || !body.trim()}
              style={{ marginLeft: 'auto' }}
            >
              {posting ? 'Publishing…' : 'Publish'}
            </button>
          </div>
        </form>
      )}

      <div className="mt">
        {loading ? (
          <Spinner />
        ) : notices.length === 0 ? (
          <div className="card">
            <EmptyState>No notices yet.</EmptyState>
          </div>
        ) : (
          notices.map((n) => (
            <div
              key={n.id}
              className={`card notice-item ${n.read ? '' : 'unread'}`}
              onClick={() => openNotice(n)}
            >
              <div className="spread">
                <div className="flex">
                  <Avatar name={n.author ? n.author.full_name : '?'} size={36} />
                  <div>
                    <div style={{ fontWeight: 700 }}>{n.title}</div>
                    <div className="row-sub">
                      {n.author ? n.author.full_name : ''} (
                      {n.author ? roleLabel(n.author.staff_role) : ''}) ·{' '}
                      {n.scope === 'lab' ? `Lab ${n.lab}` : 'Whole batch'} · {timeAgo(n.created_at)}
                    </div>
                  </div>
                </div>
                {!n.read && <span className="unread-dot" title="Unread" />}
              </div>
              <p style={{ marginTop: 10, whiteSpace: 'pre-wrap' }}>{n.body}</p>
              {isStaff(user) && typeof n.read_count === 'number' && (
                <p className="char-count" style={{ marginTop: 8 }}>
                  Read by {n.read_count} member{n.read_count === 1 ? '' : 's'}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
