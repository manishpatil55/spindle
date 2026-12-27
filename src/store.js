// A small key-value store where everything runs out by itself.
//
//   const [song, tries] = await store.run(['get', 'song'], ['count', 'tries', 60]);
//
//   ['get', key]                   the text kept there, or null
//   ['set', key, text, seconds]    keeps it that long
//   ['keep', key, seconds]         keeps what is there that long from now
//   ['drop', key]                  how many were removed, 0 or 1
//   ['count', key, seconds]        how often this was asked in the current stretch of that many seconds

const PATIENCE = 4000;

/** The store could not be used. The message says why, for the log; `fix` is for everyone. */
export class StoreProblem extends Error {
  constructor(detail) {
    const fix = 'The storage behind sharing did not answer. This usually clears by itself.';
    super(`storage_down: ${fix} ${detail}`);
    Object.assign(this, { code: 'storage_down', status: 503, fix });
  }
}

// The stretch is part of the key, so a counter can never outlive its time and lock someone out.
const stretch = (key, seconds, clock) => `${key}:${Math.floor(clock() / 1000 / seconds)}`;

/** Upstash Redis over HTTP. One request for each run(), whatever is in it. */
export function upstash({ url, token, fetch: send = fetch, clock = Date.now }) {
  const COMMANDS = {
    get: (key) => [['GET', key]],
    set: (key, text, seconds) => [['SET', key, text, 'EX', seconds]],
    keep: (key, seconds) => [['EXPIRE', key, seconds]],
    drop: (key) => [['DEL', key]],
    count: (key, seconds) => [['INCR', stretch(key, seconds, clock)], ['EXPIRE', stretch(key, seconds, clock), seconds]],
  };
  return {
    async run(...wishes) {
      const parts = wishes.map(([name, ...rest]) => COMMANDS[name](...rest));
      let answer, results;
      try {
        answer = await send(`${url.replace(/\/+$/, '')}/pipeline`, {
          method: 'POST', body: JSON.stringify(parts.flat()), redirect: 'error', signal: AbortSignal.timeout(PATIENCE),
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        });
        results = await answer.json();
      } catch (error) {
        throw new StoreProblem(error.name);
      }
      const wrong = Array.isArray(results) ? results.find((r) => r.error) : results;
      // Upstash repeats the whole command in its errors. Only the start is worth a log line.
      if (!answer.ok || wrong) throw new StoreProblem(`HTTP ${answer.status} ${String(wrong?.error ?? '').split(/,? command was/i)[0].slice(0, 80)}`);
      let at = 0;
      return parts.map((commands) => {
        const { result } = results[at];
        at += commands.length;
        return result;
      });
    },
  };
}

/** The same, kept in memory: for tests, and for a site that runs on one computer. */
export function memory({ clock = Date.now } = {}) {
  const kept = new Map();
  const find = (key) => {
    const entry = kept.get(key);
    if (entry && entry.ends > clock()) return entry;
    kept.delete(key);
  };
  const set = (key, value, seconds) => (kept.set(key, { value, ends: clock() + seconds * 1000 }), value);
  const actions = {
    get: (key) => find(key)?.value ?? null,
    set: (key, text, seconds) => (set(key, String(text), seconds), 'OK'),
    keep: (key, seconds) => (find(key) ? (set(key, find(key).value, seconds), 1) : 0),
    drop: (key) => (find(key) ? Number(kept.delete(key)) : 0),
    count: (key, seconds) => set(stretch(key, seconds, clock), (find(stretch(key, seconds, clock))?.value ?? 0) + 1, seconds),
  };
  return {
    async run(...wishes) {
      if (kept.size > 5000) for (const key of [...kept.keys()]) find(key);
      return wishes.map(([name, ...rest]) => actions[name](...rest));
    },
    keys: () => [...kept.keys()].filter(find),
  };
}

/** The store this site was given, or null. Vercel names the variables KV_…, Upstash UPSTASH_… */
export function storeFrom(env, options) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL, token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? upstash({ url, token, ...options }) : null;
}
