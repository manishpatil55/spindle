// Takes songs from the desktop app. What is allowed is in src/share.js.
import { inbox, relay } from '../src/share.js';
import { storeFrom } from '../src/store.js';

export default { fetch: inbox(relay({ store: storeFrom(process.env) })) };
