'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { requireAuth, requireApproved, notFound, errorHandler } = require('./middleware');
const { ensurePasswordsHashed } = require('./passwords');

// Seed passwords arrive in plain text from dummyData.json — hash them
// into memory (and the persisted data file) before serving anything.
ensurePasswordsHashed();

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'lablink-backend' });
});

// Auth routes manage their own auth (login/register are public,
// /auth/me only needs a valid token — pending users included).
app.use('/api/auth', require('./routes/auth'));

// Everything below requires a logged-in AND approved account.
const guard = [requireAuth, requireApproved];
app.use('/api/batches', ...guard, require('./routes/batches'));
app.use('/api/users', ...guard, require('./routes/users'));
app.use('/api/posts', ...guard, require('./routes/posts'));
app.use('/api/works', ...guard, require('./routes/works'));
app.use('/api/announcements', ...guard, require('./routes/announcements'));
app.use('/api/chats', ...guard, require('./routes/chats'));
app.use('/api/friends', ...guard, require('./routes/friends'));
app.use('/api/progress', ...guard, require('./routes/progress'));
app.use('/api/leaderboard', ...guard, require('./routes/progress').leaderboard);
app.use('/api/reports', ...guard, require('./routes/reports'));
app.use('/api/notifications', ...guard, require('./routes/notifications'));
// Files routes carry their own guards (the content route also accepts a
// ?token= query parameter so browsers can load images directly).
app.use('/api/files', require('./routes/files'));

// Serve the built frontend (frontend/dist) from this same server when it
// exists — one origin for the whole app, handy for demos and simple
// hosting. In development the Vite dev server serves the UI instead and
// this block is inert. Unknown non-API paths fall back to index.html so
// client-side routing works on refresh/deep links.
const distDir = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
