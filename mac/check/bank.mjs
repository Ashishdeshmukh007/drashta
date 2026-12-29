// European and American bank files, dropped as real files in the browser.
import { writeFileSync, mkdirSync } from 'node:fs';
import { start, url, wait, OUT } from './app.mjs';
const c = await start(1440, 0, { empty: true });
const S = OUT,
  D = S + '/bankfiles';
mkdirSync(D, { recursive: true });
let bad = 0;
const ok = (n, v, more = '') => {
  if (!v) bad++;
  console.log(v ? 'ok  ' : 'BAD ', n, v ? '' : more);
};
const idle = async () => {
  await wait(200);
  for (let i = 0; i < 100; i++) {
    if (!(await c.run('busy'))) return;
    await wait(80);
  }
};
const put = (n, t, enc) => {
  writeFileSync(`${D}/${n}`, enc ? Buffer.from(t, enc) : t);
  return `${D}/${n}`;
};
const fresh = async code => {
  await c.send('Page.navigate', { url: 'about:blank' });
  await c.send('Page.navigate', { url: url + '#add' });
  await wait(700);
  await c.run(`localStorage.clear?.(); localStorage.setItem('finance-app-seen','yes')`);
  await c.send('Page.reload');
  await wait(800);
  await c.run(`useCurrency('${code}'); data = emptyData(); retake(); render()`);
};
const list = () => c.run(`JSON.stringify(jobs.at(-1).got.list?.map(p=>[p.date,p.text,p.value]))`),
  state = () => c.run('jobs.map(j=>j.state).join()'),
  click = s =>
    c.run(
      `(()=>{const b=document.querySelector(${JSON.stringify(s)}); if(!b) return false; b.click(); return true})()`,
    );
await fresh('EUR');
// UTF-8 without a mark, ü and €, semicolons, comma decimals and a comma inside the words
await c.files([
  put(
    'N26.csv',
    '"Buchungsdatum";"Wertstellung";"Status";"Zahlungspflichtige*r";"Zahlungsempfänger*in";"Verwendungszweck";"Umsatztyp";"IBAN";"Betrag (€)"\n"01.12.26";"01.12.26";"Gebucht";"Anna";"Bäckerei Müller, Köln";"Kauf";"Ausgang";"DE89370400440532013000";"-4,30"\n"02.12.26";"02.12.26";"Gebucht";"ACME GmbH";"Anna";"Gehalt Dezember";"Eingang";"DE89370400440532013000";"2.500,00"\n"03.12.26";"03.12.26";"Vorgemerkt";"Anna";"IKEA";"Kauf";"Ausgang";"DE00";"-100,00"\n',
  ),
]);
await idle();
ok(
  'UTF-8 file, umlauts, waiting payment left out',
  (await list()) ===
    JSON.stringify([
      ['2026-12-01', 'Bäckerei Müller, Köln · Kauf', -4.3],
      ['2026-12-02', 'ACME GmbH · Gehalt Dezember', 2500],
    ]),
  await list(),
);
ok(
  'payee and kinds',
  (await c.run(`now().pic.list.map(x=>x.who+':'+x.kind).join('|')`)) === 'Bäckerei Müller Köln:small|Acme:salary',
  await c.run(`now().pic.list.map(x=>x.who+':'+x.kind).join('|')`),
);
await fresh('EUR');
await c.files([
  put(
    'alt.csv',
    'Buchungstag;Empfänger;Betrag;Währung\n01.12.2026;Käserei, Bonn;-1.054,30;EUR\n02.12.2026;ACME;2.500,00;EUR\n03.12.2026;Hotel New York;-120,00;USD\n',
    'latin1',
  ),
]);
await idle();
ok(
  'old Windows letters, comma in the words',
  (await list()) ===
    JSON.stringify([
      ['2026-12-01', 'Käserei, Bonn', -1054.3],
      ['2026-12-02', 'ACME', 2500],
    ]),
  await list(),
);
ok(
  'dollar payment left out and told',
  await c.run(`main.innerText.includes('1 line left out') && main.innerHTML.includes('in USD, so not counted')`),
);
await fresh('EUR');
await c.files([put('plain.csv', 'Datum,Naam,Bedrag\n01-12-2026,Albert Heijn,"54,30"\n02-12-2026,Bol.com,"100,00"\n')]);
await idle();
ok('plain amounts: asked', (await state()) === 'side', await state());
await click('[data-side$=".card"]');
await wait(200);
ok('card spending', await c.run(`jobs[0].state==='ok' && data.accounts[0].kind==='card' && data.tx.every(x=>x.v<0)`));
await fresh('EUR');
await c.files([
  put(
    'odd.csv',
    'Wanneer;Waar;Hoeveel;Stand\n2026-12-01;Albert Heijn;54,30-;945,70\n2026-12-02;Salaris ACME;2500,00;3445,70\n2026-12-03;IKEA;100,00-;3345,70\n',
  ),
]);
await idle();
ok(
  'unknown headings, proved by the balance: no question',
  await c.run(
    `jobs[0].state==='ok' && jobs[0].got.adds && JSON.stringify(jobs[0].got.list.map(p=>p.value))==='[-54.3,2500,-100]'`,
  ),
  await state(),
);
await fresh('EUR');
await c.files([
  put(
    'odd1.csv',
    'Wanneer;Waar;Soort;Hoeveel\n2026-12-01;Albert Heijn;Pin;54,30-\n2026-12-02;Salaris ACME;Bank;2500,00\n2026-12-03;IKEA;Pin;100,00-\n',
  ),
  put('odd2.csv', 'Wanneer;Waar;Soort;Hoeveel\n2026-11-01;Jumbo;Pin;10,00-\n2026-11-02;Kruidvat;Pin;5,00-\n'),
]);
await idle();
ok('unknown bank: show me once', (await state()) === 'columns,columns', await state());
console.log('      guess', await c.run('JSON.stringify(jobs[0].map)'));
await c.snap(`${S}/k-cols.png`, '.jobs');
const set = (col, v) =>
  c.run(
    `(()=>{const s=document.querySelector('[data-col="0.${col}"]'); s.value='${v}'; s.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  );
await set(3, '');
await click('[data-cols="0"]');
await wait(200);
ok('nothing read without an amount', (await c.run(`jobs[0].state`)) === 'columns');
await set(3, 'amount');
await click('[data-cols="0"]');
await wait(300);
ok('read after showing once', await c.run(`JSON.stringify(jobs[0].got.list.map(p=>p.value))==='[-54.3,2500,-100]'`));
ok('the next file from that bank follows by itself', /which|ok/.test(await c.run('jobs[1].state')), await state());
await fresh('INR');
await c.files([
  put(
    'euro.csv',
    'Date,Description,Amount (EUR),Balance (EUR)\n01/12/2026,Rewe,-54.30,945.70\n02/12/2026,Salary,2500.00,3445.70\n',
  ),
]);
await idle();
ok(
  'euro file in a rupee app is not added',
  (await state()) === 'currency' && (await c.run('data.tx.length')) === 0,
  await state(),
);
await c.snap(`${S}/k-cur.png`, '.jobs');
await click('[data-switch]');
await idle();
ok('switch and read', await c.run(`coin.code==='EUR' && data.tx.length===2`), await state());
await c.run(`(()=>{document.querySelector('[data-act=empty]')})()`);
ok('no letters broken on screen', !(await c.run(`/undefined|NaN|\\[object/.test(main.innerText)`)));
console.log(
  bad ? bad + ' FAILED' : 'all ok',
  'errors',
  c.errors,
  'web',
  c.requests.filter(r => /^http/.test(r)).length,
);
c.stop();
process.exit(0);
