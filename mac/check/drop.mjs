// A file dragged into the window and rows pasted from Excel, through the Mac's own ways: node mac/check/drop.mjs
import { start, PROJECT } from './app.mjs';
const P = PROJECT + '/samples/',
  wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const ok = (n, good, more = '') => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'BAD ', n, more);
};
const c = await start(1280, 0, { empty: true });
await c.run(`localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off')`);
await c.send('Page.reload');
await wait(700);
const until = async (js, ms = 9000) => {
  for (let i = 0; i < ms / 60; i++) {
    if (await c.run(js)) return true;
    await wait(60);
  }
  return false;
};
ok(
  'the window takes a dragged file',
  (await c.ask('drop', {
    paths: [P + '2 ICICI business account.xls', P + '3 SBI home account.csv'],
    x: 700,
    y: 400,
  })) === true,
);
ok(
  'dropped on Home: both files are read',
  await until(`jobs.length===2 && jobs.every(j=>j.state==='ok') && !busy`),
  await c.run(`location.hash + ' ' + jobs.map(j=>j.name.slice(0,14)+': '+j.state).join(' | ')`),
);
ok('the "let go here" cover is gone again', !(await c.run(`document.body.classList.contains('dropping')`)));
const n = await c.run('data.tx.length');
ok('payments are in', n > 20, n);
await c.ask('drop', { paths: [P + 'locked/ICICI business account, old Excel (password demo123).xls'], x: 700, y: 400 });
ok('a dropped locked file asks for its password', await until(`!!document.querySelector('.pass input')`));
await wait(300);
for (const sign of 'demo123') {
  await c.ask('key', { sign, code: 0, mods: 0 });
}
await wait(200);
ok(
  'real key presses land in the password box',
  (await c.run(`document.querySelector('.pass input')?.value`)) === 'demo123',
  await c.run(`document.querySelector('.pass input')?.value`),
);
await c.ask('key', { sign: '\r', code: 36, mods: 0 });
ok(
  'Return opens the file',
  await until(`!document.querySelector('.pass') && !busy`, 15000),
  await c.run(`jobs.at(-1).state`),
);
// rows from Excel, pasted with the menu's Paste
await c.run(`location.hash='#money'`);
await wait(900);
await c.run(`document.querySelector('[data-fill=spending]').click()`);
await until(`!!document.querySelector('[data-cell="0.0"]')`);
await wait(500);
await c.run(`document.querySelector('[data-cell="0.0"]').focus()`);
await c.ask('clip', {
  text: 'Rent\t1,25,000\tEvery month\tRent and home\nCar service\t12000\tonce a year\tVehicle service and repairs',
});
const front = await c.ask('menu', { name: 'Paste' });
if (front) await until(`!!document.querySelector('[data-cell="1.1"]')?.value`);
await wait(200);
await c.ask('clip', { back: 1 });
const got = await c.run(`[...document.querySelectorAll('[data-cell]')].slice(0,10).map(i=>i.value).join('|')`);
if (!front) console.log('NOT CHECKED  pasting with the menu: the screen is locked or another app is in front');
else
  ok(
    'rows from Excel land in rows and columns',
    /^Rent\|1,25,000\|Every month\|Rent and home/.test(got) && /Car service\|12000/.test(got),
    got,
  );
await c.ask('key', { sign: 'z', code: 6, mods: 1048576 });
await wait(200);
console.log(
  bad ? 'bad ' + bad : 'all good',
  '| errors',
  JSON.stringify(c.errors.slice(0, 4)),
  '| web requests',
  c.requests.length,
);
c.stop();
process.exit(0);
