// Screens for Savings, Spending leaks, Income map, Side hustle and Salary. Uses helpers from app.js.
let scriptTab = 'raise';

const incomeTotal = () => data.incomes.reduce((s, i) => s + i.amount, 0);
const debtMinimums = () => now().plan.emi;
const section = (span, title, body, extra = '') =>
  `<section class="card s${span}"><div class="head"><h2>${title}</h2>${extra}</div>${body}</section>`;
const options = (map, chosen) =>
  Object.entries(map)
    .map(([k, v]) => `<option value="${k}" ${k === chosen ? 'selected' : ''}>${esc(v)}</option>`)
    .join('');
const toggle = (path, label) =>
  `<label class="toggle"><input type="checkbox" data-flag="${path}" ${data[path] ? 'checked' : ''}>${label}</label>`;
const check = (key, text) =>
  `<label class="tickline"><input type="checkbox" data-check="${key}" ${data.checks[key] ? 'checked' : ''}><span>${text}</span></label>`;
const rating = (value, label) =>
  `<span class="pips" role="img" aria-label="${label} ${value} of 5">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= value ? 'on' : ''}"></i>`).join('')}</span>`;

const askCard =
  tool => `<section class="card s12"><div class="head"><h2>Want a plan written for you?</h2><button class="primary" data-act="ask" data-tool="${tool}">${icon('rocket')}Copy for Claude</button></div>
  <p class="dim">Copies the question below with your numbers. Paste it into Claude. Nothing is sent from this app.</p>
  <details><summary>See what will be copied</summary><pre>${esc(askText(tool, data, debtMinimums()))}</pre></details></section>`;

const fact = (ico, tone, title, value, note) =>
  `<div class="fact"><span class="ico ${tone}">${icon(ico)}</span><span class="dim">${title}</span><b class="big">${value}</b><span>${note}</span></div>`;

// ---- savings ----
function savingsNumbers() {
  const { plan: money, loanPlan } = now(),
    { r } = solve(),
    auto = data.extra === null,
    extra = extraNow(),
    once = onceNow();
  const plan = savingsNow(data, money, loanPlan, r),
    { goal, first, wait, mine, full } = plan,
    start = wait === Infinity ? 'after the loans' : `from ${monthName(wait + 1)}`;
  const when = (speed, target) => {
    if (!target) return '–';
    const m = speed.reach(target);
    return m === 0 ? 'Done' : m === null ? 'Over 3 years' : monthName(m);
  };
  const steps = [
    ['Starter cushion', 'One month of costs', plan.targets.starter, full.starter],
    ...(auto && first.length
      ? [
          [
            'Clear costly loans',
            wait === Infinity || !wait ? `Above ${COSTLY}% interest` : `Gone by ${monthName(wait)}`,
            null,
          ],
        ]
      : []),
    ['Safety net', 'Three months of costs', plan.targets.three, full.three],
    [
      `Main goal: ${GOALS[data.goal]}`,
      goal
        ? 'Your target'
        : data.goal === 'emergency'
          ? 'The other steps cover it'
          : data.goal === 'debt'
            ? 'See Loans'
            : 'Set an amount above',
      goal,
      full.main,
    ],
    ['Full cover', 'Six months of costs', 6 * money.needs, full.six],
  ];
  const rungs = steps
    .map(
      (
        [name, note, target, part = 0],
        n,
      ) => `<div><span class="ico">${n + 1}</span><span class="grow">${name}<div class="meter"><i style="width:${part * 100}%;background:var(--c3)"></i></div></span>
      <span class="end" style="width:170px;flex:none"><b>${target ? rs(target) : note}</b><span class="dim">${target ? (part >= 1 ? 'Done' : note) : ''}</span></span></div>`,
    )
    .join('');

  const speeds = plan.speeds.filter(s => !only || s.name === only),
    series = plan.speeds
      .map((s, i) => ({
        name: `${s.name}, ${rs(s.monthly)}`,
        color: ['var(--c1)', 'var(--c3)', 'var(--c2)'][i],
        values: s.path.map(v => Math.max(v, 0)),
        true: s.path,
        go: picks(s.name),
        speed: s.name,
      }))
      .filter(s => !only || s.speed === only);
  if (plan.targets.six)
    series.push({
      name: goal ? 'Every step done' : '6 months of costs',
      color: 'var(--other)',
      values: Array(37).fill(plan.targets.six),
      dash: true,
    });
  const rows = speeds
    .map(
      s => `<tr><td><b>${s.name}</b> <span class="dim">${s.pct}% of income${s.capped ? `, limited to ${{ 0.5: 'half', 0.8: '80%', 1: 'all' }[s.part]} of what is spare` : ''}</span></td><td>${rs(s.monthly)}</td>
    <td>${when(s, plan.targets.starter)}</td><td>${when(s, plan.targets.three)}</td>${goal ? `<td>${when(s, plan.targets.main)}</td>` : ''}<td>${when(s, plan.targets.six)}</td><td>${s.path[12] < 0 ? '−' : ''}${rs(Math.abs(s.path[12]))}</td></tr>`,
    )
    .join('');
  const names = first.map(d => esc(d.name || 'Loan')).join(', '),
    freed = first.reduce((s, d) => s + d.min, 0);
  const told =
    plan.spare <= 0
      ? money.income
        ? 'Nothing is spare right now. See where to cut in Spending.'
        : 'Add your income first. Then you see how much can be saved.'
      : auto && wait
        ? `<span><b>Loans first.</b> ${names} cost${first.length > 1 ? '' : 's'} more than safe savings earn, so your spare money goes there${now().loanPlan.from ? ' once one month of costs is in the bank' : ''}${wait === Infinity ? '. Right now it is too little to end them' : ` until ${monthName(wait)}. Saving starts right after${freed ? `, and ${rs(freed)} of old EMIs ${first.length === r.debts.length ? 'is free as well' : 'then speeds up your other loans'}` : ''}`}.</span>`
        : !auto && extra
          ? `You chose to pay ${rs(extra)} extra to loans every month${r.never || !r.months ? '' : ` until ${monthName(r.months)}`}. This plan saves what is left.`
          : '';

  let monthly = plan.recommended.monthly;
  const raises = [0, 6, 12, 18, 24]
    .map((m, i) => {
      if (i) monthly = Math.min(round100(monthly * 1.1), plan.spare);
      return `<div><span class="grow">${wait === Infinity ? (m ? `${m} months later` : 'When the loans are gone') : m || wait ? `From ${monthName(wait + m + 1)}` : 'Start now'}</span><span class="end"><b>${rs(monthly)}</b></span></div>`;
    })
    .join('');

  if (!money.income && !money.needs)
    return `<div class="grid">${startCard('shield', 'How much can you save each month?', 'The plan needs your income and your costs. One bank file has both.', '<a class="btn" href="#money">Fill it in here</a>')}${protectCard()}</div>`;
  return `<div class="grid">
    ${kpi('coins', 'Spare each month', amount(plan.spare), !wait ? 'After bills, EMIs, SIPs and safe spending' : auto ? 'Goes to your costly loans first' : `${rs(extra)} of it goes to loans now`)}
    ${kpi('shield', 'Auto-save', amount(plan.recommended.monthly), `${plan.recommended.pct}% of income, ${auto && wait ? start : 'recommended'}`)}
    ${kpi('up', 'Move it on', 'Salary day +1', 'Once a month, automatic')}
    ${kpi('wallet', 'Safety net by', when(mine, plan.targets.three), 'Three months of costs')}
    ${told ? `<div class="note s12">${told}</div>` : ''}
    ${section(5, 'Your savings ladder', `<div class="list">${rungs}</div><p class="dim">Each step fills only when the one before is full, so no money is counted twice.${once ? ` ${rs(once)} of idle money is left out, because your plan pays a loan with it.` : ''}</p>`)}
    ${section(
      7,
      'Three speeds over 3 years',
      areaChart('save', {
        series,
        real: series.map(s => s.true || s.values),
        height: 250,
        label: i => (i ? monthName(i) : 'Today'),
        at: spotAt ?? -1,
        pick: (i, k) => {
          spotAt = i;
          if (series[k]?.speed) only = series[k].speed;
          render('swap');
        },
      }) +
        (spotAt === null
          ? ''
          : `<p class="plain spotline"><b>${spotAt ? monthName(spotAt) : 'Today'}:</b> ${speeds.map(s => `${s.name} ${rs(s.path[spotAt])}`).join(', ')}.</p>`) +
        '<p class="dim">No interest is counted, so real totals may be a little higher.</p>',
      onlyChip(only) || '<span class="dim">Tap a line or a month</span>',
    )}
    ${section(12, only ? `When you get there: ${only}` : 'When you get there', `<div class="scroll"><table class="speeds"><thead><tr><th>Speed</th><th>Each month</th><th>Starter</th><th>3 months</th>${goal ? `<th>${GOALS[data.goal]}</th>` : ''}<th>6 months</th><th>After 1 year</th></tr></thead><tbody>${rows}</tbody></table></div>`, onlyChip(only))}
    ${protectCard()}
    ${badCard()}
    ${section(7, 'Where each goal lives', `<div class="list">${ACCOUNTS.map(([goal, where, why]) => `<div><span class="ico">${icon('bank')}</span><span class="grow"><b>${goal}</b><br>${where}<br><span class="dim">${why}</span></span></div>`).join('')}</div>`)}
    ${section(5, 'Raise it by 10% every 6 months', `<div class="list">${raises}</div><p class="dim">Also send half of every salary raise to savings.</p>`)}
    ${section(12, 'Rules for not touching it', `<ol>${RULES.map(r => `<li>${r}</li>`).join('')}</ol>`)}
    ${askCard('savings')}</div>`;
}

function savingsPage() {
  return `${banner()}<section class="card" style="margin-bottom:16px"><div class="fields">
    <label>Main goal<select data-path="goal">${options(GOALS, data.goal)}</select></label>
    ${field(`Goal amount (${coin.sign.trim()}), for travel, home or investment`, 'goalAmount', data.goalAmount)}
    ${pic ? '' : field(`Savings you have now (${coin.sign.trim()})`, 'saved', data.saved)}
    ${toggle('stepUp', 'Raise the amount 10% every 6 months in the chart')}</div></section>
    <div id="results">${savingsNumbers()}</div>`;
}

// ---- insurance ----
const covers = (...kinds) => data.policies.filter(p => kinds.includes(p.kind));
const hasCover = k => Boolean(data.checks[k]) || covers(...(k === 'term' ? ['term', 'life'] : [k])).length > 0;
function protectCard() {
  const { plan, loans, today } = now(),
    sum = (l, k) => l.reduce((s, p) => s + p[k], 0),
    health = covers('health'),
    owed = sum(loans, 'balance'),
    next = yearlyBills({ policies: data.policies }, null, today)[0];
  const lives =
    lifeCovers(data.policies, owed, plan.must)
      .map(({ who, cover, left, years }) =>
        fact(
          'shield',
          years >= 10 ? 'good' : 'warn',
          `Life cover${who ? `: ${esc(who)}` : ''}`,
          rs(cover),
          left < 0
            ? `This is ${rs(-left)} less than your loans.`
            : `${owed ? 'Pays every loan, then' : 'Pays'} the family’s must-pay costs for about ${howLong(years)}. A common aim is 10 years or more.`,
        ),
      )
      .join('') ||
    fact(
      'shield',
      'warn',
      'Life cover',
      'None added',
      'If someone lives on your income, look at term cover. It is the cheapest kind.',
    );
  const list = data.policies
    .map(
      p =>
        `<div><span class="ico">${icon('shield')}</span><span class="grow"><b>${esc(p.name)}</b><br><span class="dim">${COVERS[p.kind] || COVERS.other}${p.who ? `, for ${esc(p.who)}` : ''}</span></span><span class="end"><b>${p.cover ? rs(p.cover) : '–'}</b><span class="dim">${p.premium ? `${rs(p.premium)} a year` : ''}${p.renew ? `${p.premium ? ', ' : ''}next ${niceDate(yearlyBills({ policies: [{ ...p, premium: 1 }] }, null, today)[0].d)}` : ''}</span></span></div>`,
    )
    .join('');
  return `<section class="card s12" id="cover"><div class="head"><h2>Is your family protected?</h2><button data-fill="policies">${data.policies.length ? 'Change policies' : 'Add my policies'}</button></div><div class="facts">
    ${lives}
    ${fact('plus', health.length ? 'good' : 'warn', 'Health cover', health.length ? rs(sum(health, 'cover')) : 'None added', health.length ? [...new Set(health.map(p => p.who).filter(Boolean))].map(esc).join(', ') || 'Check that everyone at home is on it.' : 'Cover from an employer stops when the job stops.')}
    ${fact('wallet', '', 'What all policies cost', data.policies.length ? rs(sum(data.policies, 'premium')) : '–', next ? `a year. Next: ${esc(next.who)}, ${rs(next.amount)} on ${niceDate(next.d)}` : 'a year')}</div>${list ? `<div class="list" style="margin-top:12px">${list}</div>` : ''}</section>`;
}

// ---- spending leaks ----
function leakNumbers() {
  const leaks = rankLeaks(data.leaks);
  const month = leaks.reduce((s, l) => s + l.saving, 0);
  const spend = data.leaks.reduce((s, l) => s + l.spend, 0);
  const income = incomeTotal();
  if (!leaks.length)
    return `<div class="grid"><section class="card s12">Add your spends above, or paste a list. Essentials such as rent are never counted as leaks.</section>${askCard('leaks')}</div>`;
  const top = Math.max(...leaks.map(l => l.saving));
  const level = n => ['Low', 'Medium', 'High'][n - 1];
  const go = l =>
      !l.hand && pic?.list.some(x => placeOf(x) === l.category)
        ? opens({ place: l.category })
        : picks(l.name || l.label),
    listed = leaks.filter(l => !only || (l.name || l.label) === only);
  const rows = listed
    .map(
      l => `<tr><td><button class="namebtn" ${go(l)}>${esc(l.name || l.label)}</button>${l.name && l.name !== l.label ? ` <span class="dim">${l.label}</span>` : ''}</td><td>${rs(l.spend)}</td><td><b>${rs(l.saving)}</b></td>
    <td>${level(l.effort)}</td><td>${level(l.impact)}</td><td><span class="chip ${l.priority === 'High' ? 'good' : l.priority === 'Medium' ? 'warn' : ''}">${l.priority}</span></td></tr>`,
    )
    .join('');
  const bars = [...leaks]
    .sort((a, b) => b.saving - a.saving)
    .slice(0, 8)
    .map(l => barRow(esc(l.name || l.label), (l.saving / top) * 100, 'var(--c1)', short(l.saving), go(l)))
    .join('');

  const big = l => l.saving >= month / leaks.length;
  const boxes = [
    ['Do this week', 'Big saving, easy', l => big(l) && l.effort === 1],
    ['Plan it', 'Big saving, takes work', l => big(l) && l.effort > 1],
    ['Quick tidy-up', 'Small saving, easy', l => !big(l) && l.effort === 1],
    ['Only if you want', 'Small saving, takes work', l => !big(l) && l.effort > 1],
  ];
  const matrix = boxes
    .map(
      ([title, note, test]) => `<div class="box"><b>${title}</b><span class="dim">${note}</span>
    ${
      leaks
        .filter(test)
        .map(l => `<button class="chip" ${go(l)}>${esc(l.name || l.label)} ${short(l.saving)}</button>`)
        .join('') || '<span class="dim">Nothing here</span>'
    }</div>`,
    )
    .join('');

  const treat = [...leaks].sort((a, b) => b.impact - a.impact)[0];
  // The eight changes that matter most: nobody keeps up thirteen new habits. A tick belongs to its spend, not to its place in the list.
  const best = leaks.slice(0, 8),
    work = best.filter(l => l.effort > 1).sort((a, b) => a.effort - b.effort),
    half = Math.ceil(work.length / 2),
    times = {};
  const tasks = list =>
    list.map(l => [
      `${esc(l.name || l.label)}: ${l.tip}`,
      `${l.category}${(times[l.category] = (times[l.category] || 0) + 1) > 1 ? '-' + times[l.category] : ''}`,
    ]);
  const weeks = [
    ['Days 1 to 7: easy wins', tasks(best.filter(l => l.effort === 1))],
    ['Days 8 to 14: habits', tasks(work.slice(0, half))],
    ['Days 15 to 21: bigger changes', tasks(work.slice(half))],
    [
      'Days 22 to 30: lock it in',
      [
        [`Set an auto-transfer of ${rs(best.reduce((s, l) => s + l.saving, 0))} to savings`, 'move'],
        [`Keep one treat guilt-free: ${esc(treat.name || treat.label)}`, 'treat'],
        ['Look at 30 days of spends and keep what felt easy', 'look'],
      ],
    ],
  ];
  const plan = weeks
    .map(
      ([title, list]) =>
        `<div class="week"><b>${title}</b>${list.map(([text, key]) => check(`leak-${key}`, text)).join('') || '<p class="dim">Nothing to do this week. Enjoy it.</p>'}</div>`,
    )
    .join('');

  return `<div class="grid">
    ${kpi('drop', 'Could save a month', amount(month), 'If you act on every line')}
    ${kpi('up', 'In a year', amount(month * 12), 'Same habits, twelve times')}
    ${kpi('out', 'Spends listed', amount(spend), [income ? `${Math.round((spend / income) * 100)}% of income` : 'Add your income', data.household > 1 ? `${rs(spend / data.household)} a person` : ''].filter(Boolean).join(', '))}
    ${kpi('wallet', 'Leaks found', String(leaks.length), `${leaks.filter(l => l.priority === 'High').length} high priority`)}
    ${section(5, 'Biggest leaks', `<div class="gantt">${bars}</div>`, `<span class="dim">${pic ? 'Tap one to see its payments' : 'Tap one to see only that'}</span>`)}
    ${section(7, 'What to do first', `<div class="matrix">${matrix}</div>`)}
    ${section(12, 'Every leak, ranked', `<div class="scroll"><table><thead><tr><th>Spend</th><th>Now a month</th><th>Can save</th><th>Effort</th><th>Life impact</th><th>Priority</th></tr></thead><tbody>${rows}</tbody></table></div>`, onlyChip(only))}
    ${section(12, 'Your 30-day plan, no prison', `<div class="weeks">${plan}</div>${leaks.length > 8 ? `<p class="dim">The other ${leaks.length - 8} save little. Leave them for later.</p>` : ''}`)}
    ${askCard('leaks')}</div>`;
}

function leaksPage() {
  const names = Object.fromEntries(Object.entries(CATEGORIES).map(([k, c]) => [k, c.name]));
  const rows = data.leaks
    .map(
      (l, i) => `<div class="row leak">
    ${field('Spend', `leaks.${i}.name`, l.name, 'text')}<label>Type<select data-path="leaks.${i}.category">${options(names, l.category)}</select></label>
    ${field(`Per month (${coin.sign.trim()})`, `leaks.${i}.spend`, l.spend)}<button data-remove="leaks.${i}">Remove</button></div>`,
    )
    .join('');
  return `${banner()}<div class="grid" style="margin-bottom:16px">${rows ? '' : startCard('drop', 'Where does your money go?', 'Drop a bank file and every payment finds its place by itself. Or type your monthly spends below.')}
    ${section(8, 'Your monthly spends', `<div class="rows">${rows || '<p class="dim">Nothing yet.</p>'}</div>`, '<button data-add="leaks">Add spend</button>')}
    ${section(
      4,
      'Or paste a list',
      `<textarea id="paste" rows="7" aria-label="Paste expenses, one per line" placeholder="Netflix 649&#10;Swiggy 4500&#10;Electricity 1800"></textarea>
      <p><button class="primary" data-act="paste">Add these</button></p>${field('People at home', 'household', data.household)}`,
    )}
    </div><div id="results">${leakNumbers()}</div><div class="grid" style="margin-top:16px">${everyKind(null)}</div>`;
}

// ---- income map ----
function incomeNumbers() {
  const streams = planStreams(data.capital, data.hours, data.ownsProperty);
  const income = incomeTotal();
  const top = data.incomes.reduce((a, b) => (b.amount > a.amount ? b : a), { name: '', amount: 0 });
  const share = income ? Math.round((top.amount / income) * 100) : 0;
  // What the app can see for itself is not a question: it ticks these, and unticks them when they stop being true.
  const { plan, loans } = now(),
    sees = plan.income
      ? {
          fund: plan.cover >= 6,
          second: data.incomes.filter(i => i.amount > 0).length > 1,
          costly: !loans.some(l => l.balance > 0 && l.rate > 15),
          ...(covers('term', 'life').length ? { term: true } : {}),
          ...(covers('health').length ? { health: true } : {}),
        }
      : {};
  const done = RESILIENCE.filter(([k]) => sees[k] ?? data.checks[k]).length;
  // A source opens its payments, when it comes from a bank file.
  const source = i =>
    i.hand || !i.kind || !pic
      ? ''
      : opens({
          place: i.kind,
          ...(i.kind === 'salary'
            ? { who: i.name.slice(8, -1) }
            : ['work', 'rentin'].includes(i.kind)
              ? { who: i.name }
              : {}),
        });
  const parts = data.incomes.map((i, n) => ({
    name: i.name || 'Source',
    value: i.amount,
    color: colour(n),
    go: source(i),
  }));
  const picked = streams.find(s => s.key === only),
    shown = picked ? [picked] : streams;
  const cards = shown
    .map(
      s => `<article class="card s4 stream"><div class="head"><h2>${s.order}. ${s.name}</h2><span class="chip ${s.fits ? 'good' : 'warn'}">${s.fits ? 'You can start' : data.capital < s.cost ? `Needs ${short(s.cost)}` : `Needs ${s.hours} h a week`}</span></div>
    <p class="dim">${s.what}</p>
    <dl><dt>Difficulty</dt><dd>${rating(s.difficulty, 'Difficulty')}</dd><dt>Can grow</dt><dd>${rating(s.scale, 'Scalability')}</dd>
    <dt>Start cost</dt><dd>${s.cost ? 'about ' + short(s.cost) : 'none'}</dd><dt>First money</dt><dd>about ${s.months} months</dd><dt>Risk</dt><dd>${s.risk}</dd></dl>
    <ul>${s.steps.map(t => `<li>${t}</li>`).join('')}</ul></article>`,
    )
    .join('');
  const road = streams
    .map((s, i) =>
      shown.includes(s)
        ? `<button class="tap" ${picks(s.key)}><span class="name">${s.name}</span><span class="track"><i style="margin-left:${((s.start - 1) / 12) * 100}%;width:${((13 - s.start) / 12) * 100}%;background:${s.fits ? colour(i % 6) : 'var(--other)'};animation-delay:${0.2 + i * 0.07}s"></i></span><span class="num">${monthName(s.start)}</span></button>`
        : '',
    )
    .join('');
  const months = Array.from({ length: 12 }, (_, i) => `<span>${monthName(i + 1).split(' ')[0]}</span>`).join('');
  const year = roadmap(shown)
    .map(
      (tasks, i) =>
        `<div class="week"><b>${monthName(i + 1)}</b>${tasks.map(t => check(t.key, `<b>${t.name}</b>${t.key.endsWith('-ready') ? ', get ready' : ''}: ${t.text}`)).join('') || `<p class="dim">${picked ? 'Keep going.' : 'Keep going with what you started.'}</p>`}</div>`,
    )
    .join('');

  return `<div class="grid">
    ${section(6, 'Your income today', income ? donut(parts, short(income), 'a month') : '<p class="dim">Add a bank file or type your income.</p>', parts.some(p => p.go) ? '<span class="dim">Tap one to see its payments</span>' : '')}
    ${section(
      3,
      'Dependence on one source',
      `<div class="big">${income ? share + '%' : '–'}</div><p class="dim">${income ? `comes from ${esc(top.name || 'one source')}. Aim to bring it under 70%.` : ''}</p>
      <div class="meter" style="height:12px"><i style="width:${share}%;background:${share > 70 ? 'var(--c2)' : 'var(--c3)'}"></i></div>`,
    )}
    ${section(
      3,
      'Resilience score',
      `<div class="big">${done} of ${RESILIENCE.length}</div><p class="dim">Tick the list at the bottom of this page.</p>
      <div class="meter" style="height:12px"><i style="width:${(done / RESILIENCE.length) * 100}%;background:var(--c3)"></i></div>`,
    )}
    ${cards}
    ${section(8, 'Best order for you, and when the first money may come', `<div class="list">${streams.map(s => `<button class="line tap" ${picks(s.key)}><span class="ico">${s.order}</span><span class="grow"><b>${s.name}</b><br><span class="dim">${s.fits ? `Start in ${monthName(s.start)}` : `Get ready by ${monthName(s.start)}`}</span></span><span class="end"><b>${monthName(s.start + s.months)}</b><span class="dim">first money, about</span></span></button>`).join('')}</div>`, onlyChip(picked?.name) || '<span class="dim">Tap one to see only its plan</span>')}
    ${section(
      12,
      '12-month roadmap',
      `<div class="road"><div class="months"><span></span><span class="track">${months}</span><span></span></div>${road}</div>
      <p class="dim">Bars show when to start and keep going. Grey means you need more money or time first.</p><h3>What to do each month</h3><div class="weeks">${year}</div>`,
      onlyChip(picked?.name),
    )}
    ${section(12, 'Make your money life stronger', `<div class="ticks">${RESILIENCE.map(([k, t]) => (k in sees ? `<label class="tickline"><input type="checkbox" disabled ${sees[k] ? 'checked' : ''}><span>${t} <span class="chip">${sees[k] ? 'seen in your numbers' : 'not yet, by your numbers'}</span></span></label>` : check(k, t))).join('')}</div>`)}
    <p class="dim s12" style="grid-column:1 / -1">Costs, hours and months are rough planning figures, not promises. Check tax and your employment contract before you earn on the side.</p>
    ${askCard('income')}</div>`;
}

function incomePage() {
  return `${banner()}<section class="card" style="margin-bottom:16px"><div class="fields">
    ${field(`Money you can put in (${coin.sign.trim()})`, 'capital', data.capital)}${field('Free hours a week', 'hours', data.hours)}
    ${toggle('ownsProperty', 'I own a flat or space I could rent out')}</div></section>
    <div id="results">${incomeNumbers()}</div>`;
}

// ---- side hustle ----
function hustleNumbers() {
  if (!data.ideas.length)
    return `<div class="grid"><section class="card s12">Add your ideas above, then tap the dots to rate each one.</section>${askCard('hustle')}</div>`;
  const ranked = rankIdeas(data.ideas);
  const best = ranked[0];
  const name = i => i.name || `Idea ${i.index + 1}`;
  const head = CRITERIA.map(([, label]) => `<th>${label}</th>`).join('');
  const rows = data.ideas
    .map((idea, i) => {
      const total = ranked.find(r => r.index === i).total;
      return `<tr class="${i === best.index ? 'winner' : ''}"><td><b>${esc(idea.name || `Idea ${i + 1}`)}</b></td>${CRITERIA.map(
        ([k, label]) =>
          `<td><span class="pips pick" role="group" aria-label="${label}">${[1, 2, 3, 4, 5].map(n => `<button class="${n <= idea.scores[k] ? 'on' : ''}" data-score="${i}.${k}.${n}" aria-label="${label} ${n}" aria-pressed="${idea.scores[k] === n}"></button>`).join('')}</span></td>`,
      ).join('')}<td><b>${total}</b></td></tr>`;
    })
    .join('');
  const outward = CRITERIA.map(([k, label]) =>
    k === 'risk' ? 'Low risk' : k === 'competition' ? 'Low competition' : label,
  );
  // The idea picked in a chart leads the page; without a pick it is the best one.
  const lead = ranked.find(r => String(r.index) === only) || best;
  const shape = ranked
    .map((r, i) => [r, i])
    .filter(([r, i]) => (only ? r === lead : i < 3))
    .map(([r, i]) => ({
      name: name(r),
      color: colour(i),
      go: picks(r.index),
      values: CRITERIA.map(([k]) => (k === 'risk' || k === 'competition' ? 6 - r.scores[k] : r.scores[k])),
    }));
  const bars = ranked
    .map((r, i) =>
      barRow(
        `${i + 1}. ${esc(name(r))}`,
        (r.total / 40) * 100,
        r === lead ? 'var(--accent)' : 'var(--other)',
        `${r.total}/40`,
        picks(r.index),
      ),
    )
    .join('');
  const plan = launchPlan(esc(name(lead)), data.hours, data.budget)
    .map(
      ([title, tasks], w) =>
        `<div class="week"><b>${title}</b>${tasks.map((t, i) => check(`launch-${lead === best ? '' : `idea${lead.index}-`}${w}-${i}`, t)).join('')}</div>`,
    )
    .join('');

  return `<div class="grid">
    ${section(
      12,
      'Rate each idea',
      `<div class="scroll"><table class="scores"><thead><tr><th>Idea</th>${head}<th>Total</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="dim">5 means a lot. For competition and risk, 5 counts against the idea.</p>`,
    )}
    ${section(6, only ? `Shape of ${esc(name(lead))}` : 'Shape of the top ideas', radar(shape, outward), only ? onlyChip(name(lead)) : '')}
    ${section(6, 'Ranking', `<div class="why">${icon('rocket')}<span>Start with ${esc(name(best))}: ${best.total} out of 40</span></div><div class="gantt ${only ? 'picked' : ''}" style="margin-top:14px">${bars}</div>`, '<span class="dim">Tap an idea to see its plan</span>')}
    ${section(12, `30-day launch plan: ${esc(name(lead))}`, `<div class="weeks">${plan}</div>`, only ? onlyChip(name(lead)) : '')}
    ${askCard('hustle')}</div>`;
}

function hustlePage() {
  const ideas = data.ideas
    .map(
      (idea, i) =>
        `<div class="row idea">${field(`Idea ${i + 1}`, `ideas.${i}.name`, idea.name, 'text')}<button data-remove="ideas.${i}">Remove</button></div>`,
    )
    .join('');
  return `${banner()}<div class="grid" style="margin-bottom:16px">
    ${section(7, 'Ideas you are thinking about', `<div class="rows">${ideas || '<p class="dim">No ideas yet.</p>'}</div>`, data.ideas.length < 5 ? '<button data-add="ideas">Add idea</button>' : '')}
    ${section(5, 'What you bring', `<div style="display:grid;gap:10px">${field('Your skills', 'skills', data.skills, 'text')}${field('Free hours a week', 'hours', data.hours)}${field(`Starting budget (${coin.sign.trim()})`, 'budget', data.budget)}</div>`)}
    </div><div id="results">${hustleNumbers()}</div>`;
}

// ---- salary ----
function salaryNumbers() {
  const s = data.salary;
  const scripts = salaryScripts(s);
  const script = scripts[scriptTab];
  const gap = s.current && s.target ? s.target - s.current : 0;
  const lines = script.lines
    .map(([step, text]) => `<div class="say"><span class="chip">${step}</span><p>${esc(text)}</p></div>`)
    .join('');
  const objections = script.objections
    .map(([q, a]) => `<details class="objection"><summary>"${esc(q)}"</summary><p>${esc(a)}</p></details>`)
    .join('');
  let clock = 0;
  const practice = PRACTICE.map(([mins, task], i) => {
    const from = clock;
    clock += mins;
    return check(`practice-${i}`, `<b>${from} to ${clock} min</b> ${task}`);
  }).join('');

  return `<div class="grid">
    ${kpi('wallet', 'Now', s.current ? amount(s.current) : '–', 'Salary or offer, a year')}
    ${kpi('up', 'Target', s.target ? amount(s.target) : '–', 'What you will ask for')}
    ${kpi('coins', 'Gap', gap ? amount(Math.abs(gap)) : '–', gap && s.current ? `${Math.round((Math.abs(gap) / s.current) * 100)}% ${gap > 0 ? 'more' : 'less'}` : 'Fill both amounts')}
    ${kpi('case', 'Practice', '60 min', 'Before the talk')}
    <section class="card s12"><div class="head"><h2>Your script</h2><div class="seg">${Object.entries(scripts)
      .map(([k, v]) => `<button data-tab="${k}" aria-pressed="${k === scriptTab}">${v.title}</button>`)
      .join('')}</div></div>
      <div class="why">${icon('shield')}<span>${esc(script.argument)}</span></div>${lines}
      <p><button data-act="copy-script">Copy this script</button></p></section>
    ${section(7, 'If they push back', objections)}
    ${section(5, 'If they cannot raise pay, ask for', `<div class="list">${ALTERNATIVES.map(a => `<div><span class="ico">${icon('shield')}</span><span class="grow">${a}</span></div>`).join('')}</div>`)}
    ${section(5, 'Check the market first', `<div class="ticks one">${RESEARCH.map((r, i) => check(`research-${i}`, r)).join('')}</div><p class="dim">The app does not guess market pay. Look it up.</p>`)}
    ${section(7, '1-hour practice routine', `<div class="ticks one">${practice}</div>`)}
    ${askCard('salary')}</div>`;
}

function salaryPage() {
  const s = data.salary;
  return `${banner()}<section class="card" style="margin-bottom:16px"><div class="fields">
    ${field('Your role', 'salary.role', s.role, 'text')}${field('Company or industry', 'salary.industry', s.industry, 'text')}
    ${field('Years of experience', 'salary.years', s.years)}${field(`Current salary or offer (${coin.sign.trim()} a year)`, 'salary.current', s.current)}
    ${field(`Target salary (${coin.sign.trim()} a year)`, 'salary.target', s.target)}</div></section>
    <div id="results">${salaryNumbers()}</div>`;
}
