import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth, roleLabel } from '../auth.jsx';
import { Avatar, ErrorBanner, Spinner, EmptyState, WORK_TYPES, formatBytes, timeAgo, reportTarget } from '../ui.jsx';

export default function UserProfile() {
  const { id } = useParams();
  const { user: me } = useAuth();
  const [profile, setProfile] = useState(null);
  const [works, setWorks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [p, w] = await Promise.all([
        api.get(`/api/users/${id}`),
        api.get('/api/works?view=all').catch(() => ({ works: [] })),
      ]);
      setProfile(p.profile || p);
      const all = w.works || w;
      setWorks(all.filter((x) => (x.author && x.author.id === id) || x.author_id === id));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function addFriend() {
    const note = window.prompt(`Add a note for ${profile.full_name}? (optional)`, '');
    if (note === null) return;
    setBusy(true);
    try {
      await api.post('/api/friends/request', { to_user_id: id, note: note.trim() });
      await load();
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner />;
  if (error) return <ErrorBanner error={error} />;
  if (!profile) return <EmptyState>Profile not found.</EmptyState>;

  const status = profile.friendship_status || 'none';
  const isMe = me && me.id === profile.id;

  return (
    <div className="page">
      <div className="card">
        <div className="profile-hero">
          <Avatar name={profile.full_name} size={72} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="spread">
              <h1 style={{ fontSize: 24, fontWeight: 800 }}>{profile.full_name}</h1>
              {!isMe && (
                <span className="flex">
                  {status === 'none' && (
                    <button className="btn btn-dark" onClick={addFriend} disabled={busy}>
                      Add friend
                    </button>
                  )}
                  {status === 'request_sent' && (
                    <button className="btn" disabled>
                      Request sent
                    </button>
                  )}
                  {status === 'approval_pending' && (
                    <span className="badge badge-amber">Approval pending</span>
                  )}
                  {status === 'request_received' && (
                    <Link to="/friends" className="btn btn-dark">
                      Accept request
                    </Link>
                  )}
                  {status === 'friends' && <span className="badge badge-green">Friends</span>}
                  <button className="btn" onClick={() => reportTarget(api, 'user', profile.id)}>
                    ⚑ Report
                  </button>
                </span>
              )}
            </div>
            {profile.headline && (
              <p style={{ fontWeight: 600, marginTop: 2 }}>{profile.headline}</p>
            )}
            <p className="small muted" style={{ marginTop: 4 }}>
              {roleLabel(profile.staff_role)}
              {profile.lab ? ` · Lab ${profile.lab}` : ''}
              {profile.email ? ` · ${profile.email}` : ''}
              {profile.gender ? ` · ${profile.gender}` : ''}
            </p>
            {profile.institution && (
              <p className="small muted">{profile.institution}</p>
            )}
            {profile.bio && <p style={{ marginTop: 10, whiteSpace: 'pre-wrap' }}>{profile.bio}</p>}
            {profile.links && (
              <p className="small" style={{ marginTop: 8 }}>
                {String(profile.links)
                  .split(/[\s,]+/)
                  .filter(Boolean)
                  .map((l, i) => (
                    <span key={i} style={{ marginRight: 10 }}>
                      <a
                        href={l.startsWith('http') ? l : `https://${l}`}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: 'var(--accent)', fontWeight: 600 }}
                      >
                        {l}
                      </a>
                    </span>
                  ))}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <h3>Works by {profile.full_name.split(' ')[0]}</h3>
        {works.length === 0 ? (
          <EmptyState>No visible works yet.</EmptyState>
        ) : (
          works.map((w) => (
            <div className="row-item" key={w.id}>
              <div className="grow">
                <div className="row-title">{w.title}</div>
                <div className="row-sub">
                  {WORK_TYPES[w.type] || w.type} · {formatBytes(w.size_bytes)} ·{' '}
                  {timeAgo(w.created_at)}
                </div>
              </div>
              {w.link && (
                <a className="btn btn-sm" href={w.link} target="_blank" rel="noreferrer">
                  Open link
                </a>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
