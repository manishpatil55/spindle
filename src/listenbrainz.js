// Reads what someone is playing from ListenBrainz, a free and open music diary. ListenBrainz follows its
// members' Spotify on every device, so this needs no Spotify app, no Premium and no keys: only a name.
// It looks at its members in turn, so a song can arrive late, and it does not say how far the song is.
import { Source } from './source.js';

const API = 'https://api.listenbrainz.org/1/user/';
const SECOND = 1000;
const TRACK = /^https?:\/\/open\.spotify\.com\/(track\/[A-Za-z0-9]+)$/;
const COVERS = /^https:\/\/([\w-]+\.spotifycdn\.com|i\.scdn\.co)\//;

export const PROBLEMS = {
  no_such_user: 'ListenBrainz has no member with this name. Check the spelling.',
  rate_limited: 'ListenBrainz asked for fewer requests. This clears by itself.',
  unreachable: 'ListenBrainz did not answer. This usually clears by itself.',
};

function song({ track_metadata: { track_name, artist_name, release_name, additional_info: more = {}, mbid_mapping: known } = {}, listened_at }) {
  const track = [more.spotify_id, more.origin_url].map((address) => TRACK.exec(address)?.[1]).find(Boolean);
  return {
    title: track_name || 'Untitled', artist: artist_name || 'Unknown artist', album: release_name || '',
    url: track ? `https://open.spotify.com/${track}` : null,
    art: known?.caa_id && known.caa_release_mbid ? `https://coverartarchive.org/release/${encodeURIComponent(known.caa_release_mbid)}/${Number(known.caa_id)}-250.jpg` : null,
    duration: 0, progress: 0, // unknown, so no theme draws a position
    playedAt: listened_at ? listened_at * SECOND : null, app: track || more.music_service === 'spotify.com' ? 'spotify' : null,
  };
}
const same = (a, b) => a.title === b.title && a.artist === b.artist;

export class ListenBrainz extends Source {
  #name; #skip;
  #art = new Map();

  /** It often takes 2 to 6 seconds to answer. `skip(listen)` leaves out a song that is on. */
  constructor({ name, skip = () => false, patience = 9 * SECOND, ...rest }) {
    super({ ...rest, patience, problems: PROBLEMS, fresh: { now: 8 * SECOND, plays: 30 * SECOND } });
    [this.#name, this.#skip] = [name, skip];
  }

  async now() { return (await this.remember('now', () => this.#readNow()))[0]; }
  async recent(count) { return (await this.#plays()).filter((play, i, all) => !i || !same(play, all[i - 1])).slice(0, count); }

  /** The songs played most among the last fifty. */
  async top(count) {
    const songs = [];
    for (const play of await this.#plays()) {
      const seen = songs.find((one) => same(one.play, play));
      if (seen) seen.times++; else songs.push({ play, times: 1 });
    }
    const best = songs.sort((a, b) => b.times - a.times).slice(0, count).map(({ play }) => play);
    return best.length ? [await this.#withCover(best[0]), ...best.slice(1)] : best;
  }

  async #plays() { return (await this.remember('plays', async () => (await this.#get('listens?count=50')).map(song)))[0]; }

  async #readNow() {
    const before = this.recent(1).catch((problem) => problem); // asked at once, to be ready if nothing is on
    const [on] = await this.#get('playing-now');
    if (on && !this.#skip(on)) return this.#withCover({ state: 'playing', ...song(on), playedAt: null });
    const found = await before;
    if (!Array.isArray(found)) throw found;
    const [last] = found;
    return last ? this.#withCover({ state: 'last', ...last }) : { state: 'off' };
  }

  /** Spotify's own cover, from the public page of the song. */
  async #withCover(play) {
    if (!play.url) return play;
    if (!this.#art.has(play.url)) {
      const page = await this.send(`https://open.spotify.com/oembed?url=${encodeURIComponent(play.url)}`).then((answer) => (answer.ok ? answer.json() : null)).catch(() => null);
      if (!COVERS.test(page?.thumbnail_url)) return play;
      if (this.#art.size > 100) this.#art.clear();
      this.#art.set(play.url, page.thumbnail_url);
    }
    return { ...play, art: this.#art.get(play.url) };
  }

  async #get(what) {
    if (this.waiting) throw this.problem('rate_limited');
    const answer = await this.send(`${API}${encodeURIComponent(this.#name)}/${what}`);
    if (answer.status === 404) throw this.problem('no_such_user');
    if (!answer.ok) throw this.problem('unreachable', `HTTP ${answer.status}`);
    const { payload } = await answer.json().catch(() => ({}));
    return (payload?.listens || []).filter((listen) => listen?.track_metadata);
  }
}
