# Decisions and assumptions

## Stack

| Suggested | Used | Why |
|---|---|---|
| Next.js | Vite, React, TypeScript; one Node 24 server that runs TypeScript directly | It is a private app that must work offline, so there is nothing to render on a server. One process is easier to run on a small VM. |
| PostgreSQL | SQLite built into Node, with numbered migrations in `server/migrations` | One person uses it. The whole database is one file to back up or move. All queries are in `server/`, so moving to Postgres stays possible. |
| Managed auth | Own accounts: email and password (scrypt, lockout, HttpOnly cookie), one-time invite links, admins and members with four access switches | A small team, and no third party holding the accounts. No email service, so admins send the links themselves. |
| Object storage | Private folder on the server, with a storage limit | Nothing extra to pay for. `server/files.ts` is the only file to change for a bucket. |
| Queue service | Jobs table in SQLite, two lanes (posting, everything else) | Survives restarts without another service. |

## How it behaves

- **Works offline.** Edits are saved on the device and sent later. If two devices change the same record, the newer edit wins. Earlier versions of a project's writing are kept.
- **AI only suggests.** Answers are checked against a schema on the server. Nothing is applied, sent or posted until she presses a button.
- **Her voice** comes only from what she adds under Profile, My voice. Her public profile is never presented as knowledge of her voice.
- **Approval is tied to the exact post.** It covers format, caption, files and cover. Change any of them and it won't go out until she approves again.
- **No double posts.** The database allows one live attempt per project. If Instagram's answer is lost, the app only checks; it doesn't resend.
- **Instagram section.** New reels are found by looking every 5 minutes, because Meta has no notification for them. A missing number is stored as missing. Sending, hiding and deleting need a button press; no job or agent can do them. Messages never go to the AI.
- **Numbers** come from Instagram or from her, and each shows its source and time. Comparisons use the middle value and say so when a group has fewer than 3 posts. No benchmarks are shown.
- **Samples** are real records marked as samples. They are left out of memos and can't be posted.
- **Lyrics are private** and never sent to AI. Rights notes are her own record; the app doesn't judge rights.
- **Recordings go to Deepgram** with training opted out, and are transcribed by themselves on upload. Song titles and names are sent as spelling hints.
- **Spending** is estimated from published prices, reserved before each request and stopped at the monthly limit.

## Assumptions to check with her

- The pillars Music, Lifestyle and Drama come from her public bio, as do the media kit's email, city and offers. They live in `seed.json`, which stays out of git; `seed.example.json` shows its shape.
- Money is in rupees, the year for earnings starts on 1 April, and times are India time.
- One person uses it, so there are no roles.
- The media kit is off until she turns it on.

## Look (redone 26 December 2026)

The first design (coloured pages, mixed-script titles, a keyboard for navigation) was rejected. The app now uses a plain sidebar on computers and a bottom tab bar on phones, English section names, white panels on a light grey ground, one berry accent and one typeface (Instrument Sans). Home is a dashboard. A Hindi font file is still included, and only loads when a transcript or caption contains Hindi.

## Agents (26 December 2026)

Nine agents (`server/agents.ts`) and a chat called Ask read her records and leave `suggestion` records or, for What's working, Audience feedback and Dos and don'ts, a `report`. The server never applies one: accepting happens on her device, with undo. There is no action for publishing, and approved posts are never rescheduled.

- The model sees short labels (P1, D1) instead of ids. Suggestions that point at something it wasn't shown, or have past dates, are dropped.
- Late payments and deadlines are worked out in code. If nothing is due, no AI is used.
- They run by themselves only when she switches them on, once a day after 4am. They share the monthly writing limit and can be turned off under Settings.
- Samples, lyrics and the contact and email fields of deals are not sent to the model.
- Reports: the AI writes the point and cites labels; the evidence shown under it is copied from her records by the server. Points without valid evidence, or that contradict their numbers, are dropped. One report per agent per day.
- Posts are compared only with her own middle post, need three days to settle, and at least five are required. Feedback needs five comments. Usernames are not sent, and remarks about her looks or private life are left out.

## Thirty-six more tools (26 December 2026)

- They live as tabs inside the sections that already existed, not as new sections. `src/shelf.tsx` is the shared list and editor.
- Counted from her own numbers only: best times, posts worth remaking, winners, reviews, goals, rates. Best times need eight posts, and a day or time needs three before it is named. A winner is 1.5 times her middle post in its first week. The rate calculator's add-ons are starting points, and it says so.
- Pitch and range are measured in the browser (`src/pitch.ts`), against her own tuning. Nothing is sent. Meends and gamaks can read as out of tune.
- Covers, carousel slides and the review picture are drawn in the browser.
- Festival dates for 2027 are typed into `shared/dates.ts` and need new ones for 2028. Sources: marketholidays.in/central-government-holidays-2027 and samvat.in/festivals/2027. Holi differs: 22 March by panchang, 23 March on the government list.
- The calendar link (ICS) is read-only and one-way. Whoever has it can read her plans, so it is long, random and replaceable.
- Reminders use web push. The key pair is made on first use and the private half is stored encrypted. Each thing is said once.
- The contract reader and the money page say they aren't legal or tax advice.


## The look (December 2026)

- Dark teal frame, white panels on a cool canvas, teal, saffron, rose, blue and green for data. The five data colours were checked for colour-blind separation; saffron always has a visible label. Host Grotesk is used because it has a proper ₹.
- Her own post pictures are part of the charts: pinned to the day they went up, and placed on the reach and reaction map.
- `src/charts.tsx` has the chart shapes, `src/screens/Pulse.tsx` the panels built from Instagram numbers, `src/look.css` the theme.
- The follower "in and out" figures use Instagram's `follows_and_unfollows`: FOLLOWER is followed, NON_FOLLOWER is left. Checked against the daily gains, which add up to the same figure.

## Her first day, and life without Instagram (31 December 2026)

- Meta can block the app's access without signing it out. That is now said on Home, with the date of the last numbers. The old charts stay, below her work, under that date.
- Numbers can be read from a screenshot of a post's insights. The model copies the figures as written and the server turns 12.3K into 12300, so the model does no sums. She checks them before saving, and the picture is then deleted.
- What she enters for an Instagram post counts until Instagram sends something newer.
- First steps (phone, reminders, voice, first idea) are shown only to the owner, after the letter is opened, and tick themselves off.
- A brand counts as quiet after 5 days without a change while the deal is at Inquiry or Talking. The app drafts a message; she sends it herself.

## Money in rupees

- Everything on screen is in rupees. Google and Deepgram charge in dollars, so limits are stored in dollars and shown at the live rate, with the rate, its date and its source beside them.
- Rates come from open.er-api.com, then frankfurter.dev if that is down, every six hours. If both fail the last good rate stays. No key, and nothing about her is sent.
