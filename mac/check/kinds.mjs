// Names for money going out and coming in, chosen like a person: node mac/check/kinds.mjs
import { start, OUT } from './app.mjs';
import { writeFileSync } from 'node:fs';
const wait = ms => new Promise(r => setTimeout(r, ms)),
  S = OUT;
let bad = 0;
const ok = (n, good, more = '') => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'BAD ', n, more);
};
const c = await start(1380, 0, { empty: true });
await c.run(
  `localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off'),localStorage.setItem('finance-app-theme','dark')`,
);
await c.send('Page.reload');
await wait(700);
let b = 100000;
const f = c.folder + '/loan test.csv';
writeFileSync(
  f,
  'Date,Narration,Withdrawal,Deposit,Balance\n' +
    [
      ['01/10/2026', 'SALARY ACME LTD', 60000],
      ['04/10/2026', 'UPI-RAMESH DRIVER-1', -8000],
      ['01/11/2026', 'SALARY ACME LTD', 60000],
      ['04/11/2026', 'UPI-RAMESH DRIVER-2', -8000],
      ['12/11/2026', 'NEFT CITY LENDERS', 500000],
      ['20/11/2026', 'NEFT ORCHID HOUSE', 80000],
      ['30/11/2026', 'UPI-GREEN CAFE-1', -500],
    ]
      .map(([d, t, v]) => {
        b += v;
        return [d, t, v < 0 ? -v : '', v > 0 ? v : '', b].join(',');
      })
      .join('\n') +
    '\n',
);
await c.ask('files', { paths: [f] });
await wait(1200);
const until = async (js, ms = 5000) => {
  for (let i = 0; i < ms / 60; i++) {
    if (await c.run(js)) return true;
    await wait(60);
  }
  return false;
};
ok(
  'the first question is about the big money that came in',
  /CITY LENDERS/i.test(await c.run(`document.querySelector('.quiz h3')?.innerText || ''`)),
  await c.run(`document.querySelector('.quiz .choices')?.innerText.replace(/\\n/g,' · ')`),
);
await c.picture(S + '/k-ask.png', { x: 0, y: 0, w: 1380, h: 860 });
const before = await c.run(
  `JSON.stringify([Math.round(pic.months['2026-11'].in), Math.round(data.incomes.reduce((s,i)=>s+i.amount,0))])`,
);
await c.run(`[...document.querySelectorAll('.quiz [data-answer]')].find(x=>x.dataset.answer==='emi').click()`);
await wait(300);
ok(
  'says a loan is not income',
  /not income/.test(await c.run(`document.getElementById('toast').innerText`)),
  await c.run(`document.getElementById('toast').innerText.replace(/\\n/g,' ')`),
);
await wait(400);
await c.ask('self', { path: S + '/k-toast.png' });
const at = await c.run(
  `(()=>{const r=document.querySelector('#toast a').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`,
);
await c.ask('click', at);
await wait(700);
ok('its button opens Loans', (await c.run('location.hash')) === '#debt');
await c.run(`location.hash='#add'`);
await wait(600);
for (
  let i = 0;
  i < 4 && /ORCHID/i.test(await c.run(`document.querySelector('.quiz h3')?.innerText || ''`)) === false;
  i++
) {
  await c.run(`document.querySelector('.quiz [data-answer=skip]').click()`);
  await wait(200);
}
await c.run(`[...document.querySelectorAll('.quiz [data-answer]')].find(x=>x.dataset.answer==='invest').click()`);
await wait(300);
ok(
  'only the salary is income',
  (await c.run(`Math.round(pic.months['2026-11'].in)`)) === 60000,
  before +
    ' → ' +
    (await c.run(
      `JSON.stringify([Math.round(pic.months['2026-11'].in), Math.round(data.incomes.reduce((s,i)=>s+i.amount,0))])`,
    )),
);
await c.run(`location.hash='#payments'`);
await wait(700);
const lists = await c.run(
  `(()=>{const s=t=>[...document.querySelectorAll('.pay')].find(p=>p.innerText.includes(t))?.querySelector('select'); return [s('Ramesh')||s('RAMESH'), s('SALARY')].map(x=>[...x.options].map(o=>o.text))})()`,
);
ok(
  'the driver cannot be "Salary", the list has no income names',
  !lists[0].includes('Salary') && !lists[0].includes('Money back') && lists[0].includes('Loan EMI'),
  lists[0].length + ' names',
);
ok(
  'money in: income names first, loan and sold investment are there',
  lists[1][0] === 'Salary' && lists[1].includes('Loan I took') && lists[1].includes('Investment sold'),
  lists[1].slice(0, 10).join(' · '),
);
await c.run(`location.hash='#home'`);
await wait(900);
ok(
  'Home says it in words',
  /a loan you took or an investment you sold/.test(await c.run(`document.querySelector('main').innerText`)),
  await c.run(`(document.querySelector('main').innerText.match(/[^.]*moved through[^.]*\\.[^.]*\\./)||[''])[0]`),
);
ok(
  'an old answer that does not fit cannot stop the app',
  (await c.run(
    `(()=>{const x=data.tx.find(t=>t.v===-8000); data.rules[ruleKey(payee(x.t), x.v)]='salary'; x.k='salary'; retake(); render(); return pic.list.length})()`,
  )) === 7,
);
await c.send('Page.reload');
await wait(600);
ok(
  'and it opens again',
  (await c.run('data.tx.length')) === 7 && (await until(`document.getElementById('door').hidden`)),
);
console.log(
  bad ? 'bad ' + bad : 'all good',
  '| errors',
  JSON.stringify(c.errors.slice(0, 3)),
  '| web',
  c.requests.length,
);
c.stop();
process.exit(0);
