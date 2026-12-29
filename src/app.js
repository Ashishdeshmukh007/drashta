// Screens and saving. Sums live in logic.js, charts in charts.js.
const KEY = 'finance-app';
const THEME_KEY = 'finance-app-theme';
// Rows typed next to imported statements are marked, so the next import does not wipe them.
const byHand = () => (data.tx.length ? { hand: 1 } : {});
const NEW_ROW = {
  incomes: () => ({ name: '', amount: 0, ...byHand() }),
  debts: () => ({ name: '', balance: 0, rate: null, min: 0, left: 0, leftFrom: '' }),
  leaks: () => ({ name: '', category: 'other', spend: 0, ...byHand() }),
  ideas: () => ({ name: '', scores: Object.fromEntries(CRITERIA.map(([k]) => [k, 3])) }),
  assets: () => ({ name: '', value: 0, type: 'other', cost: 0, date: '' }),
};
const emptyData = () => parseData(JSON.stringify({ app: KEY, incomes: [], debts: [], currency: coin.code }));
const NAMES = { snowball: 'Snowball', avalanche: 'Avalanche', hybrid: 'Hybrid' };
const ABOUT = {
  snowball: {
    how: 'Smallest debt first',
    good: ['Quick first win, easy to stick with', 'Fewer bills to track sooner'],
    bad: ['Can cost more interest', 'A costly debt may wait in line'],
  },
  avalanche: {
    how: 'Highest interest first',
    good: ['Pays the least interest', 'Usually the fastest way out'],
    bad: ['First win can take long', 'Needs patience'],
  },
  hybrid: {
    how: 'Quick wins, then highest interest',
    good: ['Early win to build confidence', 'Stays close to Avalanche on cost'],
    bad: ['Slightly more interest than Avalanche', 'One extra rule to follow'],
  },
};

const ICONS = {
  tray: 'M12 4v11M7 10l5 5 5-5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
  plus: 'M12 5v14M5 12h14',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  card: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M7 15h4',
  wallet: 'M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7l11-3v3M16 13h.01',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4',
  drop: 'M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z',
  branch: 'M6 4v16M6 12h6a6 6 0 0 0 6-6V4M15 7l3-3 3 3',
  rocket: 'M5 15c-1 1-2 5-2 5s4-1 5-2M9 15l-3-3c2-6 7-9 14-9 0 7-3 12-9 14zM15 9h.01',
  case: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  up: 'M4 16l5-5 4 4 7-8M15 7h5v5',
  out: 'M4 8l5 5 4-4 7 8M15 17h5v-5',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  shut: 'M3 3l18 18M10 5.300A9 9 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.700M6 7.200A17 17 0 0 0 2 12s4 7 10 7a9 9 0 0 0 4-1',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 15v2',
  unlock: 'M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 0 1 6.800-1.200M12 15v2',
  erase: 'M9 6h11v12H9l-6-6zM12.500 10l4 4M16.500 10l-4 4',
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5',
  back: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
  pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  coins:
    'M12 6c4 0 7-1 7-2s-3-2-7-2-7 1-7 2 3 2 7 2zM5 4v16c0 1 3 2 7 2s7-1 7-2V4M5 10c0 1 3 2 7 2s7-1 7-2M5 15c0 1 3 2 7 2s7-1 7-2',
  car: 'M5 17h14M5 17v2M19 17v2M4 17v-5l2-5h12l2 5v5M4 12h16M7.500 14.500h.01M16.500 14.500h.01',
  phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  house: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6',
  page: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
  bank: 'M3 9l9-5 9 5zM5 10v8M10 10v8M14 10v8M19 10v8M3 20h18',
};
const icon = name => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
const debtIcon = name =>
  icon(
    /card/i.test(name)
      ? 'card'
      : /car|bike|vehicle/i.test(name)
        ? 'car'
        : /phone|mobile/i.test(name)
          ? 'phone'
          : /home|house|flat/i.test(name)
            ? 'house'
            : 'bank',
  );
const colour = i => (i < 6 ? `var(--c${i + 1})` : 'var(--other)');

const main = document.getElementById('main');
let warning = '';
let data = read(locked ? null : stored());
nameOwn(data.own);
let pic = picture(data);
fillFromPicture(data, pic); // names and rules may be newer than the saved totals
let chosen = null; // strategy the user clicked; null means follow the pick
let showAll = false;
let shownPage = null; // page on screen; entrance motion plays only when it changes
let settle = 0;
let theme = 'auto';
try {
  theme = localStorage.getItem(THEME_KEY) || 'auto';
} catch {}

function stored() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    warning = NOT_SAVING;
    return null;
  }
}
function read(raw) {
  const saved = raw && parseData(raw);
  if (raw && !saved) {
    keepSafe(KEY + '-unreadable', raw);
    warning = 'Saved data could not be read. A copy was kept. Drop a backup file on this window to restore it.';
  }
  setCoin(saved?.currency || 'INR');
  // The app starts empty. The made-up family is only in the test copy (mac/check/build.sh); one saved by an older version is dropped.
  if (saved && !saved.sample) return saved;
  if (typeof SAMPLE !== 'undefined') return sampleIn(coin.code);
  if (saved)
    setTimeout(() => {
      save();
      toast(
        'The made-up family is gone. The app is empty and ready for your files.',
        false,
        '<a class="btn" href="#add">Add a file</a>',
      );
    }); // off the disk too, not only off the screen
  return emptyData();
}

function sampleIn(code) {
  return { ...inCoin(parseData(JSON.stringify(SAMPLE)), CURRENCIES[code].size), currency: code };
}

// Earlier versions of the data while the window is open. Quick changes in a row count as one step.
const past = [];
let lastSaved = JSON.stringify(data),
  lastChange = 0;
function save() {
  known = null;
  const text = JSON.stringify(data);
  if (text !== lastSaved) {
    if (Date.now() - lastChange > 900) past.push(lastSaved);
    if (past.length > 12) past.shift();
    lastChange = Date.now();
    lastSaved = text;
  }
  keepSafe(KEY, text);
}
// The real data takes the place of the made-up family once the door is open.
function comeIn(text) {
  data = read(text);
  nameOwn(data.own);
  pic = picture(data);
  fillFromPicture(data, pic);
  lastSaved = JSON.stringify(data);
  past.length = 0;
}

function undo() {
  const text = past.pop();
  if (!text) return toast('Nothing to undo.');
  if (panel.open) panel.close(); // it shows how things were before
  data = parseData(text);
  lastSaved = text;
  lastChange = 0;
  setCoin(data.currency);
  nameOwn(data.own);
  jobs = jobs.filter(j => WAITING.includes(j.state)); // finished files may be out again
  known = null;
  pic = picture(data);
  save();
  render();
  toast('Undone.');
}

// Everything worked out from the data, kept until the data changes. The statements are read again only by retake().
let known = null;
function now() {
  if (known) return known;
  const today = data.sample && pic ? pic.to : localDay(),
    next = payMonth(pic, today);
  const loans = loansNow(data.debts, next);
  const plan = monthPlan({
    income: incomeTotal(),
    leaks: data.leaks,
    expenses: data.expenses,
    emi: loans.reduce((s, l) => s + (l.pays ? l.min : 0), 0),
    invest: data.invest,
    cash: readyCash(data),
    loans,
  });
  return (known = { pic, today, next, loans, plan, loanPlan: loanPlan(plan) });
}
function retake() {
  pic = picture(data);
  fillFromPicture(data, pic);
  save();
}
// More for loans, every month and once today: what the user set, or what the plan has for them.
const extraNow = () => data.extra ?? now().loanPlan.extra;
const onceNow = () => data.once ?? now().loanPlan.once;
// One rule for a name, for every payment to it. A category written in a filled sheet gives way.
function setRule(key, kind) {
  data.rules[key] = kind;
  data.tx.forEach(x => {
    if (x.k && !x.one && ruleKey(payee(x.t), x.v) === key) delete x.k;
  });
  retake();
}

const systemDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  document.documentElement.dataset.theme = theme === 'auto' ? (systemDark.matches ? 'dark' : 'light') : theme;
  const seg = document.getElementById('theme');
  if (!seg.firstElementChild)
    seg.innerHTML =
      '<i class="pill" aria-hidden="true"></i>' +
      [
        ['light', 'Light'],
        ['dark', 'Dark'],
        ['auto', 'Auto'],
      ]
        .map(([k, t]) => `<button data-theme-choice="${k}">${t}</button>`)
        .join('');
  seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeChoice === theme));
  slide(seg, seg.querySelector('[aria-pressed=true]'));
  if (inMac()) askMac('look', { value: theme }).catch(() => {}); // the window frame and the Mac's own dialogs follow
}

// Moves the highlight behind the selected item.
function slide(box, target) {
  const pill = box.querySelector('.pill');
  if (!pill || !target) return;
  const first = !pill.style.width; // the first time it is simply there, only a change slides
  if (first) pill.style.transition = 'none';
  pill.style.width = target.offsetWidth + 'px';
  pill.style.height = target.offsetHeight + 'px';
  pill.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
  if (first) {
    pill.offsetWidth;
    pill.style.transition = '';
  }
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const amount = n => `<span data-count="${n}">${rs(n)}</span>`;
function countUp() {
  if (calm.matches) return;
  main.querySelectorAll('[data-count]').forEach(el => {
    const end = +el.dataset.count,
      start = performance.now();
    const step = now => {
      const p = Math.min(Math.max((now - start) / 800, 0), 1);
      el.textContent = rs(end * (1 - (1 - p) ** 4));
      if (p < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
systemDark.addEventListener('change', applyTheme);
document.getElementById('theme').addEventListener('click', e => {
  const choice = e.target.dataset.themeChoice;
  if (!choice) return;
  theme = choice;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
  // Cross-fades the whole window where the browser supports it.
  if (document.startViewTransition && !calm.matches)
    document.startViewTransition(applyTheme).ready.catch(() => {}); // a quicker second click skips this one
  else applyTheme();
});

// Month 1 of every plan is the first month that still has payments to come.
const monthKey = m => planMonth(now().next, m),
  monthName = m => monthWord(monthKey(m));
const solve = () => clearLoans(data, now().loans, now().loanPlan, chosen);

const freeDate = r => (r.never ? 'Never' : r.months ? monthName(r.months) : 'Debt free');
const goneBy = m => (m ? monthName(m) : 'today');

function banner() {
  const sample = data.sample
    ? `<div class="note demo"><span class="grow">You are looking at a made-up family, so you can explore. Drop your own file and they disappear.</span><a class="btn primary" href="#add">Add my data</a></div>`
    : '';
  return (warning ? `<div class="note">${warning}</div>` : '') + sample;
}

// What a page shows while the app knows nothing for it yet.
const startCard = (ico, title, text, more = '') =>
  `<section class="card s12 dropzone"><span class="ico big-ico">${icon(ico)}</span><div class="grow"><div class="big">${title}</div><p>${text}</p></div><a class="btn primary" href="#add">Add a file</a> ${more}</section>`;

const kpi = (
  ico,
  label,
  value,
  note,
) => `<section class="card kpi s3"><div class="top"><span class="ico">${icon(ico)}</span>${label}</div>
  <div class="big">${value}</div><div class="dim">${note}</div></section>`;

function debtResults() {
  const { results, pick, key, r, min, owed } = solve();
  if (!r.debts.length)
    return `<section class="card">Fill how much is left on a loan above to see when it ends.</section>`;

  const auto = data.extra === null,
    extra = extraNow(),
    once = onceNow(),
    { from } = now().loanPlan,
    keep = readyCash(data) - once;
  const told = [
    auto
      ? extra
        ? `Your plan pays ${rs(extra)} extra a month${from ? `, starting after ${from} month${from > 1 ? 's' : ''} of building safety money,` : ''} until the loans above ${COSTLY}% interest are gone. Then the same money goes to your savings.`
        : r.debts.some(d => d.rate > COSTLY)
          ? 'Nothing is spare for loans yet. Move the slider to see what a small extra would do.'
          : `No loan here costs more than ${COSTLY}% a year, so your plan pays only the usual EMIs and saves the rest.`
      : `Your own number: ${rs(extra)} extra every month until every loan is gone.`,
    once
      ? `${rs(once)} is paid once, today, ${data.once === null ? 'from money lying idle in the bank' : 'as you chose'}. ${keep < now().plan.needs ? '<b class="no">That leaves less than one month of costs in the bank.</b>' : `You still keep ${rs(keep)} in the bank.`}`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  const cards = STRATEGIES.map(s => {
    const x = results[s],
      on = s === key,
      last =
        auto && extra && !x.never
          ? Math.max(0, ...x.cleared.filter(c => x.debts[c.i].rate > COSTLY).map(c => c.month))
          : 0,
      line = (cls, t) => `<li class="${cls}">${t}</li>`;
    return `<section class="card s4 strategy ${on ? 'on' : ''}"><div class="head"><h2>${NAMES[s]}</h2>${pick.key === s ? '<span class="chip good">My pick</span>' : ''}</div><p class="dim">${ABOUT[s].how}</p>
      <div class="big">${freeDate(x)}</div><p class="dim">${x.never ? 'These payments are too small' : 'every loan is gone'}</p>
      <dl><dt>You pay a month</dt><dd>${rs(x.budget)}</dd>${last && last < x.months ? `<dt>From ${monthName(last + 1)}</dt><dd>${rs(x.budget - extra)}</dd>` : ''}<dt>Interest in total</dt><dd>${x.never ? 'grows for ever' : rs(x.interest)}</dd><dt>Takes</dt><dd>${x.never ? '–' : `${x.months} month${x.months === 1 ? '' : 's'}`}</dd></dl>
      ${
        x.never
          ? ''
          : `<b class="cap">Order</b><ol>${x.cleared
              .slice(0, 6)
              .map(
                c =>
                  `<li><span class="split"><span>${esc(c.name || 'Loan')}</span><span class="dim">${goneBy(c.month)}</span></span></li>`,
              )
              .join('')}</ol>${x.cleared.length > 6 ? `<p class="dim">and ${x.cleared.length - 6} more</p>` : ''}`
      }
      <ul class="pros">${ABOUT[s].good.map(t => line('pro', t)).join('')}${ABOUT[s].bad.map(t => line('con', t)).join('')}</ul>
      <button data-strategy="${s}" aria-pressed="${on}">${on ? 'Shown below' : 'Show this one'}</button></section>`;
  }).join('');

  const why = `<p class="plain s12">${told}</p>`,
    best = `<div class="why s12">${icon('shield')}<span>${esc(pick.why)}</span></div>`;
  if (r.never) return `<div class="grid">${why}${cards}${best}</div>`;

  // One band per debt; past six, the rest share a grey band. With one loan picked, only that one.
  const one = r.debts[only] ? +only : -1,
    seen = r.debts.map((_, i) => i).filter(i => one < 0 || i === one),
    loanName = i => r.debts[i].name || 'Loan';
  const band = i => ({
    name: loanName(i),
    color: colour(i),
    go: picks(i),
    i,
    values: [r.debts[i].balance, ...r.rows.map(row => row.bal[i])],
  });
  const series = one < 0 ? r.debts.slice(0, 6).map((_, i) => band(i)) : [band(one)];
  if (one < 0 && r.debts.length > 6)
    series.push({
      name: 'Other debts',
      color: 'var(--other)',
      values: [
        r.debts.slice(6).reduce((s, d) => s + d.balance, 0),
        ...r.rows.map(row => row.bal.slice(6).reduce((a, b) => a + b, 0)),
      ],
    });

  const order = r.cleared
    .map((c, n) =>
      barRow(
        `${n + 1}. ${esc(c.name || 'Loan')}`,
        r.months ? (c.month / r.months) * 100 : 100,
        colour(c.i),
        goneBy(c.month),
        picks(c.i),
      ),
    )
    .join('');

  const costs = [
    ...STRATEGIES.map(s => [NAMES[s], results[s], s === key, `data-strategy="${s}" aria-pressed="${s === key}"`]),
    ['Minimum only', min, false, ''],
  ];
  const worst = Math.max(...costs.map(c => c[1].interest || 0), 1);
  const interest = costs
    .map(([name, x, on, go]) =>
      barRow(
        on ? `<b>${name}</b>` : name,
        x.never ? 100 : (x.interest / worst) * 100,
        on ? 'var(--accent)' : 'var(--other)',
        x.never ? 'Never' : short(x.interest),
        go,
      ),
    )
    .join('');

  // A tap on the chart starts the table at that month.
  const at = spotAt > 0 && r.rows[spotAt - 1] ? r.rows[spotAt - 1] : null,
    first = at && !showAll ? spotAt - 1 : 0;
  const table = (showAll ? r.rows : r.rows.slice(first, first + 12))
    .map(row => {
      const k = monthKey(row.month);
      return `<tr class="${data.done[k] ? 'done' : row === at ? 'spot' : ''}"><td><input type="checkbox" data-done="${k}" aria-label="Paid ${monthName(row.month)}" ${data.done[k] ? 'checked' : ''}>${monthName(row.month)}</td><td><b>${rs(one < 0 ? row.left : row.bal[one])}</b></td>
      ${seen.map(i => `<td>${row.paid[i] ? rs(row.paid[i]) : '–'}</td>`).join('')}</tr>`;
    })
    .join('');

  return `<div class="grid">${why}${cards}${best}
    <section class="card s12"><div class="head"><h2>${one < 0 ? `How your ${rs(owed)} disappears` : `How ${esc(loanName(one))} disappears: ${rs(r.debts[one].balance)}`}</h2>${onlyChip(one < 0 ? '' : loanName(one)) || '<span class="dim">Tap a loan or a month</span>'}<span class="chip">${NAMES[key]}</span></div>
      ${areaChart('bands', {
        series,
        stacked: true,
        height: 240,
        label: i => (i ? monthName(i) : 'Today'),
        at: at ? spotAt : -1,
        pick: (i, k) => {
          spotAt = i;
          if (one < 0 && series[k]?.i !== undefined) only = String(series[k].i);
          render('swap');
        },
      })}
      ${at ? `<p class="plain spotline"><b>${monthName(at.month)}:</b> you pay ${rs(seen.reduce((s, i) => s + (at.paid[i] || 0), 0))} and then still owe ${rs(one < 0 ? at.left : at.bal[one])}${one < 0 ? '' : ` on ${esc(loanName(one))}`}. The table below starts here.</p>` : ''}</section>
    <section class="card s6"><div class="head"><h2>Repayment order</h2></div><div class="gantt ${one < 0 ? '' : 'picked'}">${order}</div></section>
    <section class="card s6"><div class="head"><h2>Total interest you pay</h2><span class="dim">Tap a way to see its plan</span></div><div class="gantt">${interest}</div></section>
    <section class="card s12"><div class="head"><h2>Month by month${first ? `, from ${monthName(first + 1)}` : ''}</h2>${onlyChip(one < 0 ? '' : loanName(one))}
      ${r.rows.length > 12 ? `<button data-act="all">${showAll ? 'Show 12 months' : `Show all ${r.months} months`}</button>` : ''}</div>
      <div class="scroll"><table><thead><tr><th>Paid, month</th><th>Still owed</th>${seen.map(i => `<th><i class="dot" style="display:inline-block;background:${colour(i)}"></i> ${esc(loanName(i))}</th>`).join('')}</tr></thead><tbody>${once && !first ? `<tr><td>Today, once</td><td><b>${rs(one < 0 ? r.today.left : r.today.bal[one])}</b></td>${seen.map(i => `<td>${r.today.paid[i] ? rs(r.today.paid[i]) : '–'}</td>`).join('')}</tr>` : ''}${table}</tbody></table></div>
      <p class="dim">Estimate: monthly interest on the amount still owed. Bank dates and fees can change it a little.</p></section>
  </div>`;
}

const field = (label, path, value, type = 'number', hint = '') =>
  `<label>${label}<input type="${type}" ${type === 'number' ? 'min="0" inputmode="decimal"' : ''}${label.includes(`(${coin.sign.trim()}`) ? ' data-amount' : ''} data-path="${path}" value="${esc(value ?? '')}" placeholder="${esc(hint)}"></label>`;

const fromFile = (label, value) =>
  `<label>${label}<input type="text" readonly value="${esc(value)}" title="From your bank file. A new file updates it."></label>`;
const loanRows = () => {
  const { loans } = now(),
    sign = coin.sign.trim();
  return (
    data.debts
      .map(
        (d, i) => `<div class="row debtrow">
    ${field('Loan', `debts.${i}.name`, d.name, 'text')}${d.auto ? fromFile(`You pay a month (${sign})`, rs(d.min)) : field(`You pay a month (${sign})`, `debts.${i}.min`, d.min || '')}
    ${field('EMIs left (months)', `debts.${i}.left`, loans[i].left || '', 'number', 'e.g. 24')}${field(`Or still owed (${sign})`, `debts.${i}.balance`, d.left ? '' : d.balance || '', 'number', d.left ? `about ${short(loans[i].balance)}` : '')}
    ${field('Interest % a year', `debts.${i}.rate`, d.rate, 'number', `${guessRate(d.name)}, my guess`)}
    ${/^emi:/.test(d.auto) ? `<button data-notloan="${i}">Not a loan</button>` : /^card:/.test(d.auto) ? `<button data-paidfull="${i}">Paid in full</button>` : `<button data-remove="debts.${i}">Remove</button>`}</div>`,
      )
      .join('') || '<p class="dim">No loans. Nice.</p>'
  );
};
const loanCard = () =>
  section(
    12,
    'Your loans',
    `${data.debts.some(d => d.auto) ? '<p class="dim">Found in your statements. Only you know how much is left, so fill either “EMIs left” or “still owed”.</p>' : ''}${loanRows()}`,
    `${data.debts.length ? how('loans') : ''}<button data-add="debts">Add loan</button>`,
  );

function debtPage() {
  if (!data.debts.length)
    return `${banner()}<div class="grid">${pic ? loanCard() : startCard('card', 'When will your loans end?', 'A bank file shows your EMIs by itself. Then you see the end date, and how to pay less interest.', '<button class="btn" data-add="debts">Add a loan here</button>')}</div>`;
  const extra = extraNow(),
    once = onceNow(),
    unit = feels(1000),
    top = Math.ceil(Math.max(now().plan.goal, extra, unit * 20) / unit) * unit,
    sign = coin.sign.trim();
  return `${banner()}<div class="grid" style="margin-bottom:16px">${loanCard()}
    <section class="card s12"><div class="head"><h2>What if you pay more?</h2><button data-act="auto-extra" id="auto" ${data.extra === null && data.once === null ? 'hidden' : ''}>Back to my plan</button></div>
    <div class="whatif"><label for="more">Extra every month (${sign})</label><input type="range" min="0" max="${top}" step="${unit / 2}" value="${extra}" data-path="extra" aria-label="Extra every month, slider">
    <input type="number" min="0" inputmode="decimal" data-amount data-path="extra" id="more" value="${extra}">
    <label for="onetime">Once, today (${sign})</label><span class="dim">For example a bonus, or money lying idle in the bank.</span><input type="number" min="0" inputmode="decimal" data-amount data-path="once" id="onetime" value="${once}"></div></section></div>
    <div id="results">${debtResults()}</div>`;
}

// The first tab of "Fill it here": four numbers are enough to start.
function quickNumbers() {
  const sign = coin.sign.trim(),
    line = (r, i) =>
      pic && !r.hand
        ? `<div class="row">${fromFile('Source', r.name)}${fromFile(`Per month (${sign})`, rs(r.amount))}<span class="chip">from your file</span></div>`
        : `<div class="row">${field('Source', `incomes.${i}.name`, r.name, 'text')}${field(`Per month (${sign})`, `incomes.${i}.amount`, r.amount || '')}<button data-remove="incomes.${i}">Remove</button></div>`;
  return `<div class="grid">
    ${pic && !data.sample ? '<div class="note good s12">Your bank files fill most of this. Rows you add yourself stay, also when a new file comes.</div>' : ''}
    <section class="card s7"><div class="head"><h2>Income</h2><button data-add="incomes">Add income</button></div>${data.incomes.map(line).join('') || '<p class="dim">No income yet.</p>'}</section>
    <section class="card s5"><div class="head"><h2>Spending and savings</h2></div>
      ${
        pic
          ? `<p>${rs(data.expenses)} a month goes on living, and ${rs(data.saved)} is in the bank.</p><a class="btn" href="#spending">See the spending</a>`
          : `<div style="display:grid;gap:10px">${field(`Monthly expenses, without loan payments (${sign})`, 'expenses', data.expenses || '')}
      ${field(`Money in the bank now (${sign})`, 'saved', data.saved || '')}${field(`SIPs and investing each month (${sign})`, 'invest', data.invest || '')}</div>`
      }</section>
    ${loanCard()}</div>`;
}

// [screen, title, icon, part that redraws while you type, menu item it belongs to]
const PAGES = {
  '#home': [homePage, 'Home', 'grid', null],
  '#add': [addPage, 'Add data', 'plus', null],
  '#spending': [spendingPage, 'Spending', 'drop', leakNumbers],
  '#payments': [paymentsPage, 'Payments', 'list', paymentResults],
  '#debt': [debtPage, 'Loans', 'card', debtResults],
  '#funds': [fundsPage, 'Investments', 'up', null],
  '#worth': [worthPage, 'Net worth', 'coins', null],
  '#savings': [savingsPage, 'Savings plan', 'shield', savingsNumbers],
  '#income': [incomePage, 'Earn more', 'rocket', incomeNumbers],
  '#hustle': [hustlePage, 'Side hustle', 'rocket', hustleNumbers, '#income'],
  '#salary': [salaryPage, 'Ask for more salary', 'case', salaryNumbers, '#income'],
  '#money': [fillPage, 'Fill it here', 'pen', null, '#add'],
  '#report': [reportPage, 'Report', 'page', null],
  '#family': [familyPage, 'Family sheet', 'house', null, '#report'],
};
const TABS = [
  [
    ['#income', 'Income map'],
    ['#hustle', 'Side hustle'],
    ['#salary', 'Salary'],
  ],
  [
    ['#report', 'Money report'],
    ['#family', 'Family sheet'],
  ],
];

function chrome(current) {
  const nav = document.getElementById('nav');
  if (!nav.firstElementChild)
    nav.innerHTML =
      '<i class="pill" aria-hidden="true"></i>' +
      Object.entries(PAGES)
        .filter(([, p]) => !p[4])
        .map(([hash, [, name, ico]]) => `<a href="${hash}">${icon(ico)}${name}</a>`)
        .join('');
  nav
    .querySelectorAll('a')
    .forEach(a =>
      a.hash === (PAGES[current][4] || current)
        ? a.setAttribute('aria-current', 'page')
        : a.removeAttribute('aria-current'),
    );
  const here = nav.querySelector('[aria-current]');
  slide(nav, here);
  if (here) nav.scrollLeft = here.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2; // on a phone the menu is wider than the screen
  const debts = now().loans.filter(d => d.balance > 0);
  document.getElementById('accounts').innerHTML = debts.length
    ? `<div class="group">Your loans</div>` +
      debts
        .map(
          (d, i) =>
            `<button class="acc tap" data-only="#debt|${i}"><i class="dot" style="background:${colour(i)}"></i>${esc(d.name || 'Debt')}<b>${short(d.balance)}</b></button>`,
        )
        .join('')
    : '';
  document.getElementById('sidefoot').innerHTML = `${currencyPicker()}<button data-tour>Show me around</button>`;
  document.getElementById('undo').hidden = !past.length;
  const eye = document.getElementById('hide');
  eye.innerHTML = icon(coin.hidden ? 'shut' : 'eye');
  eye.setAttribute('aria-pressed', coin.hidden);
  document.documentElement.classList.toggle('private', coin.hidden);
  const lock = document.getElementById('lock'),
    set = Boolean(vault);
  lock.hidden = !canLock();
  lock.innerHTML = icon(set ? 'lock' : 'unlock');
  lock.dataset.lock = set ? 'now' : 'set';
  lock.title = set ? 'Lock now' : 'Lock the app with a PIN';
  lock.setAttribute('aria-label', lock.title);
  document.getElementById('title').textContent = PAGES[current][1];
  document.getElementById('subtitle').textContent = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

// motion: 'enter' on a new page, 'swap' when a chart changes, nothing otherwise.
function render(motion = '') {
  const current = PAGES[location.hash] ? location.hash : '#home';
  const fresh = current !== shownPage;
  if (fresh) {
    motion = 'enter';
    only = nextOnly;
    nextOnly = '';
    spotAt = null;
  }
  shownPage = current;
  chrome(current);
  clearTimeout(settle);
  main.className = motion;
  const group = TABS.find(g => g.some(([h]) => h === current)),
    tabs = group
      ? `<nav class="seg tabs" aria-label="Parts of this page">${group.map(([h, t]) => `<a href="${h}" ${h === current ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`
      : '';
  refill(main, say(tabs + PAGES[current][0]()), fresh);
  fillPaper();
  document.getElementById('tip').classList.remove('on');
  if (motion === 'enter') {
    Object.keys(onScreen).forEach(k => delete onScreen[k]);
    countUp();
  }
  drawCharts(motion === 'swap' ? 550 : 0);
  settle = setTimeout(() => {
    main.className = '';
  }, 1200);
}

main.addEventListener('input', e => {
  if (e.target.dataset.rv) return editReview(e.target);
  const path = e.target.dataset.path;
  if (e.target.id === 'wish') {
    wish = num(e.target.value);
    document.getElementById('verdict').innerHTML = say(afford(wish));
  }
  if (!path) return;
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], data);
  const number = ['number', 'range'].includes(e.target.type) || e.target.dataset.amount !== undefined;
  // An empty interest box means "use the guess"; it is not the same as 0%.
  target[last] = !number
    ? e.target.value
    : last === 'rate' && e.target.value === ''
      ? null
      : (e.target.dataset.amount === undefined ? num : amountOf)(e.target.value);
  if (path === 'extra' || path === 'once') document.getElementById('auto').hidden = false;
  if (path.startsWith('debts.') && last === 'left') target.leftFrom = now().next;
  if (path.startsWith('debts.') && last === 'balance') target.left = 0;
  save();
  main.querySelectorAll(`[data-path="${path}"]`).forEach(i => {
    if (i !== e.target) i.dataset.amount === undefined ? (i.value = target[last]) : dress(i, String(target[last]));
  });
  refresh();
});

// Redraws the sums under the form. No entrance motion while typing or dragging: it would lag behind the hand.
function refresh() {
  const results = document.getElementById('results');
  const redraw = PAGES[shownPage][3];
  if (!results || !redraw) return;
  main.className = '';
  refill(results, say(redraw()));
  drawCharts(220);
}

// Redraws the page and puts the keyboard back where it was.
function rerender(selector, motion = '') {
  render(motion);
  if (selector) main.querySelector(selector)?.focus();
}

main.addEventListener('change', e => {
  const { done, check: key, flag, rule } = e.target.dataset;
  if (rule) {
    setKind(+rule, e.target.value);
    rerender(shownPage === '#payments' ? `[data-rule="${rule}"]` : '.catrow[aria-expanded=true]', 'swap');
  }
  if (e.target.type === 'file') return takeFiles(e.target.files);
  if (flag) {
    data[flag] = e.target.checked;
    save();
    refresh();
  }
  if (key) {
    if (e.target.checked) data.checks[key] = true;
    else delete data.checks[key];
    save();
    rerender(`[data-check="${key}"]`);
  }
  if (done) {
    if (e.target.checked) data.done[done] = true;
    else delete data.done[done];
    save();
    e.target.closest('tr').classList.toggle('done', e.target.checked);
  }
});

main.addEventListener('submit', e => {
  if (e.target.dataset.ownKind !== undefined) {
    e.preventDefault();
    const name = e.target.querySelector('input').value.trim();
    if (!name || data.own.includes(name)) return;
    data.own.push(name.slice(0, 40));
    nameOwn(data.own);
    save();
    return rerender('[data-own-kind] input');
  }
  const i = e.target.dataset.pass;
  if (i === undefined) return;
  e.preventDefault();
  jobs[i].password = e.target.querySelector('input').value;
  jobs[i].state = 'reading';
  render();
  work();
});

main.addEventListener('click', e => {
  const peek = e.target.closest('[data-peek]');
  if (peek) {
    // passwords from a bank are easy to mistype
    const box = peek.previousElementSibling;
    box.type = box.type === 'password' ? 'text' : 'password';
    peek.setAttribute('aria-pressed', box.type === 'text');
    return box.focus();
  }
  const b = e.target.closest('button');
  if (!b || b.form) return; // form buttons are handled by 'submit'
  const {
    strategy,
    add,
    remove,
    act,
    score,
    tab,
    answer: choice,
    which,
    dropAccount,
    dropFunds,
    month: chosenMonth,
    kind,
  } = b.dataset;
  if (choice) return answer(choice);
  if (act === 'loan') return answerLoan();
  if (which) {
    const [i, id] = which.split('|');
    offer(jobs[i], id);
    return render('swap');
  }
  if (dropAccount !== undefined) {
    const a = data.accounts[dropAccount];
    if (!confirm(`Remove ${accountName(a)} and its payments from this app?`)) return;
    data.tx = data.tx.filter(x => x.a !== a.id);
    data.accounts = data.accounts.filter(x => x !== a);
    if (!data.accounts.length)
      Object.assign(data, {
        incomes: data.incomes.filter(x => x.hand),
        leaks: data.leaks.filter(x => x.hand),
        expenses: 0,
        saved: 0,
        invest: 0,
        debts: data.debts.filter(d => !d.auto),
      });
    retake();
    render();
    return toast('Removed.', true);
  }
  if (dropFunds !== undefined) {
    data.funds = data.funds.filter(f => f.source !== dropFunds);
    save();
    render();
    return toast('Removed.', true);
  }
  const { rvyes, rvno, sheetyes, sheetno, tpl } = b.dataset;
  if (rvyes || rvno) return finishReview(rvyes || rvno, Boolean(rvyes));
  if (sheetyes || sheetno) return finishSheets(sheetyes || sheetno, Boolean(sheetyes));
  if (tpl) return downloadSheets(...tpl.split('.'));
  const { notloan, paidfull, twin, typed } = b.dataset;
  if (twin || typed) return settleDouble(...(twin || typed).split('.'), Boolean(typed));
  if (notloan) {
    const d = data.debts[notloan];
    setRule(d.auto.match(/^emi:([^-]{0,24}-)/)[1], 'other');
    render('swap');
    return toast(`${esc(d.name)} now counts as spending, not as a loan.`, true);
  }
  if (paidfull) {
    data.accounts.find(a => 'card:' + a.id === data.debts[paidfull].auto).due = 0;
    retake();
    render('swap');
    return toast('Good. This card has no debt now. The next statement updates it.', true);
  }
  if (b.dataset.have) {
    data.assets.push({ ...NEW_ROW.assets(), type: b.dataset.have, name: ASSETS[b.dataset.have][0] });
    save();
    location.hash = '#funds';
    return setTimeout(() => {
      const box = main.querySelector(`[data-path="assets.${data.assets.length - 1}.value"]`);
      box?.scrollIntoView({ block: 'center' });
      box?.focus();
    }, 80);
  }
  if (chosenMonth) {
    month = chosenMonth;
    const seg = e.target.closest('[data-seg]')?.dataset.seg; // one colour of the bar opens its own line
    openKind = ['in', 'emi', 'invest'].includes(seg) ? seg : null;
    if (shownPage !== '#spending') {
      location.hash = '#spending';
      return;
    }
    return rerender(`[data-month="${month}"]`, 'swap');
  }
  if (kind) {
    openKind = openKind === kind ? null : kind;
    return rerender(`[data-kind="${kind}"]`);
  }
  if (score) {
    const [i, k, n] = score.split('.');
    data.ideas[i].scores[k] = +n;
    save();
    return rerender(`[data-score="${score}"]`, 'swap');
  }
  if (tab) {
    scriptTab = tab;
    return rerender(`[data-tab="${tab}"]`, 'swap');
  }
  if (act === 'ask')
    return copy(
      openly(() => askText(b.dataset.tool, data, debtMinimums())),
      b,
    );
  if (act === 'copy-script') {
    const s = openly(() => salaryScripts(data.salary)[scriptTab]);
    return copy(
      [
        s.title,
        s.argument,
        ...s.lines.map(l => l.join(': ')),
        ...s.objections.map(([q, a]) => `If they say "${q}": ${a}`),
      ].join('\n'),
      b,
    );
  }
  if (act === 'paste') {
    const box = document.getElementById('paste');
    const { rows, missed } = parseExpenses(box.value);
    data.leaks.push(...rows);
    save();
    if (rows.length) render('swap');
    // Lines that did not work go back in the box, so nothing disappears quietly.
    document.getElementById('paste').value = missed.join('\n');
    if (missed.length)
      alert(
        `${rows.length} added. ${missed.length} left in the box: write one spend per line with its amount, like: Netflix 649`,
      );
    return;
  }
  if (strategy) chosen = strategy;
  else if (add) {
    data[add].push(NEW_ROW[add]());
    save();
    render();
    const input = main.querySelector(`[data-path="${add}.${data[add].length - 1}.name"]`);
    input?.closest('.row').classList.add('arriving');
    return input?.focus();
  } else if (remove) {
    const [list, i] = remove.split('.'),
      row = data[list][i];
    b.disabled = true;
    b.closest('.row').classList.add('leaving');
    return setTimeout(() => {
      const at = data[list].indexOf(row);
      if (at >= 0) data[list].splice(at, 1);
      save();
      render();
      toast('Removed.', true);
    }, 180);
  } else if (act === 'all') {
    showAll = !showAll;
  } else if (act === 'auto-extra') {
    data.extra = data.once = null;
    save();
  } else if (act === 'empty') {
    if (!confirm('Remove everything from this app and start empty? Save a backup first if you may need it.')) return;
    data = emptyData();
    jobs = [];
    drafts = {};
    keepDrafts();
    try {
      [KEY + '-unreadable', COLUMNS_KEY].forEach(k => localStorage.removeItem(k));
    } catch {}
    retake();
    location.hash = '#add';
    toast('Everything is removed.', true);
  } else if (act === 'export') saveBackup();
  else return; // handled in extras.js and fill.js
  render(strategy ? 'swap' : '');
});

function copy(text, button) {
  const label = button.innerHTML;
  const done = () => {
    button.textContent = 'Copied';
    setTimeout(() => {
      button.innerHTML = label;
    }, 1600);
  };
  const byHand = () => prompt('Copy this text:', text);
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, byHand);
  else byHand();
}

// A soft light follows the pointer across the glass.
main.addEventListener('pointermove', e => {
  const card = e.target.closest('.card, .strategy');
  if (!card) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${e.clientX - box.left}px`);
  card.style.setProperty('--my', `${e.clientY - box.top}px`);
});

// A page opened for one part starts at the card that shows it.
addEventListener('hashchange', () => {
  render();
  const card = only && main.querySelector('.chip.off')?.closest('.card');
  if (card) card.scrollIntoView({ block: 'start' });
  else scrollTo(0, 0);
});
addEventListener('resize', () => {
  applyTheme();
  chrome(shownPage);
  fitAmounts(main);
});
document.body.classList.add('boot');
setTimeout(() => document.body.classList.remove('boot'), 1200);
document.querySelectorAll('[data-ico]').forEach(b => {
  b.insertAdjacentHTML('afterbegin', icon(b.dataset.ico));
});
applyTheme();
// welcome.js holds the currency picker, so the first drawing waits for it.
addEventListener('DOMContentLoaded', () => render());
