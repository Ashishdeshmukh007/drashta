// Makes the practice files: one invented busy family, six months, in the shapes real banks use.
// Run: node samples/make.js   (needs Google Chrome and qpdf). truth.json is what the app should find.
const { writeFileSync, mkdtempSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const path = require('node:path');
global.window = undefined;
const XLSX = require('../src/vendor/xlsx.js');
const out = f => path.join(__dirname, f);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => Math.round((a + rnd() * (b - a)) * 100) / 100;
const whole = (a, b) => Math.round(between(a, b) / 10) * 10;
const pick = l => l[Math.floor(rnd() * l.length)];
const two = n => String(n).padStart(2, '0');
const ref = () => String(Math.floor(1e11 + rnd() * 8e11));
const truth = { income: 0, spend: 0, emi: 0, invest: 0, own: 0, byAccount: {} };

const books = { hdfc: [], icici: [], sbi: [], hcard: [], acard: [] };
// what: income, spend, emi, invest, own
const put = (book, d, text, v, what) => {
  if (d > '2026-12-24') return;
  books[book].push({ d, text, v });
  truth[what] += what === 'own' ? Math.abs(v) : what === 'income' ? v : -v;
};
const upi = (who, handle) => `UPI-${who}-${handle}-HDFC0000${Math.floor(100 + rnd() * 899)}-${ref()}-PAYMENT`;
const slash = (who, handle) => `UPI/${ref()}/${who}/${handle}/Payment`;

for (const m of [7, 8, 9, 10, 11, 12]) {
  const D = n => `2026-${two(m)}-${two(n)}`;
  // HDFC: salary account
  put(
    'hdfc',
    D(1),
    `NEFT CR-CITI0000004-ORION TECHWORKS PVT LTD-SALARY ${two(m)} 2026-CITIN${ref()}`,
    185000,
    'income',
  );
  const own = ref();
  put('hdfc', D(2), `UPI-ROHAN MEHTA-rohanm@sbi-SBIN0001234-${own}-HOME ACCOUNT`, -78000, 'own');
  put('sbi', D(2), `BY TRANSFER-UPI/CR/${own}/ROHAN ME/HDFC/rohanm@sbi/HOME-`, 78000, 'own');
  put('hdfc', D(5), `ACH D- HDFC BANK CAR LOAN EMI-${ref()}`, -14200, 'emi');
  put('hdfc', D(7), `ACH D- BAJAJ FINANCE LTD-P4X0PLN${ref().slice(0, 7)}`, -11650, 'emi');
  put('hdfc', D(10), `ACH D- INDIAN CLEARING CORP-SIP${ref().slice(0, 9)}`, -32000, 'invest');
  put('hdfc', D(3), upi('GREEN ACRES SOCIETY', 'greenacres@hdfcbank'), -4800, 'spend');
  put('hdfc', D(18), `IB BILLPAY DR-HDFCCC-4XXXXXXXXXXX7788 CREDIT CARD`, -18000, 'own');
  put('hcard', D(18), 'AUTOPAY PAYMENT RECEIVED, THANK YOU', 18000, 'own');
  put('hdfc', D(6), `ATW-512345XXXXXX4455-S1AWPU12-PUNE CASH`, -8000, 'spend');
  for (let i = 0; i < 9; i++)
    put(
      'hdfc',
      D((whole(20, 280) / 10) | 0 || 1),
      upi(
        ...pick([
          ['RK STORES', 'rkstores@ybl'],
          ['BLINKIT', 'blinkit@icici'],
          ['SHREE DAIRY', 'q29118830@ybl'],
          ['RAJU VEGETABLES', 'paytmqr81@paytm'],
          ['MAULI ENTERPRISES', 'q88120031@ybl'],
        ]),
      ),
      -between(140, 1450),
      'spend',
    );
  for (let i = 0; i < 4; i++)
    put(
      'hdfc',
      D(1 + Math.floor(rnd() * 27)),
      upi(
        ...pick([
          ['ZOMATO', 'zomato@hdfcbank'],
          ['SWIGGY', 'swiggy@axb'],
        ]),
      ),
      -between(230, 980),
      'spend',
    );
  put('hdfc', D(4), upi('LAXMI BAI', 'laxmi88@oksbi'), -6500, 'spend');
  if (m === 8) put('hdfc', D(21), 'ACH D- LIC OF INDIA-PREMIUM 883XXXX21', -48200, 'spend');
  if (m === 9) put('hdfc', D(12), 'ACH RETURN CHARGES 100926-MIR2625', -590, 'spend');
  if (m === 10) put('hdfc', D(1), 'CREDIT INTEREST CAPITALISED', 612, 'income');
  // ICICI: consulting, rent, dividends. Money piles up here.
  put('icici', D(8), `NEFT-N${ref()}-KAVERI STUDIO LLP-INVOICE ${m}`, whole(38000, 72000), 'income');
  if (m % 2) put('icici', D(19), `NEFT-N${ref()}-BLUEPEAK LABS PVT LTD-CONSULTING`, whole(18000, 34000), 'income');
  put('icici', D(5), slash('AMIT SHINDE', 'amits@okaxis') + ' FLAT RENT', 22000, 'income');
  put('icici', D(6), `ACH/LIC HFL/HOME LOAN/${ref()}`, -21400, 'emi');
  put('icici', D(20), 'CC BillPay AXIS CREDIT CARD', 0, 'own');
  if (m === 7 || m === 10) put('icici', D(9), 'FD INTEREST PAID 0021XXXX98', 9800, 'income');
  if (m === 8 || m === 11) put('icici', D(26), 'ACH C- TATA STEEL LTD-DIVIDEND', 2380, 'income');
  if (m === 9 || m === 12) put('icici', D(14), 'BIL/ONL/INCOME TAX ADVANCE TAX/CBDT', -25000, 'spend');
  put('icici', D(12), slash('FATHER SURESH M', 'suresh@okicici') + ' PARENTS', -15000, 'spend');
  // SBI: joint home account
  put('sbi', D(5), 'TO TRANSFER-SBI HOME LOAN EMI 4xxxxxx210-', -46350, 'emi');
  put('sbi', D(6), `BY TRANSFER-UPI/CR/${ref()}/NEHA RAO/YESB/TUITION FEES-`, 18000, 'income');
  put('sbi', D(9), `TO TRANSFER-UPI/DR/${ref()}/MSEDCL/HDFC/ELECTRICITY-`, -whole(2100, 3900), 'spend');
  put('sbi', D(11), `TO TRANSFER-UPI/DR/${ref()}/AIRTEL/UTIB/BROADBAND-`, -1178.82, 'spend');
  put('sbi', D(15), 'TO TRANSFER-MUTHOOT FINANCE GOLD LOAN INT-', -4500, 'emi');
  if (m === 7 || m === 10) put('sbi', D(10), 'TO TRANSFER-INB SUNRISE PUBLIC SCHOOL TERM FEES-', -42000, 'spend');
  if (m === 9) put('sbi', D(17), 'TO TRANSFER-INB STAR HEALTH INSURANCE-', -31500, 'spend');
  for (let i = 0; i < 5; i++)
    put(
      'sbi',
      D(1 + Math.floor(rnd() * 27)),
      `TO TRANSFER-UPI/DR/${ref()}/${pick(['DMART', 'APOLLO PHARMACY', 'HP PETROL PUMP', 'HP PETROL PUMP'])}/YESB/pay-`,
      -between(350, 3200),
      'spend',
    );
  // HDFC card: never fully paid, so interest runs. December is a careful month: Home then has something left to show.
  const sub = (n, d, v) => put('hcard', D(d), n, -v, 'spend'),
    treat = m === 12 ? 0.3 : 1,
    some = (a, b) => Math.round(between(a, b) * treat * 100) / 100;
  sub('NETFLIX.COM MUMBAI', 4, m < 10 ? 499 : 649);
  sub('SPOTIFY SI MUMBAI', 6, 179);
  sub('AMAZON PRIME VIDEO', 8, 299);
  sub('HOTSTAR MUMBAI', 9, 299);
  sub('CULT FIT GYM MEMBERSHIP', 11, 1499);
  sub('APPLE.COM/BILL ICLOUD', 13, 219);
  for (let i = 0; i < 5; i++)
    sub(
      pick(['AMAZON PAY INDIA', 'FLIPKART INTERNET', 'MYNTRA DESIGNS', 'CROMA PUNE', 'DECATHLON BANER']),
      1 + Math.floor(rnd() * 14),
      some(600, 4200),
    );
  for (let i = 0; i < 6; i++)
    sub(
      pick(['SWIGGY BANGALORE', 'ZOMATO GURGAON', 'BARBEQUE NATION PUNE', 'UBER INDIA', 'BOOKMYSHOW']),
      1 + Math.floor(rnd() * 14),
      some(280, 1700),
    );
  if (m === 11) {
    sub('CROMA PUNE', 12, 2499);
    sub('CROMA PUNE', 12, 2499);
    put('hcard', D(14), 'REFUND AMAZON PAY INDIA', 1899, 'spend');
  }
  sub('FINANCE CHARGES', 15, whole(4300, 4900));
  sub('IGST ON FINANCE CHARGES', 15, 820);
  // Axis card: paid in full every month
  for (let i = 0; i < 6; i++)
    put(
      'acard',
      D(1 + Math.floor(rnd() * 17)),
      pick(['SHELL PETROL PUNE', 'INDIAN OIL BANER', 'BIGBASKET', 'MAKEMYTRIP', 'WESTSIDE PUNE', 'PVR INOX']),
      -between(400, 3600),
      'spend',
    );
}
// Axis bill: the exact amount bought up to the 18th, paid from ICICI on the 20th.
for (const m of [7, 8, 9, 10, 11, 12]) {
  const bill =
    Math.round(books.acard.filter(x => x.d.slice(5, 7) === two(m) && x.v < 0).reduce((s, x) => s - x.v, 0) * 100) / 100;
  const row = books.icici.find(x => x.d === `2026-${two(m)}-20` && x.v === 0);
  row.v = -bill;
  books.acard.push({ d: `2026-${two(m)}-21`, text: 'NEFT PAYMENT RECEIVED', v: bill });
  truth.own += 2 * bill;
}
const open = { hdfc: 61240.5, icici: 148300, sbi: 39850.25, hcard: -138000, acard: 0 };
const fmt = n => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
for (const [k, list] of Object.entries(books)) {
  list.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  let b = open[k];
  list.forEach(x => {
    b = Math.round((b + x.v) * 100) / 100;
    x.b = b;
  });
  truth.byAccount[k] = { payments: list.length, close: b };
}
const dmy = (d, s = '/', y2 = false) => {
  const [y, m, x] = d.split('-');
  return [x, m, y2 ? y.slice(2) : y].join(s);
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pdf(name, body, css, password) {
  const dir = mkdtempSync(path.join(tmpdir(), 'fa-'));
  const html = path.join(dir, 'x.html'),
    raw = path.join(dir, 'x.pdf');
  writeFileSync(
    html,
    `<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:12mm 9mm}body{font:8px Arial}table{width:100%;border-collapse:collapse}td,th{padding:2px 4px;vertical-align:top;text-align:left}.r{text-align:right}${css}</style><p style="color:#b00">SAMPLE FOR PRACTICE. INVENTED PEOPLE AND NUMBERS. NOT A REAL STATEMENT.</p>${body}`,
  );
  execFileSync(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    [
      '--headless',
      '--disable-gpu',
      '--no-pdf-header-footer',
      `--user-data-dir=${dir}/p`,
      `--print-to-pdf=${raw}`,
      'file://' + html,
    ],
    { stdio: 'ignore', timeout: 60000 },
  );
  execFileSync('qpdf', password ? ['--encrypt', password, password, '256', '--', raw, out(name)] : [raw, out(name)]);
}
// 1. HDFC-style PDF: two amount columns, wrapped descriptions, locked
pdf(
  '1 HDFC salary account (password demo123).pdf',
  `<h3>HDFC BANK</h3><p>MR ROHAN MEHTA<br>Account No : 50100123454455 &nbsp; Branch : BANER</p><p>Statement From : 01/07/2026 To : 24/12/2026</p>
<table><thead><tr><th>Date</th><th style="width:38%">Narration</th><th>Chq./Ref.No.</th><th>Value Dt</th><th class=r>Withdrawal Amt.</th><th class=r>Deposit Amt.</th><th class=r>Closing Balance</th></tr></thead>
${books.hdfc.map(x => `<tr><td>${dmy(x.d, '/', true)}</td><td style="word-break:break-all">${x.text}</td><td>0000${ref()}</td><td>${dmy(x.d, '/', true)}</td><td class=r>${x.v < 0 ? fmt(-x.v) : ''}</td><td class=r>${x.v > 0 ? fmt(x.v) : ''}</td><td class=r>${fmt(x.b)}</td></tr>`).join('')}</table><p>STATEMENT SUMMARY :- Opening Balance ${fmt(open.hdfc)}</p>`,
  '',
  'demo123',
);
// 2. ICICI-style old Excel file
const sheet = [
  ['SAMPLE FOR PRACTICE. NOT A REAL STATEMENT.'],
  ['ICICI Bank'],
  ['Account Number', '000401529912 ( INR ) - ROHAN MEHTA'],
  ['Transaction Period', 'From 01/07/2026 To 24/12/2026'],
  [],
  [
    'S No.',
    'Value Date',
    'Transaction Date',
    'Cheque Number',
    'Transaction Remarks',
    'Withdrawal Amount (INR )',
    'Deposit Amount (INR )',
    'Balance (INR )',
  ],
  ...books.icici.map((x, i) => [i + 1, dmy(x.d), dmy(x.d), '-', x.text, x.v < 0 ? -x.v : 0, x.v > 0 ? x.v : 0, x.b]),
];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheet), 'OpTransactionHistory');
writeFileSync(out('2 ICICI business account.xls'), XLSX.write(wb, { type: 'buffer', bookType: 'biff8' }));
// 3. SBI-style CSV, newest first
const q = s => `"${s}"`;
writeFileSync(
  out('3 SBI home account.csv'),
  [
    'SAMPLE FOR PRACTICE. NOT A REAL STATEMENT.',
    'State Bank of India',
    'Account Number,_00000031234567890',
    'Start Date,1 Jul 2026',
    'End Date,24 Dec 2026',
    '',
    'Txn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance',
    ...[...books.sbi].reverse().map(x => {
      const [y, m, d] = x.d.split('-'),
        n = `${+d} ${MON[m - 1]} ${y}`;
      return [n, n, q(x.text), '', x.v < 0 ? q(fmt(-x.v)) : '', x.v > 0 ? q(fmt(x.v)) : '', q(fmt(x.b))].join(',');
    }),
  ].join('\r\n'),
);
// 4. Card PDF, one per month, one amount column with Cr. December is not out yet.
for (const m of [7, 8, 9, 10, 11, 12]) {
  const from = `2026-${two(m - 1)}-16`,
    to = `2026-${two(m)}-15`,
    rows = books.hcard.filter(x => x.d >= from && x.d <= to),
    due = -(rows.at(-1)?.b ?? 0);
  pdf(
    `4 HDFC credit card ${MON[m - 1]} 2026.pdf`,
    `<h3>HDFC Bank Credit Card Statement</h3><p>Name : ROHAN MEHTA</p><p>Card No: 4386 28XX XXXX 7788</p><p>Billing Period ${dmy(from)} - ${dmy(to)}</p>
<table><tr><th>Payment Due Date</th><th>Total Dues</th><th>Minimum Amount Due</th></tr><tr><td>${dmy(`2026-${two(m)}-28`)}</td><td>see below</td><td></td></tr></table><p>Total Amount Due : ${fmt(due)}</p><p>Minimum Amount Due : ${fmt(due * 0.05)}</p>
<h4>Domestic Transactions</h4><table><thead><tr><th>Date</th><th style="width:60%">Transaction Description</th><th class=r>Amount (in Rs.)</th></tr></thead>${rows.map(x => `<tr><td>${dmy(x.d)}</td><td>${x.text}</td><td class=r>${fmt(Math.abs(x.v))}${x.v > 0 ? ' Cr' : ''}</td></tr>`).join('')}</table>`,
    'table{margin:6px 0}',
  );
}
// 5. Axis-style card CSV with a Dr/Cr column
writeFileSync(
  out('5 Axis credit card.csv'),
  [
    'SAMPLE FOR PRACTICE. NOT A REAL STATEMENT.',
    'Axis Bank Credit Card Statement',
    'Card Number,5305XXXXXXXX9021',
    'Statement Period,01/07/2026 to 24/12/2026',
    'Total Amount Due,0.00',
    '',
    'Transaction Date,Transaction Details,Amount (INR),Debit/Credit',
    ...books.acard.map(x =>
      [dmy(x.d, '-'), q(x.text), Math.abs(x.v).toFixed(2), x.v < 0 ? 'Debit' : 'Credit'].join(','),
    ),
  ].join('\n'),
);
// 6. All mutual funds: CAMS + KFintech detailed layout, locked
const funds = [
  ['Sahyadri Mutual Fund', 'SFLG', 'Sahyadri Flexi Cap Fund - Regular Plan - Growth', 4210.332, 98.4412, 268000],
  ['Sahyadri Mutual Fund', 'SLCR', 'Sahyadri Large Cap Fund - Regular Plan - Growth', 3120.5, 71.2045, 171000],
  ['Nilgiri Mutual Fund', 'NBLU', 'Nilgiri Bluechip Fund - Regular Plan - Growth', 2210.118, 88.9, 150000],
  ['Nilgiri Mutual Fund', 'NTOP', 'Nilgiri Top 100 Fund - Direct Plan - Growth', 905.44, 132.75, 96000],
  ['Nilgiri Mutual Fund', 'NELS', 'Nilgiri ELSS Tax Saver Fund - Direct Plan - Growth', 1502.7, 64.31, 75000],
  ['Deccan Mutual Fund', 'DMID', 'Deccan Mid Cap Fund - Direct Plan - Growth', 1880.25, 102.6, 140000],
  ['Deccan Mutual Fund', 'DN50', 'Deccan Nifty 50 Index Fund - Direct Plan - Growth', 720.9, 214.05, 128000],
  ['Deccan Mutual Fund', 'DLIQ', 'Deccan Liquid Fund - Direct Plan - Growth', 24.115, 2911.4521, 66000],
  ['Deccan Mutual Fund', 'DOLD', 'Deccan Pharma Fund - Direct Plan - Growth', 0, 41.2, 0],
];
truth.funds = {
  count: 8,
  value: Math.round(funds.reduce((s, f) => s + Math.round(f[3] * f[4] * 100) / 100, 0) * 100) / 100,
  cost: funds.reduce((s, f) => s + f[5], 0),
};
let house = '';
pdf(
  '6 All mutual funds CAS (password demo123).pdf',
  `<h3>Consolidated Account Statement</h3><p>01-Jan-2015 To 24-Dec-2026</p><p>Email Id: rohan@example.com</p>${funds
    .map((f, i) => {
      const top = f[0] === house ? '' : `<h4>${(house = f[0])}</h4>`,
        v = Math.round(f[3] * f[4] * 100) / 100;
      return `${top}<p>Folio No: 9123456${i} / 0 &nbsp; PAN: ABCDE1234F &nbsp; KYC: OK</p><p>${f[1]}-${f[2]} - ISIN: INF${100 + i}K01${two(i)}A${i} (Advisor: ARN-0000) &nbsp;&nbsp;&nbsp; Registrar : CAMS</p>
<table><tr><th>Date</th><th style="width:45%">Transaction</th><th class=r>Amount</th><th class=r>Units</th><th class=r>Price</th><th class=r>Unit Balance</th></tr><tr><td>10-Dec-2026</td><td>SIP Purchase</td><td class=r>4,000.00</td><td class=r>41.200</td><td class=r>97.09</td><td class=r>${f[3].toLocaleString('en-IN', { minimumFractionDigits: 3 })}</td></tr></table>
<p style="white-space:pre">Closing Unit Balance: ${f[3].toLocaleString('en-IN', { minimumFractionDigits: 3 })}      NAV on 24-Dec-2026: INR ${f[4].toLocaleString('en-IN', { minimumFractionDigits: 4 })}      Total Cost Value: ${fmt(f[5])}      Market Value on 24-Dec-2026: INR ${fmt(v)}</p>`;
    })
    .join('')}`,
  '',
  'demo123',
);
writeFileSync(out('truth.json'), JSON.stringify(truth, null, 1));
console.log(truth);
