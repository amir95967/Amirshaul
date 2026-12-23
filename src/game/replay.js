// Plays a finished run again from its moves alone, and says what it was really worth.
import { CHAPTERS } from './story.js';
import { Run, STEP, moveOf } from './sim.js';

const LEGS = 25;
const STEPS = 120 * 60 * 15; // a quarter of an hour of running
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// legs: [{ seed, tutorial, steps, log: [step, move, step, move, ...] }], one for each time he got up and went on
export function replay(legs) {
  if (!Array.isArray(legs) || !legs.length || legs.length > LEGS) return null;
  let left = STEPS;
  let from = { from: 0 };
  let run = null;
  for (const leg of legs) {
    if (run?.state === 'win') return null;
    if (!leg || !whole(leg.seed, 0, 1e9) || !whole(leg.steps, 1, left) || !Array.isArray(leg.log) || leg.log.length % 2 || leg.log.length > 8000) return null;
    left -= leg.steps;
    run = new Run({ seed: leg.seed, tutorial: !!leg.tutorial && !run, ...from });
    let i = 0;
    let last = 0;
    while (run.n < leg.steps && run.state === 'run') {
      while (i < leg.log.length && leg.log[i] === run.n) {
        const m = moveOf(leg.log[i + 1]);
        if (!m) return null;
        run.input(m);
        i += 2;
      }
      if (i < leg.log.length && (!whole(leg.log[i], last, leg.steps) || leg.log[i] < run.n)) return null;
      last = run.n;
      run.step(STEP);
    }
    // Each part has to end the way it says: with a fall or at the door.
    if (run.state === 'run') return null;
    from = run.again();
  }
  return { score: run.score, won: run.state === 'win', chapter: Math.min(run.ci, CHAPTERS.length - 1), time: Math.round(run.time), falls: run.falls, skills: run.skills.length };
}
