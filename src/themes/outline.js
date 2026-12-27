const FRAME = 'M12 2H448A10 10 0 0 1 458 12V112A10 10 0 0 1 448 122H12A10 10 0 0 1 2 112V12A10 10 0 0 1 12 2Z';

export default {
  name: 'Simple', group: 'Originals', size: [460, 124],
  about: 'Near black, with a cover, a title, an artist and the time. Its thin frame takes a colour of the cover and glows as far as the song has come.',
  draw(s) {
    const ground = s.chosen || (s.mode === 'light' ? '#ffffff' : '#181818'), c = s.on(ground, s.mode);
    // Three lines on top of each other, wide and faint to thin and bright, look like light.
    const beam = [[9, 0.12], [5, 0.24], [2, 1]].map(([wide, strong]) => (s.playing && !s.length ? `<path d="${FRAME}" fill="none" stroke="${c.accent}" stroke-width="${wide}" stroke-opacity="${strong}"/>` : s.trace(FRAME, `stroke="${c.accent}" stroke-width="${wide}" stroke-opacity="${strong}" stroke-linecap="round"`)));
    return `<clipPath id="inside"><rect width="460" height="124" rx="12"/></clipPath><rect x="1" y="1" width="458" height="122" rx="11" fill="${s.bare ? 'none' : ground}"/><path d="${FRAME}" fill="none" stroke="${s.edge || c.accent}" stroke-width="2" stroke-opacity="${s.edge ? 1 : 0.35}"/>`
      + (s.resting ? '' : `<g clip-path="url(#inside)"><g ${s.pulse((level) => `opacity:${(0.65 + 0.35 * level).toFixed(2)}`, { band: 'level', beats: 2, rest: 0.6 })}>${beam.slice(0, 2).join('')}</g>${beam[2]}</g>`)
      + s.cover(20, 20, 84)
      + s.text(s.title, 'strong', 19, 124, 47, { room: 266, fill: c.ink }) + s.text(s.artist, 'system', 15.5, 124, 71, { room: 266, fill: c.soft })
      + s.time('system', 13, 124, 97, { room: 266, fill: c.soft })
      + s.logo(414, 20, 26, c.ink);
  },
};
