import React from 'react';
import { api } from './api';

/** "Freelancing Course — Batch 8" → { course: 'Freelancing Course', name: 'Batch 8' } */
export function splitBatchName(full) {
  const parts = String(full || '').split('—').map((s) => s.trim());
  if (parts.length >= 2) return { course: parts.slice(0, -1).join(' — '), name: parts[parts.length - 1] };
  return { course: '', name: full || '' };
}

const LAB_COLORS = { A: '#6366f1', B: '#0d9488', C: '#f59e0b', Ai: '#ec4899' };
export function labColor(lab) {
  return LAB_COLORS[lab] || '#6366f1';
}

export function initials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export function Avatar({ name, size = 40 }) {
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.34) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function ErrorBanner({ error }) {
  if (!error) return null;
  return <div className="error-banner">{typeof error === 'string' ? error : error.message}</div>;
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="spinner-wrap">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ children }) {
  return <div className="empty-state">{children}</div>;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function timeAgo(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function formatDateTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const WORK_TYPES = {
  social_post: 'Social post',
  word_sheet: 'Word / Sheet',
  illustrator: 'Illustrator',
  wordpress: 'WordPress site',
  other: 'Other',
};

export const WORK_TYPE_ICONS = {
  social_post: '▣',
  word_sheet: '▤',
  illustrator: '✎',
  wordpress: '◎',
  other: '▢',
};

export function reportTarget(api, target_type, target_id) {
  const reason = window.prompt('Why are you reporting this?');
  if (reason === null) return Promise.resolve(false);
  return api
    .post('/api/reports', { target_type, target_id, reason: reason.trim() })
    .then(() => {
      window.alert('Report submitted. A staff member will review it.');
      return true;
    })
    .catch((err) => {
      window.alert(err.message);
      return false;
    });
}
