import { start, url, wait, OUT } from './app.mjs';
const c = await start(1440, 0, { empty: true }),
  S = OUT;
let bad = 0;
const ok = (n, v) => {
  if (!v) bad++;
  console.log(v ? 'ok  ' : 'BAD ', n);
};
const png = async n => {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(
    `${S}/${n}.png`,
    Buffer.from((await c.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
  );
};
await c.send('Page.navigate', { url });
await wait(1300);
ok('welcome opens on first visit', await c.run(`document.getElementById('welcome').open`));
await png('w-1');
await c.run(`document.querySelector('[name=coin][value=EUR]').click()`);
await wait(500);
ok(
  'euro everywhere',
  await c.run(
    `document.body.innerText.includes('€') && ![...document.querySelectorAll('.app *')].some(e=>e.tagName!=='OPTION'&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.includes('₹')))`,
  ),
);
await c.run(`document.querySelector('[data-w=next]').click()`);
await wait(300);
ok('then the PIN is offered', /For your eyes only/.test(await c.run(`box.innerText`)));
await c.run(`document.querySelector('[data-w=next]').click()`);
await wait(300);
ok('then you are ready', /You are ready/.test(await c.run(`box.innerText`)));
await c.run(`document.querySelector('[data-w=tour]').click()`);
await wait(900);
for (let i = 0; i < (await c.run('TOUR.length')); i++) {
  ok(
    `step ${i + 1} lights something`,
    await c.run(
      `spot.offsetWidth>100 && spot.offsetHeight>30 && !bubble.hidden && bubble.getBoundingClientRect().bottom<=innerHeight+1 && bubble.getBoundingClientRect().top>=0`,
    ),
  );
  if ([0, 3, 5, 8].includes(i)) await png('t-' + i);
  await c.run(`document.querySelector('[data-t=next]').click()`);
  await wait(700);
}
ok('tour ended on Add data', await c.run(`bubble.hidden && location.hash==='#add'`));
for (const h of [
  'home',
  'add',
  'spending',
  'debt',
  'funds',
  'worth',
  'savings',
  'income',
  'hustle',
  'salary',
  'money',
]) {
  await c.run(`location.hash='#${h}'`);
  await wait(350);
  const t = await c.run(
    `(()=>{const m=main.cloneNode(true);m.querySelectorAll('option').forEach(o=>o.remove());return m.textContent})()`,
  );
  if (/₹|undefined|NaN|lakh/.test(t)) {
    ok(h + ' clean', false);
    console.log(t.match(/.{30}(₹|undefined|NaN|lakh).{30}/)?.[0]);
  }
  if (h === 'home') await c.shot(`${S}/eur-home.png`);
  if (h === 'worth') await c.shot(`${S}/eur-worth.png`);
}
await c.send('Page.reload');
await wait(900);
ok('remembered, no second welcome', await c.run(`!document.getElementById('welcome').open && coin.code==='EUR'`));
console.log('bad', bad, c.errors);
c.stop();
process.exit(0);
