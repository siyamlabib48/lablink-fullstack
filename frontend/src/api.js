// Thin fetch wrapper around the LabLink API.
// Base URL comes from VITE_API_URL; empty means "same origin" so the Vite
// dev proxy (/api -> http://localhost:4000) handles requests in development.

const BASE = import.meta.env.VITE_API_URL || '';
export const TOKEN_KEY = 'lablink_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (networkErr) {
    throw new Error('Could not reach the server. Is the backend running?');
  }

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const message =
      (data && data.error && data.error.message) ||
      (data && data.message) ||
      `Request failed (${res.status})`;
    const err = new Error(message);
    err.code = (data && data.error && data.error.code) || `HTTP_${res.status}`;
    err.status = res.status;
    throw err;
  }
  return data;
}

api.get = (path) => api(path);
api.post = (path, body) => api(path, { method: 'POST', body });
api.patch = (path, body) => api(path, { method: 'PATCH', body });
api.del = (path) => api(path, { method: 'DELETE' });

/** Upload one file (multipart). Returns the file record from /api/files. */
api.upload = async (file) => {
  const form = new FormData();
  form.append('file', file);
  const token = getToken();
  let res;
  try {
    res = await fetch(`${BASE}/api/files`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
  } catch {
    throw new Error('Could not reach the server. Is the backend running?');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data && data.error && data.error.message) || `Upload failed (${res.status})`);
  }
  return data.file;
};

/**
 * Turn an API file path (e.g. /api/files/<id>/content) into a browser URL.
 * The token rides as a query parameter because <img>/<a> cannot send the
 * Authorization header; the content route accepts it for this reason.
 */
export function fileSrc(src) {
  if (!src) return '';
  if (/^https?:\/\//.test(src)) return src;
  const token = getToken();
  const sep = src.includes('?') ? '&' : '?';
  return `${BASE}${src}${token ? `${sep}token=${encodeURIComponent(token)}` : ''}`;
}

export default api;
