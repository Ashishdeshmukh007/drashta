// The printed report: every number on it agrees with the screens, with the payments, and with a second way of counting.
process.env.TZ = 'Asia/Kolkata';
const test = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const L = require('../src/logic.js'),
  P = require('../src/plans.js'),
  S = require('../src/sense.js'),
  A = require('../src/ahead.js'),
  E = require('../src/explain.js'),
  R = require('../src/report.js');
const SAMPLE = new Function(readFileSync(__dirname + '/../samples/family.js', 'utf8') + ';return SAMPLE')();
const cents = v => Math.round(v * 100),
  add = l => l.reduce((s, v) => s + v, 0),
  near = (a, b, more = 0.01) => Math.abs(a - b) <= more;
const made = more => L.parseData(JSON.stringify({ app: 'finance-app', incomes: [], debts: [], ...more }));
// The same steps as now() and reportNow() in the app.
function report(data, today) {
  P.nameOwn(data.own);
  const pic = S.picture(data);
  S.fillFromPicture(data, pic);
  today ??= data.sample && pic ? pic.to : '2026-12-26';
  const next = S.payMonth(pic, today),
    loans = S.loansNow(data.debts, next);
  const plan = S.monthPlan({
    income: add(data.incomes.map(i => i.amount)),
    leaks: data.leaks,
    expenses: data.expenses,
    emi: add(loans.map(l => (l.pays ? l.min : 0))),
    invest: data.invest,
    cash: S.readyCash(data),
    loans,
  });
  const loanPlan = S.loanPlan(plan),
    debt = S.clearLoans(data, loans, loanPlan),
    net = S.ledger(data, loans, pic);
  const d = {
    data,
    pic,
    plan,
    loans,
    loanPlan,
    debt,
    save: S.savingsNow(data, plan, loanPlan, debt.r),
    net,
    next,
    today,
    ahead: pic ? A.forecast(data, pic) : null,
    checks: E.selfCheck({ data, pic, plan, net }),
    bill: L.feels(100000),
  };
  return { ...d, r: R.reportOf(d) };
}
const family = code => {
  L.setCoin(code);
  return report({ ...L.inCoin(made(SAMPLE), L.coin.size), currency: code });
};
const loan = (name, balance, rate, min, more) => ({ id: name, name, balance, rate, min, ...more });
const typed = () =>
  made({
    incomes: [{ id: 'a', name: 'Salary', kind: 'salary', amount: 85000.5 }],
    expenses: 41000,
    leaks: [{ id: 'l1', category: 'food', label: 'Eating out', spend: 6000 }],
    debts: [loan('Car loan', 300000, 9.5, 9800)],
    assets: [{ id: 'g', kind: 'gold', name: 'Gold', value: 90000 }],
    household: 3,
  });
const CASES = {
  empty: () => made({}),
  typed,
  'only a loan': () => made({ debts: [loan('Home', 2500000, 8.6, 24000)] }),
  'a loan nobody knows': () =>
    made({ debts: [loan('Bike', 0, 11, 3000)], incomes: [{ id: 'a', name: 'Pay', kind: 'salary', amount: 30000 }] }),
  'more out than in': () =>
    made({
      incomes: [{ id: 'a', name: 'Pay', kind: 'salary', amount: 20000 }],
      expenses: 31000,
      debts: [loan('Card', 90000, 40, 3000), loan('Never', 500000, 12, 4000)],
    }),
  'nothing owed': () =>
    made({
      incomes: [{ id: 'a', name: 'Pay', kind: 'salary', amount: 90000 }],
      expenses: 30000,
      saved: 900000,
      household: 1,
      checks: { health: true, term: true },
    }),
};
const words = x => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(words) : []);
const sign = (r, name) => r.signs.find(s => s.name === name);
let seed = 7;
const rnd = n => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return Math.floor((seed / 2147483648) * n);
};
const anyone = () =>
  made({
    incomes: Array.from({ length: rnd(4) }, (_, i) => ({
      id: 'i' + i,
      name: 'Income ' + i,
      kind: 'salary',
      amount: rnd(900000) / 7,
    })),
    expenses: rnd(120000),
    leaks: ['food', 'subs', 'groceries', 'trips']
      .slice(0, rnd(5))
      .map((c, i) => ({ id: 'l' + i, category: c, label: c, spend: rnd(9000) })),
    debts: Array.from({ length: rnd(5) }, (_, i) =>
      loan('Loan ' + i, rnd(6) ? rnd(4000000) + 1000 : 0, rnd(400) / 10, rnd(40000) + 100),
    ),
    invest: rnd(3) * 5000,
    saved: rnd(600000),
    household: rnd(5) + 1,
    policies: rnd(2)
      ? [{ id: 'p', kind: 'term', name: 'Term', cover: rnd(20000000), premium: 9000, renew: '2027-03-01' }]
      : [],
  });
test.afterEach(() => L.setCoin('INR'));

function flowAddsUp({ plan, r }, name) {
  const f = r.flow,
    p = f.part;
  assert.strictEqual(cents(add(f.incomes.map(i => i.value))), cents(plan.income), name + ': incomes');
  assert.strictEqual(cents(f.must) + cents(f.enjoy) + cents(f.emi) + cents(f.invest), cents(f.out), name + ': out');
  assert.strictEqual(cents(f.income) - cents(f.out), cents(f.left), name + ': left');
  if (f.out || f.income) assert.strictEqual(p.must + p.enjoy + p.emi + p.invest + p.left, 100, name + ': of every 100');
  [f.incomes, f.kinds, r.invest.groups].forEach(list => {
    if (list.length) assert.strictEqual(add(list.map(x => x.part)), 100, name + ': shares');
  });
  assert.ok(r.guard.gap >= 0, name + ': more cover than needed is no gap');
  if (f.left >= 0 && f.income) {
    assert.ok(
      sign(r, 'Money you keep').value.startsWith(`${p.invest + p.left}%`),
      name + ': the bar and the signs say the same',
    );
    if (f.emi) assert.ok(sign(r, 'Loan EMIs').value.startsWith(`${p.emi}%`), name + ': EMIs');
  }
}

test('an average month adds up to the last paisa and to 100%, in every currency', () => {
  for (const code of Object.keys(L.CURRENCIES)) {
    const all = family(code),
      f = all.r.flow;
    flowAddsUp(all, code);
    assert.strictEqual(cents(add(f.kinds.map(k => k.value))), cents(f.spend), code + ': every kind of spending');
    assert.strictEqual(cents(add(f.kinds.filter(k => k.must).map(k => k.value))), cents(f.must), code + ': must-pay');
    assert.strictEqual(cents(add(f.emis.map(e => e.value))), cents(f.emi), code + ': EMIs');
    assert.strictEqual(all.r.cuts.total, add(all.r.cuts.list.map(c => c.saving)));
    assert.ok(all.r.cuts.list.every(c => c.saving <= c.now && c.saving > 0));
  }
});

test('month by month is exactly the payments of that month', () => {
  for (const code of ['INR', 'USD', 'JPY']) {
    const { pic, r } = family(code),
      pays = view => cents(A.sumUp(A.sift(pic.list, view)).net);
    r.months.rows.forEach(m => {
      assert.strictEqual(cents(m.in), pays({ month: m.key, place: 'in' }), `${code} ${m.key}`);
      ['spend', 'emi', 'invest'].forEach(k =>
        assert.strictEqual(cents(m[k]), -pays({ month: m.key, place: k }), `${code} ${m.key} ${k}`),
      );
      assert.strictEqual(cents(m.left), cents(m.in) - cents(m.spend) - cents(m.emi) - cents(m.invest));
    });
    ['in', 'spend', 'emi', 'invest', 'left'].forEach(k =>
      assert.strictEqual(cents(r.months.total[k]), add(r.months.rows.map(m => cents(m[k])))),
    );
    r.names
      .filter(n => n.name !== 'Cash machines')
      .forEach(n => {
        const his = pic.list.filter(x => x.who === n.name && S.isSpend(S.placeOf(x)) && S.placeOf(x) !== 'cash');
        assert.strictEqual(cents(n.value), -add(his.map(x => cents(x.v))), n.name);
        assert.strictEqual(n.count, his.length);
      });
  }
});

test('interest and end of every loan, counted month by month in a second way', () => {
  const alone = (left, rate, emi) => {
    let interest = 0,
      months = 0;
    while (left >= 0.5) {
      if (months === 600) return null;
      const more = (left * rate) / 1200;
      interest += more;
      left += more;
      left -= Math.min(emi, left);
      months++;
    }
    return { interest, months };
  };
  const look = ({ debt, r }, name) => {
    const l = r.loan;
    l.rows.forEach(x => {
      const own = alone(x.value, x.rate, x.min);
      assert.strictEqual(x.alone, own && own.months, `${name} ${x.name}`);
      if (own) assert.ok(near(x.costAlone, own.interest), `${name} ${x.name}: ${x.costAlone} and ${own.interest}`);
    });
    if (!debt.r.never)
      assert.ok(
        near(add(l.rows.map(x => x.costPlan)), debt.r.interest, 0.51),
        name + ': all loans together with the plan',
      ); // the plan rounds its total
    assert.strictEqual(
      l.saved,
      add(
        l.rows
          .filter(x => x.costAlone !== null && x.costPlan !== null)
          .map(x => Math.max(Math.round(x.costAlone - x.costPlan), 0)),
      ),
    );
    assert.strictEqual(cents(l.owed), add(l.rows.map(x => cents(x.value))));
    assert.ok(
      near(add(l.paths.plan.map(p => p.values[0])), l.owed) && near(l.paths.alone[0], l.owed),
      name + ': the picture starts with what is owed',
    );
  };
  ['INR', 'EUR'].forEach(code => look(family(code), code));
  Object.entries(CASES).forEach(([name, data]) => look(report(data()), name));
  for (let i = 0; i < 60; i++) look(report(anyone()), 'anyone ' + i);
});

test('net worth, investments and cover are the ones on the screens', () => {
  for (const code of ['INR', 'GBP']) {
    const { net, plan, data, r } = family(code),
      g = r.guard;
    r.invest.groups.forEach(x =>
      assert.strictEqual(cents(x.value), cents(net.groups.find(n => n.name === x.name).total), x.name),
    );
    assert.strictEqual(cents(r.invest.total), add(r.invest.list.map(x => cents(x.value))));
    const priced = r.invest.list.filter(x => x.cost);
    assert.strictEqual(cents(r.invest.gain), add(priced.map(x => cents(x.value) - cents(x.cost))));
    assert.strictEqual(cents(net.own) - cents(net.owe), cents(net.net));
    assert.strictEqual(cents(g.need), cents(net.owe) + cents(plan.must) * 120);
    assert.strictEqual(
      cents(g.gap),
      Math.max(cents(g.need) - cents(Math.max(...data.policies.filter(p => p.kind === 'term').map(p => p.cover))), 0),
    );
  }
});

test('money that grows: the formula against a plain walk through the months', () => {
  for (const rate of [0, 4, 7, 10, 13.5])
    for (const years of [1, 5, 20])
      for (const [now, monthly] of [
        [100000, 5000],
        [0, 1234.56],
        [987654.32, 0],
      ]) {
        let sum = now;
        for (let m = 0; m < years * 12; m++) sum += (sum * rate) / 1200 + monthly;
        assert.ok(
          Math.abs(R.grown(now, monthly, rate, years) - sum) < Math.max(sum * 1e-9, 0.001),
          `${rate}% ${years}`,
        );
      }
  assert.strictEqual(R.roundUp(1721997), 1800000);
  assert.strictEqual(R.roundUp(1800000), 1800000);
  assert.strictEqual(R.roundUp(7), 7);
});

test('the printed number of a sign decides its colour', () => {
  const want = {
    'Money you keep': n => (n >= 20 ? 'good' : n >= 10 ? 'watch' : 'act'),
    'Loan EMIs': n => (n <= 40 ? 'good' : n <= 50 ? 'watch' : 'act'),
    'Safety money': n => (n >= 3 ? 'good' : n >= 1 ? 'watch' : 'act'),
    'What you owe': n => (n <= 50 ? 'good' : n <= 80 ? 'watch' : 'act'),
    'Sources of income': n => (n < 70 ? 'good' : 'watch'),
  };
  let seen = 0;
  for (let i = 0; i < 300; i++)
    report(anyone()).r.signs.forEach(s => {
      const n = parseFloat(s.value);
      if (want[s.name] && Number.isFinite(n)) {
        seen++;
        assert.strictEqual(s.state, want[s.name](n), `${s.name} ${s.value}`);
      }
    });
  assert.ok(seen > 600);
});

test('what to do comes in order, starts like Home, and promises nothing twice', () => {
  const when = ['Now', 'This month', 'Every month', 'This year', 'After that'];
  const look = ({ plan, data, r }, name) => {
    const at = r.actions.map(a => when.indexOf(a.when));
    assert.deepStrictEqual(
      at,
      at.slice().sort((a, b) => a - b),
      name,
    );
    assert.strictEqual(r.actions[0].what, E.stepWords(plan, S.readyCash(data)).title, name);
    assert.strictEqual(new Set(r.actions.map(a => a.what)).size, r.actions.length, name);
  };
  const home = family('INR');
  look(home, 'family');
  assert.match(home.r.actions[0].what, /card/);
  assert.ok(
    !home.r.actions.some(a => /Bank fees/.test(a.why)),
    'the card is paid off, so its interest is not saved a second time',
  );
  Object.entries(CASES).forEach(([name, data]) => look(report(data()), name));
  for (let i = 0; i < 60; i++) look(report(anyone()), 'anyone ' + i);
});

test('no broken word and no wrong sum in any report, however little is known', () => {
  const look = (all, name) => {
    flowAddsUp(all, name);
    words(all.r).forEach(t =>
      assert.doesNotMatch(t, /undefined|NaN|Infinity|null|\[object|(^|[^\d])-0(?![.\d])/, name + ': ' + t),
    );
  };
  Object.keys(L.CURRENCIES).forEach(code => look(family(code), code));
  L.setCoin('INR');
  Object.entries(CASES).forEach(([name, data]) => look(report(data()), name));
  for (let i = 0; i < 300; i++) look(report(anyone()), 'anyone ' + i);
  assert.strictEqual(L.short(-0), '₹0');
  assert.strictEqual(L.cash(-0.2), '₹0');
  assert.strictEqual(L.cash2(-0.001), '₹0.00');
});

test('what the months show in words agrees with the payments themselves', () => {
  for (const code of ['INR', 'EUR']) {
    const { r, pic } = family(code),
      full = r.months.rows.filter(m => !m.part),
      [first, second, third] = r.months.words,
      max = k => full.reduce((a, b) => (b[k] > a[k] ? b : a)),
      min = k => full.reduce((a, b) => (b[k] < a[k] ? b : a));
    assert.deepStrictEqual(
      [first.title, first.text],
      [
        `${max('left').name} was the best month`,
        `${L.cash(max('left').left)} was left over. The tightest was ${min('left').name}: ${L.cash(min('left').left)} was left.`,
      ],
    );
    const spent = (m, k) =>
        add(
          pic.list
            .filter(x => x.d.startsWith(m.key) && S.isSpend(S.placeOf(x)) && (!k || S.placeOf(x) === k))
            .map(x => -x.v),
        ),
      cost = max('spend'),
      rest = full.filter(m => m !== cost),
      usual = k => add(rest.map(m => spent(m, k))) / rest.length;
    const top = [...new Set(pic.list.map(S.placeOf).filter(S.isSpend))].reduce((a, b) =>
      spent(cost, b) - usual(b) > spent(cost, a) - usual(a) ? b : a,
    );
    assert.strictEqual(second.title, `${cost.name} cost the most`);
    [spent(cost), spent(cost) - usual(), spent(cost, top)].forEach(v =>
      assert.ok(second.text.includes(L.cash(v)), `${code}: ${v} in ${second.text}`),
    );
    assert.ok(second.text.includes(`difference: ${P.CATEGORIES[top].name}, `));
    assert.ok(third.text.includes(L.cash(min('in').in)) && third.text.includes(L.cash(max('in').in)));
  }
  L.setCoin('INR');
  // three full months in the red, and one full month only
  const bank = months =>
    made({
      accounts: [
        {
          id: 'a',
          kind: 'bank',
          bank: 'Test Bank',
          from: `2026-${months[0]}-01`,
          to: `2026-${months.at(-1)}-30`,
          balance: 0,
        },
      ],
      tx: months.flatMap((m, i) => [
        { a: 'a', d: `2026-${m}-02`, t: 'SALARY ACME LTD', v: 20000 },
        { a: 'a', d: `2026-${m}-05`, t: 'BIG BAZAAR GROCERY', v: -21000 - i * 1000 },
      ]),
    });
  assert.deepStrictEqual(report(bank(['09', '10', '11'])).r.months.words[0], {
    title: 'Every month went over',
    text: `Nov 2026 missed the most, ₹3,000. Even ${L.monthWord('2026-09')}, the best one, missed ₹1,000.`,
  });
  assert.deepStrictEqual(report(bank(['11'])).r.months.words, []);
});

test('an account below zero is money owed: named, first to be filled, and part of every date', () => {
  const month = m =>
    [
      ['02', 'SALARY ACME LTD', 60000],
      ['05', 'BIG BAZAAR GROCERY', -30000],
      ['09', 'UPI-GREEN ACRES SOCIETY-g@icici-1', -9000],
    ].map(([d, t, v]) => ({ a: 'a', d: `2026-${m}-${d}`, t, v }));
  const person = more =>
    report(
      made({
        accounts: [
          { id: 'a', kind: 'bank', bank: 'Test Bank', from: '2026-08-01', to: '2026-11-30', balance: -50800 },
          ...more,
        ],
        tx: ['08', '09', '10', '11'].flatMap(month),
      }),
      '2026-12-01',
    );
  const d = person([]),
    { plan, net, save, r } = d,
    step = E.stepWords(plan, S.readyCash(d.data)),
    notes = S.insights(d.data, d.pic, plan);
  assert.deepStrictEqual(
    [plan.cover, plan.step.key, plan.step.under, plan.needs, plan.goal],
    [0, 'cushion', 50800, 39000, 21000],
  );
  assert.strictEqual(step.title, 'Bring the bank above zero: ₹50,800');
  assert.match(step.text, /₹21,000 there every month\. After about 3 months it is filled, after 5 you have/); // 50,800 / 21,000 = 2.4 and 89,800 / 21,000 = 4.3
  assert.deepStrictEqual(
    [step.after[0], net.own, net.owe, net.net, net.groups.map(g => g.name)],
    ['One month of costs in the bank', 0, 50800, -50800, ['You owe']],
  );
  const mine = save.mine;
  assert.strictEqual(mine.path[0], -50800);
  assert.strictEqual(mine.reach(39000), Math.ceil(89800 / mine.monthly));
  assert.ok(notes.some(n => n.title === 'Test Bank is ₹50,800 below zero' && /before you save/.test(n.text)));
  assert.strictEqual(r.guard.bad.months, 0);
  assert.match(sign(r, 'Safety money').text, /₹50,800 below zero/);
  words(r).forEach(t => assert.doesNotMatch(t, /[₹\s]-\d|^-\d/, t));
  // Money in another account is the cheapest way out.
  const two = person([
    { id: 'b', kind: 'bank', bank: 'Second Bank', from: '2026-08-01', to: '2026-11-30', balance: 90000 },
  ]);
  assert.ok(S.insights(two.data, two.pic, two.plan).some(n => /Money from Second Bank can fill it today/.test(n.text)));
  assert.deepStrictEqual([two.plan.step.under || 0, two.net.own, two.net.owe], [0, 90000, 50800]);
});

test('a loan with only an EMI is paid every month; after its last EMI it is not, and the app says so', () => {
  const at = more =>
    report(
      made({
        incomes: [{ name: 'Pay', kind: 'salary', amount: 50000 }],
        expenses: 20000,
        debts: [{ name: 'Bike', min: 3000, rate: 10, balance: 0, ...more }],
      }),
      '2026-12-26',
    );
  const open = at({}),
    over = at({ left: 5, leftFrom: '2026-01' }),
    runs = at({ left: 24, leftFrom: '2026-01' }),
    says = d => S.insights(d.data, null, d.plan).some(n => n.title === 'Bike is paid off');
  assert.deepStrictEqual(
    [open, over, runs].map(d => [d.plan.emi, d.plan.needs, d.r.loan.unknown.length, d.r.loan.listed, says(d)]),
    [
      [3000, 23000, 1, 3000, false],
      [0, 20000, 0, 0, true],
      [3000, 23000, 0, 3000, false],
    ],
  );
});

test('amounts have two decimals from the moment they come in, so a printed column adds up to the last paisa', () => {
  assert.deepStrictEqual(
    [L.amountOf('1,000.337'), L.amountOf(100 / 3), L.amountOf(-5), L.amountOf('')],
    [1000.34, 33.33, 0, 0],
  );
  const third = made({
    incomes: [1, 2, 3].map(n => ({ name: `P${n}`, amount: 1000 / 3 })),
    funds: [1, 2, 3].map(n => ({ name: `F${n}`, value: 200 / 3, cost: 100 / 3, units: 1.2345, nav: 45.6789 })),
    debts: [loan('A', 100 / 3, 9.5, 10 / 3)],
  });
  assert.deepStrictEqual(
    [
      third.incomes[0].amount,
      third.funds[0].value,
      third.funds[0].units,
      third.funds[0].nav,
      third.debts[0].balance,
      third.debts[0].rate,
    ],
    [333.33, 66.67, 1.2345, 45.6789, 33.33, 9.5],
  );
  const { r } = report(third);
  assert.strictEqual(r.flow.income, 999.99);
  assert.strictEqual(r.invest.gain, 100.02);
  const file = require('../src/read.js').readRows(
    [
      ['Name', 'Quantity', 'NAV'],
      ['Alpha Fund', 1.2345, 45.6789],
      ['Beta Fund', 3.3333, 10.01],
    ],
    'x.csv',
  );
  assert.deepStrictEqual(
    file.funds.map(f => f.value),
    [56.39, 33.37],
  );
});

test('the EMIs of an average month are the ones the bank shows, plus the card', () => {
  const { r } = family('INR'),
    full = r.months.rows.filter(m => !m.part);
  assert.ok(r.flow.card > 0 && full.length > 3);
  full.forEach(m => assert.strictEqual(cents(r.flow.emi) - cents(r.flow.card), cents(m.emi), m.name));
});
