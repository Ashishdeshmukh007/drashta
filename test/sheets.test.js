// The ready-made sheets: written as real files, read back, and put into the data.
const test = require('node:test');
const assert = require('node:assert');
const XLSX = require('../src/vendor/xlsx.js');
const L = require('../src/logic.js'),
  H = require('../src/sheets.js'),
  R = require('../src/read.js'),
  S = require('../src/sense.js'),
  P = require('../src/plans.js');
const TODAY = '2026-12-26',
  KEYS = Object.keys(H.SHEETS);
const blank = more => L.parseData(JSON.stringify({ app: 'finance-app', incomes: [], debts: [], ...more }));
const rowsOf = (book, name) => XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, raw: true, defval: '' });
const total = l => Math.round(l.reduce((s, v) => s + v, 0) * 100) / 100;
test.afterEach(() => L.setCoin('INR'));

// One filled line of every column kind, with cents.
const LINES = {
  payments: [
    ['2026-12-05', 'Milk', 450.25, '', 'Groceries', 'Post bank', 9549.75],
    ['2026-12-01', 'Pay', '', 10000, 'Salary', 'Post bank', 10000],
  ],
  income: [
    ['Job', 85000, 'Every month', 'Salary'],
    ['Bonus', 120000, 'Once a year', 'Salary'],
    ['Shop', 2100, 'Every week', 'Freelance or business'],
  ],
  spending: [
    ['Rent', 22000.5, 'Every month', 'Rent and home'],
    ['School', 30000, 'Every 3 months', 'School and kids'],
    ['Policy', 12000, 'Once a year', 'Insurance'],
  ],
  loans: [
    ['Car', 13800, 31, '', 9.4],
    ['Card', 5000, '', 98000.5, 42],
  ],
  invest: [
    ['FD one', 'Fixed deposit', 120000, 100000, '', '2026-12-05'],
    ['Index', 'Mutual fund', 251000.5, 200000, 5000, ''],
  ],
  things: [['Flat', 'House or flat', 6500000, 4800000, '']],
  owe: [['Papa', 'Borrowed from family or friend', 25000]],
  policies: [['Family plan', 'Health', 1000000, 24000, '2027-03-10', 'Whole family']],
};
const WANT = {
  payments: l => [l.map(p => p.value), l.map(p => p.date), l.map(p => p.balance), l.map(p => p.kind)],
  income: l => l.map(r => r.amount),
  spending: l => l.map(r => [r.amount, r.kind]),
  loans: l => l.map(r => [r.min, r.left, r.balance, r.rate]),
  invest: l => l.map(r => [r.type, r.value, r.cost, r.monthly || 0, r.date]),
  things: l => l.map(r => [r.type, r.value, r.cost]),
  owe: l => l.map(r => [r.type, r.value]),
  policies: l => l.map(r => [r.kind, r.cover, r.premium, r.renew, r.who]),
};
const RIGHT = {
  payments: [
    [-450.25, 10000],
    ['2026-12-05', '2026-12-01'],
    [9549.75, 10000],
    ['groceries', 'salary'],
  ],
  income: [85000, 10000, 9100],
  spending: [
    [22000.5, 'home'],
    [10000, 'kids'],
    [1000, 'insurance'],
  ],
  loans: [
    [13800, 31, 0, 9.4],
    [5000, 0, 98000.5, 42],
  ],
  invest: [
    ['fd', 120000, 100000, 0, '2026-12-05'],
    ['fund', 251000.5, 200000, 5000, ''],
  ],
  things: [['home', 6500000, 4800000]],
  owe: [['oweperson', 25000]],
  policies: [['health', 1000000, 24000, '2027-03-10', 'Whole family']],
};
for (const coin of ['INR', 'EUR', 'USD', 'CHF', 'JPY'])
  test(`${coin}: the filled Excel file comes back cell for cell; an empty one brings nothing`, () => {
    L.setCoin(coin);
    const open = lines =>
      XLSX.read(H.zipFiles(XLSX, H.excelFiles(KEYS, lines)), { type: 'array', cellDates: true, raw: true });
    const book = open(LINES),
      got = book.SheetNames.map(n => H.readSheet(rowsOf(book, n), TODAY)).filter(Boolean);
    assert.deepStrictEqual(
      got.map(g => g.key),
      KEYS,
    );
    got.forEach(g => {
      assert.deepStrictEqual(g.issues, [], g.key);
      assert.deepStrictEqual(WANT[g.key](g.list), RIGHT[g.key], g.key);
    });
    const none = open({});
    none.SheetNames.map(n => H.readSheet(rowsOf(none, n), TODAY))
      .filter(Boolean)
      .forEach(g => assert.deepStrictEqual([g.list, g.issues], [[], []], g.key + ': example lines are not counted'));
  });

test('OpenDocument and CSV carry the same lines, also with semicolons and comma decimals', () => {
  for (const [coin, FS] of [
    ['INR', ','],
    ['EUR', ';'],
  ]) {
    L.setCoin(coin);
    for (const key of KEYS) {
      const sheet = XLSX.utils.aoa_to_sheet(H.sheetRows(key, LINES[key])),
        book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, 'x');
      const ods = XLSX.read(XLSX.write(book, { type: 'array', bookType: 'ods' }), {
        type: 'array',
        cellDates: true,
        raw: true,
      });
      let text = XLSX.utils.sheet_to_csv(sheet, { FS });
      if (FS === ';') text = text.replace(/(;\d+)\.(\d+)(?=;)/g, '$1,$2'); // as a German Excel saves it
      const csv = XLSX.read(text, { type: 'string', raw: true, FS: R.separatorOf(text) });
      for (const back of [rowsOf(ods, 'x'), rowsOf(csv, 'Sheet1')]) {
        const g = H.readSheet(back, TODAY);
        assert.deepStrictEqual([g.key, WANT[key](g.list), g.issues], [key, RIGHT[key], []], coin + key);
      }
    }
  }
});

test('every spending and investment kind is in the lists, and the word in the list finds its kind again', () => {
  const words = Object.values(H.LISTS).map(([, make]) => make());
  const pay = H.listOf('out'),
    own = { ...H.listOf('invest'), ...H.listOf('things'), ...H.listOf('owe') };
  Object.keys(P.CATEGORIES)
    .filter(k => k !== 'cardbill' && !/^own/.test(k))
    .forEach(k => assert.ok(k in pay, k));
  Object.keys(P.ASSETS).forEach(k => assert.ok(k in own, k));
  for (const coin of ['INR', 'EUR']) {
    L.setCoin(coin);
    words.forEach(w =>
      Object.entries(w).forEach(([k, t]) => {
        assert.strictEqual(H.pick(w, t), k);
        assert.strictEqual(H.pick(w, L.say(t)), k, t);
      }),
    );
  }
});

test('anything unclear is asked, never guessed', () => {
  const why = (key, line) => {
    const g = H.readSheet([H.SHEETS[key].cols.map(c => c[0]), line], TODAY);
    return [g.list.length, g.issues[0]?.why || ''];
  };
  for (const [key, line, words] of [
    ['income', ['Job', '12,50', '', ''], /not sure how to read/],
    ['income', ['Job', '-500', '', ''], /not sure how to read/],
    ['income', ['Job', 'much', '', ''], /not sure how to read/],
    ['income', ['Job', 500, 'sometimes', ''], /how often/],
    ['income', ['Job', '', '', ''], /empty/],
    ['payments', ['2026-12-05', 'x', 5, 5, '', '', ''], /both/],
    ['payments', ['2026-12-05', 'x', '', '', '', '', ''], /no amount/],
    ['payments', ['2027-01-05', 'x', 5, '', '', '', ''], /in the future/],
    ['payments', ['someday', 'x', 5, '', '', '', ''], /as a date/],
    ['loans', ['Car', 500, '', '', ''], /still owed/],
    ['loans', ['Car', '', '', 5000, ''], /never ends/],
    ['loans', ['Car', 500, 10, '', 120], /cannot be right/],
    ['spending', ['EMI', 500, '', 'Loan EMI'], /count twice/],
    ['invest', ['FD', 'Fixed deposit', '', '', '', ''], /empty/],
  ]) {
    const [n, text] = why(key, line);
    assert.strictEqual(n, 0, key + line);
    assert.match(text, words);
  }
  assert.deepStrictEqual(why('loans', ['Car', 1000, 12, 50000, 10])[0], 1); // kept, but the two facts do not fit
  assert.match(why('loans', ['Car', 1000, 12, 50000, 10])[1], /Please check it/);
  assert.match(why('spending', ['Netflix', 500, '', 'Fun things'])[1], /chose the kind from the name/);
  const g = H.readSheet(
    [
      H.SHEETS.payments.cols.map(c => c[0]),
      ['2026-12-01', 'a', '', 100, '', 'B', 100],
      ['2026-12-02', 'b', 30, '', '', 'B', 60],
    ],
    TODAY,
  );
  assert.match(g.issues[0].why, /does not add up at 1 line/);
});

test('moved columns and headings from older files still work', () => {
  const g = H.readSheet(
    [
      ['Kind of income', 'Amount a month', 'Income from'],
      ['Salary', 500, 'Job'],
    ],
    TODAY,
  );
  assert.deepStrictEqual([g.key, g.list[0].name, g.list[0].amount, g.list[0].kind], ['income', 'Job', 500, 'salary']);
  assert.strictEqual(H.readSheet([['Date', 'Narration', 'Debit', 'Credit', 'Balance']], TODAY), null); // a bank file is not one of ours
});

test('dropping a corrected sheet again replaces the old lines; nothing doubles', () => {
  const data = blank(),
    sheets = () => KEYS.map(key => H.readSheet([H.SHEETS[key].cols.map(c => c[0]), ...LINES[key]], TODAY));
  H.useSheets(data, sheets());
  const first = JSON.stringify(data);
  H.useSheets(data, sheets());
  assert.strictEqual(JSON.stringify(data), first);
  assert.deepStrictEqual(
    [data.tx.length, data.incomes.length, data.debts.length, data.assets.length, data.policies.length],
    [2, 3, 2, 4, 1],
  );
  const back = Object.fromEntries(KEYS.map(k => [k, H.linesOf(data, k)])); // "Go on in Excel"
  assert.strictEqual(total(back.income.map(r => r[1])), total(LINES.income.map(r => r[1])));
  assert.deepStrictEqual(
    back.income.map(r => r[2]),
    LINES.income.map(r => r[2]),
  );
  const fixed = sheets().find(s => s.key === 'owe');
  fixed.list[0].value = 10000;
  H.useSheets(data, [fixed]);
  assert.strictEqual(
    data.assets.filter(a => a.type === 'oweperson').reduce((s, a) => s + a.value, 0),
    10000,
  );
});

test('spending typed in cents stays exact, and what the bank file has is noticed', () => {
  const data = blank(),
    g = H.readSheet(
      [H.SHEETS.spending.cols.map(c => c[0]), ['a', 10.99, '', 'Groceries'], ['b', 0.02, '', 'Groceries']],
      TODAY,
    );
  H.useSheets(data, [g]);
  assert.strictEqual(data.expenses, 11.01);
  S.addStatement(data, {
    type: 'payments',
    kind: 'bank',
    bank: 'B',
    last4: '1',
    from: '2026-12-01',
    to: '2026-12-05',
    due: 0,
    min: 0,
    list: [{ date: '2026-12-05', text: 'milk', value: -450.25, balance: 1 }],
  });
  const pay = H.readSheet(
    [H.SHEETS.payments.cols.map(c => c[0]), ...LINES.payments, ['2026-12-05', 'Milk again', 450.25, '', '', '', '']],
    TODAY,
  );
  assert.strictEqual(H.alreadyIn(data, pay.list).length, 1); // one bank payment answers for one line only
});
