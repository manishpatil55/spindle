# How it works

```
player ── reader ──▶ app/player.js ──▶ app/server.js ──▶ widgets on this computer
                          ▲                  │
 sound ── ears ───────────┘                  └──▶ relay (api/share.js) ──▶ READMEs and websites
```

- `src/` draws. It has no knowledge of where the music comes from and runs anywhere, including Vercel.
- `app/` runs on your computer: it reads the player and shows widgets on the desktop.
- `api/` is the website's side. `public/` is what browsers load.
- The only dependency is `jpeg-js`. Node 22 or later, ES modules, no build step.

## A moment of music

```js
{ state: 'playing' | 'paused' | 'last' | 'off',
  title, artist, album,
  art,        // address of the cover, or null
  url,        // page for the song, or null
  duration, progress, // milliseconds; duration is 0 when unknown
  playedAt,   // milliseconds since 1970, for songs that are over
  app,        // 'spotify', 'music', ... lower case
  tempo, energy }     // beats per minute and 0 to 1, when the app has heard the song
```

A **source** is anything with `now()`, `recent(count)`, `top(count)` and `cover(art)`, all async.
`src/spotify.js`, `src/demo.js` and `app/player.js` are sources. A source that cannot answer throws
an error with `code` and `fix`.

## Readers

A reader is a program that prints one line of JSON whenever something changes, and stops when its
input closes:

```json
{"state":"playing","title":"","artist":"","album":"","app":"com.spotify.client","player":"Spotify","progress_ms":0,"duration_ms":0,"cover":"<base64 JPEG, 300 px at most>"}
```

`state` is `playing`, `paused` or `off`. `cover` is left out until it is known. Of several
players a reader tells of the one with a song, as a video in front should not hide it, and of
Spotify when several play. `app/music.js` decides whether it is music: a known music player, or something that names its
album. Everything else counts as `off`. Nothing here can control a player. Readers: `app/mac/reader.pl`,
`app/windows/reader.ps1`, `app/linux/reader.js`.

## A Spotify account

`app/account.js` asks ListenBrainz (`src/listenbrainz.js`, free, only a name) or Spotify itself (`src/spotify.js`, needs
Premium) every few seconds what the account is playing, on any device, and reports it to
the `Player` like a second reader. A login from
the page uses PKCE, so there is no secret; `spindle connect-spotify` saves one login for the app and the website; `spotify.json` keeps the login, readable by this user only.

`Player` chooses between the two. What plays goes before what is paused, and when nothing plays the song heard
last is shown, paused or not. When both play, a Spotify login is shown before this computer. ListenBrainz is late
and does not notice a pause, so it is believed less:

- A song it repeats, up to ten minutes after this computer played it, is ignored.
- Spotify on this computer goes before it.
- It goes before another player on this computer only with a Spotify song that began after that player did, which
  proves that it is not one left over from a pause.

A song that does not play is drawn without a time or a progress line. The JSON still has its `progress_ms`.

With a user token of ListenBrainz, `app/diary.js` also sends what this computer's music players play there: what is on
now, and each song once it was heard for half its length or 4 minutes. Spotify is left out, since ListenBrainz follows
it itself, and so are browsers. Songs that cannot be sent wait in `diary.json`. Each song carries a mark of this
computer, so that `app/account.js` knows it when ListenBrainz tells of it, and keeps showing the reader's version, which has a position.
ListenBrainz has room for one song that is on, so while Spotify plays elsewhere the diary leaves that place to it.

## Ears

Something on the computer listens to its sound and sends sixteen levels, bass to treble, thirty
times a second. The bands are spaced evenly in pitch from 40 Hz to 16 kHz, and each level is the
band's loudness from 0 (−70 dB or less) to 1 (−10 dB or more). Never the sound itself. They
arrive as a reader line, `{"bands":[16 numbers]}`, or as a POST to `/api/sound` with the same body.
`src/ears.js` finds the tempo and the energy in them.

## On this computer

The app serves `http://127.0.0.1:7833`, for this computer only. Requests whose `Host` is not
`127.0.0.1:7833` or `localhost:7833` are refused, and so is any POST whose `Origin` is another site.

| Address | What it does |
|---|---|
| `GET /api/spotify`, `/api/now-playing`, `/api/themes`, `/api/health` | As on the website, for whatever is playing here |
| `GET /api/listen` | Server-sent events: `now` (as `/api/now-playing`), `sound` (16 numbers, 0 to 100), `desk` (list of desktop widgets), `bye` when the app stops. Pages ask for a WebSocket at the same address, through `public/listen.js`: a browser allows only six ordinary connections at once. Each message is `[name, value]` |
| `GET /api/app` | `{version, platform, player, desk, ears, share: {on, id, address}, account: {on, id, listenbrainz, writes, redirect, problem}}` |
| `POST /api/account` | `{id}`, a Spotify Client ID, starts a login and answers with the `address` to go to; Spotify comes back to `/callback`. `{listenbrainz}`, a name there, follows that instead. `{token}`, a user token there, also writes this computer's songs into it; an empty one ends that. `{on: false}` disconnects, and deletes the songs that account told about |
| `GET /api/desk` | The desktop widgets: `[{id, look, x, y, scale, front}]`. `look` is an address query such as `theme=dynamic&mode=dark` |
| `POST /api/desk` | `{look}` adds one, `{id, ...changes}` changes one, `{id, gone: true}` removes one. Answers with the list |
| `POST /api/share` | `{"on": true}` or `{"on": false}` |
| `POST /api/sound` | `{"bands": [16 numbers]}`. Answers 204 |
| `POST /api/quit` | `{}` stops the app |
| `GET /widget/?<look>` | One widget alone on a transparent page, kept up to date. For the desktop, streams and iframes |

## Sharing

With sharing on, the app sends each change to `POST /api/share` on the website. The secret stays on
the computer; the public id is made from it, so knowing the id does not let anyone write to it.

```json
{"secret": "…", "now": { a moment, without art }, "cover": "<base64 JPEG>", "recent": [moments]}
```

A README then uses `https://…/api/spotify?from=<id>&theme=dynamic`. The shared cover is at `/api/spotify?format=cover&from=<id>`.
`app/sharing.js` holds the on/off switch, `app/sharer.js` sends, and `src/share.js` is the website's side.

## Desktop widgets

On a Mac, `app/mac/Desk.swift` shows them. On Windows and Linux, `app/window.js` opens Edge or Chrome in a
window without tabs, at `/widget/?<look>&window=<id>`; that page closes itself when its widget is removed.

## Drawing a theme

A theme is one file in `src/themes/`. `draw(s)` returns SVG; `s` is a `Sheet` (`src/sheet.js`).
Pictures in a README can load nothing and run nothing, so motion is CSS worked out in advance:

- `s.along(share => css, steps)` follows the song from now to its end.
- `s.when(share, before, after)` changes when the song gets there. `s.reveal()` and `s.trace()` uncover and draw.
- `s.pulse(level => css, {band})` moves with the music: at the song's tempo in a README, and with the
  real sound on the desktop.
- `s.loop(keyframes, seconds)` is for everything else. Prefer lengths in `s.beat`.

Each returns the `class` and `style` of the tag it is written into, so one tag takes one of them. Nest
tags to combine. `src/squiggle.js` is Android's wavy progress line and `src/glow.js` its lit background. CSS transforms replace a `transform` attribute, so put position on a `<g>` outside.

## From song to song

`dynamic` is the default theme, also for an address without one. `public/wash.js` turns one drawing into the next on the desktop, in the gallery and in `<now-playing>`. A README only shows the new song when it is loaded again. The gallery shows what is playing; while nothing is, invented songs take turns.
