# LabLink — Full-Stack Academy Community Platform

A self-contained full-stack implementation of the LabLink/Labstore app shown in the
demo video: an academy community platform organised as **Academy → Batch → Lab → Member**.

## Structure

```
frontend/   React 18 + Vite SPA (all pages from the demo video)
backend/    Node.js + Express REST API with a pluggable dummy database
```

Frontend and backend are strictly separate root folders, each with its own
`package.json`, `.env.example` and README.

## Features (as shown in the video)

- **Auth & roles** — register (pending approval), login (JWT), roles: Owner,
  Coordinator, Dedicated Teacher, Teacher, CR, ACR, Student.
- **Golpo feed** — posts with Academy / Batch / Lab / Only-me visibility,
  Like/Love/Care reactions, comments, reports.
- **Work Gallery** — upload works, All/My works views, 500 MB per-member quota.
- **Notices** — batch & lab announcements (CR/ACR lab-only), read tracking.
- **Chats** — batch room + lab room, unread badges.
- **Friends** — friend requests with the academy's approval rule: different-gender
  student requests must be approved by the requester's Dedicated Teacher or the
  batch Coordinator before the recipient can accept.
- **Progress & Ranks** — staff-managed milestones per student with completion %,
  side-by-side Leaderboard (Lab / Batch / Global — global is Owner-only).
- **Admin / Manage** — batch create/edit/delete (a Coordinator cannot delete a
  batch that still has members), signup approval + lab placement, CR/ACR
  appointment, reports.
- **Profiles** — editable profile with per-field privacy (Academy / Friends / Only me),
  enforced server-side.

## Quick start

```bash
# 1) Backend (terminal 1)
cd backend
cp .env.example .env
npm install
npm start            # http://localhost:4000  (npm run dev for watch mode)
npm test             # 14 end-to-end smoke tests

# 2) Frontend (terminal 2)
cd frontend
cp .env.example .env
npm install
npm run dev          # http://localhost:5173 (proxies /api → :4000)
npm run build        # production bundle in frontend/dist
```

**Single-server mode:** after `npm run build` in `frontend/`, the backend also
serves the built app itself — restart the backend and open
http://localhost:4000 for the whole app (UI + API on one origin). This is the
easiest way to share a live demo link.

## Share a live link (deploy)

The repo ships a Render blueprint (`render.yaml`) — one free web service runs
the whole app (build compiles the frontend; the backend serves UI + API on a
single origin):

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/siyamlabib48/lablink-fullstack)

Pick the `fix/mobile-responsive-and-live` branch (or `main`) when deploying.
You get a permanent `https://lablink-fullstack.onrender.com` style link that
anyone can open and test. Any other Node host (Railway, a VPS) works the same
way: build the frontend, then `node backend/server.js` with `PORT` set.

## Demo accounts

All seeded accounts use the password **`LabstoreDemo@2026`**:

| Email | Role |
|---|---|
| owner@labstore.demo | Owner |
| coordinator@labstore.demo | Coordinator (Batch 8) |
| dedicated@labstore.demo | Dedicated Teacher (Lab A) |
| teacher@labstore.demo | Class Teacher (Lab B) |
| arif@labstore.demo | Student (Lab A) |
| sumi@labstore.demo | Student (Lab A) |
| rahim@labstore.demo | CR (Lab B) |
| pending@labstore.demo | Pending signup |

## Swapping the dummy database for a real one

The backend's only data layer is `backend/db/mockDb.js`. It exposes one small
interface — `db.collection(name)` with `all / find / findOne / findById / insert /
update / remove` — backed today by `backend/db/dummyData.json` (seed) persisted to
`backend/db/data.json`. To host with MongoDB or PostgreSQL, reimplement that single
module against your database with the same interface; no route or business-logic
code changes. See `backend/README.md` for details.
