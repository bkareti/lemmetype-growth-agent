# Background music for reels

Only tracks listed in `tracks.json` are ever used, so every reel has a recorded licence.
Drop the audio file here (mp3, m4a or wav) and add an entry:

```json
[
  {
    "file": "calm-focus.mp3",
    "title": "Calm Focus",
    "artist": "Some Artist",
    "source": "Pixabay Music",
    "url": "https://pixabay.com/music/...",
    "license": "Pixabay Content License",
    "attribution": null
  }
]
```

Use music whose licence allows use in social media videos (for example Pixabay Music).
Don't use commercial songs: Instagram and YouTube will mute or claim them.
If a licence requires credit, put the credit text in `attribution`; the agent adds it to
the YouTube description and the Instagram caption.
