// Small SVG charts. Each chart is a spec; draw() sizes it to its box.
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rs = cash;

const charts = {};
const onScreen = {}; // what each chart shows now, so the next change can flow from it

// A legend entry with go (an attribute) can be tapped.
const legendOf = series =>
  `<div class="legend">${series.map(s => `<${s.go ? `button class="key" ${s.go}` : 'span'}><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</${s.go ? 'button' : 'span'}>`).join('')}</div>`;

// spec: { series:[{name, color, values, go}], stacked, height, label(i), pick(i, k), at }
// pick is called for a tap at point i on series k (-1: beside every series); at is the point picked before.
function areaChart(id, spec) {
  charts[id] = spec;
  return `${legendOf(spec.series)}<div class="chart ${spec.pick ? 'taps' : ''}" data-chart="${id}" style="height:${spec.height}px"></div>`;
}

function niceMax(v) {
  const step = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 6, 8, 10].map(m => m * step).find(m => m >= v) || 10 * step;
}

// Same shape at a different number of points, so one chart can flow into the next.
const resample = (values, n) =>
  Array.from({ length: n }, (_, i) => {
    const at = n < 2 ? 0 : (i * (values.length - 1)) / (n - 1),
      lo = Math.floor(at),
      hi = Math.ceil(at);
    return values[lo] + (values[hi] - values[lo]) * (at - lo) || 0;
  });

// ms > 0 morphs from what is on screen to the new numbers.
function draw(el, ms) {
  const id = el.dataset.chart,
    spec = charts[id];
  const w = el.clientWidth,
    h = spec.height,
    left = 46,
    bottom = 22,
    top = 8;
  const n = Math.max(...spec.series.map(s => s.values.length));
  const target = spec.series.map(s => Array.from({ length: n }, (_, i) => s.values[i] ?? 0));
  // For stacked charts each series sits on the ones before it.
  const under = values =>
    values.map((_, k) =>
      Array.from({ length: n }, (_, i) => (spec.stacked ? values.slice(0, k).reduce((sum, v) => sum + v[i], 0) : 0)),
    );
  const floors = under(target);
  const max = niceMax(Math.max(...target.flatMap((v, k) => v.map((val, i) => val + floors[k][i])), 4)); // 4: below it the five lines would carry the same whole number twice
  const x = i => left + (w - left - 4) * (n < 2 ? 0 : i / (n - 1));
  const y = (v, scale) => top + (h - top - bottom) * (1 - v / scale);
  const parts = [0, 0.25, 0.5, 0.75, 1];

  const grid = parts
    .map(
      f => `<line x1="${left}" x2="${w}" y1="${y(f, 1)}" y2="${y(f, 1)}" stroke="var(--line)"/>
    <text class="yl" x="${left - 8}" y="${y(f, 1) + 4}" text-anchor="end"></text>`,
    )
    .join('');
  const ticks = Math.min(n, w < 420 ? 3 : 6);
  const xs = Array.from({ length: ticks }, (_, t) => Math.round((t * (n - 1)) / Math.max(ticks - 1, 1)));
  const axis = xs
    .map(
      (i, t) =>
        `<text x="${x(i)}" y="${h - 6}" text-anchor="${t === 0 ? 'start' : t === ticks - 1 ? 'end' : 'middle'}">${spec.label(i)}</text>`,
    )
    .join('');

  const shapes = spec.series
    .map((s, k) =>
      spec.stacked
        ? `<path data-area="${k}" fill="${s.color}" fill-opacity=".85" stroke="var(--solid)" stroke-width="2"/>`
        : `${k === 0 ? `<path data-area="0" fill="url(#fade-${id})"/>` : ''}<path data-line="${k}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="6 5"' : ''}/>`,
    )
    .join('');

  // Marks the month the plan reaches zero.
  const done = spec.point ?? (spec.marker ? target[0].findIndex((v, i) => i > 0 && v <= 0) : -1);
  const marker =
    done > 0
      ? `<g class="marker" transform="translate(${x(done)},${y(target[0][done], max)})">
    <circle class="ring" r="5" fill="none" stroke="${spec.series[0].color}" stroke-width="2"/><circle r="5" fill="${spec.series[0].color}" stroke="var(--solid)" stroke-width="2"/>
    <text y="${spec.point ? 24 : -14}" text-anchor="${x(done) > w - 90 ? 'end' : x(done) < 130 ? 'start' : 'middle'}" style="fill:var(--ink);font-weight:600">${spec.marker}</text></g>`
      : '';
  const chosen =
    spec.at >= 0 && spec.at < n
      ? `<line class="chosen" x1="${x(spec.at)}" x2="${x(spec.at)}" y1="${top}" y2="${h - bottom}" stroke="var(--ink)" stroke-width="2"/>`
      : '';
  const dots = spec.stacked
    ? ''
    : spec.series
        .map(s => `<circle class="dotmark" r="4.5" fill="${s.color}" stroke="var(--solid)" stroke-width="2"/>`)
        .join('');

  el.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="${esc(spec.series.map(s => s.name).join(', '))} over time">
    <defs><linearGradient id="fade-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${spec.series[0]?.color}" stop-opacity=".28"/><stop offset="1" stop-color="${spec.series[0]?.color}" stop-opacity="0"/></linearGradient></defs>
    ${grid}<g class="plot${spec.stacked ? ' stacked' : ''}">${shapes}</g>${axis}${chosen}${marker}
    <line class="cursor" y1="${top}" y2="${h - bottom}" stroke="var(--dim)" stroke-dasharray="3 3"/>${dots}</svg>`;

  const paint = (values, scale) => {
    const base = under(values);
    el.querySelectorAll('.yl').forEach((t, i) => {
      t.textContent = short(scale * parts[i]);
    });
    values.forEach((v, k) => {
      const points = v.map((val, i) => `${x(i)},${y(val + base[k][i], scale)}`);
      const floor = v.map((_, i) => `${x(i)},${y(base[k][i], scale)}`).reverse();
      el.querySelector(`[data-area="${k}"]`)?.setAttribute('d', `M${points.join('L')}L${floor.join('L')}Z`);
      el.querySelector(`[data-line="${k}"]`)?.setAttribute('d', `M${points.join('L')}`);
    });
    onScreen[id] = { values, max: scale };
  };

  const from = onScreen[id];
  if (!ms || !from || matchMedia('(prefers-reduced-motion: reduce)').matches) paint(target, max);
  else {
    const begin = target.map((_, k) => (from.values[k] ? resample(from.values[k], n) : Array(n).fill(0)));
    const started = performance.now();
    const step = now => {
      if (!el.isConnected) return;
      const p = Math.min(Math.max((now - started) / ms, 0), 1),
        e = 1 - (1 - p) ** 3;
      paint(
        begin.map((v, k) => v.map((val, i) => val + (target[k][i] - val) * e)),
        from.max + (max - from.max) * e,
      );
      if (p < 1) requestAnimationFrame(step);
    };
    paint(begin, from.max);
    requestAnimationFrame(step);
  }

  const cursor = el.querySelector('.cursor');
  const marks = el.querySelectorAll('.dotmark');
  const tip = document.getElementById('tip');
  const pointAt = e =>
    Math.max(
      0,
      Math.min(n - 1, Math.round(((e.clientX - el.getBoundingClientRect().left - left) / (w - left - 4)) * (n - 1))),
    );
  el.onclick =
    spec.pick &&
    (e => {
      const i = pointAt(e),
        v = (1 - (e.clientY - el.getBoundingClientRect().top - top) / (h - top - bottom)) * max;
      const far = target.map(s => Math.abs(s[i] - v));
      tip.classList.remove('on');
      spec.pick(i, spec.stacked ? target.findIndex((s, k) => v <= floors[k][i] + s[i]) : far.indexOf(Math.min(...far)));
    });
  el.onpointermove = e => {
    const i = pointAt(e);
    cursor.style.transform = `translateX(${x(i)}px)`;
    marks.forEach((m, k) => {
      m.style.transform = `translate(${x(i)}px, ${y(target[k][i], max)}px)`;
    });
    el.classList.add('live');
    tip.innerHTML =
      `<strong>${spec.label(i)}</strong>` +
      spec.series
        .map(
          (s, k) =>
            `<div><i class="dot" style="background:${s.color}"></i>${esc(s.name)}<b>${rs((spec.real?.[k] || target[k])[i])}</b></div>`,
        )
        .join('');
    tip.classList.add('on');
    tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px';
    tip.style.top = e.clientY + 14 + 'px';
  };
  el.onpointerleave = () => {
    tip.classList.remove('on');
    el.classList.remove('live');
  };
}

const drawCharts = (ms = 0) => document.querySelectorAll('[data-chart]').forEach(el => draw(el, ms));
// An amount stays on one line: one too long for its box gets smaller letters.
function fitAmounts(box) {
  const all = [...box.querySelectorAll('.big')].filter(
      b => b.clientWidth && b.textContent.length < 23 && /\d/.test(b.textContent),
    ),
    over = b => b.scrollWidth > b.clientWidth;
  all.forEach(b => {
    b.style.fontSize = '';
    b.style.whiteSpace = 'nowrap';
  });
  all.filter(over).forEach(b => {
    for (let px = parseFloat(getComputedStyle(b).fontSize); px > 12 && over(b);)
      b.style.fontSize = (px = Math.min(px - 1, Math.floor((px * b.clientWidth) / b.scrollWidth))) + 'px';
  });
}
// Fills a box again. A long month chart stays where the reader scrolled it; a new page starts at the newest month.
function refill(box, html, fresh = false) {
  const was = fresh ? [] : [...box.querySelectorAll('.bars')].map(b => b.scrollLeft);
  box.innerHTML = html;
  box.querySelectorAll('[data-amount]').forEach(el => dress(el));
  fitAmounts(box);
  box.querySelectorAll('.bars').forEach((b, i) => {
    b.scrollLeft = was[i] ?? b.scrollWidth;
    const on = b.querySelector('[aria-pressed=true]');
    if (on && (on.offsetLeft < b.scrollLeft || on.offsetLeft + on.offsetWidth > b.scrollLeft + b.clientWidth))
      b.scrollLeft = on.offsetLeft - b.clientWidth / 2;
  });
}
// An amount shows its commas until you go into its box: a zero too many in 4,50,000 is seen at once, in 450000 it is not.
const rawOf = el => el.dataset.raw ?? el.value;
function undress(el) {
  if (el.dataset.raw === undefined) return;
  const raw = el.dataset.raw;
  delete el.dataset.raw;
  el.type = 'number';
  el.value = raw;
}
function dress(el, raw = rawOf(el)) {
  undress(el);
  el.value = raw;
  if (el.value === '') return;
  el.dataset.raw = raw;
  el.type = 'text';
  el.value = Number(raw).toLocaleString(
    coin.local === 'en-IN' ? 'en-IN' : 'en-GB',
    Number(raw) % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {},
  );
}
document.addEventListener('focusin', e => {
  if (e.target.matches('[data-amount]')) {
    undress(e.target);
    e.target.dataset.good = e.target.value;
  }
});
// Heard before the page hears it, so no sum ever sees a number that cannot be an amount.
document.addEventListener(
  'input',
  e => {
    const el = e.target;
    if (!el.matches('[data-amount]')) return;
    if (Number(el.value) > MOST) {
      el.value = el.dataset.good ?? el.defaultValue;
      toast('That is too big to be an amount, so the box keeps the number from before.');
    }
    el.dataset.good = el.value;
  },
  true,
);
document.addEventListener('focusout', e => {
  if (e.target.matches('[data-amount]')) dress(e.target);
});
addEventListener('resize', () => drawCharts());

// Pointing at a ring segment, or its row, lights it up and shows its amount in the middle.
document.addEventListener('pointerover', e => {
  const part = e.target.closest('.donut [data-part]');
  document.querySelectorAll('.donut').forEach(box => {
    const here = part && box.contains(part) ? part.dataset.part : null;
    box.classList.toggle('dimmed', here !== null);
    box.querySelectorAll('[data-part]').forEach(n => n.classList.toggle('lit', n.dataset.part === here));
    const ring = box.querySelector(`circle[data-part="${here}"]`);
    const centre = box.querySelector('.centre'),
      caption = box.querySelector('.caption');
    centre.textContent = ring ? ring.dataset.value : centre.dataset.home;
    caption.textContent = ring ? ring.dataset.name : caption.dataset.home;
  });
});

// Spider chart. series: [{name, color, values 1..5}], axes: labels.
function radar(series, axes) {
  const cx = 230,
    cy = 150,
    r = 105;
  const point = (i, v) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
    return [cx + (Math.cos(a) * r * v) / 5, cy + (Math.sin(a) * r * v) / 5];
  };
  const ring = v => axes.map((_, i) => point(i, v).join(',')).join(' ');
  const web =
    [1, 2, 3, 4, 5].map(v => `<polygon points="${ring(v)}" fill="none" stroke="var(--line)"/>`).join('') +
    axes
      .map((label, i) => {
        const [x, y] = point(i, 6.1);
        return `<line x1="${cx}" y1="${cy}" x2="${point(i, 5)[0]}" y2="${point(i, 5)[1]}" stroke="var(--line)"/>
        <text x="${x}" y="${y + 4}" text-anchor="${Math.abs(x - cx) < 20 ? 'middle' : x > cx ? 'start' : 'end'}">${label}</text>`;
      })
      .join('');
  const shapes = series
    .map(
      (
        s,
        k,
      ) => `<polygon class="shape" style="animation-delay:${0.2 + k * 0.15}s" points="${s.values.map((v, i) => point(i, v).join(',')).join(' ')}"
    fill="${s.color}" fill-opacity="${k ? 0.08 : 0.22}" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`,
    )
    .join('');
  return `${legendOf(series)}
    <div class="chart"><svg viewBox="0 0 460 305" width="100%" role="img" aria-label="Scores of the top ideas">${web}${shapes}</svg></div>`;
}

// parts: [{name, value, color, go, on}]. go makes a part a button, on marks the picked one: its amount stays in the middle.
function donut(parts, whole, about) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1,
    on = parts.find(p => p.on),
    centre = on ? short(on.value) : whole,
    caption = on ? on.name : about,
    share = shares(parts.map(p => p.value));
  const r = 62,
    c = 2 * Math.PI * r;
  let used = 0;
  const rings = parts
    .map((p, i) => {
      if (p.value <= 0) return '';
      const len = (c * p.value) / total;
      const ring = `<circle ${p.go || ''} class="${p.on ? 'on' : ''}" data-part="${i}" data-name="${esc(p.name)}" data-value="${rs(p.value)}" r="${r}" cx="80" cy="80" fill="none" stroke="${p.color}" stroke-width="20"
      stroke-dasharray="${Math.max(len - 2, 0)} ${c}" stroke-dashoffset="${-used}" transform="rotate(-90 80 80)"/>`;
      used += len;
      return ring;
    })
    .join('');
  const rows = parts
    .map(
      (p, i) =>
        `<${p.go ? `button class="tap" ${p.go}` : 'div'} data-part="${i}"><i class="dot" style="background:${p.color}"></i>${esc(p.name)}<span class="end">${share[i]}%</span></${p.go ? 'button' : 'div'}>`,
    )
    .join('');
  return `<div class="donut ${on ? 'picked' : ''}"><svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="${esc(caption)}">
    <mask id="wipe" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="160"><circle class="wipe" r="${r}" cx="80" cy="80" fill="none" stroke="#fff" stroke-width="30" stroke-dasharray="${c} 0" transform="rotate(-90 80 80)"/></mask>
    <g mask="url(#wipe)">${rings}</g>
    <text class="centre" data-home="${centre}" x="80" y="78" text-anchor="middle" style="fill:var(--ink);font-size:20px;font-weight:700">${centre}</text>
    <text class="caption" data-home="${esc(caption)}" x="80" y="96" text-anchor="middle" style="fill:var(--dim);font-size:11px">${esc(caption)}</text></svg><div class="list">${rows}</div></div>`;
}

// Small tooltips for bars made of plain boxes: "Title|line|line" in data-tip.
document.addEventListener('pointermove', e => {
  const el = e.target.closest?.('[data-tip]'),
    tip = document.getElementById('tip');
  if (!el) {
    if (tip.dataset.plain) {
      tip.classList.remove('on');
      delete tip.dataset.plain;
    }
    return;
  }
  const [title, ...lines] = el.dataset.tip.split('|');
  tip.innerHTML = `<strong>${esc(title)}</strong>${lines.map(l => `<div>${esc(l)}</div>`).join('')}`;
  tip.dataset.plain = 1;
  tip.classList.add('on');
  tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px';
  tip.style.top = e.clientY + 14 + 'px';
});
