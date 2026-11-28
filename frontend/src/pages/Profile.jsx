import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth, roleLabel } from '../auth.jsx';
import { Avatar, ErrorBanner, Spinner } from '../ui.jsx';

const PRIVACY_FIELDS = [
  { key: 'email', label: 'Email' },
  { key: 'headline', label: 'Headline' },
  { key: 'bio', label: 'Bio' },
  { key: 'institution', label: 'Institution' },
  { key: 'links', label: 'Links' },
  { key: 'gender', label: 'Gender' },
];

const AUDIENCES = [
  { value: 'academy', label: 'Academy' },
  { value: 'friends', label: 'Friends only' },
  { value: 'only_me', label: 'Only me' },
];

export default function Profile() {
  const { user, refresh } = useAuth();
  const [form, setForm] = useState({
    full_name: '',
    headline: '',
    bio: '',
    institution: '',
    links: '',
  });
  const [privacy, setPrivacy] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get(`/api/users/${user.id}`)
      .then((data) => {
        if (cancelled) return;
        const p = data.profile || data;
        setForm({
          full_name: p.full_name || '',
          headline: p.headline || '',
          bio: p.bio || '',
          institution: p.institution || '',
          links: p.links || '',
        });
        setPrivacy(p.privacy || {});
      })
      .catch((err) => {
        if (!cancelled) {
          setForm({
            full_name: user.full_name || '',
            headline: user.headline || '',
            bio: user.bio || '',
            institution: user.institution || '',
            links: user.links || '',
          });
          setPrivacy(user.privacy || {});
          setError(err);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setSaved(false);
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.patch('/api/users/me', { ...form, privacy });
      setSaved(true);
      await refresh();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner />;

  return (
    <div className="page">
      <div className="page-head">
        <h1>My profile</h1>
        <p className="sub">How classmates see you — and who can see what.</p>
      </div>

      <div className="card mb">
        <div className="profile-hero">
          <Avatar name={user.full_name} size={64} />
          <div>
            <h2 style={{ fontSize: 20, fontWeight: 800 }}>{user.full_name}</h2>
            <p className="small muted">
              {roleLabel(user.staff_role)}
              {user.lab ? ` · Lab ${user.lab}` : ''} · {user.email}
            </p>
            {user.headline && <p style={{ fontWeight: 600 }}>{user.headline}</p>}
          </div>
        </div>
      </div>

      <ErrorBanner error={error} />
      {saved && <div className="success-banner">Profile saved.</div>}

      <form onSubmit={submit}>
        <div className="card">
          <h3>Edit profile</h3>
          <div className="field">
            <label htmlFor="full_name">Full name</label>
            <input
              id="full_name"
              className="input"
              value={form.full_name}
              onChange={(e) => set('full_name', e.target.value)}
              placeholder="Your full name"
            />
          </div>
          <div className="field">
            <label htmlFor="headline">Headline</label>
            <input
              id="headline"
              className="input"
              value={form.headline}
              onChange={(e) => set('headline', e.target.value)}
              placeholder="Design student · WordPress tinkerer"
            />
          </div>
          <div className="field">
            <label htmlFor="bio">Bio</label>
            <textarea
              id="bio"
              className="textarea"
              value={form.bio}
              onChange={(e) => set('bio', e.target.value)}
              placeholder="What you're learning, what you like to build…"
            />
          </div>
          <div className="field">
            <label htmlFor="institution">Institution</label>
            <input
              id="institution"
              className="input"
              value={form.institution}
              onChange={(e) => set('institution', e.target.value)}
              placeholder="University, college or workplace"
            />
          </div>
          <div className="field">
            <label htmlFor="links">Links</label>
            <input
              id="links"
              className="input"
              value={form.links}
              onChange={(e) => set('links', e.target.value)}
              placeholder="behance.net/yourname"
            />
          </div>
        </div>

        <div className="card">
          <h3>Privacy — who can see each field</h3>
          <div className="privacy-grid">
            {PRIVACY_FIELDS.map((f) => (
              <React.Fragment key={f.key}>
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>{f.label}</span>
                <select
                  className="select"
                  value={privacy[f.key] || 'academy'}
                  onChange={(e) => {
                    setPrivacy((p) => ({ ...p, [f.key]: e.target.value }));
                    setSaved(false);
                  }}
                >
                  {AUDIENCES.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </React.Fragment>
            ))}
          </div>
          <button className="btn btn-dark btn-block mt" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
