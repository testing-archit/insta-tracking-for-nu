# Connecting Instagram

Uses Meta's official **Instagram API with Unified Login**, the setup Meta recommends for new apps. No password is ever typed into this app. Facts below were read in Meta's docs on 26 December 2026: [get started](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started), [tokens](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/authentication), [troubleshooting](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/eligibility-and-troubleshooting).

## What you need

1. **A professional account.** In the Instagram app: Settings, Account type and tools, switch to Creator or Business. A Facebook Page isn't needed.
2. **The app online at an https address** (`PUBLIC_URL`). Meta sends people back to it, and fetches videos from it when posting.
3. **A Meta app owned by a business portfolio.** Open Use cases, **Manage messaging & content on Instagram**, Customize, **API setup with Unified login**. Without a portfolio that page doesn't appear.
   - **Configure your app:** open the configuration, Edit permissions, and add `instagram_manage_insights`. It isn't on by default. A token made before you added it doesn't have it, so generate a new one. Save `PUBLIC_URL/api/instagram/callback` as the Redirect URL.
   - Look at the token expiration in the configuration preview. "Never" saves reconnecting.
   - **Generate access tokens:** Add account invites the account as an Instagram tester. It is accepted on instagram.com under Settings, Website permissions, Apps and websites, Tester invites.
4. In `.env`: `META_APP_ID` and `META_APP_SECRET` (the Meta app's own, from App settings, Basic; not the Instagram ones) and `META_CONFIG_ID`. Restart.
5. In the app: Connect Instagram, on Home, at the foot of the sidebar (or under More on a phone), or in Profile, Settings.

**App Review:** not needed while the only accounts have a role on your own Meta app (Standard Access). It would be needed to connect other people's accounts.

## Trying it on localhost first

Under Generate access tokens, press **Generate token**. Put it in `.env` as `INSTAGRAM_TEST_TOKEN` and restart. The app connects by itself, once per token. Reading works this way, and so do replies, hiding, deleting and messages, which are real and visible on that account, so use your own test account; posting can't, because Instagram has to fetch the video from a web address. Remove the line before going online.

With only a token, Meta won't say which permissions it has, so the app tries each and switches off what gets refused. With the app ID and secret also set, it asks Meta directly.

The dashboard's API integration helper calls these tokens invalid. That is expected: it only understands tokens from the older Instagram Login.

## Permissions used

| Permission | For |
|---|---|
| `instagram_basic` | her profile and posts |
| `instagram_content_publish` | posting what she approves |
| `instagram_manage_insights` | views, reach, saves and so on. Add this one yourself |
| `instagram_manage_comments` | reading, answering, hiding and deleting comments, turning comments off for a post, and mentions |
| `instagram_manage_messages` | reading conversations and answering within 24 hours |

Meta's default configuration also asks for `ads_management` and `ads_read`. This app doesn't use them, and they can be taken out under Edit permissions.

## What the Instagram section shows

| Part | How it gets here | Limits set by Instagram |
|---|---|---|
| Profile, followers | once a day, and with Check now | past follower totals aren't shared, so the line starts on the day of connecting |
| Posts | the newest 300 at first, then a look every 5 minutes | Meta has no notification for a new post, so the app has to be running and looks for itself |
| Post numbers | every 6 hours; posts older than 60 days once a week | story numbers exist for 24 hours only |
| Account totals, daily reach | once a day, last 28 days against the 28 before | up to 48 hours behind |
| Age, gender, country, city, new followers | once a day | from 100 followers |
| Comments | when a post's comment count changes, or Get new comments (12 newest posts with comments, 50 each) | replies go to top-level comments only, not hidden ones |
| Tags | every hour | apps can't comment on posts she is only tagged in |
| @mentions in captions and comments | notifications only | story mentions aren't shared |
| Messages | every 5 minutes, or notifications | text only; answers within 24 hours of their last message; before App Review, only people with a role on the Meta app |

Anything Instagram doesn't send is shown as "Not available" or with Instagram's own reason, never as 0. If Meta says the app is calling too often, background checks stop for an hour.

Three more things can be sent, each by its own button: a new comment under one of her posts, a private message in answer to a comment (Instagram allows one for each comment, within seven days), and a saved reply dropped into any reply box to edit first.

"Sort comments" sends the words of comments to Gemini, without usernames, and files them as questions, song requests, praise, brands, unkind or spam. After the first time new ones are sorted as they arrive. Turn "Sorting comments" off under Settings, By feature, to stop it. "Read my best reels" fetches her ten most viewed reels through the API and transcribes the first seven seconds. Instagram doesn't share the video of reels that use its licensed music, so those are skipped.

Every reply, message, hide, delete and comment switch happens only when the button is pressed. Agents can suggest wording but can't send. Messages are never given to the AI. Comments are, without usernames, for reply suggestions and the feedback report.

Meta documents the list of conversations for its older setups, not specifically for Unified Login. If it is refused, the Messages tab shows the reason.

## Notifications (optional, online only)

Set `META_WEBHOOK_TOKEN` in `.env` to a phrase you make up. In the Meta app, under Webhooks for Instagram, use `PUBLIC_URL/api/instagram/webhook` and the same phrase, and subscribe to `comments`, `mentions` and `messages`. The app subscribes the account itself when it connects. The Meta app has to be live, and comments also need Advanced Access. Unsigned or wrongly signed notifications are refused.

## How it works

- Sign-in: `facebook.com/dialog/oauth` with `config_id` and a one-time `state`. The code is exchanged on the server at `graph.facebook.com/<version>/oauth/access_token`. Meta's Unified Login page leaves `redirect_uri` out of that call, while the login guide it links to requires it; the app sends it.
- The account comes from `/me/assigned_instagram_accounts`. If more than one was shared, the app asks for just one.
- All calls go to `graph.facebook.com` with the token in a header. `debug_token` is the one exception: Meta takes the token being checked in the address.

## Extras on a post

Each one is part of what she approves. Changing it cancels the approval. If Instagram refuses a post because of one, nothing goes out, the app says which extras it had, and it never tries again without them.

Read in Meta's reference for `POST /{ig-user}/media` on 31 December 2026. That page has no list of what works with which login, so "named for Unified Login" below means the docs say so outright. None of these has been tried on the real account yet.

| Extra | Sent as | What Meta says | Unified Login |
|---|---|---|---|
| Collaborators | `collaborators`, up to 3 names | reels, photos, and the carousel itself, not stories | not stated |
| Tagged people | `user_tags`, with a spot from 0 to 1 on photos, names only on reels | photos, reels, stories. Tags on carousel slides aren't described, so they are sent on each picture | not stated |
| Location | `location_id`, a Facebook Page with an address, found with `pages/search` | not on stories or slides | not stated, and the search may need a permission this app doesn't ask for. A Page number can be typed instead |
| Alt text | `alt_text`, up to 1,000 characters | photos and photo slides only, not reels or stories | not stated |
| Name for the sound | `audio_name` | reels with original sound, can be named once | not stated |
| Trial reel | `trial_params`, `MANUAL` or `SS_PERFORMANCE` | reels only. With `MANUAL`, sharing with everyone happens in the Instagram app; there is no API for it | changelog names Facebook Login and Instagram Login only |
| AI label | `is_ai_generated` | on the carousel itself, never on slides | only Facebook Login and Instagram Login are named |
| Cover from the video | `thumb_offset` in milliseconds | `cover_url` wins when both are sent, so only one is | not stated |
| First comment | `POST /{media}/comments` after the post is live | needs `instagram_manage_comments`. Commenting on your own new post isn't described | permission is named |

- **Carousels** take 2 to 20 slides.
- **First comment** is sent once. If Instagram refuses it, she can send it again. If the answer is lost, the app says to look at the post and won't send it again.
- **Pausing** keeps approvals. A post whose time passes during a pause waits until she picks: now, a new time, or cancel. Once Instagram has been told to publish, pausing can't call it back.
- **Paid partnership label:** Meta offers it to apps with Facebook Login only, so she adds it in the Instagram app.
- **Daily limit:** Meta's pages disagree, 50 in one place and 100 in another. The app reports whatever Instagram answers.

## What Instagram doesn't allow through its API

Deleting posts, commenting on posts she is only tagged in, story mentions, music from Instagram's library, filters, stickers and links in stories, and scheduling on Instagram's side. This app does its own scheduling, so the server must be running at posting time. For anything else, the review screen has a posting-by-hand checklist.

## Good to know

- How long the connection lasts is set in the Meta configuration. If it is about to end or breaks, Settings says so and offers Connect again.
- Disconnect removes the token from this app. To cut the access at Meta too, remove the app in Business settings, Integrations, Connected apps.
- Numbers can be up to 48 hours behind, and some need at least 100 followers.
- A post goes out only if it still matches what she approved. If Instagram doesn't answer at the last step, the app checks what happened and never sends it twice by itself.

## Numbers over time

| What | How often | Notes |
|---|---|---|
| Twelve numbers for each day (views, interactions, likes, comments, saves, shares, reposts, replies, people who reacted, profile visits, contact taps, link taps) plus reach, viewers and followers | the last 90 days on connecting, then the newest three days every 12 hours | Instagram's day starts at midnight in California |
| Views by format, views and reach by follower or not | once a day | last 28 days |
| Followed and left | once a day | last 28 days, from 100 followers |
| Age with gender, and who is reached or reacts compared with who follows | once a day | a group Instagram doesn't send is left out |
| Hours followers are online | once a day | averaged over up to 28 days, turned into India time |
| Stories | every hour while live | Instagram drops them after a day, so the numbers are kept here |

A number Instagram refuses shows as "Not available". Nothing is filled in with zeros.
