# Avni's Studio

A private web app for one creator: ideas, projects, recordings, calendar, posting, results, brand deals and singing practice. Why it is built this way: [PROJECT_DECISIONS.md](PROJECT_DECISIONS.md).

## Run it here

Needs Node 24 and ffmpeg (with libass, for burned-in subtitles).

    npm install
    cp .env.example .env      # then fill in the keys
    npm run build && npm start

Open the one-time link in `data/invite.txt`. Whoever opens it first chooses the passcode. The database is created and updated by itself on start; there is no separate setup.

| Command | Does |
|---|---|
| `npm run dev` | live-reloading client; run `npm start` beside it |
| `npm test` | server tests, with stand-ins for Instagram and AI (no keys, no cost) |
| `npm run test:ui` | browser tests in Chrome, six parts at once; add names to run some, e.g. `create plan`. Needs a build first |
| `npm run backup` | backup now into `data/backups` (one is made every night; 14 are kept) |
| `npm run invite` | new invite link, for a forgotten passcode. Data stays |

Settings are explained in [.env.example](.env.example); Instagram in [docs/INSTAGRAM.md](docs/INSTAGRAM.md).

## The letter

Put your words in `letter.txt` in the data folder. An envelope appears on her first screen. No file, no envelope.

## Where things are

    server/      app.ts routes, db.ts, files.ts, media.ts (ffmpeg), jobs.ts, instagram.ts, social.ts, publish.ts, work.ts
      ai/        provider.ts is the seam; gemini.ts and deepgram.ts are the services; tasks.ts holds the prompts
      migrations/  numbered SQL, applied in order
    shared/      record types and checks used by both sides, subtitle and edit-list formats, comparisons
    src/         store.ts (offline data and sync), screens/, ui.tsx, audio.ts (tanpura and pitch)
    test/, e2e/

## Going live

Every push and pull request is tested by [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml): types, server tests, browser tests, and a trial run of the image. A push to `main` that passes goes live by itself within a few minutes, and the last job fails if the live site isn't on that commit. If a test fails, nothing changes online.

- **What is live:** `curl https://avni.architgupta.tech/api/health` shows the commit.
- **Go back:** on the server, add `TAG=<full commit id>` to `/srv/avni/.env` and run `sudo docker compose up -d` there. Remove the line and run it again to follow `main`. The database isn't rolled back.
- **Settings:** edit `/srv/avni/.env` on the server, then `sudo docker compose up -d`.
- `deploy/compose.yml` is copied to the server by hand: `scp deploy/compose.yml tiffin-relay:/srv/avni/`, then the same command.

## Put it on another machine

Any Linux machine with Docker, 1 GB of free memory or swap to spare, and an HTTPS proxy in front.

1. DNS: point an A record at the machine.
2. Copy the project over without `data`, `node_modules` and `dist`, and create `.env` there with `PUBLIC_URL=https://your.address` (`chmod 600 .env`).
3. `docker compose up -d --build`. It listens on 127.0.0.1:4170 only.
4. Caddy: `your.address { reverse_proxy 127.0.0.1:4170 }`. If Caddy runs in its own container without host networking, put both on one Docker network and use `avni:4170`.
5. `docker compose cp letter.txt avni:/data/letter.txt`
6. `docker compose exec avni cat /data/invite.txt` and send her that link.

Update: copy the new files and run step 3 again. Data is in the `avni-data` volume.

- **Backups:** nightly ones stay in the same volume, so copy `/data/backups` off the machine too. They hold the database, not recordings. `/data/secret.key` is needed to keep the Instagram connection after a move; without it, connect again.
- **Moving:** stop the app, copy the whole data folder, start it there.
- **Cloud Run:** its disk is wiped on restart, so it doesn't suit this app as it is.
