// install.sh, with a small stand-in for the app and a folder in place of GitHub.
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('node:child_process');
const { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

test('the installer: new, newer over older, and never a file with the wrong checksum', t => {
  if (process.platform !== 'darwin') return t.skip('only on a Mac');
  if (!spawnSync('pgrep', ['-x', 'Drashta']).status) return t.skip('Drashta is open, and then it does not install');
  const work = mkdtempSync(path.join(tmpdir(), 'dr-install-')),
    from = path.join(work, 'release'),
    to = path.join(work, 'My Applications'),
    script = readFileSync(path.join(__dirname, '../install.sh'), 'utf8');
  t.after(() => rmSync(work, { recursive: true, force: true }));
  mkdirSync(from);
  const release = version => {
    const app = path.join(work, version, 'Drashta.app');
    mkdirSync(path.join(app, 'Contents'), { recursive: true });
    writeFileSync(
      path.join(app, 'Contents/Info.plist'),
      `<plist version="1.0"><dict><key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`,
    );
    execFileSync('ditto', ['-c', '-k', '--keepParent', app, path.join(from, 'Drashta.zip')]);
    writeFileSync(path.join(from, 'SHA256SUMS'), execFileSync('shasum', ['-a', '256', 'Drashta.zip'], { cwd: from }));
  };
  const install = (text = script) =>
    spawnSync('sh', ['-s', '--', to], {
      input: text,
      env: { ...process.env, DRASHTA_FROM: 'file://' + from },
      encoding: 'utf8',
    });
  const there = () =>
    (readFileSync(path.join(to, 'Drashta.app/Contents/Info.plist'), 'utf8').match(/\d\.\d\.\d/) || [])[0];

  release('1.0.0');
  assert.notEqual(install(script.slice(0, script.indexOf('ditto'))).status, 0);
  assert.ok(!existsSync(to), 'half a script does nothing');

  assert.match(install().stdout, /version 1\.0\.0/);
  assert.equal(there(), '1.0.0');

  release('1.1.0');
  assert.match(install().stdout, /version 1\.1\.0/);
  assert.equal(there(), '1.1.0');

  release('6.6.6');
  appendFileSync(path.join(from, 'Drashta.zip'), 'x');
  const bad = install();
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /checksum/);
  assert.equal(there(), '1.1.0', 'the app that works stays');

  rmSync(path.join(from, 'Drashta.zip'));
  assert.match(install().stderr, /download did not work/);
  assert.equal(there(), '1.1.0');
});
