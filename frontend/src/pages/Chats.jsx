import React, { useEffect, useRef, useState } from 'react';
import { api, fileSrc } from '../api';
import { useAuth } from '../auth.jsx';
import { ErrorBanner, Spinner, EmptyState, formatDateTime, formatBytes } from '../ui.jsx';

export default function Chats() {
  const { user } = useAuth();
  const [rooms, setRooms] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const [attach, setAttach] = useState(null); // File chosen but not yet sent
  const scrollRef = useRef(null);
  const activeRef = useRef(null);
  activeRef.current = active;

  async function loadRooms() {
    try {
      const data = await api.get('/api/chats/rooms');
      const list = data.rooms || data;
      setRooms(list);
      if (!activeRef.current && list.length > 0) setActive(list[0].room_key);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingRooms(false);
    }
  }

  async function loadMessages(roomKey, { markRead = false } = {}) {
    try {
      const data = await api.get(`/api/chats/messages?room_key=${encodeURIComponent(roomKey)}`);
      if (activeRef.current !== roomKey) return;
      setMessages(data.messages || data);
      if (markRead) {
        await api.post('/api/chats/read', { room_key: roomKey }).catch(() => {});
        setRooms((rs) => rs.map((r) => (r.room_key === roomKey ? { ...r, unread: 0 } : r)));
      }
    } catch (err) {
      if (activeRef.current === roomKey) setError(err);
    } finally {
      if (activeRef.current === roomKey) setLoadingMsgs(false);
    }
  }

  useEffect(() => {
    loadRooms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!active) return;
    setLoadingMsgs(true);
    loadMessages(active, { markRead: true });
    const t = setInterval(() => loadMessages(active), 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  async function send(e) {
    e.preventDefault();
    if ((!draft.trim() && !attach) || !active) return;
    setSending(true);
    try {
      let attachmentFileId;
      if (attach) {
        const uploaded = await api.upload(attach);
        attachmentFileId = uploaded.id;
      }
      await api.post('/api/chats/messages', {
        room_key: active,
        body: draft.trim(),
        attachment_file_id: attachmentFileId,
      });
      setDraft('');
      setAttach(null);
      await loadMessages(active, { markRead: true });
    } catch (err) {
      setError(err);
    } finally {
      setSending(false);
    }
  }

  const activeRoom = rooms.find((r) => r.room_key === active);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Chats</h1>
        <p className="sub">Talk with your whole batch, or just your lab.</p>
      </div>

      <ErrorBanner error={error} />

      {loadingRooms ? (
        <Spinner />
      ) : rooms.length === 0 ? (
        <div className="card">
          <EmptyState>No chat rooms available yet.</EmptyState>
        </div>
      ) : (
        <div className="chat-layout">
          <div className="chat-rooms">
            {rooms.map((r) => (
              <button
                key={r.room_key}
                className={`chat-room-btn ${r.room_key === active ? 'active' : ''}`}
                onClick={() => setActive(r.room_key)}
              >
                <span>{r.kind === 'lab' ? '🔬' : '👥'}</span>
                {r.label}
                {r.unread > 0 && <span className="unread-badge">{r.unread}</span>}
              </button>
            ))}
          </div>

          <div className="card chat-pane">
            <div className="spread" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
              <b>{activeRoom ? activeRoom.label : 'Chat'}</b>
              <span className="char-count">Messages refresh automatically</span>
            </div>
            <div className="chat-messages" ref={scrollRef}>
              {loadingMsgs ? (
                <Spinner label="Loading messages…" />
              ) : messages.length === 0 ? (
                <EmptyState>No messages yet. Say assalamu alaikum!</EmptyState>
              ) : (
                messages.map((m) => {
                  const own = m.author && m.author.id === user.id;
                  return (
                    <div key={m.id} className={`msg ${own ? 'own' : ''}`}>
                      <div className="msg-meta">
                        {own ? 'You' : m.author ? m.author.full_name : 'Unknown'} ·{' '}
                        {formatDateTime(m.created_at)}
                      </div>
                      {m.body}
                      {m.attachment &&
                        (m.attachment.is_image ? (
                          <img
                            className="msg-image"
                            src={fileSrc(m.attachment.src)}
                            alt={m.attachment.name}
                          />
                        ) : (
                          <a className="attach-chip" href={fileSrc(m.attachment.src)}>
                            📎 {m.attachment.name} · {formatBytes(m.attachment.size_bytes)}
                          </a>
                        ))}
                    </div>
                  );
                })
              )}
            </div>
            {attach && (
              <div className="file-pick" style={{ marginTop: 8 }}>
                <span className="attach-chip">📎 {attach.name}</span>
                <button type="button" className="btn btn-sm btn-danger" onClick={() => setAttach(null)}>
                  Remove
                </button>
              </div>
            )}
            <form className="chat-input-row" onSubmit={send}>
              <label className="btn" style={{ cursor: 'pointer' }} title="Attach a file or image">
                📎
                <input
                  type="file"
                  hidden
                  onChange={(e) => {
                    setAttach(e.target.files && e.target.files[0] ? e.target.files[0] : null);
                    e.target.value = '';
                  }}
                />
              </label>
              <input
                className="input"
                placeholder={`Message ${activeRoom ? activeRoom.label : ''}…`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button className="btn btn-dark" type="submit" disabled={sending || (!draft.trim() && !attach)}>
                {sending ? 'Sending…' : 'Send'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
