// The money report on sheets of paper: what stands on the screen is what comes out of the printer. The numbers come from report.js.
const CHAPTERS = {
  glance: 'Your money at a glance',
  flow: 'Money in, money out',
  where: 'Where the money goes',
  loans: 'Your loans',
  worth: 'What you own and what you owe',
  invest: 'Your investments',
  guard: 'Protection for the family',
  road: 'Safety money and the road ahead',
  plan: 'Your action plan',
  method: 'How these numbers were made',
};
const leftOut = new Set(); // chapters the user does not want on paper
let onePage = false,
  paperPass = '';
const letterPaper = () => window.DRASHTA?.letter ?? ['USD', 'CAD'].includes(coin.code); // the Mac knows its own paper; a browser does not tell
const pageRule = document.head.appendChild(document.createElement('style')); // the report brings its own margins, the family sheet does not

// ---- small pieces ----
const minus = v => (v < 0 ? '−' : '');
const whole = v => `${minus(v)}${cash(Math.abs(v))}`;
// To the last paisa, with the paise a little quieter, so a column can be added up by hand.
const exact = v => {
  if (coin.hidden) return cash(v);
  const t = cash2(Math.abs(v));
  return `${minus(v)}${t.slice(0, -3)}<i>${t.slice(-3)}</i>`;
};
// Averages are whole amounts. A column gets paise only when one of its amounts has them.
const tidy = (...v) => (v.flat().every(Number.isInteger) ? whole : exact);
const piece = (title, body, note = '', cls = '') =>
  `<section class="piece ${cls}">${title ? `<h3>${title}</h3>` : ''}${body}${note ? `<p class="fine">${note}</p>` : ''}</section>`;
// cols: [heading, class]. A row is a list of cells, or a ready <tr>. l = left, w = may wrap anywhere, k = wraps between words, q = quiet.
const sheetTable = (cols, rows, foot = [], cls = '') => {
  const line = (r, tag = 'td') =>
    `<tr>${r.map((c, i) => `<${tag} class="${cols[i][1] || ''}">${c}</${tag}>`).join('')}</tr>`;
  return `<table class="${cls}"><thead>${line(
    cols.map(c => c[0]),
    'th',
  )}</thead><tbody>${rows.map(r => (typeof r === 'string' ? r : line(r))).join('')}</tbody>${foot.length ? `<tfoot>${line(foot)}</tfoot>` : ''}</table>`;
};
const MARKS = {
  good: ['M5 12.500l4.500 4.500L19 7.500', 'Healthy'],
  watch: ['M12 6.500v7M12 17.300h.01', 'Watch'],
  act: ['M12 5v9M7.500 10.500L12 15l4.500-4.500M6 19h12', 'Act now'],
};
const mark = state =>
  `<span class="sign ${state}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${MARKS[state][0]}"/></svg>${MARKS[state][1]}</span>`;
const noticed = (list, title = 'What stands out') =>
  list.length
    ? piece(title, `<ul class="seen">${list.map(n => `<li><b>${esc(n.title)}</b> ${esc(n.text)}</li>`).join('')}</ul>`)
    : '';

// ---- charts for paper: a fixed size and no movement. The amounts stand beside them in a table. ----
// areas lie on top of each other, lines do not. marks: { i, v, text } names one point.
function paperPlot({ areas = [], lines = [], marks = [], label, h = 210, w = 682, wash = false }) {
  const n = Math.max(...[...areas, ...lines].map(s => s.values.length)),
    left = 44,
    right = 8,
    top = 10,
    bottom = 22,
    low = Math.min(0, ...lines.flatMap(l => l.values));
  const sums = Array.from({ length: n }, (_, i) => areas.reduce((s, a) => s + (a.values[i] || 0), 0)),
    max = niceMax(Math.max(1, ...sums, ...lines.flatMap(l => l.values))),
    x = i => left + (w - left - right) * (n < 2 ? 0 : i / (n - 1)),
    y = v => top + (h - top - bottom) * (1 - (v - low) / (max - low)),
    at = (v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  const rules = [0, 0.25, 0.5, 0.75, 1]
    .map(
      f =>
        `<line class="${f ? 'rule' : 'base'}" x1="${left}" x2="${w - right}" y1="${y(max * f)}" y2="${y(max * f)}"/><text x="${left - 8}" y="${y(max * f) + 3.5}" text-anchor="end">${short(max * f)}</text>`,
    )
    .join('');
  const ticks = Math.min(n, 7),
    names = Array.from({ length: ticks }, (_, t) => Math.round((t * (n - 1)) / Math.max(ticks - 1, 1)))
      .map(
        (i, t) =>
          `<text x="${x(i)}" y="${h - 5}" text-anchor="${t === 0 ? 'start' : t === ticks - 1 ? 'end' : 'middle'}">${label(i)}</text>`,
      )
      .join('');
  let under = Array(n).fill(0);
  const bands = areas
    .map(a => {
      const over = under.map((v, i) => v + (a.values[i] || 0)),
        d = `M${over.map(at).join('L')}L${under.map(at).reverse().join('L')}Z`;
      under = over;
      return `<path d="${d}" fill="${a.color}" stroke="#fff" stroke-width="1.500"/>`;
    })
    .join('');
  const strokes = lines
    .map(
      l =>
        `${wash ? `<path d="M${l.values.map(at).join('L')}L${x(l.values.length - 1)},${y(Math.max(low, 0))}L${left},${y(Math.max(low, 0))}Z" fill="${l.color}" opacity=".12"/>` : ''}<path d="M${l.values.map(at).join('L')}" fill="none" stroke="${l.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${l.dash ? 'stroke-dasharray="6 4"' : ''}/>`,
    )
    .join('');
  const dots = marks
    .map(
      ({ i, v, text }) =>
        `<circle cx="${x(i)}" cy="${y(v)}" r="4.500" fill="var(--navy)" stroke="#fff" stroke-width="2"/><text class="said" x="${x(i)}" y="${y(v) < 34 ? y(v) + 20 : y(v) - 11}" text-anchor="${x(i) > w - 110 ? 'end' : x(i) < 130 ? 'start' : 'middle'}">${text}</text>`,
    )
    .join('');
  return `<svg class="pplot" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${rules}${bands}${strokes}${names}${dots}</svg>`;
}
const paperKey = parts =>
  `<p class="pkey">${parts.map(([name, color, dash]) => `<span><i class="${dash ? 'dash' : ''}" style="--k:${color}"></i>${name}</span>`).join('')}</p>`;
const OUTS = [
  ['spend', 'Spent', 'var(--c1)'],
  ['emi', 'Loan EMIs', 'var(--c2)'],
  ['invest', 'Invested', 'var(--c4)'],
];
function monthColumns(rows, h = 196, w = 682) {
  const left = 44,
    top = 10,
    bottom = 22,
    of = (r, k) => Math.max(r[k], 0),
    out = r => OUTS.reduce((s, [k]) => s + of(r, k), 0),
    max = niceMax(Math.max(1, ...rows.map(r => Math.max(of(r, 'in'), out(r))))),
    y = v => top + (h - top - bottom) * (1 - v / max),
    slot = (w - left) / rows.length,
    bar = Math.min(24, slot * 0.3);
  const rules = [0, 0.25, 0.5, 0.75, 1]
    .map(
      f =>
        `<line class="${f ? 'rule' : 'base'}" x1="${left}" x2="${w}" y1="${y(max * f)}" y2="${y(max * f)}"/><text x="${left - 8}" y="${y(max * f) + 3.5}" text-anchor="end">${short(max * f)}</text>`,
    )
    .join('');
  const box = (x, from, to, color) =>
    to - from > 0
      ? `<rect x="${x}" y="${y(to)}" width="${bar}" height="${Math.max(y(from) - y(to) - (from ? 1.5 : 0), 0.5)}" rx="2" fill="${color}"/>`
      : '';
  return `<svg class="pplot" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${rules}${rows
    .map((r, i) => {
      const mid = left + slot * (i + 0.5);
      let run = 0;
      return (
        box(mid - bar - 1.5, 0, of(r, 'in'), 'var(--c3)') +
        OUTS.map(([k, , c]) => {
          const from = run;
          run += of(r, k);
          return box(mid + 1.5, from, run, c);
        }).join('') +
        `<text x="${mid}" y="${h - 5}" text-anchor="middle">${r.name.replace(/ 20/, ' ')}</text>`
      );
    })
    .join('')}</svg>`;
}
function paperRing(parts, big, about) {
  const r = 62,
    c = 2 * Math.PI * r,
    all = parts.reduce((s, p) => s + p.value, 0) || 1;
  let used = 0;
  return `<svg class="pring" width="168" height="168" viewBox="0 0 168 168" aria-hidden="true">${parts
    .map(p => {
      const len = (c * p.value) / all,
        at = used;
      used += len;
      return `<circle r="${r}" cx="84" cy="84" fill="none" stroke="${p.color}" stroke-width="22" stroke-dasharray="${Math.max(len - 2, 0.5)} ${c}" stroke-dashoffset="${-at}" transform="rotate(-90 84 84)"/>`;
    })
    .join(
      '',
    )}<text class="ringbig" x="84" y="84" text-anchor="middle">${big}</text><text x="84" y="101" text-anchor="middle">${about}</text></svg>`;
}
// One whole in parts. A share stands inside its part when there is room for it.
const DARK_ON = { 'var(--navy)': 1, 'var(--c1)': 1, 'var(--c6)': 1, '#c2410c': 1 };
const splitBar = (parts, all = parts.reduce((s, p) => s + p.value, 0)) =>
  `<div class="pbar">${parts
    .filter(p => p.value > 0)
    .map(
      p =>
        `<i class="${DARK_ON[p.color] ? 'pale' : ''}" style="width:${(p.value / all) * 100}%;background:${p.color}">${p.value / all >= 0.07 ? (p.inside ?? `${Math.round((p.value / all) * 100)}%`) : ''}</i>`,
    )
    .join('')}</div>`;
const thinBar = (part, color = 'var(--c1)') =>
  `<span class="thin"><i style="width:${Math.min(Math.max(part * 100, 0), 100)}%;background:${color}"></i></span>`;
const GROUPS = {
  'Cash and bank': 'var(--c1)',
  Deposits: 'var(--c2)',
  Retirement: 'var(--c3)',
  'Funds and shares': 'var(--c4)',
  'Gold and silver': 'var(--c5)',
  Property: 'var(--c6)',
  'Other things of value': 'var(--other)',
  'You owe': '#c2410c',
}; // a group keeps its colour on every page

// ---- the chapters: the one thing to remember, then blocks that a page break never cuts, except long tables ----
const chapter = {
  glance(r) {
    const { flow: f, road } = r,
      n = now(),
      net = worth(),
      figures = [
        ['Net worth', whole(net.net), `${short(net.own)} owned, ${short(net.owe)} owed`],
        ...(n.plan.income
          ? [
              ['Comes in each month', whole(f.income), many(f.incomes.length, 'source')],
              ['Left or invested', whole(f.left + f.invest), `${f.kept}% of income, each month`.replace('-', '−')],
            ]
          : []),
        ...(n.plan.needs
          ? [
              [
                'Safety money',
                `${n.plan.cover.toFixed(1)} months`,
                readyCash(data) < 0
                  ? `${short(-readyCash(data))} below zero`
                  : `${short(readyCash(data))} ready to use`,
              ],
            ]
          : []),
      ];
    return {
      lead: esc(r.headline),
      blocks: [
        `<div class="figures" style="--fs:${Math.min(21, Math.floor(240 / Math.max(...figures.map(x => x[1].length))))}px">${figures.map(([label, value, note]) => `<div><span>${label}</span><b>${value}</b><small>${note}</small></div>`).join('')}</div>`,
        piece(
          `${many(r.signs.length, 'sign')} of healthy money`,
          sheetTable(
            [
              ['', 'l'],
              ['What we look at', 'l'],
              ['Yours', 'l'],
              ['Healthy', 'l'],
              ['What it means', 'l w'],
            ],
            r.signs.map(s => [mark(s.state), `<b>${s.name}</b>`, `<b>${esc(s.value)}</b>`, s.want, esc(s.text)]),
            [],
            'signs',
          ),
        ),
        piece(
          'Do these first',
          `<ol class="firsts">${r.actions
            .slice(0, 3)
            .map(
              a =>
                `<li><div><b>${esc(a.what)}</b><span>${esc(a.why)}</span></div>${a.worth ? `<em>${esc(a.worth)}</em>` : ''}</li>`,
            )
            .join('')}</ol>`,
          onePage ? '' : 'The whole list, in order, is in the action plan.',
        ),
      ],
    };
  },
  flow(r) {
    const f = r.flow,
      outs = [
        ['Must-pay costs', f.must, 'var(--c1)', 'home, food, school, bills', f.part.must],
        ['What you enjoy', f.enjoy, 'var(--c5)', 'eating out, shopping, trips', f.part.enjoy],
        ['Loan EMIs', f.emi, 'var(--c2)', f.emis.length ? many(f.emis.length, 'loan') : '', f.part.emi],
        ['Invested', f.invest, 'var(--c4)', 'before anything is left over', f.part.invest],
      ].filter(o => o[1] > 0);
    if (!f.income && !f.out) return null;
    const parts = [
      ...outs.map(([name, value, color, , part]) => ({ name, value, color, inside: `${part}%` })),
      ...(f.left > 0 ? [{ name: 'Left over', value: f.left, color: 'var(--c3)', inside: `${f.part.left}%` }] : []),
    ];
    const a = tidy(
        f.incomes.map(i => i.value),
        outs.map(o => o[1]),
        f.left,
      ),
      half = (title, rows, end) => `<div>${sheetTable([[title, 'l w'], ['A month'], ['Share', 'q']], rows, end)}</div>`;
    return {
      lead: f.income
        ? `${cash(f.income)} comes in each month and ${cash(f.out)} goes out. ${f.left < 0 ? `${cash(-f.left)} is missing.` : `${cash(f.left)} is left over.`}`
        : `${cash(f.out)} goes out each month. No income was added yet.`,
      blocks: [
        f.income
          ? piece(
              `What happens to every ${coin.sign.trim()}100 you earn`,
              splitBar(parts) + paperKey(parts.map(p => [p.name, p.color])),
              f.left < 0 ? 'More goes out than comes in, so the shares are parts of the money that goes out.' : '',
            )
          : '',
        piece(
          'An average month',
          `<div class="halves">${
            f.income
              ? half(
                  'What comes in',
                  f.incomes.map(i => [esc(i.name), a(i.value), `${i.part}%`]),
                  ['Together', a(f.income), '100%'],
                )
              : '<p>No income was added yet. Add a bank file or type your salary, and this page shows what is left each month.</p>'
          }
        ${half(
          'What goes out',
          outs.map(([name, v, , note, part]) => [
            `${name}${note ? `<br><small>${note}</small>` : ''}`,
            a(v),
            `${part}%`,
          ]),
          ['Together', a(f.out), `${100 - f.part.left}%`],
        )}</div>${f.income ? `<p class="result"><span>${f.left < 0 ? 'Missing each month' : 'Left over each month'}</span><b class="${f.left < 0 ? 'bad' : ''}">${a(f.left)}</b></p>` : ''}`,
          r.months
            ? 'Only full months count in the average, and yearly bills are spread over twelve months. So it is not simply the monthly table divided by its months.' +
                (f.card
                  ? ` Loan EMIs also hold ${cash(f.card)}, the smallest payment for the card balance. The bank lists that as a card payment, so the monthly table does not have it.`
                  : '')
            : '',
        ),
        r.months
          ? piece(
              'Month by month',
              paperKey([['Came in', 'var(--c3)'], ...OUTS.map(([, name, c]) => [name, c])]) +
                monthColumns(r.months.rows),
            )
          : '',
        r.months
          ? piece(
              'Each month in numbers',
              sheetTable(
                [['Month', 'l'], ['Came in'], ['Spent'], ['Loan EMIs'], ['Invested'], ['Left']],
                r.months.rows.map(m => [
                  `${m.name}${m.part ? ' <small>part of the month</small>' : ''}`,
                  exact(m.in),
                  exact(m.spend),
                  exact(m.emi),
                  exact(m.invest),
                  `<b>${exact(m.left)}</b>`,
                ]),
                ['Together', ...['in', 'spend', 'emi', 'invest', 'left'].map(k => exact(r.months.total[k]))],
              ),
              `${cash(r.moved)} only moved between your own accounts, was a loan you took or an investment you sold. It is not income and not spending, so it is left out.`,
            )
          : '',
        noticed(r.months?.words || [], 'What the months show'),
      ],
    };
  },
  where(r) {
    const f = r.flow,
      top = f.kinds[0],
      k1 = tidy(
        f.kinds.map(k => k.value),
        f.spend,
      ),
      c1 = tidy(r.cuts.list.flatMap(c => [c.now, c.saving]));
    if (!top) return null;
    return {
      lead: `${esc(top.name)} is the biggest part, with ${top.part}% of all spending.${r.cuts.total ? ` About ${cash(r.cuts.total)} a month could go without much pain.` : ''}`,
      blocks: [
        piece(
          'Every kind of spending, in an average month',
          sheetTable(
            [['Kind', 'l w'], ['', 'l'], ['', 'l barcol'], ['A month'], ['A year'], ['Share', 'q']],
            f.kinds.map(k => [
              esc(k.name),
              `<small class="tag ${k.must ? '' : 'free'}">${k.must ? 'must pay' : 'your choice'}</small>`,
              thinBar(k.value / top.value, k.must ? 'var(--c1)' : 'var(--c5)'),
              k1(k.value),
              k1(k.value * 12),
              `${k.part}%`,
            ]),
            ['Together', '', '', k1(f.spend), k1(f.spend * 12), '100%'],
            'long',
          ),
        ),
        r.cuts.list.length
          ? piece(
              'Where a little can go',
              sheetTable(
                [['Spending', 'l w'], ['Now'], ['Could save'], ['In a year'], ['How', 'l w how']],
                r.cuts.list
                  .slice(0, 8)
                  .map(c => [esc(c.name), c1(c.now), `<b>${c1(c.saving)}</b>`, c1(c.saving * 12), esc(c.tip)]),
                r.cuts.list.length > 8 ? [] : ['Together', '', c1(r.cuts.total), c1(r.cuts.total * 12), ''],
                'long',
              ),
              r.cuts.list.length > 8
                ? `The eight biggest of ${r.cuts.list.length}. All of them together: ${c1(r.cuts.total)} a month.`
                : '',
            )
          : '',
        r.names.length
          ? piece(
              'The names you paid most',
              sheetTable(
                [['Name', 'l w'], ['Kind', 'l k q'], ['Payments', 'q'], ['In all']],
                r.names.map(n => [esc(n.name), esc(n.kind), n.count, exact(n.value)]),
                [],
                'long',
              ),
              `From ${niceDate(r.from)} to ${niceDate(r.to)}.`,
            )
          : '',
        r.regular.length
          ? piece(
              'What comes back every month',
              sheetTable(
                [['Name', 'l w'], ['Kind', 'l k q'], ['Around day', 'q'], ['A month'], ['A year']],
                r.regular.map(n => [esc(n.name), esc(n.kind), n.day, exact(n.value), exact(n.value * 12)]),
                [
                  'Together',
                  '',
                  '',
                  exact(paise(r.regular.map(n => n.value))),
                  exact(paise(r.regular.map(n => n.value)) * 12),
                ],
                'long',
              ),
              'Loan EMIs are in their own chapter.',
            )
          : '',
        noticed(r.notes.spending),
      ],
    };
  },
  loans(r) {
    const l = r.loan,
      ends = m => (m === null ? 'never' : m ? monthName(m) : 'today'),
      color = i => (i < 5 ? `var(--c${i + 1})` : 'var(--other)');
    if (!l.rows.length && !l.unknown.length) return null;
    const plan = l.paths.plan,
      years = Math.max(l.lastPlan || 0, 12),
      cut = l.paths.alone.slice(
        0,
        Math.min(l.paths.alone.length, l.lastAlone === null ? years * 2 + 1 : l.lastAlone + 1),
      ),
      step = Math.max(1, Math.ceil(cut.length / 60)),
      thin = v => v.filter((_, i) => i % step === 0);
    const areas = [
      ...plan.slice(0, 5),
      ...(plan.length > 5
        ? [
            {
              name: plan.length > 6 ? 'Other loans' : plan[5].name,
              values: plan[5].values.map((_, i) => plan.slice(5).reduce((s, p) => s + p.values[i], 0)),
            },
          ]
        : []),
    ].map((p, i) => ({
      name: p.name,
      color: color(i),
      values: thin(
        Array.from({ length: cut.length }, (_, k) => p.values[k] ?? (l.lastPlan === null ? p.values.at(-1) : 0)),
      ),
    }));
    const v1 = tidy(
        l.rows.flatMap(x => [x.value, x.min]),
        l.unknown.map(x => x.min),
      ),
      doing = [
        l.once > 0 ? `Pay ${cash(l.once)} once, today${l.own ? '' : ', from money that lies idle in the bank'}.` : '',
        l.extra > 0
          ? `Pay ${cash(l.extra)} extra every month${l.own ? ' until every loan is gone' : `${l.from ? `, after ${many(l.from, 'month')} of building safety money,` : ''} until no loan above ${COSTLY}% is left`}.`
          : '',
        l.rows.length > 1 ? 'When a loan ends, its EMI goes to the next one.' : '',
      ].filter(Boolean);
    const saves = l.saved > 0,
      same = !l.once && !l.extra;
    return {
      lead: l.rows.length
        ? `You owe ${cash(l.owed)} on ${many(l.rows.length, 'loan')}.${l.lastPlan ? ` With the plan the last one ends in ${monthName(l.lastPlan)}${saves ? `, and you pay ${cash(l.saved)} less interest` : ''}.` : ''}`
        : `${many(l.unknown.length, 'loan')} found, but not yet how much is left on ${l.unknown.length === 1 ? 'it' : 'them'}.`,
      blocks: [
        piece(
          'Loan by loan',
          sheetTable(
            [
              ['Loan', 'l w'],
              ['Still owed'],
              ['Interest'],
              ['EMI'],
              ['Ends with EMIs only', 'w'],
              ['Ends with the plan', 'w'],
              ['Interest saved', 'w'],
            ],
            [
              ...l.rows.map(x => [
                `${esc(x.name)}${x.about ? ' <small>about</small>' : ''}`,
                v1(x.value),
                `${x.rate}%${x.guessed ? '<small> guess</small>' : ''}`,
                v1(x.min),
                ends(x.alone),
                `<b>${ends(x.plan)}</b>`,
                x.saves === null ? '–' : whole(x.saves),
              ]),
              ...l.unknown.map(x => [esc(x.name), 'not known', '–', v1(x.min), '–', '–', '–']),
            ],
            ['Together', v1(l.owed), '', v1(l.listed), '', '', saves ? whole(l.saved) : '–'],
            'long',
          ),
          [
            l.rows.some(x => x.about)
              ? '“About” is worked out from the EMI, the months left and the interest. The lender’s own figure can differ a little.'
              : '',
            l.stuck.length
              ? `${esc(andList(l.stuck))} never ${l.stuck.length > 1 ? 'end' : 'ends'} with the EMI alone: it pays only the interest, or less.`
              : '',
          ]
            .filter(Boolean)
            .join(' '),
        ),
        l.rows.length
          ? `<div class="versus2"><div><h4>If you pay only the EMIs</h4><b>${l.lastAlone === null ? 'Never fully free' : monthName(l.lastAlone)}</b><span>${cash(l.pay)} a month${l.lastAlone === null ? `. ${esc(andList(l.stuck))} stays for ever.` : ', with old EMIs spent on other things'}</span></div><div class="best"><h4>With the plan</h4><b>${l.lastPlan === null ? 'Not free yet' : l.lastPlan ? monthName(l.lastPlan) : 'Free today'}</b><span>${doing.join(' ') || 'The usual EMIs are enough. No loan costs so much that it needs extra money.'}</span></div></div>`
          : '',
        l.rows.length && cut.length > 2
          ? piece(
              'How the loans disappear',
              paperKey([
                ...areas.map(a => [esc(a.name), a.color]),
                ...(same && !saves ? [] : [['All loans if you pay only the EMIs', 'var(--navy)', 1]]),
              ]) +
                paperPlot({
                  areas,
                  lines: same && !saves ? [] : [{ values: thin(cut), color: 'var(--navy)', dash: true }],
                  label: i => (i ? monthName(i * step) : 'Today'),
                  h: 236,
                }),
              'Interest is added every month on what is still owed. Bank dates and fees can change it a little.',
            )
          : '',
        noticed(r.notes.loans),
      ],
    };
  },
  worth(r) {
    const w = worth(),
      plus = w.groups.filter(g => g.name !== 'You owe' && g.total > 0),
      most = Math.max(w.own, w.owe, 1),
      { today } = now(),
      bar = (parts, all) => `<div class="part" style="width:${(all / most) * 100}%">${splitBar(parts, all)}</div>`;
    if (!w.groups.length) return null;
    let run = 0;
    const rows = w.groups.flatMap(g => [
      `<tr class="gr"><th colspan="4">${g.name}</th></tr>`,
      ...g.list.map(x => {
        run = Math.round((run + x.value) * 100) / 100;
        return [
          `${esc(x.name)}${x.note ? ` <small>${esc(x.note)}</small>` : ''}`,
          x.date ? niceDate(x.date) : '–',
          exact(x.value),
          exact(run),
        ];
      }),
      `<tr class="st"><td class="l">${g.name}, together</td><td></td><td>${exact(g.total)}</td><td></td></tr>`,
    ]);
    return {
      lead: `You own ${cash(w.own)} and owe ${cash(w.owe)}. ${w.net < 0 ? `You owe ${cash(-w.net)} more than you own.` : `So ${cash(w.net)} is truly yours.`}`,
      blocks: [
        piece(
          'The picture',
          `<div class="scale"><span>You own <b>${whole(w.own)}</b></span>${bar(
            plus.map(g => ({ value: g.total, color: GROUPS[g.name] })),
            w.own,
          )}<span><span>${w.owe ? `You owe <b>${whole(w.owe)}</b>` : 'You owe nothing'}</span>${w.net > 0 ? `<em>Truly yours <b>${whole(w.net)}</b></em>` : ''}</span>${bar(
            [
              { value: w.owe, color: GROUPS['You owe'], inside: 'owed' },
              { value: Math.max(w.net, 0), color: 'var(--navy)', inside: 'yours' },
            ],
            Math.max(w.own, w.owe),
          )}</div>${paperKey(plus.map(g => [g.name, GROUPS[g.name]]))}`,
        ),
        piece(
          'Every item, added one by one',
          sheetTable([['Item', 'l w'], ['Value from', 'q'], ['Amount'], ['Total so far', 'q']], rows, [], 'long') +
            `<p class="result"><span>Net worth</span><b>${exact(w.net)}</b></p>`,
          `As on ${niceDate(today)}. Values without a date are the ones you typed in.`,
        ),
        noticed(r.notes.worth),
      ],
    };
  },
  invest(r) {
    const v = r.invest,
      one = v.groups[0];
    if (!v.list.length) return null;
    const gain = v.cost ? `${v.gain < 0 ? 'fallen' : 'grown'} by ${cash(Math.abs(v.gain))}` : '',
      rest = v.growth.length ? [v.growth[0], v.growth.at(-1)] : [];
    return {
      lead: `${cash(v.total)} is invested in ${many(v.list.length, 'place')}.${gain ? ` The ones with a known price have ${gain}.` : ''}`,
      blocks: [
        `<div class="ringrow">${paperRing(
          v.groups.map(g => ({ ...g, color: GROUPS[g.name] })),
          short(v.total),
          'invested',
        )}<div>${sheetTable(
          [['Kind', 'l'], ['Worth now'], ['Share', 'q']],
          v.groups.map(g => [
            `<i class="spot2" style="--k:${GROUPS[g.name]}"></i>${g.name}`,
            exact(g.value),
            `${g.part}%`,
          ]),
          ['Together', exact(v.total), '100%'],
        )}${r.property >= 60 ? `<p class="fine">${r.property}% of what you own is property. It cannot be sold in small parts or in a hurry, so ready money matters more.</p>` : `<p class="fine">${one.name} is the biggest part, with ${one.part}%.</p>`}</div></div>`,
        piece(
          'One by one',
          sheetTable(
            [['Investment', 'l w'], ['Kind', 'l k q'], ['You put in'], ['Worth now'], ['Gain'], ['', 'q']],
            v.list.map(f => {
              const g = Math.round((f.value - f.cost) * 100) / 100;
              return [
                `${esc(f.name || f.kind)}${/\bregular\b/i.test(f.name) ? ' <small class="tag free">Regular</small>' : ''}`,
                f.kind,
                f.cost ? exact(f.cost) : '–',
                exact(f.value),
                f.cost ? `<b class="${g < 0 ? 'bad' : 'fine2'}">${g < 0 ? '' : '+'}${exact(g)}</b>` : '–',
                f.cost ? `${Math.round((g / f.cost) * 100)}%`.replace('-', '−') : '–',
              ];
            }),
            [
              'Together',
              '',
              v.cost ? exact(v.cost) : '–',
              exact(v.total),
              v.cost ? `${v.gain < 0 ? '' : '+'}${exact(v.gain)}` : '–',
              v.cost ? `${Math.round((v.gain / v.cost) * 100)}%`.replace('-', '−') : '–',
            ],
            'long',
          ),
          [
            v.cost && v.known < v.list.length ? `The gain counts only the ${v.known} with a known price.` : '',
            v.cost ? 'It is the gain in all, not a year.' : '',
            data.funds.length
              ? `Prices are from ${niceDate(fundsDate())}${data.funds.some(f => f.date > fundsDate()) ? ' or later' : ''}.`
              : '',
          ]
            .filter(Boolean)
            .join(' '),
        ),
        noticed(r.notes.funds),
        v.growth.length
          ? piece(
              'If you simply keep going',
              sheetTable(
                [['After', 'l'], ['You put in'], ...RATES.map(x => [`At ${x}% a year`])],
                v.growth.map(g => [`${g.years} years`, whole(g.put), ...g.sums.map(x => `<b>${whole(x)}</b>`)]),
              ),
              `An example, not a promise. It starts with the ${cash(v.base)} you have today, without property, and adds ${cash(now().plan.invest)} every month. Real returns go up and down and can be negative. Tax and price rises are not counted.`,
              'example',
            )
          : '',
      ],
    };
  },
  guard(r) {
    const g = r.guard,
      life = g.lives[0],
      bad = g.bad,
      most = Math.max(g.need, life?.cover || 0, 1),
      cost = Math.max(g.need - g.owed, 0);
    const missing = [g.hasHealth ? '' : 'health cover', g.hasLife || g.saidLife || g.alone ? '' : 'life cover'].filter(
      Boolean,
    );
    return {
      lead: missing.length
        ? `Still missing: ${andList(missing)}. One bad day should not undo years of work.`
        : life && life.years < 10 && !g.alone
          ? `Health and life cover are there. The life cover is about ${cash(roundUp(g.gap))} too small.`
          : g.hasLife
            ? 'Health and life cover are there, and they are big enough.'
            : 'Health cover is there.',
      blocks: [
        g.need && !g.alone
          ? piece(
              'Would the family manage without the main income?',
              `<div class="scale"><span>What they would need <b>${whole(g.need)}</b></span><div class="part" style="width:${(g.need / most) * 100}%">${splitBar(
                [
                  { value: g.owed, color: GROUPS['You owe'], inside: 'loans' },
                  { value: cost, color: 'var(--c1)', inside: 'ten years of must-pay costs' },
                ],
                g.need,
              )}</div><span>${life ? `Life cover${life.who ? ` of ${esc(life.who)}` : ''} <b>${whole(life.cover)}</b>` : 'Life cover today <b>none added</b>'}</span>${life ? `<div class="part" style="width:${(life.cover / most) * 100}%">${splitBar([{ value: 1, color: life.years >= 10 ? 'var(--c3)' : 'var(--c4)', inside: life.years >= 10 ? 'enough' : 'not yet enough' }])}</div>` : '<div class="part none"></div>'}</div>`,
              `${g.lives
                .slice(1)
                .map(l => `${esc(l.who || 'Another person')} has ${cash(l.cover)} of cover. `)
                .join(
                  '',
                )}Savings and investments come on top. Only a policy of the person who earns pays when that person dies.`,
            )
          : '',
        g.list.length
          ? piece(
              'Your policies',
              sheetTable(
                [
                  ['Policy', 'l w'],
                  ['Pays for', 'l k q'],
                  ['Who', 'l w q'],
                  ['Cover'],
                  ['Cost a year'],
                  ['Next payment', 'q'],
                ],
                g.list.map(p => [
                  esc(p.name),
                  p.kind,
                  esc(p.who || '–'),
                  p.value ? whole(p.value) : '–',
                  p.premium ? whole(p.premium) : '–',
                  p.next ? niceDate(p.next) : '–',
                ]),
                ['Together', '', '', '', whole(g.cost), ''],
                'long',
              ),
            )
          : piece(
              'Your policies',
              '<p>None was added yet. Add each policy once in Drashta, and this page shows what it pays, for whom, and when it must be renewed.</p>',
            ),
        bad
          ? piece(
              'Three bad days, tried on paper',
              `<div class="figures light">${bad.top.amount ? `<div><span>If “${esc(bad.top.name)}” stops</span><b>${bad.gap <= 0 ? 'You are fine' : lasting(bad.months)}</b><small>${bad.gap <= 0 ? 'The other income still pays every must-pay cost and EMI.' : `is how long your ready money lasts. ${cash(bad.gap)} a month would be missing.`}</small></div>` : ''}<div><span>After a sudden bill of ${cash(bad.bill)}</span><b>${bad.after < 0 ? `${cash(-bad.after)} short` : cash(bad.after)}</b><small>${bad.after < 0 ? 'You would have to borrow. Build safety money first.' : Number.isFinite(bad.afterMonths) ? `is left. That covers ${lasting(bad.afterMonths)} of must-pay costs and EMIs.` : 'is left.'}</small></div>${bad.rise.length ? `<div><span>If home loan interest goes up by 1%</span><b>+${cash(bad.rise.reduce((s, x) => s + x.more, 0))}</b><small>more EMI every month, for the same number of months.</small></div>` : ''}</div>`,
            )
          : '',
      ],
    };
  },
  road(r) {
    const { plan } = now(),
      d = r.road,
      a = d.ahead,
      day = x => new Date(x + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    if (!d.steps.length && !a && !d.yearly.length) return null;
    const low = a && a.path.indexOf(a.low),
      once = r.loan.once,
      y1 = tidy(d.yearly.map(y => y.value));
    return {
      lead:
        readyCash(data) < 0
          ? `The bank is ${cash(-readyCash(data))} below zero. Filling that comes first, then one month of costs.`
          : plan.needs
            ? `Your ready money pays ${plan.cover.toFixed(1)} months of must-pay costs and EMIs. ${plan.cover >= 6 ? 'That is strong.' : plan.cover >= 3 ? 'Six months is the next aim.' : 'Three months is the first aim.'}`
            : 'What comes next, as far as your files can tell.',
      blocks: [
        d.steps.length
          ? piece(
              'The savings ladder',
              `<div class="ladder">${d.steps.map((s, i) => `<div><b class="n">${i + 1}</b><span><b>${s.name}</b><small>${cash(s.value)}</small></span>${thinBar(s.part, 'var(--c3)')}<em>${s.part >= 1 ? 'Done' : s.by}</em></div>`).join('')}</div>`,
              `${d.monthly ? `Saving ${cash(d.monthly)} a month${d.wait && d.wait !== Infinity ? `, from ${monthName(d.wait + 1)} when the costly loans are gone` : ''}, without counting any interest.` : 'Nothing is spare for savings yet. The first easy cut changes that.'}${once ? ` ${cash(once)} of idle money is left out, because the plan pays a loan with it.` : ''} A step fills only when the one before is full.`,
            )
          : '',
        a
          ? piece(
              'Your bank balance in the next five weeks',
              paperPlot({
                lines: [{ values: a.path.map(p => p.v), color: 'var(--c1)' }],
                wash: true,
                label: i => day(a.path[i].d),
                marks:
                  low > 0
                    ? [
                        {
                          i: low,
                          v: a.low.v,
                          text: `Lowest: ${short(Math.abs(a.low.v))}${a.low.v < 0 ? ' short' : ''}, ${day(a.low.d)}`,
                        },
                      ]
                    : [],
                h: 190,
              }),
              `A careful guess from your last months: regular payments on their usual day and about ${cash(a.perDay)} a day for everything else. Income that comes on no fixed day is left out.`,
            )
          : '',
        d.yearly.length
          ? piece(
              'Bills that come once a year',
              sheetTable(
                [['Bill', 'l w'], ['Next date', 'q'], ['Amount']],
                d.yearly.map(y => [esc(y.name), niceDate(y.d), y1(y.value)]),
                ['Together', '', y1(d.yearlySum)],
                'long',
              ),
              `${cash(d.yearlySum / 12)} a month, put aside, makes every one of them easy.`,
            )
          : '',
      ],
    };
  },
  plan(r) {
    return {
      lead: `${many(r.actions.length, 'step')}, in the order that helps most. Tick a step when it is done.`,
      blocks: [
        piece(
          '',
          sheetTable(
            [
              ['', 'l'],
              ['When', 'l'],
              ['What to do, and why', 'l w'],
              ['What it brings', 'w'],
            ],
            r.actions.map(a => [
              '<i class="tick2"></i>',
              `<b class="when">${a.when}</b>`,
              `<b>${esc(a.what)}</b><br><span>${esc(a.why)}</span>`,
              a.worth ? `<b class="fine2">${esc(a.worth)}</b>` : '',
            ]),
            [],
            'steps2 long',
          ),
        ),
        `<div class="write"><h3>Your own notes</h3><i></i><i></i><i></i><i></i><p>Look at this again on <b>${niceDate(localDay(new Date(Date.parse(r.date + 'T00:00') + 30 * 864e5)))}</b>, with the next statements.</p></div>`,
      ],
    };
  },
  method(r) {
    const right = r.checks.filter(c => c.ok).length,
      words = [
        ['Net worth', 'Everything you own, minus everything you owe.'],
        ['Must-pay costs', 'What a month costs even when you enjoy nothing: home, food, school, bills, insurance.'],
        ['EMI', 'The fixed amount a loan takes every month.'],
        ['Safety money', 'Cash you can use today, counted in months of must-pay costs and EMIs.'],
        ['Term cover', 'Life insurance that only pays on death. It costs little for a large sum.'],
        ['Regular and Direct plan', 'The same fund, with and without a seller’s yearly commission.'],
      ];
    return {
      lead: 'Every number comes from your own files and answers. Nothing was sent anywhere.',
      blocks: [
        r.accounts.length
          ? piece(
              'What was read',
              sheetTable(
                [['Account', 'l w'], ['From', 'q'], ['To', 'q'], ['Payments', 'q'], ['Last balance']],
                r.accounts.map(a => [
                  `${esc(a.name)}${a.card ? ' <small>card</small>' : ''}`,
                  niceDate(a.from),
                  niceDate(a.to),
                  a.count.toLocaleString('en-IN'),
                  exact(a.value),
                ]),
                [],
                'long',
              ),
            )
          : piece('What was read', '<p>No bank file yet. These numbers were typed in by hand.</p>'),
        piece(
          `${right} of ${r.checks.length} checks passed`,
          `<ul class="checks">${r.checks.map(c => `<li class="${c.ok ? '' : 'off'}">${mark(c.ok ? 'good' : 'watch').replace(/<\/svg>.*/, '</svg></span>')}<span><b>${esc(c.name)}</b> ${esc(c.text)}</span></li>`).join('')}</ul>`,
        ),
        piece(
          'What this report does not know',
          `<ul class="seen">${r.gaps.map(g => `<li>${esc(g)}</li>`).join('')}</ul>`,
        ),
        piece(
          'Words used here',
          `<dl class="words2">${words.map(([w, t]) => `<div><dt>${w}</dt> <dd>${t}</dd></div>`).join('')}</dl>`,
        ),
        `<p class="legal">Drashta made this report on ${HERE} from the files and answers it was given. It is information to help you decide, not personal advice from a licensed adviser, and not an offer of any product. The limits for healthy money are common rules of thumb. Before a big decision about loans, tax, insurance or investments, ask ${coin.code === 'INR' ? 'a SEBI-registered investment adviser' : 'a licensed adviser'}.</p>`,
      ],
    };
  },
};

// ---- paging ----
function reportNow() {
  const n = now(),
    debt = solve(),
    net = worth();
  return reportOf({
    ...n,
    data,
    pic,
    net,
    debt,
    save: savingsNow(data, n.plan, n.loanPlan, debt.r),
    ahead: lookAhead(),
    checks: selfCheck({ data, pic, plan: n.plan, net }),
    bill: billNow(),
  });
}
// The rings of the eye, drawn large behind the title.
const ART = `<svg class="art" viewBox="0 0 400 400" aria-hidden="true"><g fill="none" stroke="#ffb51f">${[60, 92, 124, 156, 188].map((r, i) => `<circle cx="200" cy="200" r="${r}" stroke-width="${[14, 1.5, 1.5, 1, 1][i]}" stroke-dasharray="${i ? 'none' : `${(r * Math.PI) / 2 - 8} 8`}" opacity="${[0.32, 0.4, 0.3, 0.22, 0.14][i]}"/>`).join('')}<path d="M6 200C70 108 130 72 200 72s130 36 194 128C330 292 270 328 200 328S70 292 6 200z" stroke-width="2" opacity=".5"/></g></svg>`;
const logoRow = `<span class="lg">${eye(1)}</span><span class="nm">Drashta <i lang="sa">द्रष्टा</i></span>`;

function fillPaper() {
  const box = document.getElementById('pages');
  if (!box) {
    pageRule.textContent = '@page { margin:16mm; }';
    return;
  }
  const letter = letterPaper(),
    r = reportNow(),
    who = data.who,
    list = Object.keys(CHAPTERS)
      .filter(k => (onePage ? k === 'glance' : !leftOut.has(k)))
      .map(k => ({ key: k, title: CHAPTERS[k], ...(chapter[k](r) || {}) }))
      .filter(c => c.blocks);
  pageRule.textContent = `@page { size:${letter ? 'letter' : 'A4'}; margin:0; }`;
  box.style.setProperty('--pw', letter ? '816px' : '794px');
  box.style.setProperty('--ph', letter ? '1056px' : '1122px');
  fitPaper();
  const add = html => {
    box.insertAdjacentHTML('beforeend', say(html));
    return box.lastElementChild.firstElementChild;
  };
  box.innerHTML = '';
  if (!onePage)
    add(`<div class="leaf"><article class="sheet front">${ART}<div class="brandline">${logoRow}<small>See it all. Stay free.</small></div>
    <div class="titleblock"><p>Personal financial report</p><h2 class="forwho" data-none="You and your family">${esc(who || 'You and your family')}</h2><p class="on">${new Date(r.date + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>${data.sample ? '<p class="demo2">Example, with a made-up family</p>' : ''}</div>
    <div class="inside"><h3>Inside</h3><ol></ol></div><p class="basis">${r.from ? `Based on ${r.payments.toLocaleString('en-IN')} payments in ${many(r.accounts.length, 'account')}, from ${niceDate(r.from)} to ${niceDate(r.to)}` : 'Based on the numbers you typed in'}<b>Private and confidential</b></p></article></div>`);
  let body = null,
    tight = '',
    no = 0;
  const open = (c, first) => {
    const sheet =
      add(`<div class="leaf"><article class="sheet${tight}">${first ? `<div class="band">${ART}${onePage ? `<div class="brandline">${logoRow}</div>` : `<b class="chno">${String(no).padStart(2, '0')}</b>`}<div><h2>${c.title}</h2><p>${c.lead}</p></div></div>` : `<div class="run">${logoRow}<span>${c.title}, continued</span></div>`}<div class="body"></div>
      <footer>${first && !onePage ? logoRow : ''}<span>Private and confidential. Made for <span class="forwho" data-none="you and your family">${esc(who || 'you and your family')}</span></span>${data.sample ? '<b class="demo2">Example, made-up family</b>' : ''}<span>${niceDate(r.date)}</span><b class="pg"></b></footer></article></div>`);
    body = sheet.querySelector('.body');
    sheet.dataset.part = c.key;
    return sheet;
  };
  const fits = el => el.offsetTop + el.offsetHeight <= body.clientHeight - 8; // never glued to the footer
  const lay = c => {
    const before = box.childElementCount;
    c.page = open(c, true);
    c.blocks.filter(Boolean).forEach(html => {
      body.insertAdjacentHTML('beforeend', say(html));
      let el = body.lastElementChild;
      el.querySelectorAll('table').forEach(narrow);
      while (!fits(el)) {
        const rest = cutTable(el, body.clientHeight);
        if (!rest && el === body.firstElementChild) break; // taller than a whole page and not a table: nothing in the report is
        if (!rest) el.remove();
        open(c, false);
        el = rest || el;
        body.append(el);
      }
    });
    return [...box.children].slice(before);
  };
  list.forEach(c => {
    no++;
    tight = '';
    let leaves = lay(c);
    // A last page with only a few lines looks like a mistake. If a little less air saves that page, the chapter gets less air.
    const end = body.lastElementChild;
    if (leaves.length < 2 || end.offsetTop + end.offsetHeight > body.clientHeight / 2) return;
    for (const air of [' tight', '']) {
      const were = leaves.length;
      leaves.forEach(l => l.remove());
      tight = air;
      leaves = lay(c);
      if (leaves.length < were) break;
    }
  });
  const sheets = [...box.querySelectorAll('.sheet')];
  sheets.forEach((s, i) => {
    s.setAttribute('aria-label', `Page ${i + 1} of ${sheets.length}`);
    const pg = s.querySelector('.pg');
    if (pg) pg.textContent = `Page ${i + 1} of ${sheets.length}`;
  });
  const inside = box.querySelector('.inside ol');
  if (inside)
    inside.innerHTML = list
      .map(
        (c, i) =>
          `<li><b>${String(i + 1).padStart(2, '0')}</b><span>${c.title}</span><em>${sheets.indexOf(c.page) + 1}</em></li>`,
      )
      .join('');
  document.getElementById('pagecount').textContent = many(sheets.length, 'page');
}
// Very large amounts get smaller letters, so no column leaves the page.
function narrow(table) {
  for (let size = 11; table.offsetWidth > table.parentElement.clientWidth && size > 6; size -= 0.4)
    table.style.fontSize = `${size}px`;
}
// Moves the rows that do not fit to a new block for the next page. Null when fewer than three rows would stay behind.
function cutTable(el, limit) {
  const table = el.querySelector('table.long');
  if (!table) return null;
  // First the columns get their width for good, to the fraction of a pixel. Else a name could need a second line after the page was measured, and the page would run over.
  [...table.tHead.rows[0].cells]
    .map(c => [c, getComputedStyle(c).width])
    .forEach(([c, w]) => {
      c.style.width = w;
    });
  table.style.tableLayout = 'fixed';
  const rows = [...table.tBodies[0].rows],
    top = table.offsetTop; // measured from the page, as the block itself has no position of its own
  let n = rows.findIndex(r => top + r.offsetTop + r.offsetHeight > limit - 4);
  if (n < 0) n = rows.length - 1; // only the last line or the note below it does not fit
  if (rows.length - n < 3) n = rows.length - 3; // no lonely row on the next page
  while (n > 0 && (rows[n - 1].classList.contains('gr') || rows[n].classList.contains('st'))) n--; // a heading keeps its first item, a total its last one
  if (n < 3 || n >= rows.length) return null;
  const rest = el.cloneNode(true),
    next = rest.querySelector('table.long'),
    h = rest.querySelector('h3');
  [...next.tBodies[0].rows].slice(0, n).forEach(r => r.remove());
  if (h && !h.textContent.endsWith(', continued')) h.textContent += ', continued';
  rows.slice(n).forEach(r => r.remove());
  table.tFoot?.remove();
  while (table.nextSibling) table.nextSibling.remove();
  return rest;
}
// In a narrow window the sheets get smaller, never cut off.
function fitPaper() {
  const box = document.getElementById('pages');
  if (box) box.style.setProperty('--ps', Math.min(1, box.clientWidth / (letterPaper() ? 816 : 794)));
}
addEventListener('resize', fitPaper);

// ---- the screen around the sheets ----
const nothingYet = () =>
  !pic &&
  ![data.incomes, data.debts, data.assets, data.funds, data.policies, data.leaks].some(l => l.length) &&
  !data.expenses &&
  !data.saved;
function reportPage() {
  if (nothingYet())
    return `${banner()}<div class="grid">${startCard('page', 'Your money report', 'There is nothing to put on paper yet. Add one bank file, or type your numbers, and the report makes itself.', '<a class="btn" href="#money">Fill it in here</a>')}</div>`;
  const mac = inMac(),
    full = [
      ['', 'Whole report'],
      ['one', 'One page'],
    ];
  return `<div class="noprint">${banner()}<section class="card maker"><div class="head"><h2>Your money report</h2><span class="chip" id="pagecount"></span></div>
    <p class="plain">Everything on paper, the way a good adviser hands it over: where you stand, what it means, and what to do next.</p>
    <div class="fields">${field('Name on the report', 'who', data.who, 'text', 'You and your family')}${mac ? `<label>Password for the PDF, if you send it to someone<input id="paperpass" type="password" autocomplete="new-password" maxlength="32" placeholder="Leave empty for none" value="${esc(paperPass)}"></label>` : ''}</div>
    ${
      onePage
        ? ''
        : `<p class="cap">Tap a chapter to leave it out</p><div class="kinds">${Object.entries(CHAPTERS)
            .map(
              ([k, t]) =>
                `<button data-chapter="${k}" class="${leftOut.has(k) ? '' : 'on'}" aria-pressed="${!leftOut.has(k)}">${t}</button>`,
            )
            .join('')}</div>`
    }
    <p class="rvend"><span class="seg pages" role="group" aria-label="How long">${full.map(([k, t]) => `<button data-pages="${k}" aria-pressed="${onePage === Boolean(k)}">${t}</button>`).join('')}</span><span class="grow"></span>${mac ? `<button data-act="paper-print">${icon('page')}Print</button><button class="primary" data-act="paper-pdf">${icon('tray')}Save as PDF</button>` : `<button class="primary" data-act="paper-print">${icon('page')}Print or save as PDF</button>`}</p></section></div>
    <div class="sheets" id="pages"></div>`;
}
const reportName = () =>
  `Money report${
    data.who
      ? ' ' +
        data.who
          .replace(/[^\p{L}\p{M}\p{N} ]/gu, '')
          .replace(/ +/g, ' ')
          .trim()
      : ''
  } ${now().today}`;
// Hidden amounts are opened only for the paper. After it is made the page draws itself again.
let making = false; // a double-click makes one PDF, not two
async function savePaper() {
  const pass = paperPass,
    name = reportName();
  if (/[^ -~]/.test(pass)) {
    document.getElementById('paperpass')?.focus();
    return toast(
      'A PDF password can only have the letters A to Z, numbers and signs like ! or #. Please change it, then save again.',
      false,
      ' ',
    );
  }
  if (making) return;
  making = true;
  try {
    if (!(await askMac('where', { name: name + '.pdf' }))) return;
    openly(() => render());
    toast('Making your PDF…', false, ' ');
    const done = await askMac('pdf', {
      title: `Money report${data.who ? ` for ${data.who}` : ''}`,
      pass,
      letter: letterPaper(),
    }).catch(() => false);
    render();
    if (done)
      toast(`Saved${pass ? ' with your password' : ''}.`, false, '<button data-act="paper-show">Open it</button>');
    else toast('The PDF could not be saved. Please try another place.');
  } finally {
    making = false;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { chapter: k, pages, act } = b.dataset;
  if (k) {
    leftOut.has(k) ? leftOut.delete(k) : leftOut.add(k);
    if (leftOut.size === Object.keys(CHAPTERS).length) leftOut.delete(k);
    rerender(`[data-chapter="${k}"]`);
  } else if (pages !== undefined) {
    onePage = Boolean(pages);
    rerender(`[data-pages="${pages}"]`);
  } else if (act === 'paper-print')
    openly(() => {
      render();
      print();
    });
  else if (act === 'paper-pdf') savePaper();
  else if (act === 'paper-show') askMac('show', {}).catch(() => {});
});
document.addEventListener('input', e => {
  if (e.target.id === 'paperpass') paperPass = e.target.value;
  if (e.target.dataset.path === 'who')
    document.querySelectorAll('.forwho').forEach(x => {
      x.textContent = data.who || x.dataset.none;
    });
});
