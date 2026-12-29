// Locked files, dropped and typed like a person: node mac/check/files.mjs pdf|excel|mix
import { start, PROJECT, OUT } from './app.mjs';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
const P = PROJECT + '/samples/',
  S = OUT,
  part = process.argv[2],
  wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const ok = (n, good, more = '') => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'BAD ', n, more);
};
const folder = mkdtempSync(tmpdir() + '/dr-');
process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
writeFileSync(
  folder + '/data.json',
  JSON.stringify({ 'finance-app-seen': 'yes', 'finance-app-sound': 'off', 'finance-app-theme': 'dark' }),
);
const c = await start(1280, 0, { folder, empty: true });
const until = async (js, ms = 30000) => {
  for (let i = 0; i < ms / 80; i++) {
    if (await c.run(js)) return true;
    await wait(80);
  }
  return false;
};
await until(`document.getElementById('door').hidden`);
const type = async text => {
    for (const s of text) await c.ask('key', { sign: s, code: 0 });
  },
  enter = () => c.ask('key', { sign: '\r', code: 36 }),
  states = () => c.run(`jobs.map(j=>j.state).join()`),
  idle = `!busy && jobs.length>0`;
const all = readdirSync(P),
  pdf = [all.find(f => /^1 /.test(f)), all.find(f => /^6 /.test(f))].map(f => P + f),
  locked = readdirSync(P + 'locked').map(f => P + 'locked/' + f),
  xlsx = locked.find(f => f.endsWith('.xlsx')),
  xls = locked.find(f => f.endsWith('.xls'));
if (part === 'pdf') {
  await c.files(pdf);
  await until(idle);
  ok(
    'two locked PDFs: the app asks',
    (await states()) === 'password,password',
    (await c.run(`document.querySelector('.job').innerText`)).replace(/\s+/g, ' '),
  );
  await wait(700);
  ok(
    'the box is fully in view',
    await c.run(
      `(()=>{const r=document.querySelector('.jobs').closest('.card').getBoundingClientRect();return r.bottom<=innerHeight||r.top<30&&r.top>=0})()`,
    ),
  );
  ok(
    'the cursor is already in the box',
    await c.run(`document.activeElement?.closest('.pass')!==null && document.activeElement.type==='password'`),
  );
  await c.picture(`${S}/pw-1.png`);
  await type('demo12');
  await enter();
  await wait(300);
  await until(idle);
  ok(
    'a wrong password is said, nothing is added',
    /That password did not open it/.test(await c.run(`document.querySelector('.jobs').innerText`)) &&
      (await c.run('data.tx.length')) === 0,
  );
  await type('demo');
  const place = () =>
    c.run(
      `(()=>{const r=document.activeElement.nextElementSibling.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`,
    );
  let p = await place();
  for (let i = 0; i < 40; i++) {
    await wait(90);
    const q = await place();
    if (q.y === p.y && q.x === p.x) break;
    p = q;
  }
  await c.ask('click', p);
  await wait(200);
  ok(
    'the eye button shows the letters',
    await c.run(`document.activeElement.type==='text' && document.activeElement.value==='demo'`),
  );
  await type('123');
  await c.picture(`${S}/pw-2.png`);
  await enter();
  await wait(400);
  await until(idle);
  ok('one password opens both', (await states()) === 'ok,funds', await states());
  ok(
    'payments and funds are in',
    (await c.run('data.tx.length')) > 50 && (await c.run('data.funds.length')) > 2 && !(await c.run('data.sample')),
    `${await c.run('data.tx.length')} payments, ${await c.run('data.funds.length')} funds`,
  );
  ok('the balance adds up', await c.run('jobs[0].got.adds'));
  await wait(300);
  await c.picture(`${S}/pw-3.png`);
}
if (part === 'excel') {
  await c.files([P + all.find(f => /^2 /.test(f))]);
  await until(idle);
  const want = await c.run(`JSON.stringify(data.tx.map(x=>[x.d,x.v,x.t]))`);
  for (const [name, file] of [
    ['new Excel', xlsx],
    ['old Excel', xls],
  ]) {
    await c.run(`jobs=[],passwords=[],data=emptyData(),retake(),save(),render()`).catch(() => {});
    c.errors.length = 0;
    await c.files([file]);
    await until(idle);
    ok(name + ': asks for the password', (await states()) === 'password');
    await type('wrong');
    await enter();
    await wait(300);
    await until(idle);
    ok(name + ': wrong password stays out', (await states()) === 'password' && (await c.run('data.tx.length')) === 0);
    const t = Date.now();
    await type('demo123');
    await enter();
    await wait(200);
    await until(idle);
    ok(
      name + ': opens and imports',
      (await states()) === 'ok' && (await c.run(`JSON.stringify(data.tx.map(x=>[x.d,x.v,x.t]))`)) === want,
      `${await c.run('data.tx.length')} payments, the same as from the open file, in ${((Date.now() - t) / 1000).toFixed(1)} s`,
    );
  }
}
if (part === 'mix') {
  await c.files([pdf[0], xlsx, xls, P + all.find(f => /^3 /.test(f))]);
  await until(`document.querySelector('.pass input')`);
  await until(idle);
  ok('locked and open files together', /password/.test(await states()), await states());
  // Letters typed while another file is still being read
  await c.run(`document.querySelector('.pass input').focus()`);
  await type('dem');
  await c.files([P + all.find(f => /^5 /.test(f))]);
  await wait(30);
  await type('o1');
  await until(idle);
  await type('23');
  await wait(150);
  const first = await c.run(`document.activeElement.value`);
  await wait(400);
  const later = await c.run(`document.activeElement.value`);
  ok('typing goes on while another file is read', later === 'demo123', `at once ${first}, a moment later ${later}`);
  await enter();
  await wait(300);
  await until(idle, 40000);
  ok('one password opened every file', !/password|locked|unknown|reading/.test(await states()), await states());
}
const disk = readdirSync(folder)
  .filter(f => f.endsWith('.json'))
  .map(f => readFileSync(folder + '/' + f, 'utf8'))
  .join();
await wait(200);
ok('the password is not on the disk', !disk.includes('demo123'));
ok('no errors', !c.errors.length, JSON.stringify(c.errors.slice(0, 2)));
console.log(part, 'bad', bad, '| web requests', c.requests.length);
c.stop();
await wait(200);
rmSync(folder, { recursive: true, force: true });
process.exit(0);
