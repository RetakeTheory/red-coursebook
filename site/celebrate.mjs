// Two short bursts aimed above the score. Only a fresh perfect submission calls this.
export function celebrate(score) {
  if (!score || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'perfect-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = Math.min(2, devicePixelRatio || 1);
  const {left, top, width} = score.getBoundingClientRect();
  const w = innerWidth, h = innerHeight;
  canvas.width = w * scale;
  canvas.height = h * scale;
  ctx.scale(scale, scale);
  const colors = ['#ed625b','#ffbc33','#33bc93','#7b90ff','#eb8cca','#af75d6'];
  const pieces = Array.from({length: w > 650 ? 96 : 60}, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return {
      x: left + width / 2 + side * Math.min(180, w * .26), y: top + 45,
      vx: (Math.random() - .5) * Math.min(850, w * 1.15),
      vy: -220 - Math.random() * 420, delay: Math.random() * .14 + (side > 0 ? .09 : 0),
      spin: Math.random() * 14 - 7, color: colors[i % colors.length], size: 5 + Math.random() * 5
    };
  });
  document.body.append(canvas);
  const start = performance.now();
  function draw(now) {
    const elapsed = (now - start) / 1000;
    if (elapsed > 1.95 || !score.isConnected || document.hidden) { canvas.remove(); return; }
    ctx.clearRect(0, 0, w, h);
    for (const p of pieces) {
      const t = elapsed - p.delay;
      if (t < 0) continue;
      ctx.save();
      ctx.translate(p.x + p.vx * (1 - Math.exp(-1.4 * t)) / 1.4, p.y + p.vy * t + 470 * t * t);
      ctx.rotate(t * p.spin);
      ctx.scale(1, Math.cos(9 * t + p.size));
      ctx.globalAlpha = Math.min(1, (1.95 - elapsed) * 3);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -2, p.size, 4.5);
      ctx.restore();
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
