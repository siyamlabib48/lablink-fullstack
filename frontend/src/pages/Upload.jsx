import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { ErrorBanner, Spinner, WORK_TYPES, WORK_TYPE_ICONS, formatBytes } from '../ui.jsx';

const TYPES = Object.keys(WORK_TYPES);
const VISIBILITIES = [
  { value: 'academy', title: 'All students', sub: 'Anyone in every lab can see it' },
  { value: 'lab', title: 'My lab only', sub: 'Only students in your lab' },
  { value: 'only_me', title: 'Only me', sub: 'Just your personal archive' },
];
const QUOTA = 500 * 1024 * 1024;

export default function Upload() {
  const navigate = useNavigate();
  const [quota, setQuota] = useState(null);
  const [type, setType] = useState('social_post');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [link, setLink] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [workFile, setWorkFile] = useState(null); // the real work file
  const [coverFile, setCoverFile] = useState(null); // the real cover image
  const [visibility, setVisibility] = useState('academy');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get('/api/works/quota')
      .then((r) => setQuota(r.quota || r))
      .catch(() => setQuota(null));
  }, []);

  const sizeBytes = workFile ? workFile.size : 0;
  const freeAfter = quota ? quota.remaining_bytes - sizeBytes : QUOTA - sizeBytes;

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError(new Error('Please give your work a title.'));
      return;
    }
    setBusy(true);
    try {
      const payload = {
        type,
        title: title.trim(),
        description: description.trim(),
        link: link.trim() || undefined,
        cover_url: coverUrl.trim() || undefined,
        visibility,
      };
      if (workFile) {
        const uploaded = await api.upload(workFile);
        payload.file_id = uploaded.id;
      }
      if (coverFile) {
        const uploadedCover = await api.upload(coverFile);
        payload.cover_file_id = uploadedCover.id;
        delete payload.cover_url;
      }
      await api.post('/api/works', payload);
      navigate('/gallery');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Upload a work</h1>
        <p className="sub">Shared with all students by default — change it any time.</p>
      </div>

      <ErrorBanner error={error} />

      <form onSubmit={submit}>
        <div className="card">
          <h3>1 · Type of work</h3>
          <div className="type-grid">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                className={`type-card ${type === t ? 'selected' : ''}`}
                onClick={() => setType(t)}
              >
                <span className="tc-icon">{WORK_TYPE_ICONS[t]}</span>
                {WORK_TYPES[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="card">
          <h3>2 · Details</h3>
          <div className="field">
            <label htmlFor="title">Title</label>
            <input
              id="title"
              className="input"
              placeholder="Title — e.g. Ramadan campaign post"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="description">Description</label>
            <textarea
              id="description"
              className="textarea"
              placeholder="What did you make, and what did you learn?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="link">Link to the post or live site (optional)</label>
            <input
              id="link"
              className="input"
              placeholder="https://…"
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="coverFile">Cover image (optional)</label>
            <input
              id="coverFile"
              className="input"
              type="file"
              accept="image/*"
              onChange={(e) => setCoverFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
            />
            {coverFile && <p className="small muted">{coverFile.name} · {formatBytes(coverFile.size)}</p>}
          </div>
          <div className="field">
            <label htmlFor="cover">…or a cover image URL</label>
            <input
              id="cover"
              className="input"
              placeholder="https://…/screenshot.png"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="workFile">Work file (optional, max 25 MB)</label>
            <input
              id="workFile"
              className="input"
              type="file"
              onChange={(e) => setWorkFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
            />
            {workFile && (
              <p className="small muted">
                {workFile.name} · {formatBytes(workFile.size)} — counts toward your 500 MB quota
              </p>
            )}
          </div>
        </div>

        <div className="card">
          <h3>3 · Who can see it</h3>
          <div className="radio-cards">
            {VISIBILITIES.map((v) => (
              <button
                key={v.value}
                type="button"
                className={`radio-card ${visibility === v.value ? 'selected' : ''}`}
                onClick={() => setVisibility(v.value)}
              >
                <div className="rc-title">{v.title}</div>
                <div className="rc-sub">{v.sub}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="card">
          <h3>4 · Storage</h3>
          {quota === null ? (
            <Spinner label="Checking your quota…" />
          ) : (
            <>
              <div className="spread">
                <span className="small muted">This upload</span>
                <b>{formatBytes(sizeBytes)}</b>
              </div>
              <div className="spread" style={{ marginTop: 4 }}>
                <span className="small muted">Free after</span>
                <b style={{ color: freeAfter < 0 ? 'var(--red)' : 'inherit' }}>
                  {formatBytes(Math.max(0, freeAfter))}
                </b>
              </div>
              {freeAfter < 0 && (
                <p className="small" style={{ color: 'var(--red)', marginTop: 6 }}>
                  This upload is bigger than your remaining quota.
                </p>
              )}
            </>
          )}
          <button className="btn btn-dark btn-block mt" type="submit" disabled={busy}>
            {busy ? 'Publishing…' : 'Publish work'}
          </button>
        </div>
      </form>
    </div>
  );
}
