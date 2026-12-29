// Every check of the app itself, three at a time: node mac/check/run.mjs   Only some of them: node mac/check/run.mjs lock report
import { execFileSync, spawn } from 'node:child_process';
const LIST = [
  'lock a',
  'lock b',
  'lock c',
  'lock d',
  'menu',
  'files pdf',
  'files excel',
  'files mix',
  'report a',
  'report b',
  'pdf 4',
  'people 1 30',
  'everyone 1 25 1280',
  'everyone 2 25 700',
  'taps a',
  'taps b',
  'taps c',
  'flow',
  'fill',
  'tour',
  'demo',
  'bank',
  'print',
  'kinds',
  'robot 1 1280 family 40',
  'robot 2 900 files 40',
  'robot 3 1440 empty 40',
];
const ALONE = ['drop']; // it pastes from the clipboard, and that only works in the app that is in front
const only = process.argv.slice(2),
  mine = l => l.filter(x => !only.length || only.includes(x.split(' ')[0]));
let bad = 0,
  open = 0;
const one = line =>
  new Promise(done => {
    const [name, ...rest] = line.split(' '),
      from = Date.now(),
      p = spawn('node', [`${import.meta.dirname}/${name}.mjs`, ...rest]);
    let out = '';
    const slow = setTimeout(() => {
      out += '\nBAD  too slow, stopped';
      p.kill();
    }, 240000);
    for (const s of [p.stdout, p.stderr])
      s.on('data', d => {
        out += d;
      });
    p.on('exit', code => {
      clearTimeout(slow);
      const wrong = out.split('\n').filter(l => /^\s*BAD|problems [1-9]|^\s+- /.test(l)),
        good = !code && !wrong.length;
      if (!good) bad++;
      const left = out.split('\n').filter(l => l.startsWith('NOT CHECKED'));
      open += left.length;
      console.log(
        `${good ? 'good' : 'BAD '}  ${line} (${Math.round((Date.now() - from) / 1000)} s)${good ? '' : '\n' + (wrong.length ? wrong : out.trim().split('\n').slice(-12)).join('\n')}${left.map(l => '\n      ' + l).join('')}`,
      );
      done();
    });
  });
console.log(
  execFileSync('sh', [import.meta.dirname + '/build.sh'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim(),
);
const waiting = mine(LIST);
await Promise.all(
  [1, 2, 3].map(async () => {
    while (waiting.length) await one(waiting.shift());
  }),
);
for (const line of mine(ALONE)) await one(line);
console.log((bad ? `${bad} went wrong` : 'All good') + (open ? `, ${open} not checked` : ''));
process.exit(bad ? 1 : 0);
