// Pictures and data: from the site owner's ListenBrainz or Spotify, or from a shared song with ?from=<id>.
import { ListenBrainz } from '../src/listenbrainz.js';
import { relay, showCover } from '../src/share.js';
import { Spotify } from '../src/spotify.js';
import { storeFrom } from '../src/store.js';
import { site } from '../src/web.js';

const env = process.env;
const source = env.LISTENBRAINZ_USER ? new ListenBrainz({ name: env.LISTENBRAINZ_USER }) : new Spotify({ id: env.SPOTIFY_CLIENT_ID, secret: env.SPOTIFY_SECRET_ID || env.SPOTIFY_CLIENT_SECRET, refresh: env.SPOTIFY_REFRESH_TOKEN });
const songs = relay({ store: storeFrom(env) }); // without a store, ?from says so rather than showing the owner's song

export default {
  fetch(request) {
    const { origin, searchParams } = new URL(request.url);
    if (searchParams.get('format') === 'cover') return showCover(songs, request);
    return site({ source, shared: (id) => songs.find(id, origin), env })(request);
  },
};
