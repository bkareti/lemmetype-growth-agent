# YouTube Shorts setup (about 15 minutes, once)

The agent uploads approved reels as Shorts through the official **YouTube Data API v3**. The
video goes straight from your Mac to YouTube, with no public link or cloud storage. It's free:
uploads have their own quota of 100 a day per project, and we use 1.
Docs: <https://developers.google.com/youtube/v3/docs/videos/insert>

Google renames console menus from time to time. If a label doesn't match, look for the nearest
one. `npm run yt:check` tells you whether the setup works.

## 1. Pick the channel

Use the YouTube channel you want the Shorts on. To give it its own name ("LemmeType") and keep it
separate from your personal channel, create a brand channel: youtube.com → your avatar →
Settings → **Add or manage your channel(s)** → **Create a channel**.

While you're there, add the App Store link to the channel. **Links in Shorts descriptions aren't
clickable**, so the channel link is what people tap. Go to YouTube Studio → Customization →
Profile → Links and add a campaign link named `lt-yt-channel` (make it the same way as
the Instagram bio link in `instagram-setup.md` step 1b).

## 2. Create a Google Cloud project (free)

1. Go to <https://console.cloud.google.com/>, select **New project**, and name it `lemmetype-growth`.
2. Open **APIs & Services → Library**, search for **YouTube Data API v3**, and select **Enable**.

## 3. Set up the consent screen

Open **Google Auth Platform** (shown as "OAuth consent screen" on older layouts):
1. **Branding**: app name `LemmeType Growth Agent`, plus your email as support and developer contact.
2. **Audience**: User type **External**. Then select **Publish app** so the status says
   **In production**. ⚠️ While it says "Testing", Google expires your sign-in every 7 days.
   You don't need Google's verification just to use your own channel.
3. **Data access**: add the scopes `.../auth/youtube.upload` and `.../auth/youtube.force-ssl`.

## 4. Create the client

**Clients → Create client** → application type **Desktop app**, name `growth-agent`. Copy the
**Client ID** and **Client secret** into `.env`:

```
YOUTUBE_OAUTH_CLIENT_ID=1234-abc.apps.googleusercontent.com
YOUTUBE_OAUTH_CLIENT_SECRET=GOCSPX-...
```

## 5. Sign in once

```
npm run yt:auth
```

Your browser opens. Pick the **LemmeType channel** (not your personal one if you have both).
Google will say "Google hasn't verified this app". That's expected for your own app: select
**Advanced → Go to LemmeType Growth Agent**, then allow access. The terminal prints a refresh
token. Put it in `.env`:

```
YOUTUBE_REFRESH_TOKEN=1//0g...
```

## 6. Check (read-only, nothing is uploaded)

```
npm run yt:check
```

It should print `Uploads will go to "LemmeType"`.

## 7. First live upload: only after we've agreed on it

Start with an **unlisted** upload, so only people with the link can see it:

In `.env` set `YOUTUBE_PRIVACY=unlisted` and `LIVE_PLATFORMS=instagram,youtube`, restart the
approval page, and approve a reel: it goes to Instagram and YouTube right away and the card shows
both links.
Check it in YouTube Studio. If Studio shows it **locked as private** (Google used to do that for
unverified API projects), tell me and we'll file YouTube's free API audit form.
Once it looks right, set `YOUTUBE_PRIVACY=public` for daily use.
