// Tapping, filtering, deleting and naming payments: the list always adds up to the bar it came from, and nothing else moves.
process.env.TZ = 'Asia/Kolkata';
const test = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const L = require('../src/logic.js'),
  S = require('../src/sense.js'),
  A = require('../src/ahead.js'),
  E = require('../src/explain.js'),
  H = require('../src/sheets.js'),
  P = require('../src/plans.js');
const cents = v => Math.round(v * 100),
  total = l => l.reduce((s, v) => s + v, 0);
const blank = more => L.parseData(JSON.stringify({ app: 'finance-app', incomes: [], debts: [], ...more })),
  again = data => L.parseData(JSON.stringify(data));
const SAMPLE = new Function(readFileSync(__dirname + '/../samples/family.js', 'utf8') + ';return SAMPLE')();
const family = code => {
  L.setCoin(code);
  return { ...L.inCoin(blank(SAMPLE), L.coin.size), currency: code };
};
let seed = 11;
const rnd = n => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return Math.floor((seed / 2147483648) * n);
};
// A small bank statement: [day, words, amount]. The balance after each line is worked out here.
const file = (rows, more = {}) => {
  let b = 100000;
  const list = rows.map(([date, text, value]) => ({
    date,
    text,
    value,
    balance: (b = (cents(b) + cents(value)) / 100),
  }));
  return {
    kind: 'bank',
    bank: 'Test Bank',
    last4: '1234',
    from: rows[0][0],
    to: rows.at(-1)[0],
    due: 0,
    min: 0,
    balance: b,
    list,
    ...more,
  };
};
const sums = pic =>
  Object.fromEntries(
    Object.entries(pic.months).map(([k, m]) => [k, ['in', 'spend', 'emi', 'invest'].map(p => cents(m[p]))]),
  );
test.afterEach(() => L.setCoin('INR'));

test('every colour of every month, and every line of it, is exactly the payments a tap opens, in all currencies', () => {
  for (const code of Object.keys(L.CURRENCIES)) {
    const pic = S.picture(family(code)),
      net = view => cents(A.sumUp(A.sift(pic.list, view)).net),
      charts = A.monthsOf(pic.list);
    for (const [month, m] of Object.entries(pic.months)) {
      assert.strictEqual(net({ month, place: 'in' }), cents(m.in), `${code} ${month}`);
      ['spend', 'emi', 'invest'].forEach(place =>
        assert.strictEqual(net({ month, place }), -cents(m[place]), `${code} ${month} ${place}`),
      );
      Object.entries(m.by).forEach(([place, v]) =>
        assert.strictEqual(net({ month, place }), -cents(v), `${code} ${month} ${place}`),
      );
      assert.strictEqual(
        net({ month, place: 'must' }) + net({ month, place: 'free' }),
        -cents(m.spend),
        'must-pay and fun are all of the spending',
      );
      ['in', 'spend', 'emi', 'invest'].forEach(k =>
        assert.strictEqual(cents(charts[month][k]), cents(m[k]), 'the chart on Payments is the chart on Home'),
      );
    }
    assert.strictEqual(cents(A.sumUp(pic.list).own), cents(pic.own));
  }
});

test('filters only narrow the list, a chart leaves its own filter out, and the bars add up to the list', () => {
  const pic = S.picture(family('INR')),
    months = Object.keys(pic.months).sort(),
    who = 'Swiggy',
    view = { month: months[2], place: 'delivery', who };
  const hits = A.sift(pic.list, view);
  assert.ok(hits.length && hits.every(x => x.d.startsWith(months[2]) && x.who === who && S.placeOf(x) === 'delivery'));
  assert.ok(new Set(A.sift(pic.list, view, 'month').map(x => x.d.slice(0, 7))).size > 1);
  assert.strictEqual(A.sift(pic.list, { month: '2026' }).length, pic.list.length, 'a year works too');
  const by = pic.list.map(x => x.a)[0];
  for (const v of [{}, { month: months[1] }, { place: 'out' }, { account: by }, { text: 'upi' }]) {
    const l = A.sift(pic.list, v),
      bars = A.piles(l, x => x.who);
    assert.strictEqual(total(bars.map(b => cents(b.v))), total(l.map(x => cents(x.v))));
    assert.ok(
      bars.every((b, i) => !i || Math.abs(bars[i - 1].v) >= Math.abs(b.v)),
      'largest first',
    );
  }
});

test('deleting any payments takes exactly those out of the sums; bank balance and self-check stay right; putting back restores all', () => {
  const data = family('INR'),
    before = S.picture(data),
    whole = JSON.stringify(before),
    cash = before.cash;
  for (let round = 0; round < 60; round++) {
    const gone = new Set(Array.from({ length: 1 + rnd(40) }, () => rnd(data.tx.length)));
    gone.forEach(i => {
      data.tx[i].off = 1;
    });
    const pic = S.picture(data),
      want = sums(before);
    before.list
      .filter(x => gone.has(x.i))
      .forEach(x => {
        const p = S.placeOf(x),
          at = { in: 0, emi: 2, invest: 3 }[p] ?? 1;
        if (p !== 'own') want[x.d.slice(0, 7)][at] -= cents(x.v) * (p === 'in' ? 1 : -1);
      });
    assert.deepStrictEqual(sums(pic), want);
    assert.deepStrictEqual(
      [pic.cash, pic.gone.length, pic.list.length + pic.gone.length],
      [cash, gone.size, data.tx.length],
    );
    assert.deepStrictEqual(
      E.selfCheck({ data, pic, plan: { income: 0 }, net: null }).filter(x => !x.ok),
      [],
    );
    gone.forEach(i => {
      delete data.tx[i].off;
    });
  }
  assert.strictEqual(JSON.stringify(S.picture(data)), whole);
  data.tx.forEach(x => {
    x.off = 1;
  }); // everything
  const none = S.picture(data);
  assert.deepStrictEqual(
    [none.list.length, none.cash, total(Object.values(none.months).map(m => m.in + m.spend))],
    [0, cash, 0],
  );
});

test('a deleted payment stays deleted: after closing the app, with the same file, with its PDF or Excel twin, and with a corrected sheet', () => {
  const rows = [
    ['2026-11-02', 'UPI-GREEN CAFE-9876', -250.5],
    ['2026-11-02', 'UPI-GREEN CAFE-9877', -250.5],
    ['2026-11-09', 'ATM WDL MAIN ROAD', -2000],
    ['2026-11-15', 'NEFT ACME LTD SALARY', 50000],
  ];
  let data = blank();
  const { id } = S.addStatement(data, file(rows));
  data.tx[1].off = 1;
  data = again(data);
  assert.deepStrictEqual(
    data.tx.map(x => x.off),
    [undefined, 1, undefined, undefined],
  );
  assert.strictEqual(S.addStatement(data, file(rows)).added, 0);
  assert.strictEqual(
    S.addStatement(data, file(rows.map(([d, t, v]) => [d, 'OTHER WORDS ' + t, v]))).added,
    0,
    'the same payments, worded differently',
  );
  assert.deepStrictEqual([data.tx.length, data.tx.filter(x => x.off).length], [4, 1]);
  // typed or photographed first, then the bank's own file
  const got = S.replaceAccount(data, id, file(rows, { last4: '9999' })),
    pic = S.picture(data);
  assert.ok(got.id !== id && data.accounts.length === 1);
  assert.deepStrictEqual([data.tx.length, pic.gone.length, cents(A.sumUp(pic.list).out)], [4, 1, 225050]);
  // the fill-in sheet
  const head = H.SHEETS.payments.cols.map(c => c[0]),
    lines = [
      ['2026-11-01', 'Milk', 450.25, '', 'Groceries', 'Post bank', ''],
      ['2026-11-05', 'Shoes', 3000, '', 'Clothes', 'Post bank', ''],
    ],
    sheet = () => H.readSheet([head, ...lines], '2026-12-26');
  const own = blank();
  H.useSheets(own, [sheet()]);
  own.tx.find(x => x.v === -3000).off = 1;
  lines[0][2] = 460.25;
  H.useSheets(own, [sheet()]);
  assert.deepStrictEqual(
    own.tx.map(x => [x.v, x.off]).sort((a, b) => a[0] - b[0]),
    [
      [-3000, 1],
      [-460.25, undefined],
    ],
  );
  assert.strictEqual(H.linesOf(own, 'payments').length, 1, 'a deleted line is not in the sheet to go on with');
});

test('deleting one half of a transfer never turns the other half into spending or income', () => {
  const data = blank();
  S.addStatement(
    data,
    file([
      ['2026-11-03', 'IMPS TO SELF SAVINGS', -20000],
      ['2026-11-20', 'UPI-GREEN CAFE-1', -100],
    ]),
  );
  S.addStatement(
    data,
    file(
      [
        ['2026-11-03', 'IMPS FROM SELF', 20000],
        ['2026-11-28', 'INTEREST PAID', 55],
      ],
      { last4: '5678', bank: 'Second Bank' },
    ),
  );
  assert.strictEqual(cents(S.picture(data).own), 4000000);
  for (const i of [0, 2]) {
    data.tx[i].off = 1;
    const pic = S.picture(data),
      t = A.sumUp(pic.list);
    assert.deepStrictEqual([t.out, t.in, t.own], [100, 55, 20000]);
    assert.deepStrictEqual(
      E.selfCheck({ data, pic, plan: { income: 0 }, net: null }).filter(x => !x.ok),
      [],
    );
    delete data.tx[i].off;
  }
});

test('one name changes all its payments; "only this one" changes one, survives a restart, and a later change of the name leaves it alone', () => {
  let data = blank();
  S.addStatement(
    data,
    file([
      ['2026-11-02', 'UPI-GREEN CAFE-1', -100],
      ['2026-11-12', 'UPI-GREEN CAFE-2', -200],
      ['2026-11-22', 'UPI-GREEN CAFE-3', -300],
    ]),
  );
  const kinds = () => S.picture(data).list.map(x => x.kind),
    key = S.ruleKey(S.payee(data.tx[0].t), -1);
  data.rules[key] = 'gifts';
  assert.deepStrictEqual(kinds(), ['gifts', 'gifts', 'gifts']);
  Object.assign(data.tx[1], { k: 'health', one: 1 });
  data = again(data);
  assert.deepStrictEqual(kinds(), ['gifts', 'health', 'gifts']);
  data.rules[key] = 'groceries';
  data = again(data);
  assert.deepStrictEqual(kinds(), ['groceries', 'health', 'groceries']);
  assert.deepStrictEqual(
    data.tx.map(x => x.one),
    [undefined, 1, undefined],
  );
  S.replaceAccount(
    data,
    data.accounts[0].id,
    file(
      data.tx.map(x => [x.d, x.t, x.v]),
      { last4: '9999' },
    ),
  );
  assert.deepStrictEqual(
    [kinds(), data.tx.map(x => x.one)],
    [
      ['groceries', 'health', 'groceries'],
      [undefined, 1, undefined],
    ],
    'also when the bank file takes its place',
  );
});

test('a card bill is not counted as spending when the card file is here too, even if its other half is the very first line', () => {
  const data = blank();
  S.addStatement(data, {
    kind: 'card',
    bank: 'Test Bank',
    last4: '4321',
    from: '2026-10-20',
    to: '2026-11-19',
    due: 0,
    min: 0,
    balance: null,
    list: [
      { date: '2026-11-05', text: 'PAYMENT RECEIVED', value: 4000, balance: null },
      { date: '2026-11-08', text: 'BIGBASKET', value: -900, balance: null },
    ],
  });
  S.addStatement(
    data,
    file([
      ['2026-11-04', 'BILLPAY CREDIT CARD', -4000],
      ['2026-11-10', 'UPI-GREEN CAFE-1', -100],
    ]),
  );
  const pic = S.picture(data);
  assert.deepStrictEqual([data.tx[0].v, pic.months['2026-11'].spend, pic.own], [4000, 1000, 8000]);
});

test('money that arrived once answers for one payment only: the second, equal one is spending', () => {
  const data = blank();
  S.addStatement(
    data,
    file([
      ['2026-11-03', 'IMPS TO RAVI', -5000],
      ['2026-11-05', 'IMPS TO RAVI', -5000],
    ]),
  );
  S.addStatement(data, file([['2026-11-03', 'IMPS RECEIVED', 5000]], { last4: '5678', bank: 'Second Bank' }));
  const pic = S.picture(data);
  assert.deepStrictEqual([pic.months['2026-11'].spend, pic.own], [5000, 10000]);
});

// ---- dates ----
test('today is the day on this computer, also at half past one at night', () => {
  assert.strictEqual(L.localDay(new Date('2026-12-25T20:00:00Z')), '2026-12-26'); // 1:30 in Pune
  assert.deepStrictEqual(['2026-11', '2026-12', '2027-01'].map(L.monthAfter), ['2026-12', '2027-01', '2027-02']);
});

test('loans: a month already paid is not counted again, and months left go down by one a month', () => {
  const emi = (day, last) => ({ kind: 'emi', day, last }),
    pic = (...repeats) => ({ to: '2026-12-26', repeats });
  assert.strictEqual(S.payMonth(null, '2026-12-05'), '2026-12');
  assert.strictEqual(S.payMonth(null, '2026-12-26'), '2027-01');
  assert.strictEqual(S.payMonth(pic(emi(5, '2026-12-05')), '2026-12-26'), '2027-01', 'seen in the file');
  assert.strictEqual(S.payMonth(pic(emi(28, '2026-11-28')), '2026-12-26'), '2026-12', 'comes on the 28th');
  assert.strictEqual(S.payMonth(pic(emi(28, '2026-12-24')), '2026-12-26'), '2027-01', 'came early this month');
  assert.strictEqual(
    S.payMonth(pic(emi(5, '2026-12-05'), emi(7, '2026-12-07'), emi(28, '2026-11-28')), '2026-12-26'),
    '2027-01',
    'most are paid',
  );
  const loan = more => blank({ debts: [{ name: 'Car', min: 10000, rate: 0, left: 31, ...more }] }).debts,
    left = (d, next) => {
      const [l] = S.loansNow(d, next);
      return [l.left, l.balance];
    };
  assert.deepStrictEqual(
    ['2027-01', '2027-02', '2029-07', '2029-08', '2031-01'].map(n => left(loan({ leftFrom: '2027-01' }), n)),
    [
      [31, 310000],
      [30, 300000],
      [1, 10000],
      [0, 0],
      [0, 0],
    ],
  );
  assert.strictEqual(
    loan({ leftAt: '2026-12' })[0].leftFrom,
    '2027-01',
    'files from before kept the month of the answer',
  );
});

test('the three savings speeds are three different amounts whenever there is something to save', () => {
  for (const spare of [900, 5000, 31000, 250000]) {
    const m = P.savingsPlan({
      income: spare + 40000,
      fixed: 40000,
      debtPay: 0,
      committed: 0,
      saved: 0,
      wait: 0,
      early: null,
      stepUp: false,
      goal: 0,
      goalKey: 'emergency',
    }).speeds.map(s => s.monthly);
    assert.strictEqual(new Set(m).size, 3, m.join());
  }
});

// ---- saving ----
test('another currency never rewords what a tap looks for, and a long history is kept whole', () => {
  L.setCoin('EUR');
  assert.strictEqual(
    L.say('<button data-view="who=EMI+Records" data-set="place=emi" data-find="SIP Cafe" data-rule="3">EMI</button>'),
    '<button data-view="who=EMI+Records" data-set="place=emi" data-find="SIP Cafe" data-rule="3">Instalment</button>',
  );
  const data = blank();
  S.addStatement(
    data,
    file(
      Array.from({ length: 30000 }, (_, i) => [
        L.localDay(new Date(2010, 0, 1 + Math.floor(i / 6))),
        'UPI-SHOP ' + i,
        -1 - (i % 90),
      ]),
    ),
  );
  assert.strictEqual(again(data).tx.length, 30000);
});

test('a payment can get every name there is, going out or coming in: nothing breaks and every sum still adds up', () => {
  const kinds = [
    ...Object.keys(P.CATEGORIES),
    ...Object.keys(S.IN_KINDS),
    'emi',
    'invest',
    'transfer',
    'cardpay',
    'refund',
  ];
  for (const v of [-5000, 5000])
    for (const kind of kinds)
      for (const way of ['rule', 'sheet']) {
        const data = blank();
        S.addStatement(
          data,
          file([
            ['2026-10-01', 'SALARY ACME', 60000],
            ['2026-10-05', 'UPI-GREEN CAFE-1', -250],
            ['2026-11-01', 'SALARY ACME', 60000],
            ['2026-11-09', 'NEFT RAMESH KUMAR', v],
            ['2026-11-30', 'UPI-GREEN CAFE-2', -350],
          ]),
        );
        const x = data.tx.find(t => t.v === v);
        if (way === 'rule') data.rules[S.ruleKey(S.payee(x.t), v)] = kind;
        else x.k = kind;
        const pic = S.picture(data),
          got = pic.list.find(t => t.v === v),
          says = `${kind} ${v} ${way}`;
        S.fillFromPicture(data, pic);
        [...data.incomes, ...data.leaks].forEach(l =>
          assert.ok(typeof l.name === 'string' && l.name && Number.isFinite(l.amount ?? l.spend), says),
        );
        assert.strictEqual(got.kind === (kind === 'cardpay' && v < 0 ? 'cardbill' : kind), S.canBe(kind, v), says); // a card bill without its card in the app is itself the spend
        const own = cents(total(pic.list.filter(t => S.placeOf(t) === 'own').map(t => t.v))),
          counted = total(
            Object.values(pic.months).map(m => cents(m.in) - cents(m.spend) - cents(m.emi) - cents(m.invest)),
          );
        assert.strictEqual(counted + own, cents(total(data.tx.map(t => t.v))), says);
        assert.deepStrictEqual(
          E.selfCheck({ data, pic, plan: { income: 0 }, net: null }).filter(c => !c.ok),
          [],
          says,
        );
        assert.strictEqual(
          cents(pic.months['2026-11'].in),
          6000000 + (v > 0 && kind in S.IN_KINDS ? 500000 : 0),
          says + ': only real income is income',
        );
      }
});

test('money from a loan or a sold investment is not income, and the loan list does not take it for an EMI', () => {
  const rows = [
    ['2026-09-05', 'ACH D- LENDER FIN-77', -9000],
    ['2026-10-05', 'ACH D- LENDER FIN-77', -9000],
    ['2026-11-05', 'ACH D- LENDER FIN-77', -9000],
    ['2026-11-12', 'NEFT LENDER FIN DISB', 500000],
    ['2026-11-15', 'NEFT FUND HOUSE', 80000],
  ];
  const data = blank();
  S.addStatement(data, file(rows));
  const rule = (t, kind) => {
    const x = data.tx.find(y => y.t === t);
    data.rules[S.ruleKey(S.payee(x.t), x.v)] = kind;
  };
  rule('ACH D- LENDER FIN-77', 'emi');
  rule('NEFT LENDER FIN DISB', 'emi');
  rule('NEFT FUND HOUSE', 'invest');
  const pic = S.picture(data);
  S.fillFromPicture(data, pic);
  assert.deepStrictEqual(data.incomes, []);
  assert.deepStrictEqual(
    [cents(pic.own), cents(pic.months['2026-11'].emi), cents(pic.months['2026-11'].invest)],
    [58000000, 900000, 0],
  );
  assert.deepStrictEqual(
    data.debts.filter(d => d.auto).map(d => d.min),
    [9000],
  );
});
