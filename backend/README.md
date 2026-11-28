# LabLink — Backend

Backend API for **LabLink**, the academy community platform
(Academy → Batch → Lab → Member): Golpo feed, work gallery with a
500 MB per-member quota, notices, batch/lab chat, friends with a
staff-approval rule, progress tracking and leaderboards, and member
administration (placement, roles, batches, reports).

Built with **Node.js + Express** (plain JavaScript). All business logic
talks to one pluggable dummy-database module, so the JSON store can be
swapped for MongoDB/PostgreSQL later without touching the routes.

## Setup

```bash
npm install
cp .env.example .env   # optional — sensible dev defaults exist
npm start              # http://localhost:4000
npm run dev            # same, with --watch reload
npm test               # node:test smoke suite (uses a throwaway temp DB)
```

Environment variables (see `.env.example`):

| Variable       | Default                  | Purpose                                  |
| -------------- | ------------------------ | ---------------------------------------- |
| `PORT`         | `4000`                   | HTTP port                                |
| `JWT_SECRET`   | `dev-secret` (dev only)  | Bearer-token signing secret              |
| `CORS_ORIGIN`  | `http://localhost:5173`  | Allowed frontend origin                  |
| `MOCK_DB_FILE` | `db/data.json`           | Dummy-DB data file location              |

## Demo accounts

All seed accounts share the password **`LabstoreDemo@2026`**
(bcrypt-hashed at boot; plain text never leaves the seed file).

| Email                      | Role               | Batch / Lab              |
| -------------------------- | ------------------ | ------------------------ |
| `owner@labstore.demo`      | Owner              | Freelancing Batch 8      |
| `coordinator@labstore.demo`| Coordinator        | Freelancing Batch 8      |
| `dedicated@labstore.demo`  | Dedicated Teacher  | Batch 8 · Lab A          |
| `teacher@labstore.demo`    | Class Teacher      | Batch 8 · Lab B          |
| `arif@labstore.demo`       | Student            | Batch 8 · Lab A          |
| `sumi@labstore.demo`       | Student            | Batch 8 · Lab A          |
| `rahim@labstore.demo`      | CR                 | Batch 8 · Lab B          |
| `pending@labstore.demo`    | Student (pending)  | — waiting for placement  |

Seed content mirrors the demo video: two batches (Freelancing Batch 8
with Labs A/B/C, AI Batch 2 with Lab Ai), Golpo posts, a published work,
batch + lab notices, Lab A chat messages, and two progress milestones.

## API overview

All routes live under `/api`, return JSON, and (except login/register)
need `Authorization: Bearer <token>`. Accounts with
`approval_status: 'pending'` can only use `GET /api/auth/me` until a
staff member places them. Errors always look like
`{ "error": { "code", "message", "details?" } }`.

| Area          | Endpoints |
| ------------- | --------- |
| Auth          | `POST /auth/register` · `POST /auth/login` · `GET /auth/me` |
| Batches       | `GET/POST /batches` · `PATCH/DELETE /batches/:id` (coordinator may delete own batch only when it has zero members, else `BATCH_NOT_EMPTY`) |
| Users         | `GET /users?search=&batch_id=` · `GET /users/:id` (privacy-filtered + `friendship_status`) · `PATCH /users/me` · `POST /users/:id/place` · `PATCH /users/:id/role` |
| Posts (Golpo) | `GET/POST /posts` · `DELETE /posts/:id` · `POST /posts/:id/react` (toggle) · `POST /posts/:id/comments` |
| Works         | `GET /works?view=all\|mine` · `POST /works` (500 MB quota → `QUOTA_EXCEEDED`) · `DELETE /works/:id` · `GET /works/quota` |
| Announcements | `GET/POST /announcements` · `POST /announcements/:id/read` (CR/ACR: own lab only) |
| Chats         | `GET /chats/rooms` · `GET /chats/messages?room_key=` · `POST /chats/messages` · `POST /chats/read` |
| Friends       | `POST /friends/request` · `GET /friends` (friends / incoming / outgoing / approval_queue) · `POST /friends/:id/approve\|reject\|accept\|decline` |
| Progress      | `GET /progress` · `POST /progress/:studentId/milestones` · `PATCH/DELETE /progress/milestones/:id` |
| Leaderboard   | `GET /leaderboard?scope=lab\|batch\|global` (global is owner-only) |
| Reports       | `POST /reports` · `GET /reports` (staff) · `PATCH /reports/:id` (owner/coordinator) |

Key rules, enforced in `src/access.js`:

- **Friend approval** — a student↔student request needs staff approval
  when the genders differ (or either is unknown). Approvers: the owner,
  the requester's batch coordinator, and the dedicated teacher of the
  requester's lab. Staff on either side skip approval entirely.
- **Privacy** — `email` defaults to *friends*, everything else to
  *academy*; `only_me` fields are visible only to the user and the owner.
- **Roles** — the owner can do everything; coordinators manage their own
  batch; dedicated teachers manage their own lab; CR/ACR may only post
  notices for their own lab (progress tracking belongs to the dedicated
  teacher, work review to the teachers).

## Project layout

```
server.js            entry point (loads .env, listens)
src/app.js           Express app factory (no listen — tests import it)
src/access.js        role / permission helpers
src/validate.js      input validation helpers
src/middleware.js    JWT auth, approval gate, error handler
src/passwords.js     boot-time bcrypt hashing of seed passwords
src/routes/*.js      one router per resource
db/mockDb.js         the pluggable dummy database (see below)
db/dummyData.json    seed data
db/data.json         live data file (created on first write, gitignored)
tests/smoke.test.js  end-to-end smoke tests
```

## Swapping the dummy DB for a real database

Every route and service reads/writes data **only** through
`db/mockDb.js`:

```js
const { db } = require('../db/mockDb');
const users = db.collection('users');
users.all();              // → array of docs
users.find(predFn);       // → matching docs
users.findOne(predFn);    // → doc | null
users.findById(id);       // → doc | null
users.insert(doc);        // → doc with id + created_at/updated_at
users.update(id, patch);  // → updated doc | null
users.remove(id);         // → boolean
```

To move to MongoDB or PostgreSQL before hosting:

1. Create the collections/tables from the shapes in `db/dummyData.json`.
2. Reimplement `db/mockDb.js` with the **same interface** on top of
   Mongoose / pg (make the methods async and `await` them at call
   sites, or keep a sync cache — the interface is the contract).
3. Point `MOCK_DB_FILE` away / delete the JSON store.

No route, validation, or permission code needs to change.
