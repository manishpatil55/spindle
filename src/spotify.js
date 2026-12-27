// Reads what an account is playing from Spotify itself, so it works when your computer is off.
import { later, Source } from './source.js';

const TOKEN = 'https://accounts.spotify.com/api/token';
const API = 'https://api.spotify.com/v1/me';
const SECOND = 1000;
const FRESH = { now: 3 * SECOND, current: 3 * SECOND, recent: 30 * SECOND, top: 3600 * SECOND }; // how long visitors share an answer

export const PROBLEMS = {
  not_set_up: 'Run `spindle connect-spotify`, then add the keys it saves to the environment.',
  login_expired: 'Spotify logins last 6 months. Run `spindle connect-spotify`, then update SPOTIFY_REFRESH_TOKEN and redeploy.',
  bad_credentials: 'Spotify does not recognise the app. Check SPOTIFY_CLIENT_ID and SPOTIFY_SECRET_ID against the Spotify dashboard.',
  missing_permission: 'This login is missing a permission. Run `spindle connect-spotify`, then update SPOTIFY_REFRESH_TOKEN and redeploy.',
  not_allowed: 'Spotify blocks the app. Since March 2026 its owner needs Premium, and your account must be on its user list in the Spotify dashboard. It works by itself once that is right.',
  rate_limited: 'Spotify asked for fewer requests. This clears by itself.',
  unreachable: 'Spotify did not answer. This usually clears by itself.',
};

/** The smallest cover that is still sharp at widget size. */
function pick(images) {
  const enough = (images || []).filter((i) => i.width >= 300).sort((a, b) => a.width - b.width);
  return (enough[0] || images?.[0])?.url || null;
}

const song = (item) => ({
  title: item.name || 'Untitled',
  artist: (item.artists || []).map((a) => a.name).filter(Boolean).join(', ') || 'Unknown artist',
  album: item.album?.name || '',
  art: pick(item.album?.images),
  url: item.external_urls?.spotify || null,
  duration: item.duration_ms || 0,
  progress: 0, playedAt: null, app: 'spotify',
});

export class Spotify extends Source {
  #id; #secret; #refresh; #save; #token; #tokenEnds = 0;

  /** A login made without a secret has `secret: null`. `save` is given each new refresh token. */
  constructor({ id, secret, refresh, save = () => {}, ...rest }) {
    super({ ...rest, problems: PROBLEMS, fresh: FRESH });
    [this.#id, this.#secret, this.#refresh, this.#save] = [id, secret, refresh, save];
  }

  async now() {
    const [now, age] = await this.remember('now', () => this.#readNow());
    return later(now, age);
  }

  /** Only what is on at this moment, never an earlier song. */
  async current() {
    const [now, age] = await this.remember('current', async () => (await this.#readCurrent()) || { state: 'off', progress: 0 });
    return later(now, age);
  }

  async recent(count) { return (await this.remember('recent', () => this.#readRecent()))[0].slice(0, count); }

  async top(count) {
    const read = async () => ((await this.#get('/top/tracks?limit=10&time_range=short_term'))?.items || []).map(song);
    return (await this.remember('top', read))[0].slice(0, count);
  }

  async #readCurrent() {
    const data = await this.#get('/player/currently-playing');
    if (!data?.item || data.item.type === 'episode') return null; // an advert, or a podcast: neither is music
    return { state: data.is_playing ? 'playing' : 'paused', ...song(data.item), progress: data.progress_ms || 0 };
  }

  async #readNow() {
    const now = await this.#readCurrent();
    if (now) return now;
    const [last] = await this.recent(1);
    return last ? { state: 'last', ...last } : { state: 'off' };
  }

  async #readRecent() {
    const plays = [];
    for (const { track, played_at } of (await this.#get('/player/recently-played?limit=30'))?.items || []) {
      const play = { ...song(track), playedAt: played_at ? Date.parse(played_at) : null };
      const before = plays.at(-1);
      if (!before || before.title !== play.title || before.artist !== play.artist) plays.push(play);
    }
    return plays;
  }

  async #get(path) {
    if (this.waiting) throw this.problem('rate_limited');
    if (!this.#token || this.clock() >= this.#tokenEnds) await this.#logIn();
    const ask = () => this.send(API + path, { headers: { Authorization: `Bearer ${this.#token}` } });
    let answer = await ask();
    if (answer.status === 401) {
      await this.#logIn();
      answer = await ask();
    }
    if (answer.status === 204) return null;
    if (answer.ok) return answer.json().catch(() => null);
    if (answer.status === 401) throw this.problem('login_expired');
    const detail = await answer.text();
    if (answer.status === 403) throw this.problem(/scope/i.test(detail) ? 'missing_permission' : 'not_allowed', detail.slice(0, 200));
    throw this.problem('unreachable', `HTTP ${answer.status}`);
  }

  async #logIn() {
    const open = this.#secret === null;
    if (!this.#id || (!this.#secret && !open) || !this.#refresh) throw this.problem('not_set_up');
    const answer = await this.send(TOKEN, {
      method: 'POST',
      headers: open ? {} : { Authorization: `Basic ${Buffer.from(`${this.#id}:${this.#secret}`).toString('base64')}` },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: this.#refresh, ...(open && { client_id: this.#id }) }),
    });
    const data = await answer.json().catch(() => ({}));
    if (!data.access_token) {
      const code = { invalid_grant: 'login_expired', invalid_client: 'bad_credentials', unauthorized_client: 'bad_credentials' }[data.error];
      throw this.problem(code || 'unreachable', `HTTP ${answer.status} ${data.error || ''}`);
    }
    this.#token = data.access_token;
    this.#tokenEnds = this.clock() + ((data.expires_in || 3600) - 60) * SECOND;
    if (!data.refresh_token || data.refresh_token === this.#refresh) return;
    this.#refresh = data.refresh_token; // a replacement ends the old one
    this.#save(this.#refresh);
  }
}
