// Older versions began with a made-up family and saved it. It has to be gone, with and without a PIN, and own data has to stay: node mac/check/demo.mjs
import { start, FAMILY, PROJECT, wait } from './app.mjs';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
let bad = 0;
const ok = (n, good, more = '') => {
    if (!good) bad++;
    console.log(good ? 'ok  ' : 'BAD ', n, more);
  },
  folders = [],
  errors = [];
const place = (more = {}) => {
  const f = mkdtempSync(tmpdir() + '/dr-');
  folders.push(f);
  writeFileSync(f + '/data.json', JSON.stringify({ 'finance-app-seen': 'yes', 'finance-app-sound': 'off', ...more }));
  return f;
};
process.on('exit', () => folders.forEach(f => rmSync(f, { recursive: true, force: true })));
const PIN = '481592',
  demo = JSON.stringify({ ...JSON.parse(FAMILY), currency: 'EUR' }),
  HOME = PROJECT + '/samples/3 SBI home account.csv';
const until = async (c, js, ms = 9000) => {
    for (let i = 0; i < ms / 60; i++) {
      if (await c.run(js)) return true;
      await wait(60);
    }
    return false;
  },
  open = c => until(c, `!locked && document.getElementById('door').hidden`);
const unlock = async c => {
  await until(c, 'locked');
  await wait(500);
  for (const n of PIN) await c.ask('key', { sign: n, code: 0 });
  return open(c);
};
const lock = c =>
  c.run(
    `(async()=>{const raw=random(32);setInfo({pin:await slotFor('${PIN}',raw,'pin'),code:await slotFor('X',raw,'code'),finger:'',after:5});vault=await aesKey(raw);save()})()`,
  );
const SAYS = `document.getElementById('toast').innerText.includes('made-up family is gone')`,
  disk = f => readFileSync(f + '/data.json', 'utf8');
const held = c =>
    c.run(
      `JSON.stringify([data.sample,data.tx.length,data.accounts.length,data.debts.length,data.assets.length,data.funds.length,data.incomes.length,data.policies.length])`,
    ),
  NOTHING = '[false,0,0,0,0,0,0,0]';
const clean = async (c, name) => {
  let seen = '';
  for (const h of [
    'home',
    'add',
    'spending',
    'payments',
    'debt',
    'funds',
    'worth',
    'savings',
    'income',
    'hustle',
    'salary',
    'money',
    'report',
    'family',
  ]) {
    await c.run(`location.hash='#${h}'`);
    await wait(90);
    seen += await c.run(`document.querySelector('.app').innerText`);
  }
  ok(
    `${name}: no page shows the family`,
    !/Amit|Kavya|Orion|Bajaj|Muthoot|made-up|undefined|NaN/.test(seen),
    seen.match(/.{20}(Amit|Kavya|Orion|Bajaj|Muthoot|made-up|undefined|NaN).{20}/)?.[0] || '',
  );
};
const done = c => {
  errors.push(...c.errors);
  c.stop();
};
await Promise.all([
  (async () => {
    // saved without a PIN
    const c = await start(1280, 0, { folder: place({ 'finance-app': demo }), empty: true });
    await open(c);
    ok('it says so once', await until(c, SAYS));
    ok('saved family, no PIN: gone', (await held(c)) === NOTHING, await held(c));
    ok('the chosen currency stays', (await c.run('coin.code')) === 'EUR');
    ok('gone from the disk too', !/Orion/i.test(disk(c.folder)));
    await clean(c, 'no PIN');
    const copy = c.folder + '/backup.json';
    writeFileSync(copy, demo);
    await c.files([copy]);
    await until(c, `jobs.length===1 && !busy`);
    ok(
      'a backup of the family is not taken back',
      (await c.run('jobs[0].state')) === 'backup-bad' && (await held(c)) === NOTHING,
    );
    done(c);
  })(),
  (async () => {
    // saved behind a PIN, the way the older version did it
    const folder = place({ 'finance-app': demo }),
      old = await start(1280, 0, { folder });
    await open(old);
    ok('the older version still had it', await old.run('data.sample && data.tx.length>300'));
    await lock(old);
    await wait(500);
    done(old);
    await old.gone;
    const before = disk(folder).length;
    ok('and sealed it', !/Orion/i.test(disk(folder)) && before > 40000, `${before} signs`);
    const c = await start(1280, 0, { folder, empty: true });
    ok('behind a PIN: the PIN still opens it', await unlock(c));
    ok('and it says so', await until(c, SAYS));
    ok('the family is gone', (await held(c)) === NOTHING, await held(c));
    ok('the lock is still on', await c.run('Boolean(vault)'));
    await wait(400);
    ok('gone from the disk too', disk(folder).length < 5000, `${disk(folder).length} signs`);
    await clean(c, 'with a PIN');
    await c.files([HOME]);
    await until(c, `data.tx.length>20 && !busy`);
    await c.run('openSearch()');
    await c.run('undo()');
    ok('undo with the search open: the search closes', await c.run('!panel.open && !pic'));
    await c.run('openSearch()');
    await c.files([HOME]);
    await until(c, `data.tx.length>20 && !busy`);
    ok('a dropped file closes the panel too', !(await c.run('panel.open')));
    const mine = await c.run('JSON.stringify(data)');
    await wait(400);
    await c.send('Page.reload');
    ok('own payments added after that come back', (await unlock(c)) && (await c.run('JSON.stringify(data)')) === mine);
    done(c);
  })(),
  (async () => {
    // own data, locked by the older version
    const folder = place(),
      old = await start(1280, 0, { folder });
    await open(old);
    await old.files([HOME]);
    await until(old, `!data.sample && data.tx.length>20 && !busy`);
    await lock(old);
    await wait(500);
    const mine = await old.run('JSON.stringify(data)');
    done(old);
    await old.gone;
    const c = await start(1280, 0, { folder, empty: true });
    ok(
      'own data is untouched, to the last letter',
      (await unlock(c)) && mine.length > 2000 && (await c.run('JSON.stringify(data)')) === mine,
      `${mine.length} signs`,
    );
    await wait(300);
    ok('and nobody says anything about a family', !(await c.run(SAYS)));
    done(c);
  })(),
]);
ok('no errors', !errors.length, JSON.stringify(errors.slice(0, 3)));
console.log('bad', bad);
process.exit(0);
