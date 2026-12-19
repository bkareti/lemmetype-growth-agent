# Instagram setup (about 20 minutes, once)

The agent posts through Meta's official Instagram API. New Meta apps (from late October 2026) only
get **"API setup with Unified login"**. That's what this guide uses: host `graph.facebook.com`, with
a system-user token that doesn't expire by default. A free business portfolio is required.
A Facebook Page is not. Posting to your own account needs only Standard Access, so no App Review.
Docs: <https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login>

Meta renames dashboard buttons from time to time. If a label below doesn't match, look for the
nearest equivalent. `npm run ig:check` tells you whether the result works.

## 1. Make the Instagram account professional

In the Instagram app, go to Settings → Account type and tools → Switch to professional account.
Business or Creator both work.

## 1b. Put the App Store link in the bio (2 minutes)

Every caption says "Link in bio", so the bio link needs to point to the App Store.

1. Open App Store Connect, then **Apps → LemmeType → Analytics → Acquisition → Campaigns**.
   The page says "There isn't enough data to display campaigns." That's expected: a campaign
   only appears in the list after 5 people install from it.
2. Select the **+** next to **Campaigns**. The **Generate a Campaign Link** dialog opens.
3. For **Campaign**, type `lt-ig-bio`. Copy the **Campaign Link** it shows, which looks like
   `https://apps.apple.com/app/apple-store/id6836193229?pt=123456&ct=lt-ig-bio&mt=8`.
4. In Instagram, go to Edit profile → Links and paste that link.
5. Copy the number after `pt=` into `.env` as `APP_STORE_PROVIDER_TOKEN=123456`. The agent then
   adds it to every link it makes (YouTube descriptions, article links), so each post shows up as
   its own campaign once it reaches 5 installs.

You only need the dialog once. The agent builds the per-post links itself.

## 2. Business portfolio (free, no verification)

1. Go to <https://business.facebook.com> and create a business portfolio named LemmeType, if you
   don't have one yet.
2. In **Settings → Accounts → Instagram accounts**, select **+ Add** and log in as @Lemmetype_Global.
   If the login ends on a blank page or shows "Invalid code", try again in another browser or a
   private window. Meta has a known glitch here.
3. Your Meta app must belong to this portfolio. You already see the "API setup with Unified login"
   tab, which Meta only shows for apps owned by a portfolio, so this part is done.

## 3. Create the configuration

In the App Dashboard: **Use cases → Manage messaging & content on Instagram → Customize → API setup with Unified login**.

1. Under **1. Configure your app**, select **Create new configuration**. Keep: **General**,
   **System-user access token**, expiration **Never**, asset **Instagram account**.
2. Open the configuration preview → **Edit permissions**. Keep `instagram_basic`,
   `instagram_content_publish`, `instagram_manage_comments` (Phase 5) and `instagram_manage_messages`
   (Meta requires it). Add `instagram_manage_insights` (Phase 6). **Remove `ads_management` and
   `ads_read`**. The agent never touches ads, and no ad account is needed.
3. Save it, and select **Use this configuration** if it isn't already selected.
4. **Redirect URL**: the token generator doesn't use it. If Meta won't save without one, enter
   `https://www.lemmetype.com/` and select **Save**.

## 4. Generate the token

Under **2. Generate access tokens**:
1. Select **Add account** and invite @Lemmetype_Global as an **Instagram Tester**.
2. Accept the invite on **instagram.com in a browser** (the app doesn't show it): Settings →
   Website permissions → Apps and websites → **Tester Invites** → Accept.
3. Back in the dashboard, select **Generate token** on that account's row and complete the login.
   Pick your portfolio and @Lemmetype_Global, and skip the ad account.
4. **Copy the token right away. Meta shows it only once.** The account must be public.

Put it in `.env` (never anywhere else):

```
IG_LOGIN=unified
META_ACCESS_TOKEN=EAA...
```

Then run `npm run ig:check`. It prints the account id. Add that line too:

```
IG_BUSINESS_ACCOUNT_ID=1784...
```

## 5. Install the media link tool

```
brew install cloudflared
```

Instagram downloads each image or video from a public link while the post is created.
`npm run publish` serves just that day's files from your Mac through a temporary Cloudflare
link (`https://<random-words>.trycloudflare.com/<random>/poster-1.jpg`). It needs no account,
stores nothing in the cloud, and closes the link as soon as posting finishes.

## 6. Check everything (nothing gets posted)

```
npm run ig:check            # token, which account it can post to, posts left today
npm run ig:check -- --media # also has Instagram fetch a sample poster through the link (not posted)
```

## 7. Turn on posting

In `.env`:

```
PUBLISH_MODE=live
LIVE_PLATFORMS=instagram
```

Restart `npm run daily` (or `npm run dashboard`). The header now says "Live: approving posts to
Instagram", and the approve button reads **Approve & post to Instagram**: clicking it posts that
item right away and shows a "View on Instagram" link when it's done. Articles are never posted.
If a post fails, the card shows why and a "Post to Instagram now" button to retry.

## If the token stops working

A system-user token keeps working until you remove the app from the portfolio or move the
Instagram account to another portfolio. To replace it, generate a new one in step 4.
(Older apps that use `IG_LOGIN=instagram` get 60-day tokens. `npm run ig:refresh-token` renews those.)
