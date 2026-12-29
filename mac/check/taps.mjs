// Taps every chart and checks that the list adds up to the bar that was tapped. Made-up family only.
import { start, url, wait, OUT } from './app.mjs';
const part = process.argv[2] || 'a',
  c = await start(1440),
  S = OUT;
let bad = 0;
const ok = (name, yes, more = '') => {
  if (!yes) bad++;
  console.log(yes ? 'ok  ' : 'BAD ', name, more);
};
await c.send('Page.navigate', { url });
await wait(700);
await c.run(`localStorage.setItem('finance-app-seen','yes'); localStorage.setItem('finance-app-theme','dark')`);
await c.send('Page.reload');
await wait(1200);
const go = async h => {
  await c.run(`location.hash='${h}'`);
  await wait(350);
};
const click = async sel => {
  const hit = await c.until(
    `(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})); return true})()`,
    6000,
  );
  if (!hit) {
    bad++;
    console.log('BAD  not found', sel);
  }
  await wait(260);
  return hit;
};
const report = () => {
  console.log(
    c.errors.length ? 'ERRORS ' + c.errors.slice(0, 5).join('\n') : 'no errors',
    c.requests.filter(r => /^http/.test(r)).length,
    'web requests |',
    bad,
    'bad in part',
    part,
  );
  c.stop();
  process.exit(0);
};
if (part === 'a') {
  // home bars: every month and colour
  await go('#home');
  const months = await c.run(`Object.keys(pic.months).sort()`);
  let wrong = 0,
    tried = 0;
  for (const m of months)
    for (const s of ['in', 'spend', 'emi', 'invest']) {
      const r = await c.run(
        `(()=>{const h=sift(pic.list,{...NO_VIEW,month:'${m}',place:'${s}'}),t=sumUp(h),want=pic.months['${m}']['${s}'];return Math.abs((('${s}'==='in')?t.net:-t.net)-want)<.005})()`,
      );
      tried++;
      if (!r) wrong++;
    }
  ok('each colour of each month = its payments', !wrong, `${tried} tried`);
  await click(`.bars .bar:nth-last-child(2) [data-view*="place=spend"]`);
  ok(
    'home bar opens Payments',
    await c.run(`shownPage==='#payments' && view.place==='spend' && Boolean(view.month)`),
    await c.run(`view.month+' '+sift(pic.list,view).length+' payments'`),
  );
  ok(
    'list total = the bar',
    await c.run(
      `(()=>{const m=pic.months[view.month].spend;return main.querySelector('.sum').innerText.replace(/[^0-9.]+/g,' ').split(' ').some(n=>Math.abs(+n-m)<.02) || cash2(m)===[...main.querySelectorAll('.sum .big')].at(-1).textContent})()`,
    ),
    await c.run(`main.querySelector('.sum').innerText.split('\\n').slice(0,2).join(' ')`),
  );
  const n0 = await c.run(`sift(pic.list,view).length`);
  await click('.paycharts .gantt .tap');
  ok(
    'a kind bar narrows the list',
    await c.run(`sift(pic.list,view).length < ${n0} && Object.values(view).filter(Boolean).length===2`),
    await c.run(`JSON.stringify(view)`),
  );
  await click('.paycharts .card:nth-child(2) .gantt .tap');
  ok('a name bar narrows further', await c.run(`Boolean(view.who)`), await c.run(`sift(pic.list,view).length+' left'`));
  await click('.paycharts .card:nth-child(2) .gantt .tap[aria-pressed=true]');
  ok('second tap takes it off', await c.run(`!view.who`));
  // delete, undo, put back
  const cash = await c.run(`readyCash(data)`),
    before = await c.run(`JSON.stringify(pic.months)`),
    first = await c.run(`+main.querySelector('.bin').dataset.off`);
  await click('.bin');
  await wait(300);
  ok(
    'bin deletes',
    await c.run(`data.tx[${first}].off===1 && pic.gone.length===1 && !pic.list.some(x=>x.i===${first})`),
    await c.run(`document.getElementById('toast').innerText.replace(/\\n/g,' ')`),
  );
  ok('sums changed', (await c.run(`JSON.stringify(pic.months)`)) !== before);
  await click('#toast [data-undo]');
  ok('undo brings it back', (await c.run(`JSON.stringify(pic.months)`)) === before);
  await click('.bin');
  await wait(300);
  ok('put back button', (await click('.gone [data-on]')) && (await c.run(`JSON.stringify(pic.months)`)) === before);
  await c.run(`showPayments({month:'${months.at(-2)}',place:'groceries'})`);
  await wait(250);
  const whole = await c.run(`sift(pic.list,view).length`);
  await click('[data-wipe]');
  await wait(200);
  ok(
    'delete all shown',
    await c.run(`pic.gone.length>1 && sift(pic.list,view).length===0`),
    whole + ' | ' + c.dialogs.at(-1),
  );
  ok('bank balances stay as printed', (await c.run(`readyCash(data)`)) === cash);
  await click('[data-on=all]');
  ok('put all back', (await c.run(`JSON.stringify(pic.months)`)) === before);
  // change one payment only
  await click('[data-view=""]');
  await c.run(
    `(()=>{const s=main.querySelector('.pay select');s.value='gifts';s.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  );
  await wait(300);
  ok(
    'kind changed for the name',
    await c.run(`Boolean(document.querySelector('[data-lone]')) || pic.list.filter(x=>x.kind==='gifts').length>0`),
    await c.run(`document.getElementById('toast').innerText.replace(/\\n/g,' ')`),
  );
  if (await c.run(`Boolean(document.querySelector('[data-lone]'))`)) {
    await click('[data-lone]');
    ok(
      'only this one',
      await c.run(`data.tx.filter(x=>x.one).length===1`),
      await c.run(`document.getElementById('toast').innerText.replace(/\\n/g,' ')`),
    );
    await click('#toast [data-undo]');
  }
  // typing in the search box keeps the cursor and filters
  await c.run(
    `(()=>{const b=main.querySelector('[data-v=text]');b.focus();b.value='a';b.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  );
  await wait(150);
  ok(
    'search filters while typing',
    await c.run(`document.activeElement.dataset.v==='text' && view.text==='a'`),
    await c.run(`sift(pic.list,view).length+' hits'`),
  );
  report();
}
// other pages
const each = [
  ['#home', '.stackkey [data-view*="place=must"]', `view.place==='must'&&shownPage==='#payments'`],
  ['#home', '.list .line[data-view*=who]', `Boolean(view.who)&&sift(pic.list,view).length>0`],
  ['#home', '.line[data-only*="Cash and bank"]', `shownPage==='#worth'&&only==='Cash and bank'`],
  ['#worth', '.donut circle[data-only]', `only!==''&&main.querySelectorAll('.grouprow').length===1`],
  ['#worth', '.versus .tap:nth-child(2)', `only==='You owe'`],
  [
    '#worth',
    '.versus .tap',
    `only.includes('+')&&Math.abs(+main.querySelector('.ledger tfoot td:last-child').textContent.replace(/[^0-9.]/g,'')-worth().own)<1`,
  ],
  [
    '#funds',
    '.donut .list .tap',
    `only!==''&&main.querySelectorAll('.holdings tbody tr').length<data.funds.length+data.assets.length`,
  ],
  ['#funds', '.kinds button.on[data-only=fund]', `only==='fund'`],
  [
    '#spending',
    '.bars .bar:nth-child(3) [data-seg=emi]',
    `openKind==='emi'&&month===Object.keys(pic.months).sort()[2]`,
  ],
  ['#spending', '.kinds button.on', `shownPage==='#payments'&&Boolean(view.place)`],
  ['#spending', '#results .gantt .tap', `shownPage==='#payments'&&Boolean(view.place)`],
  ['#spending', '.matrix button.chip', `shownPage==='#payments'`],
  ['#spending', '.moves .line', `Boolean(view.month&&view.place)`],
  ['#debt', '.legend .key', `only==='0'&&main.querySelectorAll('.legend .key').length===1`],
  ['#debt', '.gantt .tap:nth-child(2)', `only!==''`],
  ['#debt', '.gantt [data-strategy=snowball]', `chosen==='snowball'`],
  ['#savings', '.legend .key', `only==='Small'`],
  ['#income', '.donut [data-view]', `shownPage==='#payments'&&view.place==='salary'&&sift(pic.list,view).length>0`],
  ['#income', '.road .tap', `only!==''&&main.querySelectorAll('.stream').length===1`],
  ['#hustle', '.gantt .tap:nth-child(2)', `only!==''&&main.querySelectorAll('.shape').length===1`],
];
for (const [h, sel, test] of part === 'b' ? each.slice(0, 11) : each.slice(11)) {
  await go('#add');
  await go(h);
  if (await click(sel))
    ok(
      `${h} ${sel}`,
      await c.until(test, 6000),
      await c.run(`JSON.stringify({only,place:view.place,who:view.who?'set':'',month:view.month})`),
    );
}
if (part === 'b') report();
// line charts: a tap on a point
for (const [h, id, test] of [
  [
    '#debt',
    'bands',
    `spotAt>0&&only!==''&&Boolean(main.querySelector('.spotline'))&&Boolean(main.querySelector('tr.spot'))`,
  ],
  ['#savings', 'save', `spotAt>0&&only!==''&&Boolean(main.querySelector('.spotline'))`],
  ['#home', 'ahead', `spotAt>0&&Boolean(main.querySelector('.dayline'))`],
]) {
  await go('#add');
  await go(h);
  await c.run(
    `(()=>{const e=main.querySelector('[data-chart=${id}]'),r=e.getBoundingClientRect();e.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+r.width*.3,clientY:r.top+r.height*.8}))})()`,
  );
  ok(
    `${h} tap on the line chart`,
    await c.until(test, 6000),
    await c.run(`(main.querySelector('.spotline,.dayline')?.innerText||'').replace(/\\n/g,' ').slice(0,150)`),
  );
}
await go('#add');
await click('#accounts [data-only]');
await wait(300);
ok(
  'a loan in the menu opens Loans',
  await c.run(`shownPage==='#debt'&&only==='0'`),
  await c.run(`Math.round(scrollY)+' px down'`),
);
report();
