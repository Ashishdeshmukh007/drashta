// Prints three times and looks if the app is still there: node mac/check/print.mjs
import { start } from './app.mjs';
import { existsSync, statSync, rmSync } from 'node:fs';
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const ok = (n, good, more = '') => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'BAD ', n, more);
};
const c = await start(1280);
let gone = false;
c.gone.then(() => {
  gone = true;
});
await c.run(
  `localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off'),localStorage.setItem('finance-app-theme','dark')`,
);
await c.send('Page.reload');
await wait(700);
await c.run(`(window.after=0, addEventListener('afterprint',()=>after++), location.hash='#family')`);
await wait(900);
for (let i = 1; i <= 3 && !gone; i++) {
  rmSync(c.folder + '/print.pdf', { force: true });
  await c.run(`[...document.querySelectorAll('button')].find(b=>/print/i.test(b.textContent)).click()`);
  for (let k = 0; k < 60 && !gone && !existsSync(c.folder + '/print.pdf'); k++) await wait(100);
  await wait(700);
  ok(
    `print ${i}: the paper is made and the app is still open`,
    !gone && existsSync(c.folder + '/print.pdf'),
    existsSync(c.folder + '/print.pdf') ? statSync(c.folder + '/print.pdf').size + ' bytes' : '',
  );
  if (gone) break;
}
if (!gone) {
  ok('the page hears that printing is over', (await c.run('after')) >= 3, await c.run('after'));
  ok('the theme is as before', (await c.run(`document.documentElement.dataset.theme`)) === 'dark');
  console.log('errors', c.errors, 'web', c.requests.length);
  c.stop();
}
console.log(bad ? 'bad ' + bad : 'all good');
process.exit(0);
