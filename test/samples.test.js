// Reads the practice files the way the app does and compares with what was put in them.
const test = require('node:test');
const assert = require('node:assert');
const XLSX = require('../src/vendor/xlsx.js');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { load, pagesOf } = require('../samples/load.js');
const truth = require('../samples/truth.json');
const { readRows, readPdf } = require('../src/read.js');
globalThis.XLSX = XLSX;
const { openExcel } = require('../src/passwords.js');
const s = require('../src/sense.js');
const { parseData } = require('../src/logic.js');
const once = load();

test('every practice statement is read in full and its balance adds up', async () => {
  const { data, files } = await once;
  for (const [f, r] of Object.entries(files)) {
    assert.ok(r, f);
    if (/HDFC salary|ICICI|SBI/.test(f)) assert.strictEqual(r.adds, true, f + ' jumps ' + r.jumps);
    if (r.type === 'payments') assert.deepStrictEqual(r.skipped, [], f);
  }
  const by = Object.fromEntries(data.accounts.map(a => [a.id, a])),
    count = id => data.tx.filter(x => x.a === id).length;
  assert.deepStrictEqual(Object.keys(by).sort(), [
    'bank:hdfcbank:4455',
    'bank:icicibank:9912',
    'bank:sbi:7890',
    'card:axisbank:9021',
    'card:hdfcbank:7788',
  ]);
  assert.strictEqual(count('bank:hdfcbank:4455'), truth.byAccount.hdfc.payments);
  assert.strictEqual(count('bank:icicibank:9912'), truth.byAccount.icici.payments);
  assert.strictEqual(count('bank:sbi:7890'), truth.byAccount.sbi.payments);
  assert.strictEqual(by['bank:hdfcbank:4455'].balance, truth.byAccount.hdfc.close);
  assert.strictEqual(by['bank:sbi:7890'].balance, truth.byAccount.sbi.close);
});

test('funds: value, cost and number match, sold-out fund left out', async () => {
  const { data } = await once;
  assert.strictEqual(data.funds.length, truth.funds.count);
  assert.strictEqual(Math.round(data.funds.reduce((t, f) => t + f.value, 0) * 100) / 100, truth.funds.value);
  assert.strictEqual(
    data.funds.reduce((t, f) => t + f.cost, 0),
    truth.funds.cost,
  );
});

test('money between own accounts is not income or spending', async () => {
  const { data } = await once;
  const pic = s.picture(data);
  const sum = k => Object.values(pic.months).reduce((t, m) => t + m[k], 0);
  assert.strictEqual(Math.round(sum('in')), Math.round(truth.income));
  assert.strictEqual(Math.round(sum('emi')), truth.emi);
  assert.strictEqual(Math.round(sum('invest')), truth.invest);
  // card purchases after the last card bill are not in any file yet, so compare without that card
  const seen = pic.list.filter(
    x =>
      x.a !== 'card:hdfcbank:7788' &&
      x.kind !== 'cardpay' &&
      x.kind !== 'transfer' &&
      x.kind !== 'emi' &&
      x.kind !== 'invest' &&
      x.v < 0,
  );
  assert.ok(Math.round(pic.own) >= truth.own - 40000, `${pic.own} of ${truth.own}`);
  assert.ok(seen.length > 100);
});

test('nothing private is stored, and the same file twice adds nothing', async () => {
  const { data, files } = await once;
  assert.doesNotMatch(JSON.stringify(data), /\d{9,}|ABCDE1234F|demo123/);
  const before = data.tx.length;
  Object.assign(data, parseData(JSON.stringify(data))); // as after closing and opening the app
  for (const r of Object.values(files)) if (r.type === 'payments') assert.strictEqual(s.addStatement(data, r).added, 0);
  assert.strictEqual(data.tx.length, before);
});

test('other banks: Kotak with two Dr/Cr columns, Axis short names, tab file newest first, US-looking dates', () => {
  const kotak = readRows(
    [
      ['Kotak Mahindra Bank'],
      ['Account No.', '1234567890'],
      [
        'Sl. No.',
        'Transaction Date',
        'Value Date',
        'Description',
        'Chq / Ref No.',
        'Amount',
        'Dr / Cr',
        'Balance',
        'Dr / Cr',
      ],
      ['1', '02-07-2026', '02-07-2026', 'UPI/RAMU/123/Tea', 'x', '100.00', 'DR', '900.00', 'CR'],
      ['2', '03-07-2026', '03-07-2026', 'NEFT ACME', 'x', '5,000.00', 'CR', '5,900.00', 'CR'],
    ],
    'k.csv',
  );
  assert.deepStrictEqual(
    [kotak.bank, kotak.last4, kotak.adds, ...kotak.list.map(p => p.value)],
    ['Kotak', '7890', true, -100, 5000],
  );
  const axis = readRows(
    [
      ['Axis Bank Account No :918010012345678 from 01-07-2026 to 31-07-2026'],
      ['Tran Date', 'CHQNO', 'PARTICULARS', 'DR', 'CR', 'BAL', 'SOL'],
      ['05-07-2026', '', 'POS/DMART', '750.00', ' ', '9250.00', '1'],
      ['04-07-2026', '', 'OPENED', ' ', '10000.00', '10000.00', '1'],
    ],
    'a.csv',
  );
  assert.deepStrictEqual(
    [axis.last4, axis.from, axis.to, axis.adds, ...axis.list.map(p => p.date + p.value)],
    ['5678', '2026-07-01', '2026-07-31', true, '2026-07-0410000', '2026-07-05-750'],
  );
  assert.strictEqual(readRows([['hello'], ['world']], 'x.csv'), null);
});

test('a broken line is reported, never hidden', () => {
  const r = readRows(
    [
      ['Date', 'Narration', 'Debit', 'Credit', 'Balance'],
      ['01/07/2026', 'A', '100.00', '', '900.00'],
      ['??', 'SMUDGED', '50.00', '', '850.00'],
      ['03/07/2026', 'B', '10.00', '', '840.00'],
    ],
    'x.csv',
  );
  assert.strictEqual(r.adds, false);
  assert.strictEqual(r.skipped.length, 1);
});

test('broker holdings file', () => {
  const r = readRows(
    [
      ['Holdings'],
      ['Scheme Name', 'AMC', 'Units', 'Invested Value', 'Current Value'],
      ['Alpha Flexi Cap Direct Growth', 'Alpha', '100', '10,000', '12,500.50'],
      ['Total', '', '100', '10,000', '12,500.50'],
    ],
    'g.xlsx',
  );
  assert.deepStrictEqual([r.type, r.funds.length, r.funds[0].value, r.funds[0].cost], ['funds', 1, 12500.5, 10000]);
});

test('months left gives money owed, and the plan never spends the same rupee twice', async () => {
  assert.strictEqual(s.owedFrom(3200, 18, 18), 50152);
  const { data } = await once,
    pic = s.picture(data);
  s.fillFromPicture(data, pic);
  const plan = s.monthPlan({
    income: data.incomes.reduce((t, i) => t + i.amount, 0),
    leaks: data.leaks,
    expenses: data.expenses,
    emi: pic.emi,
    invest: pic.invest,
    cash: pic.cash,
    loans: s.loansNow(data.debts, '2026-12'),
  });
  assert.ok(Math.abs(plan.must + plan.emi + plan.invest + plan.safe + plan.goal - plan.short - plan.income) < 2);
  assert.strictEqual(plan.step.key, 'clear');
  assert.match(plan.step.loan.name, /HDFC/);
});

test('real Excel dates keep their day', () => {
  const ws = XLSX.utils.aoa_to_sheet(
    [
      ['Date', 'Narration', 'Debit', 'Credit', 'Balance'],
      [new Date(2026, 6, 1), 'A', 10, '', 90],
      [new Date(2026, 11, 31), 'B', 20, '', 70],
    ],
    { cellDates: true },
  );
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'x');
  const back = XLSX.read(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true, raw: true });
  const r = readRows(XLSX.utils.sheet_to_json(back.Sheets.x, { header: 1, raw: true, defval: '' }), 'x.xlsx');
  assert.deepStrictEqual(
    r.list.map(p => p.date),
    ['2026-07-01', '2026-12-31'],
  );
});

// Real layouts, invented people and numbers. Each row: [[x, text], ...], 14 points apart.
const page = rows =>
  rows.flatMap((row, i) => row.map(([x, s]) => ({ s, x, x1: x + s.length * 4, y: 40 + i * 14, h: 8 })));

test('CDSL statement: names over several lines, sold fund left out, total proved', () => {
  const pages = [
    page([
      [[40, 'Central Depository Services (India) Limited']],
      [[40, 'CONSOLIDATED ACCOUNT STATEMENT (CAS) FOR SECURITIES']],
      [[40, 'SOME BROKER PRIVATE LIMITED']],
      [
        [40, 'CDSL Demat Account'],
        [250, '0'],
        [400, '0.00'],
      ],
      [
        [40, 'Grand Total'],
        [400, '30,000.00'],
      ],
    ]),
    page([
      [[40, 'MUTUAL FUND UNITS HELD AS ON 30-09-2026']],
      [
        [40, 'Scheme Name'],
        [150, 'ISIN'],
      ],
      [
        [40, 'ABCD - Nilgiri Small'],
        [230, '12345678'],
      ],
      [
        [40, 'Cap Fund -'],
        [150, 'INF111K01AA1'],
        [290, 'DIRECT'],
        [330, '100.000'],
        [370, '200.00'],
        [420, '15,000.00'],
        [470, '20,000.00'],
        [530, '0'],
        [550, '.5'],
        [570, '0'],
        [590, '5,000.00'],
        [640, '33.33'],
      ],
      [
        [40, 'Direct Growth'],
        [230, '90/1'],
      ],
      [
        [40, 'X12 - Deccan Tax Fund'],
        [150, 'INF222K01BB2 9999999/11'],
        [330, '0'],
        [370, '50.00'],
        [420, '0.00'],
        [470, '0.00'],
      ],
      [[40, '117Z - Deccan Flexi']],
      [
        [40, 'Cap Fund - Direct INF333K01CC3'],
        [230, '87654321'],
        [330, '50.000'],
        [370, '200.0000'],
        [420, '12,000.00'],
        [470, '10,000.00'],
        [530, '0 .9'],
        [590, '-2,000.00'],
      ],
      [[40, 'Plan Growth']],
      [
        [40, 'Grand Total'],
        [420, '27,000.00'],
        [470, '30,000.00'],
      ],
    ]),
  ];
  const got = readPdf(pages, 'cas.pdf');
  assert.deepStrictEqual([got.type, got.adds, got.date], ['funds', true, '2026-09-30']);
  assert.deepStrictEqual(
    got.funds.map(f => [f.name, f.units, f.cost, f.value]),
    [
      ['Nilgiri Small Cap Fund - Direct Growth', 100, 15000, 20000],
      ['Deccan Flexi Cap Fund - Direct Plan Growth', 50, 12000, 10000],
    ],
  );
});

test('NPS statement: value, paid in, and schemes adding up; an unread one is never taken for bank payments', () => {
  const head = [
    [[40, 'NPS TRANSACTION STATEMENT']],
    [[40, 'Nov 01, 2026 To Nov 30, 2026']],
    [[40, 'NPS Transaction Statement for Tier I Account']],
  ];
  const got = readPdf(
    [
      page([
        ...head,
        [[40, 'Investment Summary']],
        [
          [40, '1,50,000.00'],
          [150, '20'],
          [220, '1,20,000.00'],
          [320, '0.00'],
          [400, '30,000.00'],
        ],
      ]),
      page([
        [
          [40, 'NPS TRUST- A/C ONE PENSION FUND'],
          [300, '1,00,000.00'],
          [400, '1,000.0000'],
          [500, '100.0000'],
        ],
        [
          [40, 'NPS TRUST- A/C ONE PENSION FUND'],
          [300, '50,000.00'],
          [400, '1,000.0000'],
          [500, '50.0000'],
        ],
      ]),
    ],
    'nps.pdf',
  );
  assert.deepStrictEqual(
    [got.adds, got.date, got.funds[0].name, got.funds[0].value, got.funds[0].cost],
    [true, '2026-11-30', 'NPS pension, Tier I', 150000, 120000],
  );
  assert.strictEqual(
    readPdf(
      [
        page([
          ...head,
          [
            [40, '01-11-2026'],
            [150, 'Something'],
            [300, '10.00'],
          ],
        ]),
      ],
      'nps.pdf',
    ).type,
    'unknown',
  );
});

test('SBI statement with balances only: bank balance and PPF, same file again changes nothing', () => {
  const got = readPdf(
    [
      page([
        [[40, 'As on 30-11-26']],
        [[40, 'TRANSACTION ACCOUNTS']],
        [
          [40, 'P'],
          [60, 'SINGLE'],
          [150, 'XXXXXXX4321'],
          [230, 'OPEN'],
          [270, 'INR'],
          [320, '1,250.50'],
          [400, '0.00'],
        ],
        [
          [40, 'PPF'],
          [150, 'XXXXXXX8765'],
          [230, '01-04-15'],
          [320, '75,000.00'],
          [400, '7.10'],
        ],
        [[40, 'Visit https://sbi.co.in']],
      ]),
    ],
    'sbi.pdf',
  );
  const data = parseData(JSON.stringify({ app: 'finance-app', incomes: [], debts: [] }));
  s.addStatement(data, got);
  s.addStatement(data, got);
  assert.deepStrictEqual(
    [data.accounts.length, data.accounts[0].balance, data.assets.length, data.assets[0].value],
    [1, 1250.5, 1, 75000],
  );
});

test('same-day payments printed out of order are put back, with no sign flipped', () => {
  const got = readRows(
    [
      ['Transaction Date', 'Transaction Remarks', 'Withdrawal Amount (INR)', 'Deposit Amount (INR)', 'Balance (INR)'],
      ['14,12,2026', 'UPI/A', '100.00', '0.0', '900.00'],
      ['15,12,2026', 'CMS/ ACME', '0.0', '50.00', '1,150.00'],
      ['15,12,2026', 'CMS/ ACME', '0.0', '200.00', '1,100.00'],
      ['16,12,2026', 'UPI/B', '150.00', '0.0', '1,000.00'],
    ],
    'OpTransactionHistory.xls',
  );
  assert.deepStrictEqual(
    [got.adds, got.bank, ...got.list.map(p => p.value)],
    [true, 'ICICI Bank', -100, 200, 50, -150],
  );
});

test('KFintech statement without ISIN or cost: cost worked out from its own lines, never read as bank payments', () => {
  const head = [
    [[40, 'Consolidated Account Statement']],
    [[40, '01-Jan-2020 To 30-Nov-2026']],
    [
      [40, 'Date'],
      [120, 'Transaction'],
      [300, 'Amount'],
      [360, 'Units'],
      [420, 'Price'],
      [480, 'Balance'],
    ],
  ];
  const deal = (d, t, a, u, p, b) => [
    [40, d],
    [120, t],
    [300, a],
    [360, u],
    [420, p],
    [480, b],
  ];
  const got = readPdf(
    [
      page([
        ...head,
        [
          [40, 'Folio No : 123'],
          [300, 'KYC : OK'],
        ],
        [
          [40, '777ABXYZ-Nilgiri Tax Fund - Direct Growth'],
          [400, 'Registrar : KFINTECH'],
        ],
        [
          [40, 'Opening Unit Balance'],
          [480, '0.000'],
        ],
        deal('01-Jan-2021', 'Systematic Investment (1)', '1,000.00', '100.000', '10.00', '100.000'),
        deal('02-Jan-2021', 'Systematic Investment Rejection (1)', '(1,000.00)', '(100.000)', '10.00', '0.000'),
        deal('01-Feb-2021', 'Purchase', '1,000.00', '100.000', '10.00', '100.000'),
        [
          [40, '01-Feb-2021'],
          [120, '*** Stamp Duty ***'],
          [300, '0.05'],
        ],
        deal('01-Mar-2021', 'Purchase', '4,000.00', '200.000', '20.00', '300.000'),
        deal('01-Apr-2021', 'Redemption', '(4,500.00)', '(150.000)', '30.00', '150.000'),
        [
          [40, 'Closing Unit Balance: 150.00001-Apr-2021'],
          [230, 'NAV on 30-NOV-2026 : INR 40.00'],
          [400, 'Valuation on 30-NOV-2026 : INR 6,000.00'],
        ],
        [
          [40, '888 CDXYZ-Deccan Fund - Direct Growth'],
          [400, 'Registrar : KFINTECH'],
        ],
        [
          [40, 'Opening Unit Balance'],
          [480, '5.000'],
        ],
        [
          [40, 'Closing Unit Balance: 5.000'],
          [230, 'NAV on 30-NOV-2026 : INR 10.00'],
          [400, 'Valuation on 30-NOV-2026 : INR 50.00'],
        ],
      ]),
    ],
    'kfin.pdf',
  );
  assert.deepStrictEqual([got.type, got.adds, got.date], ['funds', true, '2026-11-30']);
  assert.deepStrictEqual(
    got.funds.map(f => [f.name, f.units, f.cost, f.value]),
    [
      ['Nilgiri Tax Fund - Direct Growth', 150, 3000, 6000],
      ['Deccan Fund - Direct Growth', 5, 0, 50],
    ],
  );
});

// A real statement must never get into the repository. Each one here says on its face that it is made up.
test('every statement in the repository is an invented one', async t => {
  const root = `${__dirname}/..`;
  let names;
  try {
    names = execFileSync('git', ['ls-files', '-z'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).split('\0');
  } catch {
    return t.skip('not a git copy');
  }
  const money = names.filter(f => /\.(pdf|xlsx?|xlsm|ods|csv)$/i.test(f));
  for (const f of money) {
    assert.match(f, /^samples\/|^docs\/example-report\.pdf$/, 'a money file outside samples/');
    let bytes = readFileSync(`${root}/${f}`);
    if (f.endsWith('.pdf')) {
      assert.match((await pagesOf(bytes))[0].map(i => i.s).join(' '), /SAMPLE FOR PRACTICE|made-up family/, f);
      continue;
    }
    if (f.startsWith('samples/locked/')) bytes = await openExcel(new Uint8Array(bytes), 'demo123');
    const book = XLSX.read(bytes, { raw: true });
    assert.match(XLSX.utils.sheet_to_csv(book.Sheets[book.SheetNames[0]]).slice(0, 80), /^SAMPLE FOR PRACTICE/, f);
  }
  assert.ok(!names.length || !names[0] || money.length > 12, 'the practice files are missing');
});
