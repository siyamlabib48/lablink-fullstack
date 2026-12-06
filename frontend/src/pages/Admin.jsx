import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useAuth, roleLabel } from '../auth.jsx';
import { Avatar, ErrorBanner, Spinner, EmptyState, formatDateTime } from '../ui.jsx';

const ALL_ROLES = [
  { value: 'member', label: 'Student' },
  { value: 'cr', label: 'CR' },
  { value: 'acr', label: 'ACR' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'dedicated_teacher', label: 'Dedicated Teacher' },
  { value: 'coordinator', label: 'Coordinator' },
  { value: 'owner', label: 'Owner' },
];
const LIMITED_ROLES = ALL_ROLES.filter((r) => ['member', 'cr', 'acr'].includes(r.value));
const STATUSES = ['active', 'upcoming', 'archived'];

function BatchModal({ batch, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: batch ? batch.name : '',
    course: batch ? batch.course : '',
    description: batch ? batch.description || '' : '',
    status: batch ? batch.status || 'active' : 'active',
    labs: batch ? (batch.labs || []).join(', ') : 'A, B, C',
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload = {
      name: form.name.trim(),
      course: form.course.trim(),
      description: form.description.trim(),
      status: form.status,
      labs: form.labs
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean),
    };
    try {
      if (batch) await api.patch(`/api/batches/${batch.id}`, payload);
      else await api.post('/api/batches', payload);
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{batch ? 'Edit batch' : 'Create a batch'}</h3>
        <ErrorBanner error={error} />
        <form onSubmit={submit}>
          <div className="field">
            <label>Batch name</label>
            <input
              className="input"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Batch name — e.g. Freelancing Course — Batch 9"
            />
          </div>
          <div className="field">
            <label>Course name</label>
            <input
              className="input"
              required
              value={form.course}
              onChange={(e) => setForm({ ...form, course: e.target.value })}
              placeholder="Course name"
            />
          </div>
          <div className="field">
            <label>Description</label>
            <textarea
              className="textarea"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Short description"
            />
          </div>
          <div className="field">
            <label>Labs (comma separated)</label>
            <input
              className="input"
              value={form.labs}
              onChange={(e) => setForm({ ...form, labs: e.target.value })}
              placeholder="A, B, C"
            />
          </div>
          <div className="field">
            <label>Status</label>
            <select
              className="select"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s[0].toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-dark" disabled={busy}>
              {busy ? 'Saving…' : batch ? 'Save changes' : 'Create batch'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PendingRow({ person, batches, onPlaced }) {
  const [batchId, setBatchId] = useState(batches[0] ? batches[0].id : '');
  const batch = batches.find((b) => b.id === batchId) || batches[0];
  const labs = batch ? batch.labs || [] : [];
  const [lab, setLab] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (labs.length && !labs.includes(lab)) setLab(labs[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId]);

  async function place() {
    if (!batch) return;
    setBusy(true);
    try {
      await api.post(`/api/users/${person.id}/place`, { batch_id: batch.id, lab });
      onPlaced();
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row-item">
      <Avatar name={person.full_name} size={38} />
      <div className="grow">
        <div className="row-title">{person.full_name}</div>
        <div className="row-sub">{person.email || ''}</div>
      </div>
      <select
        className="select status-select"
        value={batch ? batch.id : ''}
        onChange={(e) => setBatchId(e.target.value)}
      >
        {batches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <select className="select status-select" value={lab} onChange={(e) => setLab(e.target.value)}>
        {labs.map((l) => (
          <option key={l} value={l}>
            Lab {l}
          </option>
        ))}
      </select>
      <button className="btn btn-sm btn-dark" onClick={place} disabled={busy || !batch}>
        {busy ? 'Placing…' : 'Place'}
      </button>
    </div>
  );
}

function MemberRow({ person, batches, me, onChanged }) {
  const batch = batches.find((b) => b.id === person.batch_id);
  const labs = batch ? batch.labs || [] : ['A', 'B', 'C'];
  const roleOptions = me.staff_role === 'owner' ? ALL_ROLES : LIMITED_ROLES;
  const currentRole = person.staff_role || 'member';
  const [busy, setBusy] = useState(false);

  async function changeLab(lab) {
    if (!person.batch_id) return;
    setBusy(true);
    try {
      await api.post(`/api/users/${person.id}/place`, { batch_id: person.batch_id, lab });
      onChanged();
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(role) {
    setBusy(true);
    try {
      await api.patch(`/api/users/${person.id}/role`, { staff_role: role });
      onChanged();
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row-item">
      <Avatar name={person.full_name} size={38} />
      <div className="grow">
        <div className="row-title">{person.full_name}</div>
        <div className="row-sub">
          {person.email || ''} · {batch ? batch.name : 'No batch'}
        </div>
      </div>
      <select
        className="select status-select"
        value={person.lab || ''}
        disabled={busy || !person.batch_id}
        onChange={(e) => changeLab(e.target.value)}
        title="Lab"
      >
        {!person.lab && <option value="">No lab</option>}
        {labs.map((l) => (
          <option key={l} value={l}>
            Lab {l}
          </option>
        ))}
      </select>
      <select
        className="select status-select"
        value={currentRole}
        disabled={busy || person.id === me.id}
        onChange={(e) => changeRole(e.target.value)}
        title="Role"
      >
        {!roleOptions.some((r) => r.value === currentRole) && (
          <option value={currentRole}>{roleLabel(currentRole)}</option>
        )}
        {roleOptions.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function Admin() {
  const { user: me } = useAuth();
  const [batches, setBatches] = useState([]);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [invites, setInvites] = useState([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [modalBatch, setModalBatch] = useState(undefined); // undefined=closed, null=create

  async function load() {
    try {
      const [b, u, r, inv] = await Promise.all([
        api.get('/api/batches'),
        api.get('/api/users'),
        api.get('/api/reports').catch(() => ({ reports: [] })),
        api.get('/api/users/invites').catch(() => ({ invites: [] })),
      ]);
      setBatches(b.batches || b);
      setUsers(u.users || u);
      setReports(r.reports || r);
      setInvites(inv.invites || inv);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  async function sendInvite(e) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviteBusy(true);
    setError(null);
    try {
      await api.post('/api/users/invites', { email: inviteEmail.trim() });
      setInviteEmail('');
      await load();
    } catch (err) {
      setError(err);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setInviteBusy(false);
    }
  }

  function inviteLink(invite) {
    return `${window.location.origin}${import.meta.env.BASE_URL}register?email=${encodeURIComponent(invite.email)}`;
  }

  useEffect(() => {
    load();
  }, []);

  const memberCounts = useMemo(() => {
    const counts = {};
    users.forEach((u) => {
      if (u.batch_id) counts[u.batch_id] = (counts[u.batch_id] || 0) + 1;
    });
    return counts;
  }, [users]);

  const pending = users.filter((u) => u.approval_status === 'pending');
  const members = users
    .filter((u) => u.approval_status !== 'pending')
    .filter((u) =>
      `${u.full_name} ${u.email || ''}`.toLowerCase().includes(search.toLowerCase())
    );

  async function deleteBatch(batch) {
    if (
      !window.confirm(
        `Delete batch "${batch.name}"? This cannot be undone.`
      )
    )
      return;
    setError(null);
    try {
      await api.del(`/api/batches/${batch.id}`);
      await load();
    } catch (err) {
      // e.g. 403 BATCH_NOT_EMPTY for coordinators deleting a batch with members
      setError(err);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function setReportStatus(report, status) {
    try {
      await api.patch(`/api/reports/${report.id}`, { status });
      await load();
    } catch (err) {
      window.alert(err.message);
    }
  }

  if (loading) return <Spinner />;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Manage</h1>
        <p className="sub">Batches, sign-up approvals, members and reports.</p>
      </div>

      <ErrorBanner error={error} />

      <div className="card">
        <div className="spread">
          <h3>Batches</h3>
          <button className="btn btn-dark btn-sm" onClick={() => setModalBatch(null)}>
            + Create batch
          </button>
        </div>
        {batches.length === 0 && <EmptyState>No batches yet.</EmptyState>}
        {batches.map((b) => (
          <div className="row-item" key={b.id}>
            <div className="grow">
              <div className="row-title">{b.name}</div>
              <div className="row-sub">
                {b.course} · Labs {(b.labs || []).join(', ')} · {memberCounts[b.id] || 0} members
              </div>
            </div>
            <span
              className={`badge ${b.status === 'active' ? 'badge-green' : b.status === 'archived' ? 'badge-red' : 'badge-amber'}`}
            >
              {b.status || 'active'}
            </span>
            <button className="btn btn-sm" onClick={() => setModalBatch(b)}>
              Edit
            </button>
            <button className="btn btn-sm btn-danger" onClick={() => deleteBatch(b)}>
              Delete
            </button>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Invite by email</h3>
        <form onSubmit={sendInvite} className="chat-input-row">
          <input
            className="input"
            type="email"
            placeholder="student@example.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
          />
          <button className="btn btn-dark" type="submit" disabled={inviteBusy || !inviteEmail.trim()}>
            {inviteBusy ? 'Inviting…' : 'Invite'}
          </button>
        </form>
        <p className="small muted" style={{ marginTop: 6 }}>
          Share the sign-up link with the student — when they register with this email, the invite
          is marked as registered.
        </p>
        {invites.length === 0 ? (
          <EmptyState>No invites yet.</EmptyState>
        ) : (
          invites.map((inv) => (
            <div className="row-item" key={inv.id}>
              <div className="grow">
                <div className="row-title">{inv.email}</div>
                <div className="row-sub">{inviteLink(inv)}</div>
              </div>
              <span className={`badge ${inv.status === 'registered' ? 'badge-green' : 'badge-amber'}`}>
                {inv.status}
              </span>
              <button
                className="btn btn-sm"
                onClick={() => navigator.clipboard && navigator.clipboard.writeText(inviteLink(inv))}
              >
                Copy link
              </button>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <h3>Waiting for a Batch ({pending.length})</h3>
        {pending.length === 0 ? (
          <EmptyState>No sign-ups waiting.</EmptyState>
        ) : (
          pending.map((p) => (
            <PendingRow key={p.id} person={p} batches={batches} onPlaced={load} />
          ))
        )}
      </div>

      <div className="card">
        <h3>Members directory</h3>
        <input
          className="input"
          placeholder="Search members by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ marginBottom: 6 }}
        />
        {members.length === 0 ? (
          <EmptyState>No members found.</EmptyState>
        ) : (
          members.map((p) => (
            <MemberRow key={p.id} person={p} batches={batches} me={me} onChanged={load} />
          ))
        )}
      </div>

      <div className="card">
        <h3>Reports ({reports.filter((r) => r.status === 'open' || r.status === 'pending').length} open)</h3>
        {reports.length === 0 ? (
          <EmptyState>No reports.</EmptyState>
        ) : (
          reports.map((r) => (
            <div className="row-item" key={r.id}>
              <div className="grow">
                <div className="row-title">
                  {r.target_type}: {r.target_title || r.target_id}
                </div>
                <div className="row-sub">
                  {r.reason || 'No reason given'}
                  {r.reporter ? ` · reported by ${r.reporter.full_name || r.reporter}` : ''} ·{' '}
                  {formatDateTime(r.created_at)}
                </div>
              </div>
              <span
                className={`badge ${
                  r.status === 'resolved'
                    ? 'badge-green'
                    : r.status === 'dismissed'
                      ? 'badge-red'
                      : 'badge-amber'
                }`}
              >
                {r.status || 'open'}
              </span>
              {(r.status === 'open' || r.status === 'pending' || !r.status) && (
                <>
                  <button className="btn btn-sm btn-dark" onClick={() => setReportStatus(r, 'resolved')}>
                    Resolve
                  </button>
                  <button className="btn btn-sm" onClick={() => setReportStatus(r, 'dismissed')}>
                    Dismiss
                  </button>
                </>
              )}
            </div>
          ))
        )}
      </div>

      {modalBatch !== undefined && (
        <BatchModal
          batch={modalBatch}
          onClose={() => setModalBatch(undefined)}
          onSaved={() => {
            setModalBatch(undefined);
            load();
          }}
        />
      )}
    </div>
  );
}
