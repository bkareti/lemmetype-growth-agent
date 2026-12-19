# Screen recordings for reels

Record these on your iPhone. Each one plays inside the animated phone in the middle of a reel. The
reel adds the hook, captions ("You say" / "LemmeType writes") and the end card around it. A reel
whose recording is missing uses the drawn demo instead, so you can add these one at a time.

## Before you record

- **Portrait**, light mode, Do Not Disturb on (no notifications popping in).
- Use **Notes** (or the LemmeType app itself) as the place the text lands. Avoid WhatsApp, Slack
  or other branded apps, and anything personal on screen (names, numbers, chats).
- Add Screen Recording to Control Center: Settings → Control Center → Screen Recording.
- Start the recording, wait **2 seconds**, do the action, wait **2 seconds** after the text
  appears, then stop. Sound isn't used, so the mic setting doesn't matter.
- Speak naturally, with the ums. The messier the "before", the better the reel.
- Each clip: **8 to 15 seconds**.
- AirDrop to the Mac, rename exactly as below, put it in `public/screens/`.

## The shot list

| # | File name | What to do | What to say |
|---|-----------|------------|-------------|
| 1 | `clean-mode.mp4` | Clean mode on. Start dictating (Action Button or the app), speak, let the text land in Notes. | "Um, so hi team, the deck is uh ready. Let's review at 5, no wait, 6." |
| 2 | `telugu-cloud.mp4` | Cloud mode on, Telugu. Speak, let the English text land. | "రేపు meeting ని 3 కి move చేద్దామా?" |
| 3 | `tone-switch.mp4` | Dictate once with tone on Casual, then switch to Professional and show the rewrite. | "hey can you send me the report by tonight" |
| 4 | `action-button.mp4` | From the Home Screen: press the Action Button, dictate a short note, show it saved. | "Remind me to call the bank tomorrow morning." |
| 5 | `hindi-cloud.mp4` (optional) | Cloud mode on, Hindi. | "कल की meeting 4 बजे कर देते हैं, ठीक है?" |
| 6 | `kannada-cloud.mp4` (optional) | Cloud mode on, Kannada. | "ನಾಳೆ meeting ಅನ್ನು 3 ಗಂಟೆಗೆ shift ಮಾಡೋಣ" |

## The caption file (needed for `npm run daily`)

Next to each recording, add a small text file with the same name and `.json`, holding exactly
what you said and what LemmeType wrote in that recording. Put [brackets] around the words Clean
mode dropped:

`public/screens/clean-mode.json`
```json
{ "spoken": "[Um,] [so] hi team, the deck is [uh] ready. Let's review at [5,] [no] [wait,] 6.", "written": "Hi team, the deck is ready. Let's review at 6." }
```

Optional: `"startSec": 1.5` skips the start of the clip, `"seconds": 10` sets how long it plays.

`npm run daily` uses a recording only when its `.json` is there, so the reel's captions always
match what the app really did. It picks the recording that fits the day's idea (Clean mode,
Telugu/Kannada/Hindi Cloud mode, tone, Action Button); other days use the drawn demo. If you'd
rather, send me what the app wrote and I'll write the `.json` for you.

## Make the reels

```
npm run samples
```

It renders `outbox/_samples/reel-clean.mp4` and `reel-telugu.mp4`, using your recordings when
they're in `public/screens/`, and prints which ones it used.
