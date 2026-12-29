// The logo as a living eye: shut while the app is locked, a little more open with each number typed, wide open when you are in.
const PETAL = 'M32 17c-4.200-4.600-4.200-10.400 0-15 4.200 4.600 4.200 10.400 0 15z';
const IRIS = [
  ['M32 29.500A10.500 10.500 0 0 1 42.500 40', '#3d97ff'],
  ['M42.500 40A10.500 10.500 0 0 1 32 50.500', '#00c9a2'],
  ['M32 50.500A10.500 10.500 0 0 1 21.500 40', '#f47230'],
  ['M21.500 40A10.500 10.500 0 0 1 32 29.500', '#ffb51f'],
];
// 0 = both lids rest together, 1 = wide open. The corners stay where they are.
function lids(open) {
  const up = d => +(40 + d * (0.5 - 1.5 * open)).toFixed(2),
    low = d => +(40 + d * (0.5 + 0.5 * open)).toFixed(2);
  return `M4 40C12 ${up(13)} 22 ${up(19)} 32 ${up(19)}S52 ${up(13)} 60 40C52 ${low(13)} 42 ${low(19)} 32 ${low(19)}S12 ${low(13)} 4 40z`;
}
const irisTurn = open => `rotate(${Math.round((open - 1) * 200)} 32 40)`; // turns like the dial of a safe

let eyes = 0;
function eye(open = 0) {
  const id = `lids${++eyes}`;
  return `<svg class="eye ${open === 1 ? 'wide' : ''}" viewBox="0 0 64 64" data-open="${open}" aria-hidden="true"><clipPath id="${id}"><path d="${lids(open)}"/></clipPath>
    <g fill="#ffb51f">${[-34, 0, 34].map((a, i) => `<g transform="rotate(${a} 32 39)"><path class="petal" style="--i:${i}" d="${PETAL}"/></g>`).join('')}</g>
    <g clip-path="url(#${id})"><g class="iris" transform="${irisTurn(open)}" fill="none" stroke-width="7">${IRIS.map(([d, c]) => `<path d="${d}" stroke="${c}"/>`).join('')}</g><circle cx="32" cy="40" r="3.600" fill="currentColor"/></g>
    <path class="lids" d="${lids(open)}" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/></svg>`;
}

// Moves the lids from wherever they are now, so quick typing stays smooth.
function openEye(svg, to, ms = 520) {
  const from = +svg.dataset.open,
    turn = (svg.turn = {}),
    start = performance.now();
  const draw = v => {
    svg.dataset.open = v;
    svg.querySelectorAll('clipPath path, .lids').forEach(p => p.setAttribute('d', lids(v)));
    svg.querySelector('.iris').setAttribute('transform', irisTurn(v));
  };
  svg.classList.toggle('wide', to === 1);
  if (calm.matches) return draw(to);
  requestAnimationFrame(function step(now) {
    if (svg.turn !== turn || !svg.isConnected) return;
    const p = Math.min(Math.max((now - start) / ms, 0), 1);
    draw(from + (to - from) * (1 - (1 - p) ** 4));
    if (p < 1) requestAnimationFrame(step);
  });
}

if (typeof module !== 'undefined') module.exports = { lids };
