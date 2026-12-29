// The eye on the front page. Its iris is a spending chart: an average month of the invented family.
// It opens once, looks where the pointer goes, and says what a colour stands for.
const MONTH = [
  ['School and kids', 16800, '#3d97ff'],
  ['Family support', 15000, '#f47230'],
  ['Home', 14490, '#00c9a2'],
  ['Groceries', 12024, '#ffb51f'],
  ['Fuel and travel to work', 10729, '#ee7fac'],
  ['Eating out and fun', 13843, '#35c24a'],
];
const PETAL = 'M32 17c-4.200-4.600-4.200-10.400 0-15 4.200 4.600 4.200 10.400 0 15z';
const lids = o => {
  const up = d => 40 + d * (0.5 - 1.5 * o),
    low = d => 40 + d * (0.5 + 0.5 * o);
  return `M4 40C12 ${up(13)} 22 ${up(19)} 32 ${up(19)}S52 ${up(13)} 60 40C52 ${low(13)} 42 ${low(19)} 32 ${low(19)}S12 ${low(13)} 4 40z`;
};
const spot = turn => {
  const a = turn * 2 * Math.PI - Math.PI / 2;
  return `${(32 + 10.5 * Math.cos(a)).toFixed(3)} ${(40 + 10.5 * Math.sin(a)).toFixed(3)}`;
};
const gaze = document.getElementById('gaze'),
  seen = document.getElementById('seen'),
  calm = matchMedia('(prefers-reduced-motion: reduce)');
const whole = MONTH.reduce((s, m) => s + m[1], 0),
  rupees = n => '₹' + n.toLocaleString('en-IN');
let from = 0;
const ring = MONTH.map(([name, value, colour], i) => {
  const to = from + value / whole,
    gap = 0.006,
    d = `M${spot(from + gap)}A10.5 10.5 0 0 1 ${spot(to - gap)}`;
  from = to;
  return `<path class="slice" data-i="${i}" d="${d}" stroke="${colour}" tabindex="0" role="button" aria-label="${name}, ${rupees(value)} a month"/>`;
}).join('');
gaze.querySelector('img').outerHTML =
  `<svg viewBox="0 0 64 62" role="group" aria-label="An eye. Its iris is a chart of one month of spending."><clipPath id="lid"><path/></clipPath>
  <g fill="#ffb51f">${[-34, 0, 34].map(a => `<path d="${PETAL}" transform="rotate(${a} 32 39)"/>`).join('')}</g>
  <g clip-path="url(#lid)"><g id="iris"><g id="dial" fill="none" stroke-width="7">${ring}</g><circle cx="32" cy="40" r="3.6" fill="#fff"/></g></g>
  <path id="rim" fill="none" stroke="#fff" stroke-width="3.6" stroke-linejoin="round"/></svg>`;

const svg = gaze.querySelector('svg'),
  rim = document.getElementById('rim'),
  lid = svg.querySelector('#lid path'),
  iris = document.getElementById('iris'),
  dial = document.getElementById('dial');
const draw = open => {
  rim.setAttribute('d', lids(open));
  lid.setAttribute('d', lids(open));
  dial.setAttribute('transform', `rotate(${(open - 1) * 200} 32 40)`);
};
draw(calm.matches ? 1 : 0);
if (!calm.matches) {
  const start = performance.now() + 350;
  requestAnimationFrame(function step(now) {
    const p = Math.min(Math.max((now - start) / 1300, 0), 1);
    draw(1 - (1 - p) ** 4);
    if (p < 1) requestAnimationFrame(step);
  });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let x = 0,
      y = 0,
      atX = 0,
      atY = 0,
      moving = false;
    const follow = () => {
      atX += (x - atX) * 0.14;
      atY += (y - atY) * 0.14;
      iris.setAttribute('transform', `translate(${atX.toFixed(3)} ${atY.toFixed(3)})`);
      moving = Math.abs(x - atX) + Math.abs(y - atY) > 0.01;
      if (moving) requestAnimationFrame(follow);
    };
    addEventListener(
      'pointermove',
      e => {
        const box = svg.getBoundingClientRect(),
          dx = e.clientX - box.left - box.width / 2,
          dy = e.clientY - box.top - box.height * 0.64,
          far = Math.hypot(dx, dy) || 1,
          by = Math.min(far / 260, 1);
        x = (dx / far) * by * 4.4;
        y = (dy / far) * by * 2.2;
        if (!moving) {
          moving = true;
          requestAnimationFrame(follow);
        }
      },
      { passive: true },
    );
  }
}

const show = i => {
  gaze.classList.toggle('picked', i >= 0);
  svg.querySelectorAll('.slice').forEach((s, n) => s.classList.toggle('on', n === i));
  seen.innerHTML =
    i < 0
      ? `<b>${rupees(whole)}</b>a month of everyday spending, invented family. Point at a colour.`
      : `<b>${rupees(MONTH[i][1])}</b>${MONTH[i][0]}, in an average month`;
};
const at = e => +(e.target.closest('.slice')?.dataset.i ?? -1);
svg.addEventListener('pointerover', e => show(at(e)));
svg.addEventListener('pointerleave', () => show(-1));
svg.addEventListener('focusin', e => show(at(e)));
svg.addEventListener('focusout', () => show(-1));
svg.addEventListener('click', e => show(at(e)));
show(-1);

if (!calm.matches)
  document
    .getElementById('film')
    .play()
    .catch(() => {}); // muted; a visitor who asked for less motion presses play
