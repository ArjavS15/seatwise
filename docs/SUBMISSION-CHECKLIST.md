# Submission checklist

The repository is complete and verified. This page lists the few steps that need a human,
because they involve your identity, your upload or your own words.

## Done in this repository

- [x] Application implemented (FastAPI + PostgreSQL backend, React + TypeScript frontend)
- [x] 153 backend tests, 78 frontend tests, 6 end-to-end tests — all executed, reports in
      `docs/test-reports/`
- [x] Docker images for backend and frontend, full `docker compose up` verified
- [x] README with setup, architecture, API contract, screenshots, limitations and
      **My AI Usage**
- [x] Requirements traceability matrix (`docs/requirements-matrix.md`)
- [x] Git history with visible red→green cycles and AI co-author trailers on all commits
- [x] Screenshots at 1440 / 768 / 375 px
- [x] `prompts/` populated with the tool's own saved conversation (see its README)

## Remaining — only you can do these

### 1. Refresh the conversation export right before submitting

The saved session in `prompts/` was copied part-way through the work. At the very end, copy the
current session again so the final messages are included:

```powershell
# Path pattern:
# C:\Users\arjav\.dsh\sessions\<workspace-folder>\session-<id>\session.v4.jsonl.zstd
```

Copy the `.zstd` file into `prompts/raw/` and, if you want a readable version, keep the
decompressed `.jsonl` next to it (see `prompts/README.md` for the one-line command).
Do not summarise or rewrite the conversation.

### 2. Choose how to hand in the repository

**Option A — public GitHub repository**

```bash
git remote add origin https://github.com/<your-username>/seatwise.git
git push -u origin main
```

Then submit the repository link.

**Option B — Git bundle (no public repository)**

```bash
git bundle create arjav-shah-seatwise.bundle --all
git bundle verify arjav-shah-seatwise.bundle
```

Upload the resulting `.bundle` file through the link in the assessment brief. The bundle
contains the full history, so it is equivalent to the repository. Regenerate it **after** the
final `prompts/` refresh and any last commit.

### 3. Review the words that will be attributed to you

- Read the **My AI Usage** section of `README.md` and edit it until every sentence is true and
  sounds like you. It currently describes the collaboration honestly; keep it that way.
- Read `docs/INTERVIEW-GUIDE.md` and do at least Drills 1–3 from `docs/OWNERSHIP-PLAN.md`.
  You will be asked to explain the booking transaction and the concurrency proof.
- Do not claim you wrote code you did not write. The commit trailers already state the AI's
  involvement; consistency is what makes the submission credible.

### 4. Before any real deployment

- [ ] Replace `SEED_ADMIN_PASSWORD` and `JWT_SECRET_KEY` in `.env` with generated values.
- [ ] Set `APP_ENV=production` (the app refuses a weak JWT secret in that mode).
- [ ] Point `CORS_ORIGINS` at the real frontend origin.
- [ ] Back up the database volume; rate-limit `/api/auth/*` and `/api/events/*/book` at the
      edge.

## Final pre-submission commands

```bash
git status                 # must be clean
git log --oneline | head   # history looks like the narrative in the README
docker compose ps          # optional: demo is healthy at localhost:8080
pytest -q                  # backend, from backend/
npm test                   # frontend, from frontend/
```
