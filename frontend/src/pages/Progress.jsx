import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth, isStaff } from '../auth.jsx';
import { Avatar, ErrorBanner, Spinner, EmptyState } from '../ui.jsx';

const STATUSES = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
];

function MilestoneManager({ row, onReload }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const student = row.student || row;
  const milestones = row.milestones || [];

  async function add(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await api.post(`/api/progress/${student.id}/milestones`, { title: title.trim() });
      setTitle('');
      await onReload();
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(m, status) {
    try {
      await api.patch(`/api/progress/milestones/${m.id}`, { status });
      await onReload();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function remove(m) {
    if (!window.confirm(`Delete milestone "${m.title}"?`)) return;
    try {
      await api.del(`/api/progress/milestones/${m.id}`);
      await onReload();
    } catch (err) {
      window.alert(err.message);
    }
  }

  return (
    <div style={{ borderTop: '1px solid var(--line)', marginTop: 12, paddingTop: 12 }}>
      <div className="spread">
        <b>{student.full_name}</b>
        <span className="badge badge-green">{row.percent ?? 0}% complete</span>
      </div>
      <div className="percent-bar" style={{ margin: '10px 0' }}>
        <div className="percent-fill" style={{ width: `${row.percent ?? 0}%` }} />
      </div>
      {milestones.length === 0 && <EmptyState>No milestones yet.</EmptyState>}
      {milestones.map((m) => (
        <div className="row-item" key={m.id}>
          <div className="grow">
            <div className="row-title">{m.title}</div>
            <div className="row-sub">
              {STATUSES.find((s) => s.value === m.status)?.label || m.status}
            </div>
          </div>
          <select
            className="select status-select"
            value={m.status}
            onChange={(e) => setStatus(m, e.target.value)}
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <button className="btn btn-sm btn-danger" onClick={() => remove(m)}>
            ✕
          </button>
        </div>
      ))}
      <form className="chat-input-row" onSubmit={add}>
        <input
          className="input"
          placeholder="Add a milestone, e.g. Week 3 — landing page"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button className="btn btn-dark btn-sm" type="submit" disabled={busy}>
          + Add
        </button>
      </form>
    </div>
  );
}

function Leaderboard({ me }) {
  const [scope, setScope] = useState('lab');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function load(s) {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get(`/api/leaderboard?scope=${s}`);
      setRows(data.leaderboard || data.rows || data);
    } catch (err) {
      setRows([]);
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(scope);
  }, [scope]);

  const scopes = [
    { value: 'lab', label: 'My Lab' },
    { value: 'batch', label: 'Batch' },
    ...(me.staff_role === 'owner' ? [{ value: 'global', label: 'Global' }] : []),
  ];

  return (
    <div>
      <div className="spread" style={{ marginBottom: 10 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700 }}>Leaderboard</h3>
        <div className="tabs">
          {scopes.map((s) => (
            <button
              key={s.value}
              className={scope === s.value ? 'active' : ''}
              onClick={() => setScope(s.value)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <p className="small muted" style={{ marginBottom: 8 }}>
        Ranked by works uploaded. Deleted works don't count.
      </p>
      {error ? (
        <ErrorBanner error={error} />
      ) : loading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <EmptyState>No rankings yet.</EmptyState>
      ) : (
        rows.map((r, i) => {
          const u = r.user || r;
          return (
            <Link to={`/u/${u.id}`} className="rank-row" key={u.id}>
              <span className="rank-num">{i + 1}</span>
              <Avatar name={u.full_name} size={34} />
              <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                <span className="row-title" style={{ display: 'block' }}>
                  {u.full_name} {u.id === me.id && <span className="badge badge-amber">You</span>}
                </span>
                <span className="row-sub">{u.lab ? `Lab ${u.lab}` : 'No lab'}</span>
              </span>
              <b>{r.works_count ?? 0}</b>
              <span className="char-count">works</span>
            </Link>
          );
        })
      )}
    </div>
  );
}

export default function Progress() {
  const { user } = useAuth();
  const staff = isStaff(user);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  async function load() {
    try {
      const data = await api.get('/api/progress');
      setRows(data.progress || data.rows || data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const myRow = !staff
    ? rows.find((r) => (r.student || r).id === user.id) || rows[0]
    : null;

  const visible = rows.filter((r) => {
    const s = r.student || r;
    return s.full_name && s.full_name.toLowerCase().includes(search.toLowerCase());
  });
  const selected = rows.find((r) => (r.student || r).id === selectedId);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Progress &amp; Ranks</h1>
        <p className="sub">Milestones per student, and who is shipping the most work.</p>
      </div>

      <ErrorBanner error={error} />

      <div className="card">
        <div className="progress-split">
          <div className="progress-panel">
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Progress</h3>
            <p className="small muted" style={{ marginBottom: 10 }}>
              {staff
                ? 'Add milestones per student and mark them off as work lands.'
                : 'Your milestones, set by your dedicated teacher.'}
            </p>
            {loading ? (
              <Spinner />
            ) : staff ? (
              <>
                <input
                  className="input"
                  placeholder="Search a student by name or email…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ marginBottom: 6 }}
                />
                {visible.length === 0 && <EmptyState>No students in your scope.</EmptyState>}
                {visible.map((r) => {
                  const s = r.student || r;
                  const open = selectedId === s.id;
                  return (
                    <div key={s.id}>
                      <button
                        className="row-item"
                        style={{
                          width: '100%',
                          background: 'none',
                          border: 'none',
                          borderBottom: '1px solid var(--line)',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                        onClick={() => setSelectedId(open ? null : s.id)}
                      >
                        <Avatar name={s.full_name} size={36} />
                        <span className="grow">
                          <span className="row-title" style={{ display: 'block' }}>
                            {s.full_name}
                          </span>
                          <span className="row-sub">
                            {s.lab ? `Lab ${s.lab}` : 'No lab'} · {(r.milestones || []).length}{' '}
                            milestones
                          </span>
                        </span>
                        <b>{r.percent ?? 0}%</b>
                      </button>
                      {open && selected && <MilestoneManager row={selected} onReload={load} />}
                    </div>
                  );
                })}
              </>
            ) : myRow ? (
              <>
                <div className="spread">
                  <b>{(myRow.student || myRow).full_name}</b>
                  <span className="badge badge-green">{myRow.percent ?? 0}% complete</span>
                </div>
                <div className="percent-bar" style={{ margin: '12px 0' }}>
                  <div className="percent-fill" style={{ width: `${myRow.percent ?? 0}%` }} />
                </div>
                {(myRow.milestones || []).length === 0 && (
                  <EmptyState>No milestones yet — your teacher will add them.</EmptyState>
                )}
                {(myRow.milestones || []).map((m) => (
                  <div className="row-item" key={m.id}>
                    <div className="grow">
                      <div className="row-title">{m.title}</div>
                    </div>
                    <span
                      className={`badge ${
                        m.status === 'completed'
                          ? 'badge-green'
                          : m.status === 'in_progress'
                            ? 'badge-amber'
                            : ''
                      }`}
                    >
                      {STATUSES.find((s) => s.value === m.status)?.label || m.status}
                    </span>
                  </div>
                ))}
              </>
            ) : (
              <EmptyState>No progress data yet.</EmptyState>
            )}
          </div>

          <div className="progress-panel">
            <Leaderboard me={user} />
          </div>
        </div>
      </div>
    </div>
  );
}
