import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth, roleLabel } from '../auth.jsx';
import { Avatar, ErrorBanner, Spinner, EmptyState, timeAgo, reportTarget } from '../ui.jsx';

const VISIBILITIES = [
  { value: 'academy', label: '🌐 Academy' },
  { value: 'batch', label: '👥 My Batch' },
  { value: 'lab', label: '🔬 My Lab' },
  { value: 'only_me', label: '🔒 Only Me' },
];

const REACTIONS = [
  { type: 'like', label: '👍 Like' },
  { type: 'love', label: '❤️ Love' },
  { type: 'care', label: '🤗 Care' },
];

function PostCard({ post, me, onChange }) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const reactions = post.reactions || { like: 0, love: 0, care: 0, total: 0, mine: null };
  const comments = post.comments || [];

  async function react(type) {
    try {
      const updated = await api.post(`/api/posts/${post.id}/react`, { type });
      onChange(updated.post || updated);
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function submitComment(e) {
    e.preventDefault();
    if (!comment.trim()) return;
    setBusy(true);
    try {
      const updated = await api.post(`/api/posts/${post.id}/comments`, { body: comment.trim() });
      setComment('');
      if (updated.post || updated.id) onChange(updated.post || updated);
      else onChange(null); // signal full reload
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Delete this post?')) return;
    try {
      await api.del(`/api/posts/${post.id}`);
      onChange(null, post.id);
    } catch (err) {
      window.alert(err.message);
    }
  }

  return (
    <article className="card">
      <div className="spread">
        <div className="flex">
          <Avatar name={post.author ? post.author.full_name : '?'} />
          <div>
            <Link to={`/u/${post.author ? post.author.id : ''}`} style={{ fontWeight: 700 }}>
              {post.author ? post.author.full_name : 'Unknown'}
            </Link>
            <div className="row-sub">
              {post.author ? roleLabel(post.author.staff_role) : ''}
              {post.author && post.author.lab ? ` · Lab ${post.author.lab}` : ''} ·{' '}
              {timeAgo(post.created_at)}
            </div>
          </div>
        </div>
        <div className="flex">
          <span className="badge">
            {VISIBILITIES.find((v) => v.value === post.visibility)?.label || post.visibility}
          </span>
          {post.author && post.author.id === me.id ? (
            <button className="btn btn-sm btn-danger" onClick={remove}>
              Delete
            </button>
          ) : (
            <button
              className="btn btn-sm"
              onClick={() => reportTarget(api, 'post', post.id)}
              title="Report this post"
            >
              ⚑ Report
            </button>
          )}
        </div>
      </div>

      <p style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>{post.body}</p>

      <div className="reaction-row">
        {REACTIONS.map((r) => (
          <button
            key={r.type}
            className={`reaction-btn ${reactions.mine === r.type ? 'mine' : ''}`}
            onClick={() => react(r.type)}
          >
            {r.label} {reactions[r.type] ? reactions[r.type] : ''}
          </button>
        ))}
        <span className="char-count" style={{ alignSelf: 'center' }}>
          {comments.length} comment{comments.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="comment-box">
        {comments.map((c) => (
          <div className="comment" key={c.id}>
            <b>{c.author ? c.author.full_name : 'Unknown'}</b>{' '}
            <span className="char-count">{timeAgo(c.created_at)}</span>
            <br />
            {c.body}
          </div>
        ))}
        <form onSubmit={submitComment} className="chat-input-row" style={{ marginTop: 8 }}>
          <input
            className="input"
            placeholder="Write a comment…"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <button className="btn btn-dark btn-sm" type="submit" disabled={busy}>
            Send
          </button>
        </form>
      </div>
    </article>
  );
}

export default function Golpo() {
  const { user } = useAuth();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState('batch');
  const [posting, setPosting] = useState(false);

  async function load() {
    try {
      const data = await api.get('/api/posts');
      setPosts(data.posts || data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function submitPost(e) {
    e.preventDefault();
    if (!body.trim()) return;
    setPosting(true);
    setError(null);
    try {
      await api.post('/api/posts', { body: body.trim(), visibility });
      setBody('');
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setPosting(false);
    }
  }

  function handleChange(updated, removedId) {
    if (removedId) {
      setPosts((ps) => ps.filter((p) => p.id !== removedId));
      return;
    }
    if (updated && updated.id) {
      setPosts((ps) => ps.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
    } else {
      load();
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Golpo</h1>
        <p className="sub">Share a story, a rumour, or a small win with your classmates.</p>
      </div>

      <ErrorBanner error={error} />

      <form className="card" onSubmit={submitPost}>
        <div className="flex" style={{ alignItems: 'flex-start' }}>
          <Avatar name={user.full_name} />
          <textarea
            className="textarea"
            placeholder="Share a story, a rumour, or a small win…"
            value={body}
            maxLength={1000}
            onChange={(e) => setBody(e.target.value)}
            style={{ flex: 1 }}
          />
        </div>
        <div className="spread" style={{ marginTop: 10 }}>
          <div className="pills">
            {VISIBILITIES.map((v) => (
              <button
                key={v.value}
                type="button"
                className={`pill ${visibility === v.value ? 'active' : ''}`}
                onClick={() => setVisibility(v.value)}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="flex">
            <span className="char-count">{body.length}/1000</span>
            <button className="btn btn-dark" type="submit" disabled={posting || !body.trim()}>
              {posting ? 'Posting…' : 'Post'}
            </button>
          </div>
        </div>
      </form>

      <div className="mt">
        {loading ? (
          <Spinner />
        ) : posts.length === 0 ? (
          <div className="card">
            <EmptyState>No posts yet — yours could be the first.</EmptyState>
          </div>
        ) : (
          posts.map((p) => <PostCard key={p.id} post={p} me={user} onChange={handleChange} />)
        )}
      </div>
    </div>
  );
}
