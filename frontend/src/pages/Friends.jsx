import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { roleLabel } from '../auth.jsx';
import { Avatar, ErrorBanner, Spinner, EmptyState } from '../ui.jsx';

function PersonRow({ person, children }) {
  if (!person) return null;
  return (
    <div className="row-item">
      <Avatar name={person.full_name} size={38} />
      <div className="grow">
        <Link to={`/u/${person.id}`} className="row-title" style={{ display: 'block' }}>
          {person.full_name}
        </Link>
        <div className="row-sub">
          {roleLabel(person.staff_role)}
          {person.lab ? ` · Lab ${person.lab}` : ''}
        </div>
      </div>
      {children}
    </div>
  );
}

export default function Friends() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  async function load() {
    try {
      const d = await api.get('/api/friends');
      setData({
        friends: d.friends || [],
        incoming: d.incoming || [],
        outgoing: d.outgoing || [],
        approval_queue: d.approval_queue || [],
      });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function act(id, action) {
    try {
      await api.post(`/api/friends/${id}/${action}`);
      await load();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function doSearch(e) {
    e.preventDefault();
    setSearching(true);
    try {
      const d = await api.get(`/api/users?search=${encodeURIComponent(search.trim())}`);
      setResults(d.users || d);
    } catch (err) {
      setError(err);
    } finally {
      setSearching(false);
    }
  }

  if (loading) return <Spinner />;

  const { friends, incoming, outgoing, approval_queue } = data;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Friends</h1>
        <p className="sub">Classmates you are connected with across the academy.</p>
      </div>

      <ErrorBanner error={error} />

      {approval_queue.length > 0 && (
        <div className="card">
          <h3>Friend approvals waiting for you</h3>
          <p className="small muted" style={{ marginBottom: 6 }}>
            Requests between students of different genders need a staff decision — the requester's
            dedicated teacher or the batch coordinator.
          </p>
          {approval_queue.map((r) => (
            <div className="row-item" key={r.id}>
              <Avatar name={r.from ? r.from.full_name : '?'} size={38} />
              <div className="grow">
                <div className="row-title">
                  {r.from ? r.from.full_name : '?'} → {r.to ? r.to.full_name : '?'}
                </div>
                <div className="row-sub">{r.note || 'No note'} </div>
              </div>
              <button className="btn btn-sm btn-dark" onClick={() => act(r.id, 'approve')}>
                Approve
              </button>
              <button className="btn btn-sm btn-danger" onClick={() => act(r.id, 'reject')}>
                Reject
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h3>Friend requests</h3>
        {incoming.length === 0 && outgoing.length === 0 && (
          <EmptyState>No pending requests.</EmptyState>
        )}
        {incoming.map((r) => (
          <PersonRow key={r.id} person={r.from}>
            <span className="flex">
              <button className="btn btn-sm btn-dark" onClick={() => act(r.id, 'accept')}>
                Accept
              </button>
              <button className="btn btn-sm" onClick={() => act(r.id, 'decline')}>
                Decline
              </button>
            </span>
          </PersonRow>
        ))}
        {outgoing.map((r) => (
          <PersonRow key={r.id} person={r.to}>
            <span className="badge badge-amber">
              {r.status === 'pending_approval' ? 'Waiting for staff approval' : 'Request sent'}
            </span>
          </PersonRow>
        ))}
      </div>

      <div className="card">
        <h3>Your friends ({friends.length})</h3>
        {friends.length === 0 ? (
          <EmptyState>No friends yet — find people below and send a request.</EmptyState>
        ) : (
          friends.map((f) => (
            <PersonRow key={f.id} person={f}>
              <button className="btn btn-sm" onClick={() => navigate(`/u/${f.id}`)}>
                View profile
              </button>
            </PersonRow>
          ))
        )}
      </div>

      <div className="card">
        <h3>Find people</h3>
        <form className="chat-input-row" onSubmit={doSearch} style={{ marginTop: 0 }}>
          <input
            className="input"
            placeholder="Search members by name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button className="btn btn-dark" type="submit" disabled={searching}>
            {searching ? 'Searching…' : 'Search'}
          </button>
        </form>
        {results.map((p) => (
          <PersonRow key={p.id} person={p}>
            <button className="btn btn-sm" onClick={() => navigate(`/u/${p.id}`)}>
              View profile
            </button>
          </PersonRow>
        ))}
      </div>
    </div>
  );
}
