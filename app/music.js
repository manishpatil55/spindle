// Tells music from everything else a computer plays: videos, calls, podcasts and films.

// Compared with the words in an app's name or id: com.spotify.client, Spotify.exe, org.gnome.Music.
const set = (words) => new Set(words.split(/\s+/));
const PLAYERS = set(`spotify spotifyd ncspot psst music applemusic amazonmusic applemusicwin itunes tidal deezer qobuz soundcloud bandcamp pandora
  ytmdesktop ytmusic plexamp roon cider doppler swinsian vox audirvana winamp foobar2000 musicbee aimp rhythmbox clementine strawberry
  elisa amarok audacious lollypop quodlibet deadbeef tauon cmus mpd feishin sonixd supersonic nuclear`);
const BROWSERS = set(`chrome chromium firefox safari webkit edge msedge edgemac microsoftedge brave opera vivaldi arc thebrowser dia zen
  librewolf waterfox floorp palemoon orion helium duckduckgo 308046b0af4a39cb`); // the number is Firefox on Windows
const OTHERS = set('podcast podcasts overcast pocketcasts castro audible audiobook audiobooks books ibooks ibooksx netflix tv zoom'); // a show or a book can look like an album

const about = (now) => {
  const words = String(now?.app ?? '').toLowerCase().split(/[^a-z0-9]+/), is = (list) => words.some((word) => list.has(word));
  return { is, album: typeof now?.album === 'string' && now.album.trim() !== '' };
};

/** Whether this is a song, and so may be shown. Outside the players known here only songs name an album: videos and calls do not. */
export function isMusic(now) {
  const { is, album } = about(now);
  return is(OTHERS) ? false : album || (is(PLAYERS) && !is(BROWSERS));
}

/** Whether it goes into the owner's ListenBrainz: only from a music player, and not from Spotify, which that follows by itself. */
export function mayLog(now) {
  const { is } = about(now);
  return is(PLAYERS) && !is(BROWSERS) && !is(OTHERS) && !/spotify|ncspot|psst/i.test(`${now.app} ${now.player ?? ''}`);
}

/** Whether it may leave this computer as well: not from a program nobody here has heard of. */
export function mayShare(now) {
  const { is } = about(now);
  return isMusic(now) && (is(PLAYERS) || is(BROWSERS));
}
