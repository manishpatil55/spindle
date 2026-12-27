// Finds the tempo and energy in what the computer is playing.
//
// Something else does the listening (app/mac, app/windows) and sends sixteen levels from bass to
// treble, each 0 to 1, about thirty times a second. Only those levels ever arrive here: no sound.

const BANDS = 16, MEMORY = 12_000, ENOUGH = 6_000, STEP = 1000 / 60;
const [SLOWEST, FASTEST] = [62, 185];

export class Ears {
  #heard = []; // {at, hit, level}
  #last; #asked = 0; #tempo = null;

  /** Takes sixteen levels and gives them back tidied, or null if that is not what they are. */
  hear(bands, at) {
    if (!Array.isArray(bands) || bands.length !== BANDS || !bands.every(Number.isFinite)) return null;
    const now = bands.map((v) => Math.min(Math.max(v, 0), 1));
    // A beat is a sudden rise, and most of it is in the bass.
    const hit = this.#last ? now.reduce((sum, v, i) => sum + Math.max(v - this.#last[i], 0) * (i < 5 ? 1.6 : 0.5), 0) : 0;
    this.#last = now;
    this.#heard.push({ at, hit, level: now.reduce((a, b) => a + b, 0) / BANDS });
    while (this.#heard[0].at < at - MEMORY) this.#heard.shift();
    return now;
  }

  /** For a new song. */
  forget() { [this.#heard, this.#last, this.#tempo, this.#asked] = [[], undefined, null, 0]; }

  /** 0 for near silence, 1 for a wall of sound. Null before anything was heard. */
  get energy() {
    if (this.#heard.length < 30) return null;
    const levels = this.#heard.map((h) => h.level).sort((a, b) => a - b), at = (share) => levels[Math.floor(share * (levels.length - 1))];
    return Math.round(Math.min(at(0.5) * 0.9 + at(0.95) * 0.9, 1) * 100) / 100;
  }

  /** Beats per minute, or null while unsure. */
  get tempo() {
    const last = this.#heard.at(-1);
    if (last && last.at - this.#asked > 1000) [this.#asked, this.#tempo] = [last.at, this.#find()];
    return this.#tempo;
  }

  #find() {
    const from = this.#heard[0].at, long = this.#heard.at(-1).at - from;
    if (long < ENOUGH) return null;
    // The levels arrive unevenly, so lay the hits out on an even grid first.
    const grid = new Float64Array(Math.floor(long / STEP) + 1);
    for (const { at, hit } of this.#heard) {
      const place = (at - from) / STEP, i = Math.floor(place), rest = place - i;
      grid[i] += hit * (1 - rest);
      if (i + 1 < grid.length) grid[i + 1] += hit * rest;
    }
    const mean = grid.reduce((a, b) => a + b, 0) / grid.length, soft = grid.map((v, i) => ((grid[i - 1] ?? v) + 2 * v + (grid[i + 1] ?? v)) / 4 - mean);
    const power = soft.reduce((sum, v) => sum + v * v, 0);
    if (mean < 0.02) return null;
    // How well does the song match itself this much later?
    const match = (lag) => { let sum = 0; for (let i = lag; i < soft.length; i++) sum += soft[i] * soft[i - lag]; return sum / power / (1 - lag / soft.length); };
    const lag = (bpm) => 60_000 / bpm / STEP, most = Math.ceil(lag(SLOWEST)), least = Math.floor(lag(FASTEST));
    const scores = Array.from({ length: most * 4 + 2 }, (_, i) => (i < least - 1 ? 0 : match(i)));
    let best = null;
    for (let bpm = SLOWEST; bpm <= FASTEST; bpm += 0.5) {
      const at = (l) => { const i = Math.floor(l), rest = l - i; return scores[i] * (1 - rest) + scores[i + 1] * rest; };
      // One, two and four beats later should all match; and people hear most songs near 115.
      const score = (at(lag(bpm)) + at(lag(bpm) * 2) + at(lag(bpm) * 4)) * Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.75) ** 2);
      if (!best || score > best.score) best = { bpm, score };
    }
    return best.score > 0.35 ? Math.round(best.bpm) : null;
  }
}
