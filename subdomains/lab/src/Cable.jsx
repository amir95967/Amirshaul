import { useEffect, useRef } from 'react';

const PLUG = (
  <>
    <path d="M-17-8h34v40h-34z" fill="#fff" stroke="#151515" strokeWidth="3" />
    <path d="M-10 20v10M-5 20v10M0 20v10M5 20v10M10 20v10" stroke="#151515" strokeWidth="2.4" />
    <path d="M-7-8h14v20h-14z" fill="#DDE0DE" stroke="#151515" strokeWidth="2" />
  </>
);

/**
 * One network cable running down the form. It hangs just above the next empty
 * port, and reaches the send button once every field is filled.
 *   boxRef   element the drawing is measured against
 *   step     how many ports in a row are filled
 *   plugged  the message is on its way: push the plug into the button
 */
export default function Cable({ boxRef, step, plugged }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const plug = useRef(null);
  const live = useRef({ at: 0, stops: [], raf: 0, step, plugged });

  useEffect(() => {
    const box = boxRef.current;
    const s = live.current;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    const draw = (len) => {
      const total = s.total;
      for (const p of [outer.current, inner.current]) p.style.strokeDasharray = `${len} ${total + 60}`;
      const a = outer.current.getPointAtLength(Math.max(0, len - 2));
      const b = outer.current.getPointAtLength(len);
      const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI - 90;
      plug.current.setAttribute('transform', `translate(${b.x} ${b.y}) rotate(${deg})`);
      s.at = len;
    };

    s.go = (jump) => {
      cancelAnimationFrame(s.raf);
      const to = s.plugged ? s.total : s.stops[Math.min(s.step, s.stops.length - 1)];
      const from = s.at;
      if (jump || calm.matches || Math.abs(to - from) < 1) { draw(to); return; }
      const t0 = performance.now();
      const ms = Math.min(1100, 420 + Math.abs(to - from) * 0.9);
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / ms);
        draw(from + (to - from) * (1 - (1 - t) ** 3));
        if (t < 1) s.raf = requestAnimationFrame(tick);
      };
      s.raf = requestAnimationFrame(tick);
    };

    const measure = () => {
      const o = box.getBoundingClientRect();
      const ports = [...box.querySelectorAll('[data-port]')].map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left - o.left + r.width / 2, y: r.top - o.top };
      });
      const btn = box.querySelector('[data-send]').getBoundingClientRect();
      const x = ports[0].x;
      const endX = btn.right - o.left + 26;
      const endY = btn.top - o.top + btn.height / 2;
      const slack = Math.min(15, x > 0 ? (o.width - x) * 0.6 : 15);

      let d = `M${x} -20`;
      let y = -20;
      ports.forEach((p, i) => {
        const k = i % 2 ? -slack : slack;
        const dy = p.y - y;
        d += ` C${x + k} ${y + dy * 0.3} ${x + k} ${y + dy * 0.6} ${x} ${p.y}`;
        y = p.y;
      });
      d += ` C${x} ${y + (endY - y) * 0.5} ${x + slack} ${endY} ${endX} ${endY}`;
      outer.current.setAttribute('d', d);
      inner.current.setAttribute('d', d);
      s.total = outer.current.getTotalLength();

      // Length at which the hanging plug sits right above each port.
      const lengthAtY = (target) => {
        let lo = 0;
        let hi = s.total;
        for (let i = 0; i < 18; i += 1) {
          const mid = (lo + hi) / 2;
          if (outer.current.getPointAtLength(mid).y < target) lo = mid; else hi = mid;
        }
        return lo;
      };
      s.stops = [...ports.map((p) => lengthAtY(p.y - 40)), s.total - 22];
      s.go(s.ready);
      s.ready = true;
    };

    const ro = new ResizeObserver(measure);
    ro.observe(box);
    document.fonts?.ready.then(measure);
    return () => { ro.disconnect(); cancelAnimationFrame(s.raf); s.ready = false; };
  }, [boxRef]);

  useEffect(() => {
    const s = live.current;
    s.step = step;
    s.plugged = plugged;
    if (s.stops.length) s.go(false);
  }, [step, plugged]);

  return (
    <svg className="cable" aria-hidden="true">
      <path ref={outer} className="cable-o" />
      <path ref={inner} className="cable-i" />
      <g ref={plug}>{PLUG}</g>
    </svg>
  );
}
