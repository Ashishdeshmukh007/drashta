// Every menu item while the door is shut: node mac/check/menu.mjs
import { start, FAMILY, url, wait, PROJECT } from './app.mjs';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const c = await start(1280, 0, { empty: true });
let bad = 0;
const ok = (name, good, more = '') => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'BAD ', name, more);
};
const title = () => c.run(`document.getElementById('doortitle')?.textContent || ''`),
  note = () => c.run(`document.querySelector('.doornote')?.textContent || ''`);
const press = sel =>
  c.run(
    `(()=>{const b=document.querySelector(${JSON.stringify(sel)});for(const t of ['pointerdown','mousedown','pointerup','mouseup'])b.dispatchEvent(new (t[0]==='p'?PointerEvent:MouseEvent)(t,{bubbles:true,cancelable:true}));b.click()})()`,
  ); // like a real mouse
const click = async sel => {
  await press(sel);
  await wait(120);
};
const until = async (js, ms = 4000) => {
  for (let i = 0; i < ms / 60; i++) {
    if (await c.run(js)) return true;
    await wait(60);
  }
  return false;
};
const calmPad = `document.getElementById('door').hidden || document.getElementById('door').classList.contains('leaving') || !document.querySelector('.pins i.on') && !document.querySelector('#doorstep.wrong')`;
const type = async pin => {
  await until(calmPad);
  for (const n of pin) await press(`[data-pin="${n}"]`);
  await wait(80);
  await until(calmPad, 6000);
  await wait(120);
};
const prove = async pin => {
  await wait(700);
  if ((await title()) === 'Type your PIN') await type(pin);
}; // the fingerprint may have answered already
const store = () =>
  readdirSync(c.folder)
    .filter(f => f.endsWith('.json'))
    .map(f => readFileSync(c.folder + '/' + f, 'utf8'))
    .join() +
  (existsSync(c.folder + '/Copies')
    ? readdirSync(c.folder + '/Copies')
        .map(f => readFileSync(c.folder + '/Copies/' + f, 'utf8'))
        .join()
    : '');
const again = async () => {
  await c.send('Page.reload');
  await wait(500);
};
await c.send('Page.navigate', { url });
await wait(500);
await c.run(`localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off')`);
await again();
await c.run(
  `(()=>{const d=parseData(${JSON.stringify(FAMILY)});d.sample=false;d.accounts[0].bank='MARKERBANK';d.incomes.push({name:'MARKERPAY',amount:777,hand:1});data=d;retake();drafts.income=[['MARKERDRAFT','5']];keepDrafts();render()})()`,
);
await wait(300);
ok(
  'before the lock the numbers can be read in the file',
  /MARKERBANK/.test(await store()) && /MARKERDRAFT/.test(await store()),
);
const before = await c.run('JSON.stringify(data)');
const setPin = async pin => {
  await click('#lock');
  await until(`document.getElementById('doortitle')?.textContent==='Choose a PIN'`);
  await type(pin);
  await until(`document.getElementById('doortitle')?.textContent==='Type it once more'`);
  await type(pin);
  await until(`document.querySelector('.code')`);
  const code = await c.run(`[...document.querySelectorAll('.code b')].map(b=>b.textContent).join('-')`);
  await click('#wrote');
  await click('[data-door=done]');
  await until(`document.querySelector('[data-door=yes]')`);
  await click('[data-door=no]');
  await until(`document.getElementById('door').hidden`);
  await wait(200);
  return code;
};
const PIN = '481592';
const swift = readFileSync(PROJECT + '/mac/Drashta.swift', 'utf8'),
  names = [...swift.matchAll(/does\(\s*"([^"]+)"/g)].map(m => m[1]).concat('Home', 'Net Worth', 'Undo');
await setPin(PIN);
await again();
ok('the door is shut', await c.run('locked'));
const door = await title(),
  hash = await c.run('location.hash'),
  files = readdirSync(c.folder).join(),
  sealed = await c.run(`localStorage.getItem('finance-app')+localStorage.getItem('finance-app-lock')`);
for (const name of names) {
  await c.ask('menu', { name });
  await wait(750);
  ok(
    name.padEnd(34),
    (await c.run('locked')) &&
      (await title()) === door &&
      (await c.run('location.hash')) === hash &&
      readdirSync(c.folder).join() === files &&
      !(await c.run(`document.body.innerText+JSON.stringify(data)`)).includes('MARK'),
  );
}
await Promise.race([c.run(`setUpLock().then(()=>1)`), wait(1500)]);
ok(
  'a second lock over the first is refused',
  (await title()) === door &&
    (await c.run(`localStorage.getItem('finance-app')+localStorage.getItem('finance-app-lock')`)) === sealed,
);
await type(PIN);
await until(`document.getElementById('door').hidden`);
ok(
  'the right PIN still opens it, with every number',
  !(await c.run('locked')) && (await c.run('JSON.stringify(data)')) === before,
);
await c.ask('menu', { name: 'Report' });
await wait(700);
ok(
  'open again: the menu works',
  (await c.run('location.hash')) === '#report' && (await c.run(`document.querySelectorAll('.sheet').length`)) > 5,
);
console.log('bad', bad, 'errors', c.errors);
c.stop();
process.exit(0);
