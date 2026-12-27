// Follows the owner's Spotify account through Spotify's API, whichever device the music plays on.
// A login from the page needs no secret (PKCE), only the Client ID of an app in the owner's Spotify
// dashboard. One from `spindle connect-spotify` has its secret, and serves the website as well.
// Since March 2026 Spotify allows either only if the app's owner has Premium. A name on ListenBrainz, which
// follows Spotify for free, does without.
import { createHash, randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import { ListenBrainz } from '../src/listenbrainz.js';
import { Spotify } from '../src/spotify.js';

const LOGIN = 10 * 60_000; // how long a login may take
const PLAYING = 3100, QUIET = 6000, DIARY = 10_000, REFUSED = 60_000; // how often to ask, in ms
const FIX = {
  login_expired: 'Spotify ended this login, which happens every 6 months. Connect again.',
  bad_credentials: 'Spotify does not know this Client ID. Copy it again from your dashboard.',
  not_allowed: 'Spotify blocks this Client ID. Its owner needs Premium, and must add you under User Management. Your music shows by itself once that is right.',
};
const code = () => randomBytes(48).toString('base64url');

export function account({ player, files, home, fetch: get = fetch, clock = Date.now, pause = setTimeout }) {
  const redirect = `${home}/callback`;
  let kept = files.load('spotify.json', {}), login = null, problem = null, round = 0, timer, told = null;

  function tell(now, cover) {
    const started = clock() - now.progress, key = [now.state, now.title, now.artist, Boolean(cover)].join('\n');
    if (told?.key === key && (now.state !== 'playing' || !now.duration || Math.abs(told.started - started) < 2000)) return;
    told = { key, started };
    player.report('account', now.state === 'off' ? { state: 'off' } : {
      state: now.state, title: now.title, artist: now.artist, album: now.album, app: now.app, player: now.app === 'spotify' ? 'Spotify' : '', url: now.url,
      progress_ms: now.progress, duration_ms: now.duration, ...(cover && { cover: Buffer.from(cover).toString('base64') }),
    });
  }

  function follow() {
    const mine = ++round;
    clearTimeout(timer);
    told = null;
    if (!kept.refresh && !kept.listenbrainz) return Promise.resolve();
    const save = (refresh) => { if (mine === round) files.save('spotify.json', (kept = { ...kept, refresh })); }; // the one before it stops working
    const diary = kept.listenbrainz && new ListenBrainz({ name: kept.listenbrainz, fetch: get, clock, patience: 20_000 });
    const source = diary || new Spotify({ id: kept.id, secret: kept.secret || null, refresh: kept.refresh, fetch: get, clock, save });
    return (async function ask() {
      let now = { state: 'off', progress: 0 }, cover = null, wrong = null;
      try {
        now = await (diary ? diary.now() : source.current());
        cover = await source.cover(now.art);
      } catch (error) { wrong = error; }
      if (mine !== round) return;
      problem = wrong && (FIX[wrong.code] || wrong.fix || 'Your music could not be read.');
      if (wrong && !wrong.code) console.error(wrong);
      const last = now.state === 'last' && now;
      tell(last ? { state: 'off', progress: 0 } : now, cover);
      if (last) player.earlier({ ...last, cover: cover && Buffer.from(cover).toString('base64') });
      if (wrong?.code === 'login_expired' || wrong?.code === 'bad_credentials') return; // asking again would not help
      timer = pause(ask, wrong?.code === 'not_allowed' ? REFUSED : diary ? DIARY : now.state === 'playing' ? PLAYING : QUIET);
      timer?.unref?.();
    })();
  }

  return {
    begin: follow,
    /** Another program saved a login. */
    reload() { kept = files.load('spotify.json', {}); problem = null; return follow(); },
    status: () => ({ on: Boolean(kept.refresh || kept.listenbrainz), id: kept.id || '', listenbrainz: kept.listenbrainz || '', redirect, problem }),

    /** Follows a member of ListenBrainz. False if this cannot be a name. */
    async diary(name) {
      if (!/^[^\s/?#][^/?#]{0,63}$/.test(name)) return false;
      kept = { listenbrainz: name };
      problem = login = null;
      files.save('spotify.json', kept);
      await follow();
      return true;
    },

    /** The address where Spotify asks the owner, or null if this is no Client ID. */
    start(id) {
      if (!/^[0-9a-f]{32}$/.test(id)) return null;
      login = { id, state: code(), verifier: code(), ends: clock() + LOGIN };
      const challenge = createHash('sha256').update(login.verifier).digest('base64url');
      return `https://accounts.spotify.com/authorize?${new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: redirect, scope: 'user-read-currently-playing', state: login.state, code_challenge_method: 'S256', code_challenge: challenge })}`;
    },

    /** The owner is back from Spotify. */
    async finish(reply) {
      const mine = login;
      if (!mine || reply.get('state') !== mine.state || clock() > mine.ends) return; // not a reply to this login
      login = null;
      if (!reply.get('code')) return void (problem = 'Spotify was not connected, because access was not given.');
      const body = new URLSearchParams({ grant_type: 'authorization_code', code: reply.get('code'), redirect_uri: redirect, client_id: mine.id, code_verifier: mine.verifier });
      const answer = await get('https://accounts.spotify.com/api/token', { method: 'POST', body, signal: AbortSignal.timeout(20_000) }).then((response) => response.json()).catch(() => ({}));
      if (!answer.refresh_token) return void (problem = `Spotify refused the login. ${answer.error_description || 'Try again.'}`);
      kept = { id: mine.id, refresh: answer.refresh_token };
      files.save('spotify.json', kept);
      await follow();
    },

    stop() { round++; clearTimeout(timer); },
    /** Disconnects, and deletes everything the account told, as Spotify's terms ask. */
    off() {
      kept = { id: kept.id };
      problem = login = null;
      rmSync(files.path('spotify.json'), { force: true });
      follow();
      player.report('account', { state: 'off' });
      player.forget();
    },
  };
}
