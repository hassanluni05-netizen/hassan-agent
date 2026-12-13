// 3D particle orb, plain canvas (no library). Modes change colour and motion.
export function createOrb(canvas) {
  const g = canvas.getContext('2d');
  const N = 700, pts = Array.from({ length: N }, (_, i) => {
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  const MODES = { idle: [190, .04, .25], listening: [150, .14, .5], thinking: [275, .09, 1.6], speaking: [35, .18, .8] };
  let mode = 'idle', amp = .04, spin = 0, last = 0, hue = 190, t = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    const [h, a, s] = MODES[mode];
    hue += (h - hue) * .08; amp += (a - amp) * .08;
    spin += dt * s * (still ? .2 : 1); t += dt * (still ? .2 : 1);
    const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, ht = canvas.clientHeight;
    if (w && ht) {
      if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(ht * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, ht);
      const cx = w / 2, cy = ht / 2, R = Math.min(w, ht) * .34;
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.5);
      glow.addColorStop(0, `hsla(${hue},100%,65%,.35)`); glow.addColorStop(1, `hsla(${hue},100%,50%,0)`);
      g.fillStyle = glow; g.fillRect(0, 0, w, ht);
      g.globalCompositeOperation = 'lighter';
      for (const [x, y, z] of pts) {
        const k = 1 + amp * Math.sin(5 * x + t * 3) * Math.sin(4 * y + t * 2.3) * 2;
        const X = (x * Math.cos(spin) + z * Math.sin(spin)) * k, Z = (z * Math.cos(spin) - x * Math.sin(spin)) * k;
        const Y = y * k * .94 - Z * .34, depth = Z * .94 + y * k * .34;
        const p = 2.6 / (2.6 - depth);
        g.fillStyle = `hsla(${hue + y * 30},100%,${60 + depth * 20}%,${.25 + (depth + 1) * .35})`;
        g.beginPath(); g.arc(cx + X * R * p, cy + Y * R * p, 1.1 * p, 0, 7); g.fill();
      }
      g.lineWidth = 1; g.strokeStyle = `hsla(${hue},100%,70%,.35)`;
      for (const [rx, tilt, dir] of [[1.35, .4, 1], [1.5, -.55, -1]]) {
        g.beginPath(); g.ellipse(cx, cy, R * rx, R * rx * .28, tilt, spin * dir * 1.5, spin * dir * 1.5 + 4.6); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { set: m => { if (MODES[m]) { mode = m; canvas.dataset.mode = m; } } };
}
