import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fileSrc } from '../api';
import { useAuth, isStaff } from '../auth.jsx';
import {
  ErrorBanner,
  Spinner,
  EmptyState,
  WORK_TYPES,
  WORK_TYPE_ICONS,
  formatBytes,
  timeAgo,
  reportTarget,
} from '../ui.jsx';

const QUOTA = 500 * 1024 * 1024;

function coverOf(w) {
  const src = w.cover_src || w.cover_url || '';
  return src.startsWith('/api/') ? fileSrc(src) : src;
}

function WorkDetail({ workId, me, onClose }) {
  const [work, setWork] = useState(null);
  const [error, setError] = useState(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const data = await api.get(`/api/works/${workId}`);
      setWork(data.work || data);
    } catch (err) {
      setError(err);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workId]);

  async function submitFeedback(e) {
    e.preventDefault();
    if (!feedbackText.trim()) return;
    setBusy(true);
    try {
      await api.post(`/api/works/${workId}/feedback`, { body: feedbackText.trim() });
      setFeedbackText('');
      await load();
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  const canReview = work && isStaff(me) && work.author && work.author.id !== me.id;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560, width: '94vw' }}>
        {error ? (
          <ErrorBanner error={error} />
        ) : !work ? (
          <Spinner />
        ) : (
          <>
            <div className="spread">
              <h3 style={{ margin: 0 }}>{work.title}</h3>
              <button className="btn btn-sm" onClick={onClose}>
                ✕
              </button>
            </div>
            {coverOf(work) && (
              <img className="post-image" src={coverOf(work)} alt={work.title} />
            )}
            <p className="row-sub" style={{ marginTop: 8 }}>
              {work.author ? work.author.full_name : 'Unknown'} · {WORK_TYPES[work.type] || work.type} ·{' '}
              {formatBytes(work.size_bytes)} · {timeAgo(work.created_at)}
            </p>
            {work.description && <p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{work.description}</p>}
            <div className="flex" style={{ marginTop: 10 }}>
              {work.link && (
                <a className="btn btn-sm" href={work.link} target="_blank" rel="noreferrer">
                  Open live link
                </a>
              )}
              {work.file && (
                <a className="btn btn-sm" href={fileSrc(work.file.src)}>
                  ⬇ Download {work.file.name} ({formatBytes(work.file.size_bytes)})
                </a>
              )}
            </div>

            <h4 style={{ marginTop: 18 }}>Teacher feedback</h4>
            {(work.feedback || []).length === 0 ? (
              <p className="small muted">No feedback yet.</p>
            ) : (
              work.feedback.map((f) => (
                <div className="comment" key={f.id}>
                  <b>{f.author ? f.author.full_name : 'Teacher'}</b>{' '}
                  <span className="char-count">{timeAgo(f.created_at)}</span>
                  <br />
                  {f.body}
                </div>
              ))
            )}
            {canReview && (
              <form onSubmit={submitFeedback} style={{ marginTop: 10 }}>
                <textarea
                  className="textarea"
                  placeholder="Write feedback for this work…"
                  value={feedbackText}
                  maxLength={2000}
                  onChange={(e) => setFeedbackText(e.target.value)}
                />
                <button className="btn btn-dark btn-sm" type="submit" disabled={busy || !feedbackText.trim()}>
                  Add feedback
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function Gallery() {
  const { user } = useAuth();
  const [view, setView] = useState('all');
  const [works, setWorks] = useState([]);
  const [quota, setQuota] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [worksData, quotaData] = await Promise.all([
        api.get(`/api/works?view=${view}`),
        api.get('/api/works/quota').catch(() => null),
      ]);
      setWorks(worksData.works || worksData);
      if (quotaData) setQuota(quotaData);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  async function remove(work) {
    if (!window.confirm(`Delete "${work.title}"?`)) return;
    try {
      await api.del(`/api/works/${work.id}`);
      load();
    } catch (err) {
      window.alert(err.message);
    }
  }

  const used = quota ? quota.used_bytes : 0;
  const total = quota ? quota.quota_bytes || QUOTA : QUOTA;
  const pct = Math.min(100, Math.round((used / total) * 100));

  return (
    <div className="page">
      <div className="page-head spread">
        <div>
          <h1>Gallery</h1>
          <p className="sub">Work shared by students across the academy.</p>
        </div>
        <Link to="/upload" className="btn btn-dark">
          ⬆ Upload work
        </Link>
      </div>

      <ErrorBanner error={error} />

      <div className="tabs mb">
        <button className={view === 'all' ? 'active' : ''} onClick={() => setView('all')}>
          All works
        </button>
        <button className={view === 'mine' ? 'active' : ''} onClick={() => setView('mine')}>
          My works
        </button>
      </div>

      {view === 'mine' && quota && (
        <div className="card mb">
          <div className="spread">
            <b>Storage</b>
            <span className="small muted">
              {formatBytes(used)} of {formatBytes(total)} used · {formatBytes(quota.remaining_bytes)} free
            </span>
          </div>
          <div className="quota-track mt" style={{ marginTop: 10 }}>
            <div className="quota-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : works.length === 0 ? (
        <div className="card">
          <EmptyState>
            {view === 'mine' ? 'You have not uploaded any work yet.' : 'No works shared yet.'}
          </EmptyState>
        </div>
      ) : (
        <div className="work-grid">
          {works.map((w) => {
            const mine = w.author && w.author.id === user.id ? true : w.author_id === user.id;
            return (
              <div className="card work-card" key={w.id}>
                <div className="work-cover">
                  {coverOf(w) ? (
                    <img src={coverOf(w)} alt={w.title} />
                  ) : (
                    <span>{WORK_TYPE_ICONS[w.type] || '▢'}</span>
                  )}
                </div>
                <div className="work-body">
                  <div className="row-title">{w.title}</div>
                  <div className="row-sub">
                    {w.author ? w.author.full_name : 'Unknown'} · {timeAgo(w.created_at)}
                  </div>
                  <div className="spread" style={{ marginTop: 8 }}>
                    <span className="badge">{WORK_TYPES[w.type] || w.type}</span>
                    <span className="char-count">{formatBytes(w.size_bytes)}</span>
                  </div>
                  {w.description && (
                    <p className="small muted" style={{ marginTop: 8 }}>
                      {w.description}
                    </p>
                  )}
                  <div className="flex" style={{ marginTop: 10 }}>
                    <button className="btn btn-sm" onClick={() => setSelected(w.id)}>
                      View{w.feedback_count ? ` · 💬 ${w.feedback_count}` : ''}
                    </button>
                    {w.link && (
                      <a className="btn btn-sm" href={w.link} target="_blank" rel="noreferrer">
                        Open link
                      </a>
                    )}
                    {mine || w.author_id === user.id ? (
                      <button className="btn btn-sm btn-danger" onClick={() => remove(w)}>
                        Delete
                      </button>
                    ) : (
                      <button className="btn btn-sm" onClick={() => reportTarget(api, 'work', w.id)}>
                        ⚑ Report
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && <WorkDetail workId={selected} me={user} onClose={() => setSelected(null)} />}
    </div>
  );
}
