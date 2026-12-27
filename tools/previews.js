// Draws the pictures in README.md: node tools/previews.js
import { mkdirSync, writeFileSync } from 'node:fs';
import { demo } from '../src/demo.js';
import { site } from '../src/web.js';

const RECORDS = {
  dynamic: 'slow-elevator', nothing: 'tiger', oneui: 'night-bus', coloros: 'salt-flats',
  original: 'salt-flats', bars: 'tiger', gradient: 'night-bus', waveform: 'slow-elevator', frost: 'salt-flats', outline: 'tiger', tide: 'night-bus',
  vinyl: 'night-bus', cassette: 'tiger', shelf: 'night-bus',
  glass: 'salt-flats', island: 'night-bus', pocket: 'tiger', card: 'night-bus', line: 'tiger', swiss: 'salt-flats', ring: 'slow-elevator',
  morning: 'night-bus', camp: 'tiger', candle: 'salt-flats', lava: 'night-bus', city: 'salt-flats',
  terminal: 'tiger', scroller: 'night-bus', classic: 'slow-elevator', board: 'night-bus', ticket: 'tiger', polaroid: 'salt-flats', comic: 'night-bus',
};
const folder = new URL('../docs/previews/', import.meta.url), clock = () => 1_800_000_000_000;
const answer = site({ source: demo('night-bus', 'playing', clock), clock });
mkdirSync(folder, { recursive: true });
for (const [theme, record] of Object.entries(RECORDS)) {
  const picture = await answer(new Request(`http://spindle/api/spotify?theme=${theme}&demo=${record}`));
  writeFileSync(new URL(`${theme}.svg`, folder), await picture.text());
}
