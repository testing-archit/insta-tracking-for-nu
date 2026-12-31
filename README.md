# Avni's Studio

A private web app for one creator: ideas, projects, recordings, calendar, posting, results, brand deals and singing practice. Why it is built this way: [PROJECT_DECISIONS.md](PROJECT_DECISIONS.md).

## Run it here

Needs Node 24 and ffmpeg (with libass, for burned-in subtitles).

    npm install
    cp .env.example .env      # then fill in the keys
    npm run build && npm start

Say who the first admins are: copy `seed.example.admins.json` to `seed.admins.json`, or set `ADMIN_EMAILS` in the environment. The one marked `owner` is the creator (with `ADMIN_EMAILS`, the first). On first start each gets a one-time link in `data/invite.txt` to choose a password. The database is created and updated by itself on start; there is no separate setup.

| Command | Does |
|---|---|
| `npm run dev` | live-reloading client; run `npm start` beside it |
| `npm test` | server tests, with stand-ins for Instagram and AI (no keys, no cost) |
| `npm run test:ui` | browser tests in Chrome, six parts at once; add names to run some, e.g. `create plan`. Needs a build first |
| `npm run letters` | names of the letters that are waiting or opened, never the words |
| `npm run backup` | backup now into `data/backups` (one is made every night; 14 are kept) |
| `npm run link -- you@example.com` | new password link for someone on the team, for when no admin can sign in |

Settings are explained in [.env.example](.env.example); Instagram in [docs/INSTAGRAM.md](docs/INSTAGRAM.md).

## People

Everyone signs in with their own email and password. Admins invite people under **Team**: the app makes a link, and the admin sends it (the app sends no email). Links work once, for 7 days.

- **Admins** can do everything.
- **Team members** work on ideas, projects, recordings, music and the calendar, and see results. Posting, comments and messages, brands and money, and agents are each off until an admin switches them on. The server checks this on every request, and records someone may not see are never sent to their device.
- The owner can't be removed or made a member. Only the owner gets the letter.
- The sign-in page shows the connected Instagram account's profile photo. It is the only thing visible without signing in, apart from the media kit once that is made public.

`seed.admins.json` is private: it is ignored by git and only read when an account doesn't exist yet.

## The letter

Put your words in `letter.txt` in the data folder. An envelope appears on her first screen, and only for her account. No file, no envelope.

More letters can wait for a day or a milestone. Put each in a `letters` folder inside the data folder, and let the file name say when it opens:

| File | Opens |
|---|---|
| `letters/2027-05-14.txt` | on that day, India time, or the next time she opens the app |
| `letters/followers-10000.txt` | once Instagram's follower count has reached that number |

    docker compose exec avni mkdir -p /data/letters
    docker compose cp 2027-05-14.txt avni:/data/letters/2027-05-14.txt
    docker compose exec avni npm run letters

The last command lists the file names and whether each is waiting, opened or misnamed, never the words. Letters she has opened stay under Profile, Your account. No other account can read them or see that one is waiting, and they're left out of downloads. Like `letter.txt`, they aren't in the nightly database backup, so keep your own copies. "Delete everything" removes them too.

## The New Year film

After the fireworks, and from Home until 7 January, the owner can tap through her year: posts, best post, followers, songs and brands from her own records, then anything in the `newyear` folder inside the data folder, a wish she seals for the year, and the letter. Slides with nothing to show are left out.

| File in `newyear/` | Used for |
|---|---|
| `1.jpg`, `2.jpg`… (jpg, png or webp, not HEIC) | photos, in the order of their names |
| `captions.txt` | one line for each photo, in the same order; an empty line means no caption |
| one `.m4a` or `.mp3` | the voice note |
| `lanterns.html` | a page of its own, linked from Home and Your account from midnight. One file with everything inside it, because it can load nothing else |

The wish opens on 31 December of its year. The app shows it to nobody before that, but it is in the database and its backups. The folder isn't in the backups, so keep your own copies.

## Where things are

    server/      app.ts routes, db.ts, files.ts, media.ts (ffmpeg), jobs.ts, instagram.ts, social.ts, publish.ts, work.ts
      ai/        provider.ts is the seam; gemini.ts and deepgram.ts are the services; tasks.ts holds the prompts
      migrations/  numbered SQL, applied in order
    shared/      record types and checks used by both sides, subtitle and edit-list formats, comparisons
    src/         store.ts (offline data and sync), screens/, ui.tsx, audio.ts (tanpura and pitch)
    test/, e2e/

## Going live

Every push and pull request is tested by [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml): types, server tests, browser tests, and a trial run of the image. A push to `main` that passes goes live by itself within a few minutes, and the last job fails if the live site isn't on that commit. If a test fails, nothing changes online.

GitHub does all the testing and building, because the server is small. The server only downloads the finished image. Beside `compose.yml` it holds three private files that are in neither git nor the image: `.env`, `seed.json` and `seed.admins.json`.

- **What is live:** `curl https://avni.architgupta.tech/api/health` shows the commit.
- **Go back:** on the server, add `TAG=<full commit id>` to `/srv/avni/.env` and run `sudo docker compose up -d` there. Remove the line and run it again to follow `main`. The database isn't rolled back.
- **Settings:** edit `/srv/avni/.env` on the server, then `sudo docker compose up -d`.
- **The server** is an Azure VM (Central India, 1 GB of memory and 2 GB of swap) on a student subscription. Its credit ends on 31 December 2027, and Azure stops the VM when it runs out. `ssh avni-azure` works only from the address allowed in the `avni-nsg` firewall.
- **Copied by hand:** `scp deploy/compose.yml avni-azure:/srv/avni/`, and `scp -r deploy/edge/. avni-azure:/srv/edge/` for HTTPS (Caddy) and updates (Watchtower). Then run `sudo docker compose up -d` in that folder. Start `edge` first on a new server, because it makes the network the app joins.
- **If the app moves,** change `SERVER` in the workflow too. Point DNS at the new server before adding a site to the Caddyfile: failed certificate tries are limited to five an hour.

## Put it on another machine

Any Linux machine with Docker, 1 GB of free memory or swap to spare, and an HTTPS proxy in front.

1. DNS: point an A record at the machine.
2. Copy the project over without `data`, `node_modules` and `.next`, and create `.env` there with `PUBLIC_URL=https://your.address` (`chmod 600 .env`).
3. `docker compose up -d --build`. It listens on 127.0.0.1:4170 only.
4. Caddy: `your.address { reverse_proxy 127.0.0.1:4170 }`. If Caddy runs in its own container without host networking, put both on one Docker network and use `avni:4170`.
5. `docker compose cp letter.txt avni:/data/letter.txt`
6. `docker compose exec avni cat /data/invite.txt` and send each admin their link.

Update: copy the new files and run step 3 again. Data is in the `avni-data` volume.

- **Backups:** nightly ones stay in the same volume. To keep an encrypted copy elsewhere, set the `BACKUP_` lines in `.env.example`, or download one under Profile, Safety, which is also where a backup is put back. `node server/index.ts unlock <file> <out>` opens one by hand. They hold the database; recordings only go along with `BACKUP_FILES=yes`. `/data/secret.key` is needed to keep the Instagram connection after a move; without it, connect again.
- **Moving:** stop the app, copy the whole data folder, start it there.
- **Cloud Run:** its disk is wiped on restart, so it doesn't suit this app as it is.
