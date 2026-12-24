// Plays a finished run again from its moves alone, and says what it was really worth.
import { STAGES } from './story.js';
import { Run, STEP, moveOf } from './sim.js';

const LEGS = 100;
const STEPS = 120 * 60 * 40; // forty minutes of running
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// start: the stage the attempt began from. What was not run is not counted.
// legs: [{ seed, tutorial, steps, log: [step, move, step, move, ...] }], one for each time he got up and went on
export function replay(legs, start = 0) {
  if (!Array.isArray(legs) || !legs.length || legs.length > LEGS) return null;
  let left = STEPS;
  if (!whole(start, 0, STAGES.length - 1)) return null;
  let from = { from: STAGES[start].from };
  let run = null;
  for (const leg of legs) {
    if (run?.state === 'win') return null;
    if (!leg || !whole(leg.seed, 0, 1e9) || !whole(leg.steps, 1, left) || !Array.isArray(leg.log) || leg.log.length % 2 || leg.log.length > 8000) return null;
    left -= leg.steps;
    run = new Run({ seed: leg.seed, tutorial: !!leg.tutorial && !run && !start, ...from });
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
  return { score: run.score, won: run.state === 'win', chapter: run.ci, time: Math.round(run.time), falls: run.falls, skills: run.skills.length };
}
