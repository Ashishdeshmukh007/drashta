// The printed report: what stands in it, worked out with the same sums as the screens. No screen code; paper.js puts it on sheets.
const RP =
  typeof module !== 'undefined'
    ? {
        ...require('./logic.js'),
        ...require('./plans.js'),
        ...require('./sense.js'),
        ...require('./ahead.js'),
        ...require('./explain.js'),
      }
    : {
        cash,
        short,
        many,
        feels,
        niceDate,
        planMonth,
        monthWord,
        everyMonth,
        MUST,
        CATEGORIES,
        COVERS,
        ASSETS,
        GOALS,
        NOT_INVESTED,
        assetType,
        rankLeaks,
        shares,
        lifeCovers,
        howLong,
        COSTLY,
        insights,
        yearlyBills,
        holes,
        daysBetween,
        readyCash,
        fundType,
        isSpend,
        placeOf,
        stress,
        stepWords,
        paise,
      };
const sumOf = rows => RP.paise(rows.map(r => r.value));
const andList = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

function withParts(rows) {
  const parts = RP.shares(rows.map(r => r.value));
  return rows.map((r, i) => ({ ...r, part: parts[i] }));
}

// Rows with one name become one row. The smallest share a last row when there are more than `most`.
function gather(rows, most = 99, rest = 'All smaller ones') {
  const by = new Map();
  rows.forEach(r => {
    const had = by.get(r.name);
    if (had) had.value = RP.paise([had.value, r.value]);
    else by.set(r.name, { ...r });
  });
  const list = [...by.values()].filter(r => r.value).sort((a, b) => b.value - a.value);
  return list.length > most
    ? [...list.slice(0, most - 1), { name: rest, count: list.length - most + 1, value: sumOf(list.slice(most - 1)) }]
    : list;
}

// One average month: what comes in, where it goes and what is left.
function averageMonth({ data, plan, loans }) {
  const listed = data.leaks.reduce((s, l) => s + l.spend, 0),
    part = v => (plan.income ? Math.round((v / plan.income) * 100) : null);
  const kinds = withParts(
    gather([
      ...data.leaks.map(l => ({
        name: RP.CATEGORIES[l.category].name,
        value: l.spend,
        must: RP.MUST.includes(l.category),
      })),
      { name: 'Spending not explained yet', value: Math.max(data.expenses - listed, 0), must: true },
    ]),
  );
  const out = RP.paise([plan.must, plan.flex, plan.emi, plan.invest]),
    left = RP.paise([plan.income, -out]),
    load = part(plan.emi),
    kept = part(left + plan.invest);
  // Of every 100 that come in. The parts add up to 100 and agree with the signs. When more goes out than comes in: of every 100 that go out.
  const [must, enjoy, emi, invest, rest] =
    plan.income && left >= 0
      ? [...RP.shares([plan.must, plan.flex], 100 - load - kept), load, ...RP.shares([plan.invest, left], kept)]
      : [...RP.shares([plan.must, plan.flex, plan.emi, plan.invest]), 0];
  return {
    part: { must, enjoy, emi, invest, left: rest },
    incomes: withParts(
      gather(
        data.incomes.map(i => ({ name: i.name || 'Income', value: i.amount })),
        8,
        'Other income',
      ),
    ),
    emis: gather(loans.filter(l => l.pays).map(l => ({ name: l.name || 'Loan', value: l.min }))),
    card: RP.paise(loans.filter(l => l.balance > 0 && /^card:/.test(l.auto || '')).map(l => l.min)),
    kinds,
    income: plan.income,
    must: plan.must,
    enjoy: plan.flex,
    emi: plan.emi,
    invest: plan.invest,
    out,
    left,
    spend: RP.paise([plan.must, plan.flex]),
    kept,
    can: part(plan.goal + plan.invest),
  };
}

// The last 13 months, each with what was left of it. `part` marks a month the files do not cover from start to end.
function monthTable(pic) {
  const rows = RP.everyMonth(Object.keys(pic.months))
    .slice(-13)
    .map(key => {
      const m = pic.months[key] || { in: 0, spend: 0, emi: 0, invest: 0 },
        end = new Date(+key.slice(0, 4), +key.slice(5), 0).getDate();
      return {
        key,
        name: RP.monthWord(key),
        in: RP.paise([m.in]),
        spend: RP.paise([m.spend]),
        emi: RP.paise([m.emi]),
        invest: RP.paise([m.invest]),
        left: RP.paise([m.in, -m.spend, -m.emi, -m.invest]),
        part:
          (key === pic.from.slice(0, 7) && pic.from.slice(8) > '03') ||
          (key === pic.to.slice(0, 7) && +pic.to.slice(8) < end - 2),
      };
    });
  return {
    rows,
    words: monthWords(
      rows.filter(m => !m.part),
      pic,
    ),
    total: Object.fromEntries(['in', 'spend', 'emi', 'invest', 'left'].map(k => [k, RP.paise(rows.map(r => r[k]))])),
  };
}

// What the full months say in words: the best and the tightest one, what made the costliest one costly, and how steady the income is.
function monthWords(full, pic) {
  const out = [],
    put = (title, text) => out.push({ title, text }),
    order = k => [...full].sort((a, b) => b[k] - a[k]),
    c = RP.cash;
  if (full.length < 3) return out;
  const best = order('left')[0],
    tight = order('left').at(-1),
    high = order('in')[0],
    low = order('in').at(-1),
    cost = order('spend')[0],
    others = full.filter(m => m !== cost),
    usual = f => others.reduce((s, m) => s + f(m), 0) / others.length;
  if (best.left - tight.left >= 1)
    best.left < 0
      ? put(
          'Every month went over',
          `${tight.name} missed the most, ${c(-tight.left)}. Even ${best.name}, the best one, missed ${c(-best.left)}.`,
        )
      : put(
          `${best.name} was the best month`,
          `${c(best.left)} was left over. The tightest was ${tight.name}: ${tight.left < 0 ? `${c(-tight.left)} was missing` : `${c(tight.left)} was left`}.`,
        );
  const more = cost.spend - usual(m => m.spend),
    spent = (m, k) => pic.months[m.key]?.by[k] || 0,
    jumps = Object.keys(pic.months[cost.key]?.by || {})
      .map(k => ({ k, now: spent(cost, k), before: usual(m => spent(m, k)) }))
      .sort((a, b) => b.now - b.before - a.now + a.before),
    top = jumps[0];
  if (top && more > cost.spend * 0.05)
    put(
      `${cost.name} cost the most`,
      `${c(cost.spend)} was spent, ${c(more)} more than the other months on average. The biggest difference: ${RP.CATEGORIES[top.k]?.name || 'payments without a name yet'}, ${c(top.now)}${top.before < 0.5 ? ' and nothing in the other months' : ` instead of about ${c(top.before)}`}.`,
    );
  if (low.in > 0)
    high.in - low.in > high.in * 0.1
      ? put(
          'Your income changes',
          `From ${c(low.in)} in ${low.name} to ${c(high.in)} in ${high.name}. Plan the must-pay costs with the lowest month, not with the average.`,
        )
      : put('Your income is steady', `Between ${c(low.in)} and ${c(high.in)} in every full month.`);
  return out;
}

function namesPaid(pic, most = 10) {
  const by = {};
  pic.list.forEach(x => {
    const place = RP.placeOf(x),
      who = place === 'cash' ? 'Cash machines' : x.who;
    if (RP.isSpend(place)) {
      const n = (by[who] ??= { name: who, kind: RP.CATEGORIES[place]?.name || '', value: 0, count: 0 });
      n.value = RP.paise([n.value, -x.v]);
      n.count++;
    }
  });
  return Object.values(by)
    .sort((a, b) => b.value - a.value)
    .slice(0, most)
    .filter(n => n.value > 0);
}

// Every loan with its end and its interest, first with only the EMIs and then with the plan. null = it never ends that way.
const interestOf = (r, i) =>
  r.rows.reduce((s, row, n) => s + ((n ? r.rows[n - 1] : r.today).bal[i] * r.debts[i].rate) / 1200, 0); // the same interest the plan adds month by month
function loanTable({ data, loans, loanPlan, debt }) {
  const { min, r } = debt,
    end = (way, i) => way.cleared.find(c => c.i === i)?.month ?? null,
    known = loans.filter(l => l.balance > 0); // the sums number only loans that still have something to pay
  const rows = known.map((l, i) => {
    const alone = end(min, i),
      plan = end(r, i);
    return {
      name: l.name || 'Loan',
      value: l.balance,
      rate: l.rate,
      guessed: l.guessed,
      min: l.min,
      about: Boolean(l.left),
      alone,
      plan,
      costAlone: alone === null ? null : interestOf(min, i),
      costPlan: plan === null ? null : interestOf(r, i),
    };
  });
  rows.forEach(l => {
    l.saves = l.alone === null || l.plan === null ? null : Math.max(Math.round(l.costAlone - l.costPlan), 0);
  }); // whole amounts, so the printed column adds up
  const costly = rows.filter((l, i) => l.rate > RP.COSTLY && r.today.bal[i] > 0.5);
  const unknown = loans.filter(l => !l.balance && l.pays).map(l => ({ name: l.name || 'Loan', min: l.min }));
  return {
    rows,
    unknown,
    listed: RP.paise([...rows, ...unknown].map(l => l.min)),
    owed: RP.paise(rows.map(l => l.value)),
    pay: RP.paise(rows.map(l => l.min)),
    stuck: rows.filter(l => l.alone === null).map(l => l.name),
    saved: rows.reduce((s, l) => s + (l.saves || 0), 0),
    once: data.once ?? loanPlan.once,
    extra: data.extra ?? loanPlan.extra,
    from: data.extra === null ? loanPlan.from : 0,
    own: data.extra !== null || data.once !== null,
    costly,
    costlyEnd: costly.length && costly.every(l => l.plan !== null) ? Math.max(...costly.map(l => l.plan)) : null,
    lastAlone: min.never ? null : min.months,
    lastPlan: r.never ? null : r.months,
    paths: {
      plan: r.debts.map((l, i) => ({ name: l.name || 'Loan', values: [l.balance, ...r.rows.map(row => row.bal[i])] })),
      alone: [min.today.left, ...min.rows.map(row => row.left)],
    },
  };
}

// What money becomes at a steady yearly growth, with the same amount added at the end of every month.
const grown = (now, monthly, rate, years) => {
  const r = rate / 1200,
    n = years * 12,
    f = (1 + r) ** n;
  return now * f + (r ? (monthly * (f - 1)) / r : monthly * n);
};
const RATES = [4, 7, 10],
  YEARS = [5, 10, 15, 20];

function holdings({ data, plan }) {
  const list = [
    ...data.funds.map(f => ({
      name: f.name,
      kind: RP.fundType(f.name),
      group: /\bNPS\b/.test(f.name) ? 'Retirement' : 'Funds and shares',
      value: f.value,
      cost: f.cost,
      date: f.date,
    })),
    ...data.assets
      .map(a => {
        const [name, group] = RP.ASSETS[RP.assetType(a)];
        return { name: a.name || name, kind: name, group, value: a.value, cost: a.cost, date: a.date };
      })
      .filter(a => !RP.NOT_INVESTED.includes(a.group)),
  ]
    .filter(f => f.value > 0)
    .sort((a, b) => b.value - a.value);
  const known = list.filter(f => f.cost),
    cost = RP.paise(known.map(f => f.cost)),
    worth = RP.paise(known.map(f => f.value)),
    base = sumOf(list.filter(f => f.group !== 'Property'));
  return {
    list,
    groups: withParts(gather(list.map(f => ({ name: f.group, value: f.value })))),
    total: sumOf(list),
    cost,
    gain: RP.paise([worth, -cost]),
    known: known.length,
    base,
    growth:
      base || plan.invest
        ? YEARS.map(y => ({
            years: y,
            put: base + plan.invest * 12 * y,
            sums: RATES.map(rate => grown(base, plan.invest, rate, y)),
          }))
        : [],
  };
}

function protection({ data, plan, loans, today, bill }) {
  const owed = RP.paise(loans.map(l => l.balance)),
    lives = RP.lifeCovers(data.policies, owed, plan.must).sort((a, b) => b.cover - a.cover),
    need = RP.paise([owed, plan.must * 120]),
    health = data.policies.filter(p => p.kind === 'health');
  return {
    owed,
    lives,
    need,
    gap: lives.length ? Math.max(need - lives[0].cover, 0) : need,
    health: RP.paise(health.map(p => p.cover)),
    hasHealth: health.length > 0 || Boolean(data.checks.health),
    hasLife: lives.length > 0,
    saidLife: Boolean(data.checks.term),
    alone: data.household === 1,
    cost: RP.paise(data.policies.map(p => p.premium)),
    list: data.policies.map(p => ({
      name: p.name || 'Policy',
      kind: RP.COVERS[p.kind] || RP.COVERS.other,
      who: p.who,
      value: p.cover,
      premium: p.premium,
      next: p.renew ? RP.yearlyBills({ policies: [{ ...p, premium: 1 }] }, null, today)[0].d : '',
    })),
    bad: plan.income
      ? RP.stress({ incomes: data.incomes, must: plan.must, emi: plan.emi, ready: RP.readyCash(data), loans, bill })
      : null,
  };
}

// Safety money step by step with the month each one is full, yearly bills, and the next five weeks.
function roadAhead({ data, pic, plan, save, next, today, ahead }) {
  const when = target => {
      const m = save.mine.reach(target);
      return m === 0 ? 'Done' : m === null ? 'After 3 years' : RP.monthWord(RP.planMonth(next, m));
    },
    t = save.targets;
  const steps = plan.needs
    ? [
        ['One month of costs', t.starter, save.full.starter, when(t.starter)],
        ['Three months of costs', t.three, save.full.three, when(t.three)],
        ...(save.goal ? [[`Your goal: ${RP.GOALS[data.goal]}`, save.goal, save.full.main, when(t.main)]] : []),
        ['Six months of costs', 6 * plan.needs, save.full.six, when(t.six)],
      ].map(([name, value, part, by]) => ({ name, value, part, by: part >= 1 ? 'Done' : by }))
    : [];
  const yearly = RP.yearlyBills(data, pic, today).map(y => ({ name: y.who, value: y.amount, d: y.d }));
  return { steps, monthly: save.mine.monthly, wait: save.wait, yearly, yearlySum: sumOf(yearly), ahead };
}

// ---- eight signs of healthy money ----
// The limits are common rules of thumb. The printed number decides, so 20% never stands beside "20% or more: watch".
function signsOf({ data, plan, loans, net }, { flow, guard }) {
  const out = [],
    put = (name, value, want, state, text) => out.push({ name, value, want, state, text }),
    level = (v, good, fair) => (v >= good ? 'good' : v >= fair ? 'watch' : 'act');
  const unknown = loans.filter(l => !l.balance && l.pays).length,
    load = Math.round(plan.load * 100),
    pick = (state, good, watch, act) => ({ good, watch, act })[state];
  if (plan.income) {
    const s = level(flow.kept, 20, 10),
      e = level(-load, -40, -50);
    put(
      'Money you keep',
      `${flow.kept}% of income`.replace('-', '−'),
      '20% or more',
      s,
      s === 'good'
        ? `You save or invest this part.${flow.can > flow.kept ? ` With the easy cuts it becomes ${flow.can}%.` : ''}`
        : flow.can > flow.kept
          ? `With the easy cuts in this report it becomes ${flow.can}%.`
          : 'Almost nothing is left at the end of the month.',
    );
    put(
      'Loan EMIs',
      plan.emi ? `${load}% of income` : 'None',
      '40% or less',
      e,
      plan.emi
        ? pick(
            e,
            'Your loans leave enough room to live.',
            'Take no new loan till one of these ends.',
            'Too much. One bad month is enough to miss a payment.',
          )
        : 'No loan takes a part of your income.',
    );
  }
  const costly = plan.costly,
    top = costly[0]?.rate;
  if (costly.length)
    put(
      'Costly loans',
      RP.many(costly.length, 'loan'),
      `None above ${RP.COSTLY}%`,
      top >= 15 ? 'act' : 'watch',
      `${andList(costly.slice(0, 3).map(l => l.name || 'A loan'))}: up to ${top}% interest a year.`,
    );
  else
    put(
      'Costly loans',
      unknown ? 'Not known yet' : 'None',
      `None above ${RP.COSTLY}%`,
      unknown ? 'watch' : 'good',
      unknown
        ? `Fill in how much is left on ${RP.many(unknown, 'loan')}.`
        : loans.length
          ? 'None of your loans costs more than safe savings earn.'
          : 'No loan was found or added.',
    );
  if (plan.needs) {
    const s = level(plan.cover, 3, 1);
    put(
      'Safety money',
      `${plan.cover.toFixed(1)} months`,
      '3 months or more',
      s,
      s === 'good'
        ? plan.cover >= 6
          ? 'Strong. Keep it apart from daily money.'
          : 'Good. Six months is the next aim.'
        : RP.readyCash(data) < 0
          ? `The bank is ${RP.cash(-RP.readyCash(data))} below zero. Fill that first.`
          : pick(
              s,
              '',
              'Enough for a short gap in income, not for a long one.',
              'One missed salary would already hurt.',
            ),
    );
  }
  if (net.own || net.owe) {
    const part = net.own ? Math.round((net.owe / net.own) * 100) : 999,
      s = level(-part, -50, -80);
    put(
      'What you owe',
      !net.owe ? 'Nothing' : part > 100 ? 'More than you own' : `${part}% of what you own`,
      'Half or less',
      s,
      !net.owe
        ? 'Everything you own is yours.'
        : pick(
            s,
            'You own much more than you owe.',
            'Normal in the first years of a home loan. It should fall every year.',
            part > 100
              ? 'Even if you sold everything, a part of the loans would stay.'
              : 'Most of what you own belongs to the lenders today.',
          ),
    );
  }
  put(
    'Health cover',
    guard.health ? RP.cash(guard.health) : guard.hasHealth ? 'In place' : 'Not added',
    'For everyone at home',
    guard.hasHealth ? 'good' : 'act',
    guard.hasHealth
      ? 'Check once a year if the amount is still enough.'
      : 'One hospital stay can take years of savings.',
  );
  const life = guard.lives[0];
  if (life)
    put(
      'Life cover',
      RP.cash(life.cover),
      `About ${RP.short(guard.need)}`,
      life.years >= 10 ? 'good' : 'watch',
      life.left < 0
        ? `${RP.cash(-life.left)} less than your loans.`
        : `Pays ${guard.owed ? 'every loan, then ' : ''}must-pay costs for ${RP.howLong(life.years)}. Ten years is a common aim.`,
    );
  else if (guard.alone)
    put('Life cover', 'Not needed now', 'If someone lives on your income', 'good', 'Nobody else lives on this money.');
  else
    put(
      'Life cover',
      guard.saidLife ? 'In place' : 'Not added',
      guard.need ? `About ${RP.short(guard.need)}` : '10 years of costs',
      guard.saidLife ? 'watch' : 'act',
      guard.saidLife
        ? 'Add the policy to see if it is enough.'
        : 'If someone lives on your income, term cover is the cheapest kind.',
    );
  if (plan.income) {
    const share = Math.round((Math.max(0, ...data.incomes.map(i => i.amount)) / plan.income) * 100);
    put(
      'Sources of income',
      `${share}% from one`,
      'Below 70%',
      share < 70 ? 'good' : 'watch',
      share < 70
        ? 'If one stops, the others still pay.'
        : 'Normal with one salary. It makes safety money and cover matter more.',
    );
  }
  return out;
}

// ---- what to do, in order ----
const roundUp = n => {
  const step = 10 ** Math.max(String(Math.ceil(n)).length - 2, 0);
  return Math.ceil(n / step) * step;
};
function actionsOf({ data, pic, plan, next }, m) {
  const out = [],
    add = (when, what, why, worth = '') => out.push({ when, what, why, worth }),
    s = plan.step,
    words = RP.stepWords(plan, RP.readyCash(data)),
    { guard, cuts, loan } = m;
  const yearly = n => `${RP.cash(n)} a year`;
  const cheaper = loan.costly.reduce((t, l) => t + (l.saves || 0), 0),
    less = cheaper > 0 ? `${RP.cash(cheaper)} less interest` : '';
  add(
    'Now',
    words.title,
    words.text,
    s.key === 'clear'
      ? `${yearly((s.amount * s.loan.rate) / 100)} less interest`
      : s.key === 'extra'
        ? less
        : s.key === 'short'
          ? yearly(s.amount * 12)
          : '',
  );
  // Idle money first, then the same loans get the spare money of every month.
  const more = s.key === 'clear' && loan.extra > 0 && loan.costly.length > 0;
  if (more)
    add(
      'Every month',
      `Pay ${RP.cash(loan.extra)} extra to ${andList(loan.costly.map(l => l.name))}`,
      loan.costlyEnd
        ? `Gone by ${RP.monthWord(RP.planMonth(next, loan.costlyEnd))}. After that the same money becomes savings.`
        : 'Go on until the balance is zero.',
      less,
    );
  if (loan.rows.length > 1 && loan.saved > 0 && loan.lastPlan)
    add(
      'Every month',
      `Keep paying ${RP.cash(loan.pay)} for loans, also when one of them ends`,
      `The EMI of a finished loan goes to the next one. That is what ends the last loan in ${RP.monthWord(RP.planMonth(next, loan.lastPlan))}.`,
      `${RP.cash(loan.saved)} less interest in all`,
    );
  // Paying off a card also ends its interest, so that saving is not promised a second time.
  const easy = cuts.list.filter(c => !(c.key === 'fees' && s.key === 'clear' && /card/i.test(s.loan.name))).slice(0, 3);
  if (easy.length)
    add(
      'This month',
      `Spend ${RP.cash(easy.reduce((t, c) => t + c.saving, 0))} a month less`,
      `${easy.map(c => `${c.name} ${RP.cash(c.saving)}`).join(', ')}. The plan counts on it.`,
      yearly(easy.reduce((t, c) => t + c.saving, 0) * 12),
    );
  if (loan.unknown.length)
    add(
      'This month',
      `Find out how much is left on ${andList(loan.unknown.map(l => l.name))}`,
      'Ask the lender or look in its app. Without it the loan is missing in your net worth and in this plan.',
    );
  if (!guard.hasHealth)
    add(
      'This month',
      'Get health cover for everyone at home',
      'One hospital stay can take years of savings. Cover from an employer stops when the job stops.',
    );
  if (!guard.hasLife && !guard.saidLife && !guard.alone && guard.need)
    add(
      'This month',
      `Get term cover of about ${RP.cash(roundUp(guard.need))}`,
      'If someone lives on your income. It would pay every loan and ten years of must-pay costs.',
    );
  else if (guard.hasLife && guard.lives[0].years < 10)
    add(
      'This month',
      `Raise the life cover by about ${RP.cash(roundUp(guard.gap))}`,
      `Today’s cover ${guard.lives[0].left < 0 ? 'does not even pay the loans' : `lasts ${RP.howLong(guard.lives[0].years)}${guard.owed ? ' after paying every loan' : ''}`}. Ten years is a common aim.`,
    );
  const regular = data.funds.filter(f => /\bregular\b/i.test(f.name));
  if (regular.length)
    add(
      'This year',
      `Ask about the Direct plan of ${RP.many(regular.length, 'fund')}`,
      `${RP.cash(RP.paise(regular.map(f => f.value)))} is in “Regular” plans, which pay a seller’s commission from your money. Look at exit load and tax before you switch.`,
    );
  const asking = pic && !data.sample ? pic.list.filter(x => x.kind === 'asking') : [];
  if (asking.length > 5)
    add(
      'This month',
      'Name the payments that are still unclear',
      `${RP.many(asking.length, 'payment')} worth ${RP.cash(RP.paise(asking.map(x => Math.abs(x.v))))} could not be placed. A few answers in Drashta make this report sharper.`,
    );
  const later = words.after.filter(t => !(more && t.startsWith('Clear ')));
  if (later.length) add('After that', later[0], later.slice(1).join('. ') + (later.length > 1 ? '.' : ''));
  add(
    'Every month',
    'Add the new statements and look at this report again',
    'Ten minutes a month keeps every number here true.',
  );
  const order = ['Now', 'This month', 'Every month', 'This year', 'After that'];
  return out.sort((a, b) => order.indexOf(a.when) - order.indexOf(b.when)); // equal ones stay in the order above
}

// What the numbers do not know. Better said here than found out later.
function gapsOf({ data, pic, loans, net, today }, m) {
  const out = [],
    say = t => out.push(t),
    guessed = loans.filter(l => l.guessed && l.balance > 0),
    old = net.groups.flatMap(g => g.list).filter(x => x.date && RP.daysBetween(x.date, today) > 100),
    about = loans.filter(l => l.left > 0 && l.balance > 0).length;
  if (m.loan.unknown.length)
    say(`How much is left on ${andList(m.loan.unknown.map(l => l.name))}. It is not in your net worth.`);
  if (guessed.length)
    say(`The real interest of ${andList(guessed.map(l => l.name || 'a loan'))}. A usual rate was taken.`);
  if (about)
    say(
      `The lender’s exact figure for ${RP.many(about, 'loan')}. It is worked out from the EMI, the months left and the interest.`,
    );
  data.accounts.forEach(a =>
    RP.holes(a)
      .slice(0, 3)
      .forEach(([from, to]) =>
        say(
          `${a.bank || 'One account'}${a.last4 ? ` ending ${a.last4}` : ''}: no statement between ${RP.niceDate(from)} and ${RP.niceDate(to)}.`,
        ),
      ),
  );
  const inside = pic ? RP.paise(pic.list.filter(x => x.kind === 'cardbill').map(x => -x.v)) : 0,
    asking = pic && !data.sample ? RP.paise(pic.list.filter(x => x.kind === 'asking' && x.v < 0).map(x => -x.v)) : 0;
  if (inside > 0) say(`What was bought with ${RP.cash(inside)} of card bills. That card’s own statement is missing.`);
  if (asking > 0) say(`What ${RP.cash(asking)} of payments was for. The bank prints only a short name.`);
  if (old.length)
    say(
      `Today’s value of ${RP.many(old.length, 'item')}. ${old.length === 1 ? 'It was' : 'They were'} last valued more than 100 days ago.`,
    );
  if (!data.policies.length) say('Your insurance. No policy was added.');
  say('Taxes, future salary, price rises and the age you want to stop working. They are not part of these sums.');
  return out;
}

// d: { data, pic, plan, loans, debt, save, net, next, today, ahead, checks, bill }
function reportOf(d) {
  const { data, pic, plan, net, today } = d,
    m = { flow: averageMonth(d), loan: loanTable(d), guard: protection(d) };
  const cuts = RP.rankLeaks(data.leaks)
    .sort((a, b) => b.saving - a.saving)
    .map(l => ({
      key: l.category,
      name: l.name || l.label,
      now: l.spend,
      saving: l.saving,
      effort: l.effort,
      tip: l.tip,
      must: RP.MUST.includes(l.category),
    }));
  m.cuts = { list: cuts, total: cuts.reduce((s, c) => s + c.saving, 0) };
  const signs = signsOf(d, m),
    act = signs.filter(s => s.state === 'act'),
    good = signs.filter(s => s.state === 'good').length,
    small = t => t[0].toLowerCase() + t.slice(1);
  const property = net.groups.find(g => g.name === 'Property')?.total || 0,
    notes = RP.insights(data, pic, plan),
    about = link => notes.filter(n => n.link === link).map(n => ({ title: n.title, text: n.text, tone: n.tone }));
  return {
    ...m,
    signs,
    good,
    date: today,
    from: pic?.from || '',
    to: pic?.to || '',
    payments: pic ? pic.list.length : 0,
    headline: act.length
      ? `${good} of ${signs.length} signs are healthy. First look at ${andList(act.map(s => small(s.name)))}.`
      : good === signs.length
        ? `All ${signs.length} signs are healthy. Keep going.`
        : `${good} of ${signs.length} signs are healthy, and nothing is urgent.`,
    months: pic ? monthTable(pic) : null,
    names: pic ? namesPaid(pic) : [],
    moved: pic ? pic.own : 0,
    regular: pic
      ? pic.repeats
          .filter(r => r.kind !== 'emi' && RP.daysBetween(r.last, pic.to) < 45)
          .map(r => ({
            name: r.who,
            kind: r.kind === 'invest' ? 'Investment' : RP.CATEGORIES[r.kind]?.name || '',
            day: r.day,
            value: r.amount,
          }))
          .sort((a, b) => b.value - a.value)
      : [],
    invest: holdings(d),
    road: roadAhead(d),
    actions: actionsOf(d, m),
    gaps: gapsOf(d, m),
    checks: d.checks,
    notes: {
      spending: [...about('#spending'), ...about('#add')],
      loans: about('#debt'),
      funds: about('#funds'),
      worth: about('#worth'),
    },
    property: net.own ? Math.round((property / net.own) * 100) : 0,
    accounts: data.accounts.map(a => ({
      name: `${a.bank || 'Bank account'}${a.last4 ? ` ending ${a.last4}` : ''}`,
      card: a.kind === 'card',
      from: a.from,
      to: a.to,
      count: pic ? pic.list.filter(x => x.a === a.id).length : 0,
      value: a.kind === 'card' ? -a.due : a.balance,
    })),
  };
}

if (typeof module !== 'undefined')
  module.exports = { reportOf, gather, grown, roundUp, andList, interestOf, RATES, YEARS };
