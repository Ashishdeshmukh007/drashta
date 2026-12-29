// The new ways in: typing in the app, pasting, questions about the same money.
import { start, url, wait, PROJECT, OUT } from './app.mjs';
const c = await start(1440, 0, { empty: true });
const S = OUT,
  out = [],
  ok = (name, v) => out.push(`${v ? 'ok ' : 'BAD'} ${name}`);
await c.send('Page.navigate', { url });
await wait(700);
await c.run(
  `localStorage.clear?.(); localStorage.setItem('finance-app-seen','yes'); localStorage.setItem('finance-app-theme','light')`,
);
await c.send('Page.reload');
await wait(1200);
const T = sel => c.run(`document.querySelector(${JSON.stringify(sel)})?.innerText || ''`),
  click = async (sel, ms = 350) => {
    const f = await c.run(
      `(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true })()`,
    );
    if (!f) out.push('BAD no ' + sel);
    await wait(ms);
  };
const put = (cell, v) =>
  c.run(
    `(() => { const e = document.querySelector('[data-cell="${cell}"]'); e.focus(); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('input', { bubbles: true })); return e.value })()`,
  );
await c.run(`location.hash='#add'`);
await wait(500);
await click('.way [data-fill]');
ok(
  'Fill it here opens on income',
  (await c.run('location.hash')) === '#money' && /Income/.test(await T('.filltabs [aria-pressed=true]')),
);
await put('0.0', 'My job');
await put('0.1', '90000');
await put('0.2', 'Every month');
await put('0.3', 'Salary');
await put('1.0', 'Tutoring');
await put('1.1', '1,500');
await put('1.2', 'Every week');
ok('live total 90,000 + 1,500 x 52 / 12 = 96,500', /96,500\.00 in one month/.test(await T('#fillstate')));
await put('2.0', 'Odd');
await put('2.1', '12,50');
ok('unclear number is asked about', /Line 3: I am not sure how to read “12,50”/.test(await T('#fillstate')));
await click('[data-act=fill-use]');
ok(
  'a line with a problem stops the button',
  (await c.run('data.incomes.length')) === 0 && (await c.run(`document.activeElement.dataset.cell`)) === '2.0',
);
await c.shot(`${S}/g-fill.png`);
await click('[data-clear-line="2"]');
await c.send('Page.reload');
await wait(1200);
await c.run(`location.hash='#money'`);
await wait(300);
await click('[data-fill=income]');
ok('draft survives a closed window', (await c.run(`document.querySelector('[data-cell="1.0"]').value`)) === 'Tutoring');
await click('[data-act=fill-use]');
ok(
  'income saved, family gone',
  (await c.run(`JSON.stringify([data.sample, data.incomes.map(i => [i.name, i.amount, i.often])])`)) ===
    '[false,[["My job",90000,"month"],["Tutoring",6500,"week"]]]',
);
ok(
  'typed lines come back to edit',
  (await c.run(
    `[...document.querySelectorAll('[data-cell="1.0"],[data-cell="1.1"],[data-cell="1.2"]')].map(e => e.value).join()`,
  )) === 'Tutoring,1500,Every week',
);
await click('[data-fill=spending]'); // paste from Excel, with its heading line
await c.run(
  `(() => { const e = document.querySelector('[data-cell="0.0"]'); e.focus(); const d = new DataTransfer(); d.setData('text/plain', 'Spend on\\tAmount\\tHow often\\tKind of spending\\nRent\\t22,000\\tEvery month\\tRent and home\\nCar service\\t12000\\tonce a year\\tVehicle service and repairs\\nThing\\t500\\tsometimes\\t\\n'); e.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: d })); })()`,
);
await wait(300);
ok('paste: heading left out, 3 lines, total 23,500', /3 spends, ₹23,500\.00/.test(await T('#fillstate')));
ok('paste: unknown word is told', /1 box stayed empty/.test(await T('#toast')));
await click('[data-act=fill-use]');
ok('spending in the plan', (await c.run('Math.round(now().plan.must)')) === 22000);
await click('[data-fill=policies]');
await put('0.0', 'Term plan');
await put('0.1', 'Life, pays only on death (term)');
await put('0.2', '10000000');
await put('0.3', '12000');
await put('0.4', '2027-03-01');
await click('[data-act=fill-use]');
await click('[data-fill=loans]');
await put('0.0', 'Card debt');
await put('0.1', '3000');
await put('0.3', '60000');
await put('0.4', '36');
await click('[data-act=fill-use]');
await click('[data-fill=invest]');
await put('0.0', 'Cash box');
await put('0.1', 'Cash at home');
await put('0.2', '40000');
await click('[data-act=fill-use]');
await c.run(`location.hash='#savings'`);
await wait(500);
ok('policy on the savings page', /1,00,00,000/.test(await T('#cover')) && /12,000 a year/.test(await T('#cover')));
await c.run(`location.hash='#worth'`);
await wait(500);
ok('net worth 40,000 - 60,000', /−₹20,000\.00/.test(await T('.ledger tfoot')));
// a key that sticks: real key presses in a real box
await c.run(`location.hash='#funds'`);
await wait(500);
const box = '[data-path="assets.0.value"]',
  spot = await c.run(
    `(() => { const e = document.querySelector('${box}'); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`,
  );
await c.ask('click', spot);
for (let i = 0; i < 16; i++) await c.ask('key', { sign: '9', code: 25, mods: 0 });
await wait(200);
const stuck = await c.run(
    `JSON.stringify([data.assets[0].value, +document.querySelector('${box}').value, selfCheck({ data, pic, plan: now().plan, net: worth() }).every(x => x.ok)])`,
  ),
  [value, shown, right] = JSON.parse(stuck || '[0,1,false]');
ok(
  'a stuck key stops at 12 digits, it is said, and the sums stay right: ' + stuck,
  value > 1e11 && value <= 1e12 && value === shown && right && /too big to be an amount/.test(await T('#toast')),
);
await c.run(
  `(() => { const e = document.querySelector('${box}'); e.value = '40000'; e.dispatchEvent(new Event('input', { bubbles: true })) })()`,
);
ok('and a normal number goes in again', (await c.run('data.assets[0].value')) === 40000);
// a bank file comes: same money?
const F = PROJECT + '/samples/';
await c.run(`location.hash='#add'`);
await wait(300);
await c.files([F + '3 SBI home account.csv', F + '2 ICICI business account.xls']);
await wait(2500);
ok('asks if typed money is in the file', (await c.run(`jobs.map(j => j.state).join()`)) === 'typed,typed');
await c.shot(`${S}/g-same.png`);
await click('[data-typed="0.1"]', 900);
ok(
  'same money: typed rows gone, both files in',
  (await c.run(
    `JSON.stringify([jobs.map(j => j.state), data.incomes.some(i => i.name === 'My job'), data.accounts.length])`,
  )) === '[["ok","ok"],false,2]',
);
await click('#undo', 500);
ok('undo brings typed rows back', (await c.run(`data.incomes.some(i => i.name === 'My job')`)) === true);
console.log(out.join('\n'));
console.log(c.errors, c.dialogs);
c.stop();
process.exit(0);
