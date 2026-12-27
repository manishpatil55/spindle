import { glow } from '../glow.js';
import { n } from '../sheet.js';
import { squiggle } from '../squiggle.js';

// The measures are Android's own (media_session_view and dimens.xml in its SystemUI): 16 around
// everything, an icon and a chip of 24, words of 16, 14 and 12, and a row of 48 for the progress.
const PAD = 16, WIDE = 380, HIGH = 184, ROW = 160, COVER = 72;
const SPEAKER = 'M1 4.200H3.200L6.200 1.700V10.300L3.200 7.800H1ZM7.700 4.100A2.700 2.700 0 0 1 7.700 7.900ZM7.700 1.700V.600A5.700 5.700 0 0 1 7.700 11.400V10.300A4.600 4.600 0 0 0 7.700 1.700Z';

export default {
  name: 'Pixel', group: 'Android style', size: [WIDE, HIGH],
  about: 'The player on an Android phone, as on a Pixel: the same measures, the same wave, and every colour taken from the cover.',
  draw(s) {
    const { c, art } = glow(s, { round: 28, left: 0, below: 0, all: 0, middle: 0.25, rim: false }), dark = s.on(c.line);
    const says = s.playing ? 'Playing' : s.brief, chip = says ? s.wide(says, 'title', 12) + (s.playing ? 32 : 20) : 0, from = WIDE - PAD - chip;
    const timed = s.length, now = timed ? s.clockWidth('android', 12) + 12 : 0, total = timed ? s.wide(s.total, 'android', 12) + 12 : 0;
    const room = WIDE - PAD * 3 - COVER;
    return art
      + s.logo(PAD, PAD, 24, c.ink)
      + (says ? `<g transform="translate(${n(from)} ${PAD})"><rect width="${n(chip)}" height="24" rx="12" fill="${c.line}"/>${s.playing ? `<path transform="translate(8 6)" d="${SPEAKER}" fill="${dark.ink}"/>` : ''}</g>` + s.text(says, 'title', 12, WIDE - PAD - (s.playing ? 9 : 10), PAD + 16.2, { fill: dark.ink, anchor: 'end' }) : '')
      // Where Android has its button, the cover: this shows the music and does not play it.
      + s.cover(WIDE - PAD - COVER, HIGH - 48 - PAD - COVER + 4, COVER, 8)
      + `<g class="enter">${s.text(s.title, 'title', 16, PAD, 95, { room, fill: c.ink })}${s.text(s.artist, 'android', 14, PAD, 115, { room, fill: c.soft })}</g>`
      + squiggle(s, { x: PAD + now, y: ROW, wide: WIDE - PAD * 2 - now - total, colour: c.ink })
      + (timed ? s.clock('android', 12, PAD, ROW + 4.2, { fill: c.ink }) + s.text(s.total, 'android', 12, WIDE - PAD, ROW + 4.2, { fill: c.ink, anchor: 'end' })
        : s.resting && s.album !== s.title ? s.text(s.album, 'android', 12, PAD, ROW + 4.2, { room: WIDE - PAD * 2, fill: c.soft }) : '');
  },
};
