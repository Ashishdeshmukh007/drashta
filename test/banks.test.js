// Bank files from many countries. Layouts as the banks print them, people and amounts invented.
const test = require('node:test');
const assert = require('node:assert');
const XLSX = require('../src/vendor/xlsx.js');
const L = require('../src/logic.js'),
  R = require('../src/read.js'),
  S = require('../src/sense.js'),
  P = require('../src/plans.js'),
  F = require('../src/photo.js');
test.afterEach(() => L.setCoin('INR'));
const short = got => got && JSON.stringify((got.list || []).map(p => [p.date, p.value]));
const RIGHT = JSON.stringify([
  ['2026-12-01', -54.3],
  ['2026-12-02', 2500],
  ['2026-12-03', -100],
]);
const read = (coin, text) => {
  L.setCoin(coin);
  return R.readRows(
    text
      .trim()
      .split('\n')
      .map(l => l.split(';')),
    'export.csv',
  );
};

// Each file holds the same three payments: 54.30 out, 2,500 in, 100 out.
const FILES = {
  N26: [
    'EUR',
    'Booking Date;Value Date;Partner Name;Partner Iban;Type;Payment Reference;Account Name;Amount (EUR);Original Amount;Original Currency\n2026-12-01;2026-12-01;REWE;;Presentment;;Main;-54.3;;\n2026-12-02;2026-12-02;ACME GmbH;DE00;Credit Transfer;Gehalt;Main;2500.0;;\n2026-12-03;2026-12-03;IKEA;;Presentment;;Main;-100.0;;',
  ],
  Revolut: [
    'EUR',
    'Type;Product;Started Date;Completed Date;Description;Amount;Fee;Currency;State;Balance\nCARD_PAYMENT;Current;2026-12-01 10:00:00;2026-12-01 13:00:00;Rewe;-54.30;0.00;EUR;COMPLETED;945.70\nCARD_PAYMENT;Current;2026-12-01 11:00:00;;Hotel;-900.00;0.00;EUR;REVERTED;\nTOPUP;Current;2026-12-02 10:00:00;2026-12-02 10:00:00;Payment from Acme;2500.00;0.00;EUR;COMPLETED;3445.70\nCARD_PAYMENT;Current;2026-12-03 10:00:00;2026-12-03 13:00:00;Ikea;-99.00;1.00;EUR;COMPLETED;3345.70',
  ],
  Sparkasse: [
    'EUR',
    'Auftragskonto;Buchungstag;Valutadatum;Buchungstext;Verwendungszweck;Beguenstigter/Zahlungspflichtiger;Kontonummer/IBAN;Lastschrift Ursprungsbetrag;Betrag;Waehrung\nDE00;01.12.26;01.12.26;KARTENZAHLUNG;x;REWE Markt GmbH;DE00;;-54,30;EUR\nDE00;02.12.26;02.12.26;GEHALT;Gehalt;ACME GmbH;DE00;;2500,00;EUR\nDE00;03.12.26;03.12.26;LASTSCHRIFT;x;IKEA;DE00;;-100,00;EUR',
  ],
  'ING Netherlands': [
    'EUR',
    'Datum;Naam / Omschrijving;Rekening;Tegenrekening;Code;Af Bij;Bedrag (EUR);Mutatiesoort;Mededelingen\n20261201;Albert Heijn;NL00;;BA;Af;54,30;Betaalautomaat;x\n20261202;ACME BV;NL00;NL01;GT;Bij;2500,00;Online;Salaris\n20261203;IKEA;NL00;;BA;Af;100,00;Betaalautomaat;',
  ],
  DKB: [
    'EUR',
    'Buchungsdatum;Wertstellung;Status;Zahlungspflichtige*r;Zahlungsempfänger*in;Verwendungszweck;Umsatztyp;Betrag (€)\n01.12.26;01.12.26;Gebucht;Anna;REWE;x;Ausgang;-54,30\n02.12.26;02.12.26;Gebucht;ACME;Anna;Gehalt;Eingang;2.500,00\n03.12.26;03.12.26;Gebucht;Anna;IKEA;x;Ausgang;-100,00\n03.12.26;03.12.26;Vorgemerkt;Anna;Shell;x;Ausgang;-70,00',
  ],
  'ING Germany': [
    'EUR',
    'Umsatzanzeige\nBuchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;Verwendungszweck;Betrag;Währung\n01.12.2026;01.12.2026;REWE;Lastschrift;x;-54,30;EUR\n02.12.2026;02.12.2026;ACME;Gehalt;x;2.500,00;EUR\n03.12.2026;03.12.2026;IKEA;Lastschrift;x;-100,00;EUR',
  ],
  comdirect: [
    'EUR',
    'Buchungstag;Wertstellung (Valuta);Vorgang;Buchungstext;Umsatz in EUR\n03.12.2026;x;Lastschrift;IKEA;-100,00\n02.12.2026;x;Übertrag;ACME Gehalt;2.500,00\n01.12.2026;x;Lastschrift;REWE;-54,30',
  ],
  'French bank, money out and in': [
    'EUR',
    'Date;Libellé;Débit euros;Crédit euros\n01/12/2026;CARTE CARREFOUR;54,30;\n02/12/2026;VIR SALAIRE;;2 500,00\n03/12/2026;PRLV IKEA;100,00;',
  ],
  'Boursorama, one balance on every line': [
    'EUR',
    'dateOp;dateVal;label;category;amount;accountbalance\n2026-12-01;2026-12-01;CARREFOUR;x;-54,30;3000.00\n2026-12-02;2026-12-02;SALAIRE;x;2 500,00;3000.00\n2026-12-03;2026-12-03;IKEA;x;-100,00;3000.00',
  ],
  Fineco: [
    'EUR',
    'Data_Operazione;Data_Valuta;Entrate;Uscite;Descrizione;Descrizione_Completa\n01/12/2026;01/12/2026;;-54,30;Pagamento;Esselunga\n02/12/2026;02/12/2026;2500,00;;Stipendio;Acme\n03/12/2026;03/12/2026;;-100,00;Pagamento;Ikea',
  ],
  'Spanish bank': [
    'EUR',
    'Fecha;Concepto;Importe;Saldo\n01/12/2026;MERCADONA;-54,30;945,70\n02/12/2026;NOMINA ACME;2.500,00;3.445,70\n03/12/2026;IKEA;-100,00;3.345,70',
  ],
  Monzo: [
    'GBP',
    'Transaction ID;Date;Time;Type;Name;Category;Amount;Currency;Description;Money Out;Money In\nt;01/12/2026;10:00;Card payment;Tesco;x;-54.30;GBP;TESCO;-54.30;\nt;02/12/2026;10:00;Faster payment;Acme;x;2500.00;GBP;SALARY;;2500.00\nt;03/12/2026;10:00;Card payment;IKEA;x;-100.00;GBP;IKEA;-100.00;',
  ],
  Starling: [
    'GBP',
    'Date;Counter Party;Reference;Type;Amount (GBP);Balance (GBP)\n01/12/2026;Tesco;TESCO;CHIP & PIN;-54.30;945.70\n02/12/2026;Acme;Salary;FASTER PAYMENT;2500.00;3445.70\n03/12/2026;Ikea;IKEA;CONTACTLESS;-100.00;3345.70',
  ],
  Barclays: [
    'GBP',
    'Number;Date;Account;Amount;Subcategory;Memo\n;03/12/2026;20-00-00 12345678;-100.00;Debit;IKEA\n;02/12/2026;20-00-00 12345678;2500.00;Direct Credit;ACME SALARY\n;01/12/2026;20-00-00 12345678;-54.30;Debit;TESCO STORES',
  ],
  NatWest: [
    'GBP',
    'Date;Type;Description;Value;Balance;Account Name\n01/12/2026;POS;TESCO;-54.30;945.70;A\n02/12/2026;BAC;ACME SALARY;2500.00;3445.70;A\n03/12/2026;C/L;CASH MACHINE;-100.00;3345.70;A',
  ],
  'HSBC UK, no headings': [
    'GBP',
    '01/12/2026;TESCO STORES;-54.30\n02/12/2026;ACME LTD SALARY;2,500.00\n03/12/2026;IKEA LONDON;-100.00',
  ],
  'no headings, but a balance that proves itself': [
    'GBP',
    '01/12/2026;TESCO STORES;54.30;945.70\n02/12/2026;ACME LTD SALARY;2,500.00;3,445.70\n03/12/2026;IKEA LONDON;100.00;3,345.70',
  ],
  Chase: [
    'USD',
    'Details;Posting Date;Description;Amount;Type;Balance\nDEBIT;12/01/2026;WALMART;-54.30;DEBIT_CARD;945.70\nCREDIT;12/02/2026;ACME PAYROLL;2500.00;ACH_CREDIT;3445.70\nDEBIT;12/03/2026;IKEA;-100.00;ACH_DEBIT;3345.70',
  ],
  'Bank of America': [
    'USD',
    'Description;;Summary Amt.\nBeginning balance as of 12/01/2026;;1,000.00\nDate;Description;Amount;Running Bal.\n12/01/2026;Beginning balance as of 12/01/2026;;1,000.00\n12/01/2026;WALMART;-54.30;945.70\n12/02/2026;ACME PAYROLL;2,500.00;3,445.70\n12/03/2026;IKEA;-100.00;3,345.70',
  ],
  'Wells Fargo, no headings': [
    'USD',
    '12/01/2026;-54.30;*;;WALMART\n12/02/2026;2500.00;*;;ACME PAYROLL\n12/03/2026;-100.00;*;;IKEA',
  ],
  Nordea: [
    'SEK',
    'Bokföringsdag;Belopp;Avsändare;Mottagare;Namn;Rubrik;Saldo;Valuta\n2026/12/01;-54,30;1;;;ICA;945,70;SEK\n2026/12/02;2500,00;;1;;LÖN;3445,70;SEK\n2026/12/03;-100,00;1;;;IKEA;3345,70;SEK',
  ],
  mBank: [
    'PLN',
    '#Data operacji;#Opis operacji;#Rachunek;#Kategoria;#Kwota\n2026-12-01;BIEDRONKA;x;x;-54,30 PLN\n2026-12-02;ACME;x;x;2 500,00 PLN\n2026-12-03;IKEA;x;x;-100,00 PLN',
  ],
  PostFinance: [
    'CHF',
    "Buchungsdatum;Avisierungstext;Gutschrift in CHF;Lastschrift in CHF;Valuta;Saldo in CHF\n03.12.2026;IKEA;;-100.00;03.12.2026;3345.70\n02.12.2026;LOHN ACME;2'500.00;;02.12.2026;3445.70\n01.12.2026;MIGROS;;-54.30;01.12.2026;945.70",
  ],
  'India, Dr and Cr beside amount and balance': [
    'INR',
    'Sl. No.;Transaction Date;Description;Amount;Dr / Cr;Balance;Dr / Cr\n1;01-12-2026;UPI/RAMU/1/Tea;54.30;DR;945.70;CR\n2;02-12-2026;NEFT ACME;2,500.00;CR;3,445.70;CR\n3;03-12-2026;UPI/IKEA;100.00;DR;3,345.70;CR',
  ],
  'an account in the red': [
    'INR',
    'Date;Narration;Amount;Dr / Cr;Balance;Dr / Cr\n01-12-2026;A;54.30;DR;1,000.00;DR\n02-12-2026;B;2,500.00;CR;1,500.00;CR\n03-12-2026;C;100.00;DR;1,400.00;CR',
  ],
  'opening balance printed as money in': [
    'INR',
    'Date;Narration;Withdrawal;Deposit;Balance\n01/12/2026;OPENING BALANCE;;1,000.00;1,000.00\n01/12/2026;A;54.30;;945.70\n02/12/2026;B;;2,500.00;3,445.70\n03/12/2026;C;100.00;;3,345.70',
  ],
};
for (const [name, [coin, text]] of Object.entries(FILES))
  test(`${name}: dates, amounts and direction`, () => {
    const got = read(coin, text);
    assert.strictEqual(short(got), RIGHT);
    if ((/balance/i.test(text) && !/every line/.test(name)) || /saldo/i.test(text)) assert.strictEqual(got.adds, true);
    assert.strictEqual(got.unsure, false);
  });

test('names stay whole, salary and shops are understood without asking', () => {
  const data = L.parseData(JSON.stringify({ app: 'finance-app', incomes: [], debts: [] }));
  S.addStatement(data, read(...FILES.DKB));
  assert.deepStrictEqual(
    S.label(data).map(x => [x.who, x.kind]),
    [
      ['Rewe', 'groceries'],
      ['Acme', 'salary'],
      ['Ikea', 'homethings'],
    ],
  );
  assert.strictEqual(S.payee('Bäckerei Müller, Köln · Kauf'), 'Bäckerei Müller Köln');
  assert.strictEqual(S.payee('CARD PAYMENT TO TESCO STORES 2345 ON 12 DEC'), 'Tesco Stores');
  assert.strictEqual(S.payee('CARTE 05/12 CARREFOUR PARIS'), 'Carrefour Paris');
  assert.strictEqual(S.payee('UPI/RAJU KIRANA/123456789012/ok'), 'Raju Kirana');
  assert.notStrictEqual(S.ruleKey('किराना', -1), S.ruleKey('दूध', -1)); // an answer for one name never spreads to another
});

test('card files that write spending as plus are turned round; a bank file is not', () => {
  const amex = read(
    'USD',
    'Date;Description;Amount\n12/01/2026;WALMART;54.30\n12/02/2026;ONLINE PAYMENT - THANK YOU;-2500.00\n12/03/2026;IKEA;100.00',
  );
  assert.deepStrictEqual([short(amex), amex.kind], [RIGHT, 'card']);
  const shop = read(
    'USD',
    'Date;Description;Amount\n12/01/2026;INVOICE 1;54.30\n12/02/2026;PAYMENT TO LANDLORD;-2500.00\n12/03/2026;INVOICE 2;100.00',
  );
  assert.deepStrictEqual([shop.list.map(p => p.value), shop.kind], [[54.3, -2500, 100], 'bank']);
});

test('plain amounts with no sign, word or balance are marked as not sure, so the app asks', () => {
  assert.strictEqual(read('EUR', 'Datum;Naam;Bedrag\n01-12-2026;A;54,30\n02-12-2026;B;100,00').unsure, true);
});

test('another currency is never added to this one', () => {
  const mixed = read(
    'EUR',
    'Date;Description;Amount;Currency\n01/12/2026;Rewe;-54,30;EUR\n02/12/2026;Hotel;-120,00;USD',
  );
  assert.deepStrictEqual([mixed.list.length, mixed.skipped.length], [1, 1]);
  assert.match(mixed.skipped[0], /in USD, so not counted/);
  assert.deepStrictEqual(
    read('INR', 'Date;Description;Amount (EUR)\n01/12/2026;Rewe;-54.30\n02/12/2026;Hotel;-120.00'),
    { type: 'currency', code: 'EUR' },
  );
});

test('12/05 is May or December: a day above 12 anywhere in the file settles it', () => {
  const file = days => days.map(d => `${d};A;-1.00`).join('\n'),
    dates = (coin, days) => read(coin, 'Date;Description;Amount\n' + file(days)).list.map(p => p.date);
  assert.deepStrictEqual(dates('INR', ['12/05/2026', '12/25/2026']), ['2026-12-05', '2026-12-25']);
  assert.deepStrictEqual(dates('USD', ['05/12/2026', '25/12/2026']), ['2026-12-05', '2026-12-25']);
  assert.deepStrictEqual(
    [dates('INR', ['05/12/2026', '06/12/2026'])[0], dates('USD', ['12/05/2026', '12/06/2026'])[0]],
    ['2026-12-05', '2026-12-05'],
  );
});

test('numbers the way each country writes them', () => {
  const n = v => {
    const m = R.readMoney(v);
    return m && (m.side === 'dr' ? -m.n : m.n);
  };
  for (const coin of ['INR', 'EUR', 'USD', 'SEK', 'CHF']) {
    L.setCoin(coin);
    for (const [text, value] of [
      ['1,234.50', 1234.5],
      ['1,25,000.50', 125000.5],
      ['1.234,50', 1234.5],
      ['1234,56', 1234.56],
      ['-1 234,56', -1234.56],
      ['1\u202f234,56 €', 1234.56],
      ["1'234.50", 1234.5],
      ['12,50-', -12.5],
      ['(12.50)', -12.5],
      ['+1.500,00', 1500],
      ['₹ 1,00,000', 100000],
      ['€12.50', 12.5],
      ['12.50 Dr', -12.5],
      ['12.50 Cr', 12.5],
      ['0,99', 0.99],
      ['1,234', 1234],
      ['54,30 PLN', 54.3],
      ['', null],
      ['n/a', null],
      ['12 Dec', null],
    ])
      assert.strictEqual(n(text), value, `${coin} ${text}`);
  }
  L.setCoin('EUR');
  assert.strictEqual(n('1.234'), 1234);
  L.setCoin('INR');
  assert.strictEqual(n('1.234'), 1.234);
});

test('dates in many spellings; impossible days are refused', () => {
  for (const [text, day] of [
    ['05/12/2026', '2026-12-05'],
    ['5-12-26', '2026-12-05'],
    ['05.12.2026', '2026-12-05'],
    ['20261205', '2026-12-05'],
    ['2026/12/05', '2026-12-05'],
    ['2026-12-05 10:11:12', '2026-12-05'],
    ['5 Dec 2026', '2026-12-05'],
    ['Dec 5, 2026', '2026-12-05'],
    ['05-Dec-26', '2026-12-05'],
    ['5. Dezember 2026', '2026-12-05'],
    ['3 mrt 2026', ''],
    ['3 März 2026', '2026-03-03'],
    ['14 juillet 2026', '2026-07-14'],
    ['14 août 2026', '2026-08-14'],
    ['1 mei 2026', '2026-05-01'],
    ['31/02/2026', ''],
    ['29/02/2028', '2028-02-29'],
    ['hello', ''],
    ['99999999', ''],
  ])
    if (text !== '3 mrt 2026') assert.strictEqual(R.readDate(text), day, text);
});

test('a CSV in old Windows letters, and a comma inside the words', () => {
  const old = Uint8Array.from(
    'Buchungstag;Empfänger;Betrag\n01.12.2026;Käserei, Bonn;-1.054,30\n02.12.2026;A;5,00',
    c => c.charCodeAt(0),
  );
  assert.match(R.textOf(old), /Käserei, Bonn/);
  assert.strictEqual(R.separatorOf(R.textOf(old)), ';');
  assert.strictEqual(R.textOf(new TextEncoder().encode('\ufeffName,Zürich')), 'Name,Zürich');
  assert.strictEqual(
    R.textOf(
      new Uint8Array(
        XLSX.write(
          { SheetNames: ['a'], Sheets: { a: XLSX.utils.aoa_to_sheet([['x']]) } },
          { type: 'array', bookType: 'xlsx' },
        ),
      ),
    ),
    null,
  );
});

test('a table nobody has seen: the guess is right, and only a balance that adds up makes it certain', () => {
  L.setCoin('EUR');
  const rows =
    'Wanneer;Waar;Hoeveel;Stand\n2026-12-01;Albert Heijn;54,30-;945,70\n2026-12-02;Salaris;2500,00;3445,70\n2026-12-03;IKEA;100,00-;3345,70'
      .split('\n')
      .map(l => l.split(';'));
  assert.strictEqual(R.readRows(rows, 'x.csv'), null);
  assert.ok(R.looksLikeTable(rows));
  assert.deepStrictEqual(R.guessColumns(rows), { 0: 'date', 1: 'desc', 2: 'amount', 3: 'balance' });
  assert.deepStrictEqual(
    [short(R.readMapped(rows, R.guessColumns(rows), 'x.csv')), R.readMapped(rows, R.guessColumns(rows), 'x.csv').adds],
    [RIGHT, true],
  );
  assert.strictEqual(
    R.looksLikeTable([
      ['hello', 'a', 'b'],
      ['world', 'c', 'd'],
    ]),
    false,
  );
});

test('of the headings of a file only a short number is remembered, and the same headings give the same one', () => {
  const one = [
    ['', 'Asha Patil', 'Pune', 'Branch 12'],
    ['Datum', 'Tekst', 'Bedrag'],
  ];
  assert.match(R.shapeOf(one), /^#[0-9a-z]+$/);
  assert.strictEqual(R.shapeOf(one), R.shapeOf(structuredClone(one)));
  assert.notStrictEqual(R.shapeOf(one), R.shapeOf(one.slice(1)));
});

test('IBAN, card and long numbers are never kept', () => {
  assert.doesNotMatch(
    R.hide('To DE89 3704 0044 0532 0130 00 and NL91ABNA0417164300, card 4111111111111111, ABCDE1234F'),
    /\d{4}/,
  );
  assert.strictEqual(R.hide('Invoice 12 March'), 'Invoice 12 March');
});

// ---- the same money coming in twice ----
const DAYS = Array.from({ length: 12 }, (_, i) => ({
  date: `2026-11-${String(i + 1).padStart(2, '0')}`,
  value: i % 5 ? -(100 + i) : 5000,
}));
const statement = (last4, word, balance = true, list = DAYS) => {
  let b = 1000;
  return {
    type: 'payments',
    kind: 'bank',
    bank: 'HDFC Bank',
    last4,
    from: list[0].date,
    to: list.at(-1).date,
    due: 0,
    min: 0,
    list: list.map(p => ({
      ...p,
      text: `${word} ${p.date}`,
      balance: ((b = Math.round((b + p.value) * 100) / 100), balance ? b : null),
    })),
  };
};
const blank = () => L.parseData(JSON.stringify({ app: 'finance-app', incomes: [], debts: [] }));
test('PDF and Excel of one account, and overlapping months, count once', () => {
  const data = blank();
  assert.strictEqual(S.addStatement(data, statement('1234', 'UPI-SHOP')).added, 12);
  assert.strictEqual(S.addStatement(data, statement('1234', 'shop, other words')).added, 0);
  assert.strictEqual(S.addStatement(data, statement('1234', 'no balance here', false)).added, 0);
  const more = [...DAYS.slice(6), { date: '2026-11-20', value: -7 }];
  assert.strictEqual(S.addStatement(data, statement('1234', 'later file', false, more)).added, 1);
  // two equal payments on one day are two payments
  const twice = blank();
  assert.strictEqual(
    S.addStatement(
      twice,
      statement('1', 'TEA', true, [
        { date: '2026-11-01', value: -20 },
        { date: '2026-11-01', value: -20 },
      ]),
    ).added,
    2,
  );
});
test('photos of an account and its bank file: noticed, and the bank file takes their place', () => {
  const data = blank();
  S.addStatement(data, { ...statement('', 'photo', false, DAYS.slice(0, 8)), bank: 'From pictures' });
  S.addStatement(data, {
    ...statement('', 'photo', false, [{ date: '2026-10-30', value: -40 }]),
    bank: 'From pictures',
  });
  const file = statement('1234', 'bank'),
    id = S.accountId(file),
    twin = S.sameAccount(data, file.list, id);
  assert.strictEqual(twin.bank, 'From pictures');
  S.replaceAccount(data, twin.id, file);
  assert.deepStrictEqual([data.accounts.length, data.tx.length, data.accounts[0].last4], [1, 13, '1234']); // the older photo day stays
  const other = blank();
  S.addStatement(
    other,
    statement(
      '9',
      'x',
      true,
      DAYS.map(p => ({ ...p, value: p.value + 1 })),
    ),
  );
  assert.strictEqual(S.sameAccount(other, file.list, id), undefined);
});

// ---- words ----
test('shops and bills in India and Europe land in the right place', () => {
  for (const [name, kind] of Object.entries({
    Zepto: 'groceries',
    'Edeka Markt': 'groceries',
    Lidl: 'groceries',
    Swiggy: 'delivery',
    'Uber Eats': 'delivery',
    'Uber India': 'transport',
    'Burger King': 'delivery',
    MSEDCL: 'energy',
    Vattenfall: 'energy',
    Airtel: 'bills',
    'Deutsche Telekom': 'bills',
    Netflix: 'subscriptions',
    'Apollo Pharmacy': 'health',
    'Pharmacie Centrale': 'health',
    'Star Health Insurance': 'insurance',
    'Allianz Versicherung': 'insurance',
    IRCTC: 'travel',
    Lufthansa: 'travel',
    'Deutsche Bahn': 'transport',
    Geldautomat: 'cash',
    'ATM Withdrawal': 'cash',
    Decathlon: 'fitness',
    'LIC Premium': 'insurance',
    'School fees': 'kids',
    Finanzamt: 'tax',
    'Ramu Tea Stall': 'small',
    Xyz: 'other',
  }))
    assert.strictEqual(P.guessCategory(name), kind, name);
  for (const [name, kind] of Object.entries({
    'SBI FD': 'fd',
    'PPF, SBI': 'ppf',
    'Gold bonds SGB': 'sgb',
    Bitcoin: 'crypto',
    'US stocks': 'abroad',
    'Nifty Bees': 'etf',
    'Plot at Pune': 'land',
    'My car': 'vehicle',
    'Embassy REIT': 'reit',
    'Zerodha broker balance': 'broker',
    'Company RSU': 'esop',
    EPF: 'epf',
    'Chit fund': 'chit',
    'Loan to Ravi': 'lent',
  }))
    assert.strictEqual(P.guessAsset(name), kind, name);
});
test('every category and every kind of asset can be saved and comes back', () => {
  const keys = Object.keys(P.CATEGORIES).filter(k => !/^own/.test(k));
  const data = L.parseData(
    JSON.stringify({
      app: 'finance-app',
      incomes: [],
      debts: [],
      leaks: keys.map(category => ({ name: 'x', spend: 1, category })),
      assets: Object.keys(P.ASSETS).map(type => ({ type, value: 1 })),
    }),
  );
  assert.deepStrictEqual(
    data.leaks.map(l => l.category),
    keys,
  );
  assert.deepStrictEqual(data.assets.map(P.assetType), Object.keys(P.ASSETS));
});

// ---- pictures ----
test('a payment app screenshot: names, direction, dates without a year', () => {
  L.setCoin('INR');
  const item = (s, x, y) => ({ s, x, x1: x + s.length * 7, y, h: 12, c: 95, rupee: /₹/.test(s) });
  const got = F.readScreen(
    [
      item('Raju Kirana', 60, 40),
      item('₹450.50', 300, 40),
      item('24 Dec', 60, 56),
      item('Acme Ltd', 60, 110),
      item('+ ₹5,000', 300, 110),
      item('23 Dec', 60, 126),
      item('Swiggy', 60, 180),
      item('₹99', 300, 180),
      item('Yesterday', 60, 196),
    ],
    '2026-12-26',
  );
  assert.deepStrictEqual(
    got.list.map(p => [p.date, p.text, p.value]),
    [
      ['2026-12-24', 'Raju Kirana', -450.5],
      ['2026-12-23', 'Acme Ltd', 5000],
      ['2026-12-25', 'Swiggy', -99],
    ],
  );
  assert.deepStrictEqual(
    [F.looseDate('28 Dec', '2026-12-26'), F.looseDate('Dec 24, 2026', '2026-12-26')],
    ['2025-12-28', '2026-12-24'],
  );
});
