import { bitmap } from '../bitmap.js';
import { n, range } from '../sheet.js';

const [DARK, DIM, LIT, SKY] = ['#17301c', '#3f6b35', '#8fb03a', '#c3d75f'];
const HERO = [
  ['...####...', '..######..', '..#oo#o#..', '.#ooooooo.', '..#oooo#..', '...####...', '..######..', '.o#####o..', '..######..', '...#..##..', '..##...#..', '..#....##.'],
  ['...####...', '..######..', '..#oo#o#..', '.#ooooooo.', '..#oooo#..', '...####...', '..######..', '..o####o..', '..######..', '...###....', '...##.....', '...###....'],
];
const NOTE = ['...##.', '...#.#', '...#..', '...#..', '.###..', '####..', '.##...'];
const CLOUD = ['....####......', '..########.##.', '.############.', '##############'];

export default {
  name: 'Side-scroller', group: 'Computers', size: [352, 304],
  about: 'Your song is the level. Reach the flag and it is over.',
  draw(s) {
    const ground = 121, walk = (share) => 8 + share * 126, coins = 9;
    const sprite = (rows) => bitmap(rows, { '#': DARK, o: SKY });
    const step = (name) => (s.playing ? s.loop(name === 'one' ? '0%,49.9%{opacity:1}50%,100%{opacity:0}' : '0%,49.9%{opacity:0}50%,100%{opacity:1}', s.beat / 2, { ease: 'linear' }) : `opacity="${name === 'one' ? 1 : 0}"`);
    const notes = range(coins, (i) => {
      const at = (i + 0.8) / (coins + 0.2);
      return `<g ${s.when(at - 0.01, 'opacity:1', 'opacity:0', 0.05)}><g transform="translate(${n(walk(at) + 3)} ${ground - 26 - (i % 3) * 7})">${bitmap(NOTE, { '#': DARK })}</g></g>`;
    });
    const bricks = `<pattern id="bricks" width="12" height="8" y="${ground}" patternUnits="userSpaceOnUse"><rect width="12" height="8" fill="${DIM}"/><path d="M0 0H12V1H0ZM0 4H12V5H0ZM3 0H4V4H3ZM9 4H10V8H9Z" fill="${DARK}"/></pattern>`;
    const hills = 'M0 121V108H6V104H12V100H20V97H30V100H38V104H46V108H54V112H62V106H70V101H78V96H86V92H98V96H106V101H114V106H122V111H130V107H138V103H148V107H160V121Z';
    return `<rect x=".5" y=".5" width="351" height="303" rx="14" fill="${s.bare ? '#2a2c30' : s.c.body}" stroke="${s.border}"/>`
      + `<svg x="16" y="16" width="320" height="272" viewBox="0 0 160 136" shape-rendering="crispEdges">${bricks}<rect width="160" height="136" fill="${SKY}"/>`
      + `<g ${s.loop('0%{transform:none}100%{transform:translateX(-180px)}', 46, { ease: 'linear' })}>${[[20, 44], [96, 52], [200, 44], [276, 52]].map(([x, y]) => `<g transform="translate(${x} ${y})">${bitmap(CLOUD, { '#': LIT })}</g>`).join('')}</g>`
      + `<path d="${hills}" fill="${LIT}"/><rect y="${ground}" width="160" height="15" fill="url(#bricks)"/>`
      + `<path d="M150 82H152V121H150ZM148 80H154V82H148Z" fill="${DARK}"/><path d="M137 84H150V94H137V92H140V90H143V88H140V86H137Z" fill="${DIM}"/>`
      + notes
      + `<g ${s.along((share) => `transform:translateX(${n(walk(share))}px)`)}><g transform="translate(0 ${ground - 12})"><g ${s.pulse((level) => `transform:translateY(${n(-7 * Math.max(level - 0.35, 0))}px)`, { rest: 0 })}><g ${step('one')}>${sprite(HERO[0])}</g><g ${step('two')}>${sprite(HERO[1])}</g></g></g></g>`
      + `<rect width="160" height="38" fill="${SKY}"/><rect y="37" width="160" height="1" fill="${DARK}"/>`
      + '</svg><g>'
      + s.text(s.title, 'arcade', 16, 28, 42, { room: 252, fill: DARK }) + s.text(s.artist, 'arcade', 11, 28, 67, { room: 200, fill: DIM })
      + (s.playing ? s.clock('arcade', 11, 324, 73, { fill: DARK, anchor: 'end' }) : s.text(s.brief, 'arcade', 11, 324, 73, { fill: DARK, anchor: 'end' }))
      + s.logo(300, 22, 24, DARK) + '</g>';
  },
};
