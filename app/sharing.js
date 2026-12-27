// Whether what plays here is also shown on the website. Off until the owner turns it on.
import { idOf, newSecret } from '../src/share.js';
import { sharer } from './sharer.js';

export function sharing({ player, files, address, make = sharer }) {
  const kept = { on: false, since: 0, secret: newSecret(), ...files.load('share.json', {}) }, id = idOf(kept.secret);
  let sender = null, problem = null, work = Promise.resolve();

  async function tell() {
    const mine = ({ state, playedAt }) => state === 'playing' || state === 'paused' || playedAt >= kept.since; // older songs stay private
    const song = await player.now(), now = mine(song) ? song : { state: 'off' };
    const recent = (await player.recent(6)).filter(mine), cover = await player.cover(now.art);
    if (kept.on) sender?.tell({ now, recent, cover });
  }

  /** One step at a time: what is leaving has left before anything new is sent. */
  async function settle() {
    if (kept.on && !sender) {
      sender = make({ address, secret: kept.secret }); // a stopped one stays stopped
      problem = null;
      tell().catch(console.error);
    } else if (!kept.on && sender) {
      await sender.stop();
      ({ problem } = sender);
      sender = null;
    }
  }
  const next = () => (work = work.then(settle).catch(console.error));
  player.on((kind) => { if (kind === 'now' && kept.on) tell().catch(console.error); });

  return {
    begin: next,
    status: () => ({ on: kept.on, id, address, problem: sender?.problem ?? problem }),
    async turn(on) {
      if (on === kept.on) return;
      kept.on = on;
      if (on) kept.since = Date.now();
      files.save('share.json', kept); // first, so that a crash cannot leave it on
      const done = next();
      if (!on) await done;
    },
  };
}
