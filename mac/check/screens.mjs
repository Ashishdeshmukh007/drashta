// New pictures of the real window for docs/screens, and the example report, all but "start" with the made-up family: node mac/check/screens.mjs
import { start, wait, PROJECT, OUT } from './app.mjs';
import { spawnSync } from 'node:child_process';
import { copyFileSync, readdirSync, readFileSync } from 'node:fs';
spawnSync('sh', [import.meta.dirname + '/build.sh']); // never pictures of yesterday's app
const dim = /ScreenIsLocked<\/key>\s*<true/.test(
  spawnSync('ioreg', ['-n', 'Root', '-d1', '-a'], { encoding: 'utf8' }).stdout,
); // then every picture of the window comes out blank
const TO = PROJECT + '/docs/screens',
  PDF = PROJECT + '/docs/example-report.pdf',
  LOCKED = PROJECT + '/samples/' + readdirSync(PROJECT + '/samples').find(f => /^1 /.test(f));
const PAGES = [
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
  'report',
  'family',
];
const open = async (c, theme, seen) => {
  await c.run(
    `${seen ? `localStorage.setItem('finance-app-seen','yes')` : `localStorage.removeItem('finance-app-seen')`},localStorage.setItem('finance-app-sound','off'),localStorage.setItem('finance-app-theme','${theme}')`,
  );
  await c.send('Page.reload');
  await c.size(1440, 900);
};
const inside = async c => {
  for (let i = 0; i < 80 && !(await c.run(`document.getElementById('door').hidden`)); i++) await wait(80);
};
const old = []; // macOS sometimes gives no picture of a window
const take = async (c, name) => {
  if (dim) return;
  const png = `${OUT}/${name}.png`;
  let got = false;
  for (let i = 0; i < 8 && !got; i++) if (!(got = await c.ask('self', { path: png }))) await wait(400);
  if (!got) return old.push(name);
  spawnSync('sips', [
    '--resampleWidth',
    '1440',
    '-s',
    'format',
    'jpeg',
    '-s',
    'formatOptions',
    '82',
    png,
    '--out',
    `${TO}/${name}.jpg`,
  ]);
};
const wrong = (
  await Promise.all(
    ['dark', 'light'].map(async theme => {
      const first = await start(1440, 0, { empty: true });
      await open(first, theme, true);
      await inside(first);
      await wait(1700);
      await take(first, `start-${theme}`);
      first.stop();
      const c = await start(1440);
      await open(c, theme, false);
      await wait(4200);
      await take(c, `welcome-${theme}`);
      await open(c, theme, true);
      await wait(900);
      await c.run('greet()');
      await wait(1150);
      await take(c, `greeting-${theme}`);
      await inside(c);
      for (const page of PAGES) {
        await c.run(`location.hash='#${page}'`);
        await wait(1700);
        await take(c, `${page}-${theme}`);
      }
      if (theme === 'dark') {
        await c.run(`location.hash='#report'`);
        await wait(700);
        await c.run(`document.querySelector('[data-act=paper-pdf]').click()`);
        let pdf;
        for (let i = 0; i < 200 && !(pdf = readdirSync(c.folder).find(f => f.endsWith('.pdf'))); i++) await wait(100);
        await wait(1200);
        copyFileSync(`${c.folder}/${pdf}`, PDF);
      }
      await c.files([LOCKED]);
      for (let i = 0; i < 100 && !(await c.run(`!!document.querySelector('.pass input')`)); i++) await wait(100);
      await c.run(`document.getElementById('toast').classList.remove('on')`);
      await wait(1500);
      await take(c, `password-${theme}`);
      await c.run(
        `(async()=>{const raw=random(32);setInfo({pin:await slotFor('481592',raw,'pin'),code:await slotFor('X',raw,'code'),finger:'',after:5});vault=await aesKey(raw);save()})()`,
      );
      await wait(500);
      await c.send('Page.reload');
      await wait(1800);
      await take(c, `lock-${theme}`);
      if (theme === 'dark') {
        // four pages of the report in one picture
        spawnSync(OUT + '/pages', [PDF, OUT + '/paper']);
        const all = ['01', '02', '08', '15']
          .map(
            n =>
              `<img style="width:327px;height:462px;box-shadow:0 8px 26px #0b132855" src="data:image/png;base64,${readFileSync(`${OUT}/paper-${n}.png`).toString('base64')}">`,
          )
          .join('');
        await c.size(1440, 522);
        await c.run(
          `document.body.innerHTML='<div style="position:fixed;inset:0;display:flex;gap:24px;padding:30px;background:#cfd8ea"></div>',document.body.firstChild.innerHTML=${JSON.stringify(all)},0`,
        );
        await wait(900);
        await c.ask('shot', { path: `${OUT}/paper.png` });
        spawnSync('sips', [
          '-s',
          'format',
          'jpeg',
          '-s',
          'formatOptions',
          '86',
          `${OUT}/paper.png`,
          '--out',
          `${TO}/report-pages.jpg`,
        ]);
      }
      c.stop();
      return c.errors;
    }),
  )
).flat();
console.log(
  wrong.length
    ? wrong
    : dim
      ? 'The example report is new, the pictures are the old ones: unlock this Mac and run it again.'
      : old.length
        ? `Still the old picture, run it again: ${old.join(', ')}`
        : `${readdirSync(TO).filter(f => f.endsWith('.jpg')).length} pictures in docs/screens`,
);
process.exit(wrong.length || old.length ? 1 : 0);
