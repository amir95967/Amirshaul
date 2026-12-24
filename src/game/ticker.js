// A clock that goes on when the page is in a background tab: browsers slow down the timers of a hidden page,
// but not those of its helpers. Where helpers are not allowed, an ordinary timer does.
const jobs = new Map();
let next = 1;
let helper;
function start() {
  if (helper !== undefined) return;
  try {
    helper = new Worker(URL.createObjectURL(new Blob(['const t={};onmessage=(e)=>{const [id,ms]=e.data;clearInterval(t[id]);if(ms)t[id]=setInterval(()=>postMessage(id),ms)}'], { type: 'text/javascript' })));
    helper.onmessage = (e) => jobs.get(e.data)?.fn();
    helper.onerror = () => { helper = null; for (const j of jobs.values()) j.timer ??= setInterval(j.fn, j.ms); };
  } catch { helper = null; }
}
// Calls fn every ms milliseconds; the answer stops it.
export function every(ms, fn) {
  start();
  const id = next;
  next += 1;
  const job = { fn, ms, timer: helper ? null : setInterval(fn, ms) };
  jobs.set(id, job);
  helper?.postMessage([id, ms]);
  return () => { jobs.delete(id); clearInterval(job.timer); helper?.postMessage([id, 0]); };
}
