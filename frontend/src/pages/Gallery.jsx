import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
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

export default function Gallery() {
  const { user } = useAuth();
  const [view, setView] = useState('all');
  const [works, setWorks] = useState([]);
  const [quota, setQuota] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
                  {w.cover_url ? (
                    <img src={w.cover_url} alt={w.title} />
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
    </div>
  );
}
