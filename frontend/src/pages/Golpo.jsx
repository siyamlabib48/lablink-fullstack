import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fileSrc } from '../api';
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

function CommentBlock({ comment, replies, onReply }) {
  const [showReply, setShowReply] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitReply(e) {
    e.preventDefault();
    if (!replyText.trim()) return;
    setBusy(true);
    try {
      await onReply(comment.id, replyText.trim());
      setReplyText('');
      setShowReply(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="comment">
      <b>{comment.author ? comment.author.full_name : 'Unknown'}</b>{' '}
      <span className="char-count">{timeAgo(comment.created_at)}</span>
      <br />
      {comment.body}
      {replies !== null && (
        <>
          <div>
            <button
              className="btn btn-sm"
              style={{ marginTop: 4, padding: '2px 8px' }}
              onClick={() => setShowReply((s) => !s)}
            >
              ↩ Reply
            </button>
          </div>
          {replies.length > 0 && (
            <div className="comment-replies">
              {replies.map((r) => (
                <CommentBlock key={r.id} comment={r} replies={null} onReply={onReply} />
              ))}
            </div>
          )}
          {showReply && (
            <form onSubmit={submitReply} className="chat-input-row" style={{ marginTop: 6 }}>
              <input
                className="input"
                placeholder="Write a reply…"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
              />
              <button className="btn btn-dark btn-sm" type="submit" disabled={busy}>
                Reply
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}

function PostCard({ post, me, onChange }) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const reactions = post.reactions || { like: 0, love: 0, care: 0, total: 0, mine: null };
  const comments = post.comments || [];
  const topLevel = comments.filter((c) => !c.parent_id);
  const repliesOf = (id) => comments.filter((c) => c.parent_id === id);

  async function reply(parentId, text) {
    try {
      await api.post(`/api/posts/${post.id}/comments`, { body: text, parent_id: parentId });
      onChange(null); // full reload so the thread re-renders
    } catch (err) {
      window.alert(err.message);
    }
  }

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
              {post.lab ? `Lab ${post.lab} · ` : ''}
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

      {post.image && <img className="post-image" src={fileSrc(post.image.src)} alt="" />}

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
        {topLevel.map((c) => (
          <CommentBlock key={c.id} comment={c} replies={repliesOf(c.id)} onReply={reply} />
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

const VISIBILITY_CAPTIONS = {
  academy: 'Everyone in the academy',
  batch: 'Everyone in my batch',
  lab: 'Only my lab',
  only_me: 'Only me',
};

export default function Golpo() {
  const { user } = useAuth();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [scope, setScope] = useState('everyone');
  const [sort, setSort] = useState('latest');
  const [showSupport, setShowSupport] = useState(true);
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState('batch');
  const [posting, setPosting] = useState(false);
  const [image, setImage] = useState(null); // uploaded file record
  const [uploading, setUploading] = useState(false);

  async function pickImage(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      setImage(await api.upload(file));
    } catch (err) {
      setError(err);
    } finally {
      setUploading(false);
    }
  }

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
      await api.post('/api/posts', {
        body: body.trim(),
        visibility,
        image_file_id: image ? image.id : undefined,
      });
      setBody('');
      setImage(null);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setPosting(false);
    }
  }

  const visiblePosts = posts
    .filter((p) => {
      if (scope === 'lab') return user.lab && p.lab === user.lab;
      if (scope === 'academy') return p.visibility === 'academy';
      return true;
    })
    .slice()
    .sort((a, b) => {
      if (sort === 'popular') {
        const diff = (b.reactions?.total || 0) - (a.reactions?.total || 0);
        if (diff !== 0) return diff;
      }
      return b.created_at.localeCompare(a.created_at);
    });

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
        <div className="eyebrow">The Open Wall</div>
        <h1>Golpo-Gujob</h1>
        <p className="sub">
          Stories, updates and small wins from every lab in your batch. Post a thought, a screenshot
          or a rumour worth sharing — classmates in your batch can react and reply.
        </p>
      </div>

      <ErrorBanner error={error} />

      {showSupport && (
        <div className="support-banner">
          <span>🧡</span>
          <span style={{ flex: 1 }}>
            Sharing something difficult? You are among classmates here — this wall is a place to be
            heard and supported, never judged. Golpo-Gujob is a peer community, not professional or
            medical help, so if you are struggling, please reach out to a trusted person or a
            qualified professional as well.
          </span>
          <button
            className="btn btn-sm"
            style={{ border: 'none', background: 'transparent', padding: 2 }}
            onClick={() => setShowSupport(false)}
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      <div className="spread" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
        <div className="tabs">
          <button className={scope === 'everyone' ? 'active' : ''} onClick={() => setScope('everyone')}>
            Everyone
          </button>
          {user.lab && (
            <button className={scope === 'lab' ? 'active' : ''} onClick={() => setScope('lab')}>
              Lab {user.lab} only
            </button>
          )}
          <button className={scope === 'academy' ? 'active' : ''} onClick={() => setScope('academy')}>
            Academy
          </button>
        </div>
        <div className="tabs">
          <button className={sort === 'latest' ? 'active' : ''} onClick={() => setSort('latest')}>
            Latest
          </button>
          <button className={sort === 'popular' ? 'active' : ''} onClick={() => setSort('popular')}>
            Popular
          </button>
        </div>
      </div>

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
        {image && (
          <div style={{ marginTop: 10 }}>
            <img className="post-image" src={fileSrc(image.src)} alt="" />
            <button type="button" className="btn btn-sm btn-danger" onClick={() => setImage(null)}>
              Remove image
            </button>
          </div>
        )}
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
            <label className="pill" style={{ cursor: 'pointer' }}>
              🖼 {uploading ? 'Uploading…' : 'Image'}
              <input type="file" accept="image/*" hidden onChange={pickImage} />
            </label>
          </div>
          <div className="flex">
            <span className="char-count">{body.length}/1000</span>
            <button className="btn btn-dark" type="submit" disabled={posting || !body.trim()}>
              {posting ? 'Posting…' : '➤ Post'}
            </button>
          </div>
        </div>
        <div className="char-count" style={{ marginTop: 6 }}>
          {VISIBILITY_CAPTIONS[visibility]}
        </div>
      </form>

      <div className="mt">
        {loading ? (
          <Spinner />
        ) : visiblePosts.length === 0 ? (
          <div className="card">
            <EmptyState>No posts here yet — yours could be the first.</EmptyState>
          </div>
        ) : (
          visiblePosts.map((p) => <PostCard key={p.id} post={p} me={user} onChange={handleChange} />)
        )}
      </div>
    </div>
  );
}
