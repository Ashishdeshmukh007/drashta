// "How is this worked out?" and the app checking its own sums. No screen code.
const EX =
  typeof module !== 'undefined'
    ? { ...require('./sense.js'), ...require('./plans.js'), ...require('./logic.js') }
    : { cash, MUST, CATEGORIES, holes, readyCash, assetType, ASSETS, READY, sameAccount, niceDate, many };
const paise = list => list.reduce((s, v) => s + Math.round(v * 100), 0) / 100;

// Each working is a few small lists that add up, then one plain line that joins them. Only rows that matter are kept.
// d: { data, pic, plan, loans, free, ahead }
function workings(key, d) {
  const { data, plan, loans, free, ahead } = d,
    block = (title, rows, end) => {
      const list = rows.filter(r => r[1]);
      return { title, rows: list, total: [end, paise(list.map(r => r[1]))] };
    };
  const listed = data.leaks.reduce((s, l) => s + l.spend, 0),
    needs = data.leaks.filter(l => EX.MUST.includes(l.category));
  const must = () =>
    block(
      'What counts as must-pay',
      [
        ...needs.map(l => [l.name || EX.CATEGORIES[l.category].name, l.spend]),
        ['Spending not explained yet', Math.max(data.expenses - listed, 0)],
      ],
      'Must-pay costs',
    );
  const income = () =>
    block(
      'What comes in each month',
      data.incomes.map(i => [i.name || 'Income', i.amount]),
      'Income',
    );
  const emis = () =>
    block(
      'What your loans take each month',
      loans.filter(l => l.pays && l.min).map(l => [l.name || 'Loan', l.min]),
      'EMIs',
    );
  const accounts = data.accounts.filter(a => a.kind === 'bank' && a.balance),
    typed = Math.round(data.saved * 100) / 100,
    banks = accounts.map(a => [`${a.bank || 'Bank account'}${a.last4 ? ` ending ${a.last4}` : ''}`, a.balance]);
  const spare = data.assets
    .filter(a => EX.READY.includes(EX.assetType(a)))
    .map(a => [a.name || EX.ASSETS[EX.assetType(a)][0], a.value]);
  // data.saved is the bank total in whole rupees, so the rounding gets its own row.
  const ready = () =>
    block(
      'Money you can use today',
      [
        ...(banks.length
          ? [...banks, ['Rounded to whole amounts', paise([typed, ...banks.map(b => -b[1])])]]
          : [['Money in the bank', typed]]),
        ...spare,
      ],
      'Ready money',
    );
  if (key === 'safe')
    return {
      title: 'Safe to spend',
      blocks: [
        block(
          'One month',
          [
            ['Income', plan.income],
            ['Must-pay costs', -plan.must],
            ['Loan EMIs', -plan.emi],
            ['Investing you already do', -plan.invest],
            ['Kept for your goal', -plan.goal],
            ['Missing this month', plan.short],
          ],
          'Safe to spend in a month',
        ),
        ...(free?.live
          ? [
              block(
                'This month so far',
                [
                  ['Safe to spend in a month', plan.safe],
                  ['Already used on things that are not must-pay', -free.spent],
                ],
                free.left < 0 ? 'Over by' : 'Left till month end',
              ),
            ]
          : []),
        must(),
        income(),
      ],
      say: 'Income and costs are averages of the full months in your files. Yearly bills are spread over twelve months.',
    };
  if (key === 'cover')
    return {
      title: 'Safety money',
      blocks: [
        ready(),
        block(
          'What one month costs if pay stops',
          [
            ['Must-pay costs', plan.must],
            ['Loan EMIs', plan.emi],
          ],
          'One hard month',
        ),
        must(),
      ],
      divide: [0, 1, 'months'],
    };
  if (key === 'emi')
    return {
      title: 'EMIs take',
      blocks: [emis(), income()],
      divide: [0, 1, '%'],
      say: 'Below 40% is safer. Lenders look at the same number.',
    };
  if (key === 'keep')
    return {
      title: 'You can keep',
      blocks: [
        block(
          'What stays yours each month',
          [
            ['Investing you already do', plan.invest],
            ['For your goal', plan.goal],
          ],
          'Kept',
        ),
        income(),
      ],
      divide: [0, 1, '%'],
    };
  if (key === 'loans')
    return {
      title: 'What you still owe on loans',
      blocks: [
        block(
          'Loan by loan',
          loans.map(l => [
            l.name || 'Loan',
            l.balance,
            l.left ? `${l.left} EMIs left at ${l.rate}% a year${l.guessed ? ', my guess' : ''}` : 'as given',
          ]),
          'Still owed',
        ),
      ],
      say: 'When you give the EMIs left, I work out what must be paid today so that exactly those EMIs finish the loan, with interest added every month on what is still owed.',
    };
  if (key === 'ahead' && ahead) {
    const till = ahead.events.filter(e => e.d <= ahead.low.d),
      n = ahead.path.findIndex(p => p.d === ahead.low.d);
    return {
      title: 'Lowest point ahead',
      guess: true,
      blocks: [
        block(
          'From your last statement to the lowest day',
          [
            ['In the bank now', ahead.start.v],
            ...till.map(e => [e.who, e.v, e.d]),
            [`Everyday spending, ${n} day${n === 1 ? '' : 's'}`, -ahead.perDay * n],
          ],
          'Lowest point',
        ),
      ],
      say: 'Regular payments are placed on their usual day. Everyday spending is the middle one of your last three months. Income that comes on no fixed day is left out, so the real number is often better.',
    };
  }
  return null;
}

// The plan's next step in words, and what comes after it.
function stepWords(plan, ready) {
  const s = plan.step,
    loan = s.loan?.name,
    rs = EX.cash,
    others = plan.costly.filter(d => d.name !== loan).map(d => d.name),
    rest = { clear: 0, cushion: 0, extra: 0, net: 2, grow: 3 }[s.key];
  const after =
    rest === undefined
      ? []
      : [
          s.under && 'One month of costs in the bank',
          others.length && `Clear ${others.slice(0, 2).join(', then ')}`,
          'Safety money up to six months of costs',
          'Then invest the whole amount for long-term goals',
        ]
          .slice(rest && rest + 1)
          .filter(Boolean);
  const [title, text, link, label] = {
    start: ['Add one bank statement', 'The rest fills itself from it.', '#add', 'Add a file'],
    short: [
      `Find ${rs(s.amount)} a month`,
      'Must-pay costs, EMIs and SIPs together are more than what comes in. Start with the biggest easy cut.',
      '#spending',
      'See where to cut',
    ],
    clear: [
      `Pay ${rs(s.amount)} to ${loan} now`,
      `It charges about ${s.loan?.rate}% a year, roughly ${rs(s.perDay)} every day. After paying you still keep ${rs(ready - s.amount)} in the bank.`,
      '#debt',
      'See all loans',
    ],
    cushion: [
      `Build one month of costs: ${rs(s.target)}`,
      s.months
        ? `Move ${rs(s.amount)} the day after salary. Done in about ${s.months} month${s.months > 1 ? 's' : ''}. Then one bad month cannot push you into debt.`
        : 'Nothing is spare yet. Free up a little from spending first.',
      '#savings',
      'See the savings plan',
    ],
    under: [
      `Bring the bank above zero: ${rs(s.under)}`,
      `An overdraft costs interest every day. ${s.months ? `Move ${rs(s.amount)} there every month. After about ${EX.many(Math.ceil(s.under / s.amount), 'month')} it is filled, after ${s.months} you have one month of costs on top.` : 'Nothing is spare yet. Free up a little from spending first.'}`,
      s.months ? '#savings' : '#spending',
      s.months ? 'See the savings plan' : 'See where to cut',
    ],
    extra: [
      s.amount ? `Pay ${rs(s.amount)} extra to ${loan} every month` : `Find a little extra for ${loan}`,
      `It costs you about ${rs(s.perDay)} a day in interest. No savings account pays you that much.${s.amount ? '' : ' Nothing is spare yet, so start with one easy cut in spending.'}`,
      s.amount ? '#debt' : '#spending',
      s.amount ? 'See when it ends' : 'See where to cut',
    ],
    net: [
      `Grow your safety money to ${rs(s.target)}`,
      `That is six months of costs.${s.months ? ` ${rs(s.amount)} a month gets you there in about ${s.months} months.` : ''}`,
      '#savings',
      'See the savings plan',
    ],
    grow: [
      s.amount ? `Put ${rs(s.amount)} a month to work` : 'You are safe. Now free up a little to invest',
      'No costly loan and six months of safety money. Now long-term goals can have it.',
      '#funds',
      'See investments',
    ],
  }[s.under ? 'under' : s.key];
  return { title, text, link, label, after };
}

// Re-adds the big numbers another way. Every line must say yes, or the user is told.
function selfCheck({ data, pic, plan, net }) {
  const out = [],
    put = (name, ok, good, bad) => out.push({ name, ok, text: ok ? good : bad }),
    same = (a, b) => Math.abs(a - b) < 0.005;
  if (pic) {
    // Day by day, so the order of payments inside one day does not matter.
    // Payments the user deleted are still inside the bank's own balance.
    let proved = 0;
    const off = [],
      plain = [],
      every = pic.gone.length
        ? [...pic.list, ...pic.gone].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i))
        : pic.list;
    data.accounts.forEach(a => {
      const list = every.filter(x => x.a === a.id),
        name = `${a.bank || 'Account'}${a.last4 ? ` ending ${a.last4}` : ''}`;
      if (!list.length) return;
      if (list.some(x => x.b === undefined)) return plain.push(name);
      const days = {},
        gaps = EX.holes(a),
        cents = v => Math.round(v * 100);
      list.forEach(x => (days[x.d] ??= []).push(x));
      let run = null,
        before = '';
      Object.keys(days)
        .sort()
        .forEach(d => {
          const all = days[d],
            moved = all.reduce((s, x) => s + cents(x.v), 0),
            ends = all.map(x => cents(x.b));
          // First day, or first after a missing statement: the day has to fit one of its own opening balances.
          if (run === null || gaps.some(([end, from]) => before <= end && d >= from)) {
            const opens = all.map(x => cents(x.b) - cents(x.v));
            run = ends.find(e => opens.includes(e - moved)) ?? null;
          } else run += moved;
          if (ends.includes(run)) proved += all.length;
          else {
            off.push(`${name} on ${EX.niceDate(d)}`);
            run = ends.at(-1);
          }
          before = d;
        });
    });
    if (proved || off.length)
      put(
        'Bank balances',
        !off.length,
        `${proved.toLocaleString('en-IN')} payments lead exactly to the balances your bank printed.${plain.length ? ` Not possible for ${plain.join(', ')}: no balance is printed after each payment.` : ''}${pic.gone.length ? ` The ${pic.gone.length} you deleted ${pic.gone.length > 1 ? 'are' : 'is'} part of the bank’s balance and of nothing else.` : ''}`,
        `The balance does not follow at ${off.slice(0, 3).join(', ')}${off.length > 3 ? ` and ${off.length - 3} more days` : ''}. A page may be missing there.`,
      );
    const seen = new Set(),
      twice = pic.list.filter(x => {
        if (x.b === undefined) return false;
        const k = [x.a, x.d, x.v, x.b, x.t].join('|'),
          had = seen.has(k);
        seen.add(k);
        return had;
      }).length;
    put(
      'Nothing counted twice',
      !twice,
      'No payment is in here two times, even if files overlap.',
      `${twice} payment${twice > 1 ? 's look' : ' looks'} repeated.`,
    );
    const twin = data.accounts
        .map(a => [
          a,
          EX.sameAccount(
            data,
            data.tx.filter(x => x.a === a.id && !x.off).map(x => ({ date: x.d, value: x.v })),
            a.id,
          ),
        ])
        .find(([, b]) => b),
      called = a => a.bank || 'an account';
    if (data.accounts.length > 1)
      put(
        'No account is here twice',
        !twin,
        `Your ${data.accounts.length} accounts hold different payments.`,
        twin
          ? `${called(twin[0])} and ${called(twin[1])} hold mostly the same payments. If it is one account, remove one of them in Add data.`
          : '',
      );
    const months = Object.values(pic.months),
      all = pic.list.reduce((s, x) => s + Math.round(x.v * 100), 0) / 100,
      moving = paise(
        pic.list
          .filter(x => ['transfer', 'cardpay', ...(x.v > 0 ? ['emi', 'invest'] : [])].includes(x.kind))
          .map(x => x.v),
      );
    put(
      'Every payment has one place',
      Math.abs(months.reduce((s, m) => s + m.in - m.spend - m.emi - m.invest, 0) + moving - all) < 0.01,
      'Money in, spending, EMIs, investing and your own transfers add up to all payments, with nothing left over.',
      'Some payments are not in any total.',
    );
    put(
      'Spending lines add up',
      months.every(m => Math.abs(Object.values(m.by).reduce((s, v) => s + v, 0) - m.spend) < 0.01),
      `In all ${months.length} months the lines add up to the month’s total.`,
      'In one month the lines do not add up to its total.',
    );
    const pairs = pic.list.filter(x => x.pair !== undefined && !data.tx[x.pair].off);
    if (pairs.length)
      put(
        'Own transfers cancel out',
        same(paise(pairs.map(x => x.v)), 0),
        `${pairs.length / 2} transfers between your accounts: what left one arrived in the other.`,
        'A transfer has only one half.',
      );
  }
  if (plan.income)
    put(
      'The monthly plan',
      same(
        paise([plan.must, plan.emi, plan.invest, plan.safe, plan.goal, -plan.short]),
        Math.round(plan.income * 100) / 100,
      ),
      'Its five parts add up to your income. Nothing is promised twice.',
      'The parts of the plan do not add up to the income.',
    );
  if (net) {
    const each = net.groups.flatMap(g => g.list.map(x => x.value));
    put(
      'Net worth',
      same(paise(each), net.net) &&
        same(net.own - net.owe, net.net) &&
        same(paise(net.groups.map(g => g.total)), net.net),
      `${each.length} items, added one by one, by group, and as own minus owe: the same total three times.`,
      'The items do not add up to the total.',
    );
  }
  return out;
}

if (typeof module !== 'undefined') module.exports = { workings, stepWords, selfCheck, paise };
