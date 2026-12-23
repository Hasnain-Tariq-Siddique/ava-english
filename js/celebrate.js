// A short burst of colour for real wins: a passed check, a badge, the daily goal.
// Pure DOM and CSS, gone after about a second and a half, and skipped when the phone asks for less motion.
const COLORS = ['#2F74EA', '#7C3AED', '#059669', '#EA580C', '#DB2777', '#FBBF24'];
let last = 0;
export function celebrate(n = 70) {
  if (typeof document === 'undefined' || matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const now = Date.now(); if (now - last < 1500) return; last = now;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const x = (Math.random() - 0.5) * 2;                       // spread left and right from the middle
    p.style.cssText = `--x:${(x * 46).toFixed(1)}vw;--y:${(-38 - Math.random() * 30).toFixed(1)}vh;--r:${Math.round(Math.random() * 720 - 360)}deg;` +
      `--d:${(0.9 + Math.random() * 0.6).toFixed(2)}s;background:${COLORS[i % COLORS.length]};` +
      `width:${6 + Math.round(Math.random() * 5)}px;height:${8 + Math.round(Math.random() * 8)}px;border-radius:${Math.random() < 0.3 ? '50%' : '2px'}`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  navigator.vibrate?.([12, 40, 12]);
  setTimeout(() => box.remove(), 1800);
}
