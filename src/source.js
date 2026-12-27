// What every place that songs are read from has in common: a time limit, a short memory, and covers.

const SECOND = 1000;
const OUTAGE = 600 * SECOND; // how long an old answer may stand in while the other side is away
const PASSING = ['rate_limited', 'unreachable'];

/** The music could not be read. `code` says why and `fix` says what to do. */
export class Problem extends Error {
  constructor(code, fix, detail = '') {
    super(`${code}: ${fix} ${detail}`.trim());
    this.code = code;
    this.fix = fix;
  }
}

/** The same moment, some milliseconds later. */
export const later = (now, ms) =>
  now.state === 'playing' ? { ...now, progress: Math.min(now.progress + ms, now.duration || Infinity) } : now;

export class Source {
  #fetch; #patience; #waitUntil = 0;
  #answers = new Map();
  #covers = new Map();

  /** `problems` holds the advice for each code; `fresh` is how long visitors share each answer, and `patience` how long any one may take, in ms. */
  constructor({ fetch: get = fetch, clock = Date.now, patience = 6 * SECOND, problems, fresh }) {
    [this.#fetch, this.#patience, this.clock, this.problems, this.fresh] = [get, patience, clock, problems, fresh];
  }

  problem(code, detail) { return new Problem(code, this.problems[code], detail); }
  get waiting() { return this.clock() < this.#waitUntil; }

  /** The bytes of a cover, or null if it will not load. */
  async cover(url) {
    if (!url) return null;
    if (this.#covers.has(url)) return this.#covers.get(url);
    const answer = await this.#fetch(url, { signal: AbortSignal.timeout(this.#patience) }).catch(() => null);
    if (!answer?.ok) return null;
    const cover = new Uint8Array(await answer.arrayBuffer());
    if (this.#covers.size > 30) this.#covers.clear();
    this.#covers.set(url, cover);
    return cover;
  }

  /** [answer, its age]. Reuses a fresh answer, and an older one during an outage. */
  async remember(key, read) {
    const old = this.#answers.get(key), age = old ? this.clock() - old.at : Infinity;
    if (age < this.fresh[key]) return [old.answer, age];
    try {
      const answer = await read();
      this.#answers.set(key, { answer, at: this.clock() });
      return [answer, 0];
    } catch (problem) {
      if (age < OUTAGE && PASSING.includes(problem.code)) return [old.answer, age];
      throw problem;
    }
  }

  async send(url, options) {
    let answer;
    try {
      answer = await this.#fetch(url, { ...options, signal: AbortSignal.timeout(this.#patience) });
    } catch (error) {
      throw this.problem('unreachable', error.name);
    }
    if (answer.status === 429) {
      this.#waitUntil = this.clock() + (Number(answer.headers.get('Retry-After')) || 5) * SECOND;
      throw this.problem('rate_limited');
    }
    return answer;
  }
}
