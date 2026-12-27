# Spindle

Widgets that show what you're playing on Spotify, on your desktop, your website and your GitHub README. Play on your phone, your laptop or a speaker: Spindle follows your account, so the device doesn't matter. It also shows other players on your computer, such as Apple Music, TIDAL and VLC. It only shows your music: it never plays, pauses or skips anything.

<p>
<img src="docs/previews/dynamic.svg" width="49%" alt="The player of an Android phone, lit in the colours of the cover, with a wavy progress line">
<img src="docs/previews/vinyl.svg" width="49%" alt="A turntable whose needle crosses the record as the song plays">
<img src="docs/previews/morning.svg" width="49%" alt="A misty blue morning seen through a window, with a mug on the sill">
<img src="docs/previews/glass.svg" width="49%" alt="A frosted glass card in the style of Apple">
</p>

The first one, Pixel, is the default. It has the measures, the wave and the colours of the player on a Google phone. When the song changes, the new colours spread from the cover over the old ones.

Every moving part means something. The needle crosses the record in exactly the length of the song, the candle burns down by a mark a minute, and the train on the metro map reaches the last stop as the song ends. Colours come from the cover, so every song changes the look.

## Install

The first release is not out yet, so for now run Spindle from its code. You need [Node](https://nodejs.org) 22 or later, and on a Mac also Apple's command line tools (`xcode-select --install`).

```bash
git clone https://github.com/manishpatil55/spindle.git
cd spindle
npm install
node app/cli.js
```

Where this page says `spindle`, type `node app/cli.js` in that folder.

Once the first release is out, these will do it:

**Mac**

```bash
brew install manishpatil55/tap/spindle && spindle
```

**Windows**, in PowerShell

```powershell
irm https://raw.githubusercontent.com/manishpatil55/spindle/main/app/windows/install.ps1 | iex
```

**Linux**

```bash
brew install manishpatil55/tap/spindle && spindle
```

Without Homebrew, take the single file from the [releases](https://github.com/manishpatil55/spindle/releases).

Spindle opens a page with all the themes. Pick one, press **Put on desktop**, and drag it where you want it.

## Connect your Spotify

Music on your computer shows by itself, Spotify's app included. Only music does: videos, calls and podcasts are left out, and a song in a browser shows only if the site names its album. To see what plays on your phone or speaker too, connect your account in one of two ways. The page has the steps for both.

**With your own Spotify app.** Straight from [Spotify's API](https://developer.spotify.com/documentation/web-api), the moment a song starts. Since March 2026 Spotify [allows this](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security) only if the owner of the app has Premium. The owner can be a friend, who then adds you under User Management. Spotify ends every login after 6 months.

**Without Premium.** [ListenBrainz](https://listenbrainz.org) is a free, open music diary that follows your Spotify, and Spindle shows what it sees. Songs can show up late, there is no position in the song, and your ListenBrainz page is public. Spotify wants you to connect it there again every 6 months.

**Apple Music.** On your computer it shows by itself, like every other player there. To show it on your website and README too, connect ListenBrainz as above and choose **Add Apple Music from this computer** on Spindle's page. Spindle then adds what your music apps play to your ListenBrainz, except Spotify, which is there already. A song counts once half of it, or 4 minutes, has played. On an iPhone, use an app that sends Apple Music to ListenBrainz. Songs in a browser are not added.

**More than one player.** What plays is shown before what is paused, and Spotify when two play at once. When nothing plays, the song you heard last stays, without a time or a progress line.

## Update

From the code: `git pull`, then `npm install`. After the first release: `brew upgrade spindle` on a Mac. `spindle update` on Windows, or with the single file on Linux. Then run `spindle` again.

## Themes

There are 40, each in dark and light. Four look like the players of different Android phones:

<p>
<img src="docs/previews/dynamic.svg" width="49%" alt="Pixel">
<img src="docs/previews/nothing.svg" width="49%" alt="Nothing">
<img src="docs/previews/oneui.svg" width="29%" alt="One UI">
<img src="docs/previews/coloros.svg" width="24%" alt="ColorOS">
</p>

Some are quiet. The first four here come from the original cards of this project:

<p>
<img src="docs/previews/original.svg" width="52%" alt="README">
<img src="docs/previews/bars.svg" width="38%" alt="Wave">
<img src="docs/previews/gradient.svg" width="40%" alt="Gradient">
<img src="docs/previews/outline.svg" width="48%" alt="Simple">
<img src="docs/previews/waveform.svg" width="40%" alt="Waveform">
<img src="docs/previews/frost.svg" width="36%" alt="Frosted glass">
<img src="docs/previews/line.svg" width="56%" alt="Hairline">
<img src="docs/previews/island.svg" width="42%" alt="Island">
<img src="docs/previews/swiss.svg" width="27%" alt="Zürich">
<img src="docs/previews/ring.svg" width="20%" alt="Watch ring">
</p>

Some are places:

<p>
<img src="docs/previews/camp.svg" width="49%" alt="Campfire">
<img src="docs/previews/city.svg" width="49%" alt="Night city">
<img src="docs/previews/candle.svg" width="16%" alt="Candle">
<img src="docs/previews/lava.svg" width="14%" alt="Lava lamp">
</p>

And some are machines, signs and paper:

<p>
<img src="docs/previews/cassette.svg" width="38%" alt="Mixtape">
<img src="docs/previews/shelf.svg" width="49%" alt="Record shelf">
<img src="docs/previews/board.svg" width="49%" alt="Departures board">
<img src="docs/previews/comic.svg" width="40%" alt="Comic strip">
<img src="docs/previews/scroller.svg" width="32%" alt="Side-scroller">
</p>

See the rest, changing with the music, in the [gallery](https://spindle-widgets.vercel.app).

## On a README or website

READMEs and websites can't reach your computer, so Spindle can send the current song to a small public server. This is off until you turn it on:

```bash
spindle share on
```

You get an address with your own id in it. The gallery page writes the code for you, such as:

```html
<script type="module" src="https://spindle-widgets.vercel.app/embed.js"></script>
<now-playing theme="dynamic" from="your-share-id"></now-playing>
```

For a README, the picture is also a link to the song:

```md
[![What I'm listening to](https://spindle-widgets.vercel.app/api/spotify?theme=dynamic&from=your-share-id)](https://spindle-widgets.vercel.app/api/spotify?format=open&from=your-share-id)
```

What is sent: the title, artist, album, cover, position, tempo and energy of the song, and the last six songs since you turned it on. Only songs from music players count, and songs in a browser that name an album; videos and calls are not sent. `spindle share off` deletes it all.

## Moving with the music

Themes keep the song's time everywhere. On the desktop they can also move to the sound itself. On a Mac, turn on **Move with the music** in the menu bar icon; macOS asks for permission first. On Windows it needs no switching on. Linux can't do it yet. The sound is measured on your computer and never recorded or sent. Only the tempo and energy it finds go along when you share.

## Options

Add these to any widget's address.

| Option | Values |
| --- | --- |
| `theme` | a name from the gallery, such as `vinyl`; `dynamic` if left out |
| `mode` | `dark` or `light` |
| `background_color` | a hex colour such as `14122b`, or `none` for see-through, which suits a stream in OBS |
| `border_color` | a hex colour |
| `show` | `recent` or `top`, for themes with a list |
| `format` | `json` for the data by itself, `open` to go to the song |

Show a widget at its own size or a little smaller. Under 88% of it, Spotify's logo gets smaller than [their rules](https://developer.spotify.com/documentation/design) allow.

## Your own copy of the website

You need this only to show your Spotify without a computer running, or to run your own sharing server.

1. Fork this repository and import it at [vercel.com/new](https://vercel.com/new).
2. Tell it whose music to show, in Vercel under Settings, Environment Variables, and redeploy:
   - **With your own Spotify app:** in a clone of your fork, run `npm install` and `node app/cli.js connect-spotify`, and copy the four lines it writes to `.env`. The same command renews the login every 6 months, and `/api/health` shows how long is left.
   - **Without Premium:** add `LISTENBRAINZ_USER` with your ListenBrainz name, and leave the other four out.

Everything in this repository is Spindle itself. What you build around it, such as a page about your music in your own colours, belongs in the repository of your website: put the two lines from [On a README or website](#on-a-readme-or-website) there with the address of your copy, and leave out `from`. Then you can take updates here without losing anything of yours.

For sharing, add Upstash Redis to the project under Storage in Vercel. Without it, sharing is simply off.

## What it keeps

On your computer: the songs of the last month, for the themes that list them, and the login of the account you connected. **Disconnect** deletes both, with every song that account told about. There is no tracking and no account with Spindle.

## Working on it

```bash
npm install
```

```bash
npm run dev
```

This opens the gallery with invented songs at http://127.0.0.1:5050. `npm test` runs the tests. [How it works](docs/how-it-works.md) explains the parts and how to draw a theme.

`npm run release -- patch` makes a new version: it tests, tags and pushes, GitHub builds the Windows and Linux files, and Homebrew gets the new formula. It needs a repository called `homebrew-tap`.

## Licence

The code is in the public domain: see [LICENSE](LICENSE). The fonts have their own licences in [src/fonts/LICENSES.txt](src/fonts/LICENSES.txt). The sample songs and covers are invented. Spindle is not made by, or affiliated with, Spotify, Apple, Google, Samsung, Nothing or OPPO. Songs, covers and the Spotify logo belong to their owners.
