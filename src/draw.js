// Draws a moment of music in one of the themes.
import { Sheet } from './sheet.js';
import { themes } from './themes/index.js';

export { themes };

const DOT = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), places = new Map();
/** Where a theme puts the cover, as [x, y, size], or null if it shows none. */
export function coverOf(name) {
  if (!places.has(name)) {
    const found = /<image [^>]*? x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/.exec(draw(name, { now: { state: 'playing', title: '-', artist: '-' }, cover: DOT, at: 0 }));
    places.set(name, found && found.slice(1).map(Number));
  }
  return places.get(name);
}

/**
 * now     {state: playing | paused | last | off, title, artist, album, url, duration, progress, playedAt, app}
 * cover   the bytes of the cover, or null
 * plays   recent or top songs, for the themes that list them
 * mode    dark | light
 * body    a hex colour, or 'none' for no background. Left out, it comes from the cover
 */
export function draw(name, options) {
  const theme = Object.hasOwn(themes, name) ? themes[name] : themes.dynamic;
  const sheet = new Sheet(theme.size, options);
  return sheet.page(theme.draw(sheet));
}
