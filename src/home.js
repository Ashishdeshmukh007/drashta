// Home, Spending and Investments. The sums come from sense.js; now() in app.js holds the results.
let month = null; // month open on the Spending page, null = newest
let openKind = null; // spending line opened to see its payments
let wish = 0; // "Can I afford it?" amount

const monthLabel = k => new Date(k + '-01T00:00').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
// Fund files come from different days; show the oldest, so nothing looks fresher than it is.
const fundsDate = () =>
  data.funds
    .map(f => f.date)
    .filter(Boolean)
    .sort()[0] || '';
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const worth = () => {
  const { loans, pic } = now(),
    l = ledger(data, loans, pic),
    of = names => l.groups.filter(g => names.includes(g.name)).reduce((s, g) => s + g.total, 0);
  return {
    ...l,
    ready: of(['Cash and bank']),
    funds: of(['Funds and shares', 'Retirement', 'Deposits']),
    assets: of(['Gold and silver', 'Property', 'Other things of value']),
  };
};

// What is left of this month's free money. Falls back to a whole month when the newest file is older than that.
function freeMoney() {
  const { pic, plan, today } = now(),
    key = today.slice(0, 7),
    [y, m, d] = today.split('-').map(Number);
  const by = pic?.months[key]?.by,
    spent = by
      ? Math.max(
          Object.entries(by)
            .filter(([k]) => !MUST.includes(k))
            .reduce((s, [, v]) => s + v, 0),
          0,
        )
      : 0;
  const days = new Date(y, m, 0).getDate() - (by ? d : 0);
  return { live: Boolean(by), spent, left: plan.safe - spent, days: Math.max(days, 1) };
}

function afford(amount) {
  if (!amount) return '<span class="dim">Type a price and see.</span>';
  const { plan } = now(),
    f = freeMoney(),
    left = Math.max(f.left, 0),
    goal = Math.max(plan.goal + Math.min(f.left, 0), 0),
    after = readyCash(data) - amount;
  if (amount <= left) return `<b class="yes">Yes.</b> ${rs(left - amount)} is still free this month.`;
  if (amount <= left + goal)
    return `<b class="maybe">Yes, but</b> ${rs(amount - left)} comes out of the ${rs(goal)} left for your goal this month.`;
  const wait = plan.goal ? Math.ceil((amount - left) / plan.goal) : 0;
  const later =
    wait && wait <= 60
      ? ` Set aside your goal money and it is yours in ${wait} month${wait > 1 ? 's' : ''}, with no loan.`
      : '';
  return after >= plan.needs
    ? `<b class="maybe">Only from savings.</b> You would have ${rs(after)} left.${later}`
    : `<b class="no">Not now.</b> It would leave less than one month of costs in the bank.${later}`;
}

function nextStep() {
  const { plan } = now(),
    s = plan.step,
    { title, text, link, label, after } = stepWords(plan, readyCash(data));
  return `<section class="card s5 step"><div class="head"><h2>Do this next</h2><span class="chip good">Best use of your money</span></div><div class="big">${esc(title)}</div><p>${esc(text)}</p>${s.loan?.guessed ? '<p class="dim">The interest is my guess. Put the real one in Loans.</p>' : ''}${after.length ? `<div class="after"><b>After that</b>${after.map((t, i) => `<span><i>${i + 2}</i>${esc(t)}</span>`).join('')}</div>` : ''}<a class="btn primary" href="${link}">${label}</a></section>`;
}

const FLOWS = [
  ['in', 'Came in', '--c3'],
  ['spend', 'Spent', '--c1'],
  ['emi', 'EMIs', '--c2'],
  ['invest', 'Invested', '--c4'],
  ['own', 'Between your accounts', '--other'],
];
// In and out, month by month. Out is stacked: spending, EMIs, investing. tap(month, colour) gives what a tap does.
function monthBars(months, picked, tap, all = Object.keys(months)) {
  const keys = everyMonth(all),
    of = (k, s) => Math.max(months[k]?.[s] || 0, 0),
    used = FLOWS.filter(([s]) => keys.some(k => of(k, s) > 0)),
    outs = used.filter(([s]) => s !== 'in').reverse();
  const out = k => outs.reduce((t, [s]) => t + of(k, s), 0),
    top = Math.max(...keys.map(k => Math.max(of(k, 'in'), out(k))), 1),
    h = v => (v / top) * 100,
    late = Math.max(keys.length - 12, 0);
  return `<div class="legend">${used.map(([, name, c]) => `<span><i class="dot" style="background:var(${c})"></i>${name}</span>`).join('')}</div>
    <div class="bars ${late ? 'many' : ''}">${keys
      .map(
        (
          k,
          i,
        ) => `<button class="bar" ${tap(k)} ${picked === null ? '' : `aria-pressed="${k === picked}"`} style="--i:${Math.max(i - late, 0)}"
      data-tip="${[monthLabel(k), ...used.map(([s, name]) => `${name} ${rs(months[k]?.[s] || 0)}`)].join('|')}" aria-label="${monthLabel(k)}: came in ${rs(of(k, 'in'))}, went out ${rs(out(k))}">
      <span class="cols">${used.some(([s]) => s === 'in') ? `<i ${tap(k, 'in')} style="height:${h(of(k, 'in'))}%;background:var(--c3)"></i>` : ''}${outs.length ? `<span class="pile" style="height:${h(out(k))}%">${outs.map(([s, , c]) => `<i ${tap(k, s)} style="flex:${of(k, s)};background:var(${c})"></i>`).join('')}</span>` : ''}</span><span class="lab">${monthLabel(k)}</span></button>`,
      )
      .join('')}</div>`;
}

function homePage() {
  const { pic, plan, loans, today } = now();
  if (!plan.income && !pic)
    return `${banner()}<div class="grid">${startCard('tray', 'Start with one bank file', 'Drop your statement anywhere on this window. A minute later this page is yours.', '<a class="btn" href="#money">Fill it in here</a>')}
    ${section(
      12,
      'What you will see here',
      `<ul class="steps3">${[
        ['wallet', 'Safe to spend', 'What is free till month end, after bills, EMIs and savings'],
        ['up', 'One next step', 'The single best use of your money right now'],
        ['coins', 'Net worth', 'Everything you own, minus everything you owe'],
      ]
        .map(([i, t, x]) => `<li><span class="ico">${icon(i)}</span><b>${t}</b><span class="dim">${x}</span></li>`)
        .join('')}</ul>`,
    )}</div>`;
  const f = freeMoney(),
    w = worth(),
    left = Math.max(f.left, 0);
  const newest = pic ? daysBetween(pic.to, today) : 0;
  const parts = [
    ['Must pay', plan.must, '--c1', 'home, food, school, bills', 'must', '#spending'],
    ['Loan EMIs', plan.emi, '--c2', `${loans.length} loan${loans.length === 1 ? '' : 's'}`, 'emi', '#debt'],
    ['Investing', plan.invest, '--c4', 'SIPs you already run', 'invest', '#funds'],
    ['Safe to spend', plan.safe, '--c3', 'everything you enjoy', 'free', '#spending'],
    ['For your goal', plan.goal, '--c5', 'the step above', '', '#savings'],
  ].filter(p => p[1] > 0);
  // A part opens the payments it is made of; without a bank file it opens the page where it was typed.
  const goes = ([, , , , place, page]) =>
    place && pic?.list.some(x => inPlace(x, place)) ? opens({ place }) : `data-go="${page}"`;
  const split = shares(parts.map(p => p[1]));
  const tile = (ico, label, value, tone, note, link, key) =>
    `<div class="s3 tilebox">${key ? how(key) : ''}<a class="card kpi tile" href="${link}"><div class="top"><span class="ico ${tone}">${icon(ico)}</span>${label}</div><div class="big">${value}</div><div class="dim">${note}</div></a></div>`;
  const saving = pct(plan.goal + plan.invest, plan.income),
    covered = ['health', 'term'].filter(hasCover).length;
  const tips = insights(data, pic, plan).slice(0, 7),
    due = upcoming(data, pic, today),
    soon = due.filter(x => !x.yearly),
    unknown = loans.filter(d => !d.balance && d.pays).length;

  // Half-named payments make every number below a rough one, so say it.
  const unnamed =
      pic && !data.sample ? pic.list.filter(x => x.kind === 'asking' && x.v < 0).reduce((s, x) => s - x.v, 0) : 0,
    all = pic ? Object.values(pic.months).reduce((s, m) => s + m.spend, 0) : 0;
  const rough =
    unnamed > all * 0.15 && openQuestions().length
      ? `<div class="note"><span class="grow">These numbers are still rough. I do not know what ${pct(unnamed, all)}% of your spending was for, because the bank only prints short names.</span><a class="btn" href="#add">Answer a few quick questions</a></div>`
      : '';
  const inFiles = new Set((pic?.list || []).map(x => x.who)),
    dueRow = x =>
      `<button class="line" ${inFiles.has(x.who) ? opens({ who: x.who }) : 'data-go="#savings"'}><span class="day"><b>${+x.d.slice(8)}</b>${monthLabel(x.d.slice(0, 7)).split(' ')[0]}</span><span class="grow">${esc(x.who)}${x.yearly ? ' <span class="chip">once a year</span>' : ''}</span><b class="num">${rs(x.amount)}</b></button>`;
  const soonCard = section(
      5,
      'Coming up',
      due.length
        ? `<p class="plain"><b>${rs(soon.reduce((s, x) => s + x.amount, 0))}</b> leaves in the next 5 weeks.</p><div class="list">${due.slice(0, 5).map(dueRow).join('')}</div>${due.length > 5 ? `<details class="moredue"><summary>${due.length - 5} more</summary><div class="list">${due.slice(5).map(dueRow).join('')}</div></details>` : ''}`
        : '<p class="dim">Regular payments show here after three months of statements.</p>',
      due.length ? '<button data-act="calendar">Add to my calendar</button>' : '',
    ),
    ahead = aheadCard();
  return `${banner()}${backupNote()}${rough}${newest > 35 && !data.sample ? `<div class="note">Your newest payment is from ${niceDate(pic.to)}.<a class="btn" href="#add">Add the latest file</a></div>` : ''}<div class="grid">
    <section class="card s7 hero"><div class="head"><h2>${f.live ? 'Safe to spend till month end' : 'Safe to spend in a month'}</h2><span class="chip">after bills, EMIs and savings</span>${how('safe')}</div>
      <div class="big huge ${f.left < 0 ? 'over' : ''}">${amount(left)}</div>
      <p>${!plan.flex ? 'All your spending counts as must-pay right now. Add a bank file, or list your fun spending in <a class="link" href="#spending">Spending</a>, and this fills in.' : f.left < 0 ? `You are ${rs(-f.left)} over${plan.goal + f.left > 0 ? '. Your bills are safe; it comes out of this month’s goal money' : ' and it is now eating into bill money'}. Only must-pay things for ${f.days} days, please.` : `About <b>${rs(left / f.days)} a day</b> for ${f.days} day${f.days > 1 ? 's' : ''}.`}</p>
      <div class="meter thick"><i style="width:${f.live ? Math.min(pct(f.spent, plan.safe || 1), 100) : 0}%;background:${f.left < 0 ? 'var(--c2)' : 'var(--c3)'}"></i></div>
      <p class="dim split"><span>${f.live ? `${rs(f.spent)} used` : 'Nothing used yet'}</span><span>${rs(plan.safe)} a month</span></p>
      <div class="afford"><label for="wish">Can I afford it?</label><input id="wish" type="number" min="0" inputmode="decimal" data-amount placeholder="${coin.sign.trim()} price" value="${wish || ''}"><p id="verdict" aria-live="polite">${afford(wish)}</p></div></section>
    ${nextStep()}
    ${
      pic
        ? `<section class="card s8"><div class="head"><h2>Money in and out</h2><span class="dim">Tap a month or a colour to see its payments</span></div>
      <p class="plain">${rs(pic.moved)} moved through your accounts.${pic.own ? ` <button class="namebtn" ${opens({ place: 'own' })}>${rs(pic.own)} of it was only your own money</button> ${pic.list.some(x => x.v > 0 && ['emi', 'invest'].includes(x.kind)) ? 'changing places, a loan you took or an investment you sold' : 'going from one account to another'}, so it is not counted.` : ''}</p>${monthBars(pic.months, null, (k, s) => opens({ month: k, ...(s ? { place: s } : {}) }))}</section>`
        : ''
    }
    <section class="card ${pic ? 's4' : 's12'}"><div class="head"><h2>Net worth: what you own, minus what you owe</h2><a class="link" href="#worth">See every item</a></div><div class="big">${w.net < 0 ? '−' : ''}${amount(Math.abs(w.net))}</div>
      <div class="list">${[
        ['Cash and bank', w.ready, 'bank', 'Cash and bank'],
        ['Funds, pension, deposits', w.funds, 'up', 'Funds and shares+Retirement+Deposits'],
        ['Property, gold, other', w.assets, 'house', 'Gold and silver+Property+Other things of value'],
        ['You owe', -w.owe, 'card', 'You owe'],
      ]
        .map(
          ([t, v, ico, groups]) =>
            `<button class="line" data-${v ? 'only' : 'go'}="#worth${v ? '|' + groups : ''}"><span class="ico">${icon(ico)}</span><span class="grow">${t}</span><b class="${v < 0 ? 'neg' : ''}">${v ? (v < 0 ? '−' : '') + short(Math.abs(v)) : 'Add'}</b></button>`,
        )
        .join('')}</div>
      ${unknown ? `<p class="chip warn">${unknown} loan${unknown > 1 ? 's' : ''} not counted yet. Tell me what is left.</p>` : ''}</section>
    ${tile('shield', 'Safety money', plan.needs ? plan.cover.toFixed(1) + ' months' : '–', plan.cover >= 3 ? 'good' : 'warn', plan.cover >= 6 ? 'Strong' : plan.cover >= 3 ? 'Good. Aim for 6' : readyCash(data) < 0 ? 'Your bank is below zero' : 'Aim for 3 first', '#savings', 'cover')}
    ${tile('card', 'EMIs take', pct(plan.emi, plan.income) + '%', plan.load > 0.4 ? 'warn' : 'good', plan.load > 0.4 ? 'High. Below 40% is safer' : 'of income. Below 40% is fine', '#debt', 'emi')}
    ${tile('coins', 'You can keep', saving + '%', saving >= 20 ? 'good' : 'warn', saving >= 20 ? 'of income. 20% or more is strong' : 'of income. Aim for 20%', '#savings', 'keep')}
    ${tile('case', 'Family protection', `${covered} of 2`, covered === 2 ? 'good' : 'warn', covered === 2 ? 'Health and term cover' : [hasCover('health') ? '' : 'health', hasCover('term') ? '' : 'term'].filter(Boolean).join(' and ') + ' cover to check', '#savings')}
    ${ahead ? ahead + soonCard : ''}
    <section class="card s12"><div class="head"><h2>One month of income: ${rs(plan.income)}</h2>${plan.short ? `<span class="chip warn">${rs(plan.short)} short</span>` : ''}</div>
      <div class="stack">${parts.map((p, i) => `<i ${goes(p)} style="flex:${p[1]};background:var(${p[2]})" data-tip="${p[0]}|${rs(p[1])}|${split[i]}%"></i>`).join('')}</div>
      <div class="stackkey">${parts.map(p => `<button class="tap" ${goes(p)}><i class="dot" style="background:var(${p[2]})"></i><span><b>${p[0]}</b><br><span class="dim">${p[3]}</span></span><b class="end">${rs(p[1])}</b></button>`).join('')}</div></section>
    ${section(ahead ? 12 : 7, 'Things worth knowing', `<div class="list ${ahead ? 'two' : ''}">${tips.map(t => `<button class="line" ${t.view ? opens(t.view) : `data-go="${t.link}"`}><span class="ico ${t.tone || ''}">${icon(t.tone === 'good' ? 'shield' : 'drop')}</span><span class="grow"><b>${esc(t.title)}</b><br><span class="dim">${esc(t.text)}</span></span></button>`).join('') || `<p class="dim">${pic ? 'Nothing needs your attention.' : 'Add a bank file and I will look for charges, price rises and forgotten subscriptions.'}</p>`}</div>`)}
    ${ahead ? '' : soonCard}
  </div>`;
}

// ---- spending ----
function spendingPage() {
  const { pic } = now();
  if (!pic) return leaksPage();
  const keys = Object.keys(pic.months).sort(),
    at = keys.includes(month) ? month : keys.at(-1),
    m = pic.months[at];
  const inMonth = pic.list.filter(x => x.d.slice(0, 7) === at);
  const items = {};
  inMonth.forEach(x => (items[placeOf(x)] ??= []).push(x));
  Object.values(items).forEach(l => l.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)));
  const cats = Object.entries(m.by)
      .filter(([, v]) => Math.abs(v) >= 0.01)
      .sort((a, b) => b[1] - a[1]),
    top = cats[0]?.[1] || 1,
    full = keys.length > 1;
  const line = (
    key,
    name,
    value,
    usual,
    colour,
    note = '',
  ) => `<div class="cat"><button class="catrow" data-kind="${key}" aria-expanded="${openKind === key}"><span class="grow">${name}${usual === null ? '' : `<span class="meter"><i style="width:${Math.min(Math.max((value / top) * 100, 0), 100)}%;background:${colour}"></i></span>`}</span>
      <span class="end"><b class="${value < 0 ? 'yes' : ''}">${value < 0 ? `+${rs(-value)}` : rs(value)}</b>${value < 0 ? '<span class="dim">came back</span>' : note || (full && usual !== null && value > usual * 1.25 && value - usual > 500 ? `<span class="chip warn">${short(value - usual)} above usual</span>` : full && usual ? `<span class="dim">usually ${short(usual)}</span>` : '')}</span></button>
      ${openKind === key ? `<div class="pays">${paymentRows((items[key] || []).slice(0, 60))}</div><p class="rvend">${(items[key] || []).length > 60 ? `<span class="dim">The 60 biggest of ${items[key].length}</span>` : ''}<button ${opens({ place: key })}>All months, filter and delete</button></p>` : ''}</div>`;
  const total = l => (l || []).reduce((s, x) => s + Math.abs(x.v), 0);
  return `${banner()}<div class="grid" style="margin-bottom:16px">
    <section class="card s12"><div class="head"><h2>Tap a month, or one colour in it</h2><span class="dim">${niceDate(pic.from)} to ${niceDate(pic.to)}</span></div>${monthBars(pic.months, at, (k, s) => `data-month="${k}"${s ? ` data-seg="${s}"` : ''}`)}</section>
    ${reviewMonth(at)}
    <section class="card s7"><div class="head"><h2>${monthLabel(at)}: ${rs(m.spend)} spent</h2><span class="dim">Tap a line to see the payments</span></div>${cats.map(([k, v]) => line(k, esc(CATEGORIES[k].name), v, pic.spend[k] || 0, 'var(--c1)')).join('') || '<p class="dim">Nothing spent in this month’s files.</p>'}</section>
    <div class="s5 side"><section class="card"><div class="head"><h2>Not spending</h2></div>${items.in ? line('in', 'Money that came in', total(items.in), null, 'var(--c3)', '<span></span>') : ''}${items.emi ? line('emi', 'Loan EMIs', total(items.emi), null, 'var(--c2)', '<span></span>') : ''}${items.invest ? line('invest', 'Invested', total(items.invest), null, 'var(--c4)', '<span></span>') : ''}${items.own ? line('own', 'Your own money moving', total(items.own), null, 'var(--other)', '<span class="dim">not counted</span>') : ''}
      <p class="dim">Something in the wrong place? Open the line and change it once. Every payment to the same name follows, also in future files.</p></section>
    ${everyKind(pic)}
    </div>
    <section class="card s12 people"><span class="ico">${icon('house')}</span><div class="grow"><h2>How many people live from this money?</h2><p class="dim">Then you also see the cost for one person below.</p></div>${field('People at home', 'household', data.household || '')}</section>
    </div><div id="results">${leakNumbers()}</div>`;
}

// Every kind of spending the app knows, used or not, and a place to add your own.
function everyKind(pic) {
  const usual = k =>
    pic ? pic.spend[k] || 0 : data.leaks.filter(l => l.category === k).reduce((s, l) => s + l.spend, 0);
  const all = Object.entries(CATEGORIES)
      .map(([k, c]) => [k, c.name, usual(k)])
      .sort((a, b) => b[2] - a[2]),
    used = all.filter(x => x[2] >= 1).length;
  return section(
    pic ? 0 : 12,
    'Every kind of spending has a place',
    `<p class="dim">You use ${used} of ${all.length}. Missing one? Give it a name, then pick it on any payment or spend.</p>
    <div class="kinds">${all.map(([k, name, v]) => (v >= 1 && pic ? `<button class="on" ${opens({ place: k })}>${esc(name)} <b>${short(v)}</b></button>` : `<span class="${v >= 1 ? 'on' : ''}">${esc(name)}${v >= 1 ? ` <b>${short(v)}</b>` : ''}</span>`)).join('')}</div>
    ${data.own.length < 20 ? '<form class="pass" data-own-kind><input maxlength="40" aria-label="Name of your own category" placeholder="Your own: Music class"><button class="primary">Add category</button></form>' : ''}`,
    '<span class="dim">per month</span>',
  );
}

// ---- investments ----
const REST = 'All the rest';
const fundPlace = f => ({ Pension: 'nps', Shares: 'shares' })[fundType(f.name)] || 'fund';
function fundsPage() {
  const { plan, pic } = now(),
    oldest = fundsDate();
  const all = [
    ...data.funds.map(f => ({ ...f, kind: fundType(f.name), at: fundPlace(f) })),
    ...data.assets
      .filter(a => a.value > 0 && !NOT_INVESTED.includes(ASSETS[assetType(a)][1]))
      .map(a => ({ ...a, kind: ASSETS[assetType(a)][0], at: assetType(a) })),
  ].sort((a, b) => b.value - a.value);
  const types = {};
  all.forEach(f => {
    types[f.kind] = (types[f.kind] || 0) + f.value;
  });
  const sorted = Object.entries(types).sort((a, b) => b[1] - a[1]),
    top = (sorted.length > 7 ? sorted.slice(0, 6) : sorted).map(x => x[0]);
  const list = only
    ? all.filter(f => only === f.kind || only === f.at || (only === REST && !top.includes(f.kind)))
    : all;
  const total = list.reduce((s, f) => s + f.value, 0),
    known = list.filter(f => f.cost),
    cost = known.reduce((s, f) => s + f.cost, 0),
    gain = known.reduce((s, f) => s + f.value - f.cost, 0);
  const whole = all.reduce((s, f) => s + f.value, 0),
    parts = [
      ...top.map(k => [k, types[k]]),
      ...(sorted.length > 7 ? [[REST, sorted.slice(6).reduce((s, x) => s + x[1], 0)]] : []),
    ].map(([name, value], i) => ({ name, value, color: colour(i), go: picks(name), on: only === name }));
  const flags = insights(data, pic, plan).filter(t => t.link === '#funds');
  const rows = list
    .map(f => {
      const g = f.value - f.cost;
      return `<tr><td class="wrap"><b>${esc(f.name || f.kind)}</b><br><span class="dim">${f.kind}</span>${/\bregular\b/i.test(f.name) ? ' <span class="chip warn">Regular plan</span>' : ''}</td><td>${rs(f.value)}</td><td>${f.cost ? rs(f.cost) : '–'}</td><td class="${g < 0 ? 'neg' : 'yes'}">${f.cost ? `${g < 0 ? '−' : '+'}${rs(Math.abs(g))}` : '–'}</td><td>${f.cost ? `${Math.round((g / f.cost) * 100)}%`.replace('-', '−') : '–'}</td></tr>`;
    })
    .join('');
  return `${banner()}<div class="grid">
    ${
      all.length
        ? `${kpi('up', 'Worth now', amount(total), oldest ? `Prices from ${niceDate(oldest)}${data.funds.some(f => f.date > oldest) ? ' or later' : ''}` : 'From what you gave me')}${kpi('wallet', 'You put in', amount(cost), known.length === list.length ? `${list.length} in total` : `Known for ${known.length} of ${list.length}`)}
    ${kpi('coins', gain < 0 ? 'Loss so far' : 'Gain so far', amount(Math.abs(gain)), cost ? `${Math.round((gain / cost) * 100)}% in total, not per year`.replace('-', '−') : 'Fill “You put in” to see it')}${kpi('branch', 'Going in', amount(data.invest), 'a month')}
    ${section(5, 'What kind of investments', donut(parts, short(whole), 'invested'), onlyChip(ASSETS[only]?.[0]) || '<span class="dim">Tap one to see only that</span>')}
    ${section(7, 'Worth a look', `<div class="list">${flags.map(t => `<div><span class="ico warn">${icon('drop')}</span><span class="grow"><b>${esc(t.title)}</b><br><span class="dim">${esc(t.text)}</span></span></div>`).join('') || '<p class="dim">No repeated or seller-commission funds found.</p>'}</div>`)}
    ${everyInvestment()}
    ${section(12, only ? `Every investment: ${esc(ASSETS[only]?.[0] || only)}` : 'Every investment, one by one', `<div class="scroll"><table class="holdings"><thead><tr><th>Name</th><th>Worth now</th><th>You put in</th><th>Gain</th><th>Total %</th></tr></thead><tbody>${rows}</tbody></table></div><p class="dim">Prices are from the day of each file. This app never goes online, so drop a new file to update them.</p>`, onlyChip(ASSETS[only]?.[0]))}`
        : `${startCard('up', 'See every investment in one place', 'One file from your fund house or broker fills most of it. Tap anything else you have below.', '<button class="btn" data-fill="invest">Fill it in here</button>')}${everyInvestment()}`
    }
    ${assetCard()}
  </div>`;
}

// Kinds that exist only in India are left out in other currencies, unless the user has one.
const assetKinds = () =>
  Object.entries(ASSETS).filter(
    ([k]) => coin.code === 'INR' || !INDIA_ONLY.includes(k) || data.assets.some(a => assetType(a) === k),
  );
const assetGroups = () => assetKinds().reduce((g, [k, [name, group]]) => ((g[group] ??= []).push([k, name]), g), {});
const assetOptions = chosen =>
  Object.entries(assetGroups())
    .map(
      ([g, l]) =>
        `<optgroup label="${g}">${l.map(([k, n]) => `<option value="${k}" ${k === chosen ? 'selected' : ''}>${n}</option>`).join('')}</optgroup>`,
    )
    .join('');

// Every kind of investment the app knows: with its total if you have it, as a button if you do not.
function everyInvestment() {
  const have = {},
    put = (k, v) => {
      have[k] = (have[k] || 0) + v;
    },
    groups = Object.entries(assetGroups()).filter(([g]) => g !== 'You owe'),
    all = groups.flatMap(([, l]) => l);
  data.funds.forEach(f => put(fundPlace(f), f.value));
  data.assets.forEach(a => put(assetType(a), a.value));
  if (pic) put('bank', data.saved);
  const mine = all.filter(([k]) => have[k] > 0).length;
  return section(
    12,
    'Every kind of investment has a place',
    `<p class="dim">${mine ? `You have ${mine} of ${all.length}. ` : ''}Tap one with a plus to add yours. Not in the list? Pick “Another investment” or “Something else” and give it your own name.</p>
    <div class="groups">${groups.map(([g, l]) => `<div><b>${g}</b><div class="kinds">${l.map(([k, name]) => (have[k] > 0 ? `<button class="on" ${picks(NOT_INVESTED.includes(g) ? `#worth|${g}` : k)}>${k === 'bank' && pic ? 'Bank accounts' : name} <b>${short(have[k])}</b></button>` : `<button data-have="${k}">+ ${name}</button>`)).join('')}</div></div>`).join('')}</div>`,
  );
}
function assetCard() {
  const rows = data.assets
    .map(
      (
        a,
        i,
      ) => `<div class="row asset">${field('Name', `assets.${i}.name`, a.name, 'text')}<label>What it is<select data-path="assets.${i}.type">${assetOptions(assetType(a))}</select></label>
    ${field(`Worth now (${coin.sign.trim()})`, `assets.${i}.value`, a.value || '')}${field(`You put in (${coin.sign.trim()})`, `assets.${i}.cost`, a.cost || '', 'number', 'if you know')}<button data-remove="assets.${i}">Remove</button></div>`,
    )
    .join('');
  return section(
    12,
    'Everything else you own or owe',
    `<p class="dim">Property, gold, deposits, pension, shares, crypto, vehicles, money you lent or borrowed. A rough value is fine.</p><div class="rows">${rows}</div>`,
    '<button data-add="assets">Add</button>',
  );
}

// ---- net worth ----
function worthPage() {
  const w = worth(),
    { loans, today } = now(),
    unknown = loans.filter(d => !d.balance && d.pays).length;
  const plus = w.groups.filter(g => g.total > 0 && g.name !== 'You owe'),
    own = plus.map(g => g.name).join('+'),
    mine = only.split('+'),
    groups = only ? w.groups.filter(g => mine.includes(g.name)) : w.groups,
    label = only === own ? 'what you own' : mine.join(', '),
    sign = v => `${v < 0 ? '−' : ''}${cash2(Math.abs(v))}`;
  let run = 0;
  const sofar = v => (run = Math.round((run + v) * 100) / 100);
  const body = groups
    .map(
      g => `<tr class="grouprow"><th colspan="4">${g.name}</th></tr>${g.list.map(x => `<tr><td class="wrap"><a class="plainlink" href="${x.link}"><b>${esc(x.name)}</b></a>${x.note ? `<br><span class="dim">${esc(x.note)}</span>` : ''}</td><td class="dim">${x.date ? niceDate(x.date) + (daysBetween(x.date, today) > 100 ? ' <span class="chip warn">old</span>' : '') : '–'}</td><td class="${x.value < 0 ? 'neg' : ''}">${sign(x.value)}</td><td class="dim">${sign(sofar(x.value))}</td></tr>`).join('')}
    <tr class="subtotal"><td>${g.name}, together</td><td></td><td>${sign(g.total)}</td><td></td></tr>`,
    )
    .join('');
  const have = new Set([...data.assets.map(assetType), ...(data.funds.length ? ['fund'] : [])]),
    missing = assetKinds().filter(([k]) => !have.has(k) && k !== 'other' && !(pic && k === 'bank'));
  const more = title =>
    section(
      12,
      title,
      `<p class="dim">Tap anything you have. You can fill the value right away.</p><div class="kinds">${missing.map(([k, [name]]) => `<button data-have="${k}">+ ${name}</button>`).join('')}</div>`,
    );
  if (!w.groups.length && !unknown)
    return `${banner()}<div class="grid">${startCard('coins', 'What is truly yours?', 'All you own, minus all you owe. Every item is added one by one, with the total at the end.')}${more('What do you have?')}</div>`;
  return `${banner()}<div class="grid">
    <section class="card s7 hero"><div class="head"><h2>Your net worth</h2><span class="chip">on ${niceDate(today)}</span></div><div class="big huge ${w.net < 0 ? 'over' : ''}">${w.net < 0 ? '−' : ''}${amount(Math.abs(w.net))}</div>
      <p>If you sold everything and paid everyone back today, this is what would be left.</p>
      <div class="versus">${[
        ['You own', w.own, '--c3', own],
        ['You owe', w.owe, '--c2', 'You owe'],
      ]
        .map(
          ([t, v, c, go]) =>
            `<button class="tap" ${picks(go)}><span>${t}</span><span class="meter thick"><i style="width:${(v / Math.max(w.own, w.owe, 1)) * 100}%;background:var(${c})"></i></span><b>${rs(v)}</b></button>`,
        )
        .join('')}</div></section>
    ${section(
      5,
      'What it is made of',
      donut(
        plus.map((g, i) => ({
          name: g.name,
          value: g.total,
          color: colour(i),
          go: picks(g.name),
          on: only === g.name,
        })),
        short(w.own),
        'you own',
      ),
      onlyChip(label) || '<span class="dim">Tap one to see only that</span>',
    )}
    ${unknown ? `<div class="note s12">${unknown} loan${unknown > 1 ? 's are' : ' is'} not counted, because I do not know how much is left.<a class="btn" href="#debt">Fill it in</a></div>` : ''}
    ${section(12, 'Every item, added one by one', groups.length ? `<div class="scroll"><table class="ledger"><thead><tr><th>Item</th><th>Value from</th><th>Amount</th><th>Total so far</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td>${only ? 'Together' : 'Net worth'}</td><td></td><td colspan="2">${sign(only ? run : w.net)}</td></tr></tfoot></table></div><p class="dim">Loans marked “about” are worked out from the EMI, months left and interest. Your lender’s own figure can differ a little.</p>` : '<p class="dim">Nothing here yet. Add a file, or type what you own below.</p>', onlyChip(label))}
    ${proofCard()}
    <section class="card s12 familylink"><span class="ico">${icon('house')}</span><div class="grow"><h2>Would your family find all this without you?</h2><p class="dim">Print a short list of every account, loan and policy, and where the papers are.</p></div><a class="btn" href="#report">Money report</a><a class="btn primary" href="#family">Make the family sheet</a></section>
    ${more('Did you forget something?')}
  </div>`;
}
