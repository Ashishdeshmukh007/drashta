// Locked Excel files, made by an independent program (msoffcrypto-tool), not by this app. Run all checks with: node --test
const { test } = require('node:test'),
  assert = require('node:assert'),
  { createHash, randomBytes } = require('node:crypto'),
  { readFileSync, readdirSync } = require('node:fs');
globalThis.XLSX = require('../src/vendor/xlsx.js');
const { openExcel } = require('../src/passwords.js'),
  folder = `${__dirname}/../samples/`;
const cells = bytes => {
  const book = XLSX.read(bytes, { cellDates: true, raw: true });
  return book.SheetNames.map(name => XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1 }));
};
const open = cells(readFileSync(folder + '2 ICICI business account.xls')),
  files = readdirSync(folder + 'locked');

for (const name of files)
  test(name, async () => {
    const bytes = new Uint8Array(readFileSync(folder + 'locked/' + name));
    assert.throws(() => XLSX.read(bytes), /password|encrypt/i); // really locked
    assert.equal(await openExcel(bytes, 'demo124'), null);
    assert.equal(await openExcel(bytes, 'Demo123'), null);
    const plain = cells(await openExcel(bytes, 'demo123'));
    assert.ok(plain[0].length > 20);
    assert.deepEqual(plain, open); // every cell as in the open file
  });

test('the stirring of a password is the standard hash, step by step', async () => {
  for (const [name, size] of [
    ['SHA-1', 20],
    ['SHA-256', 32],
    ['SHA-512', 64],
  ]) {
    const start = randomBytes(size),
      n = Buffer.alloc(4);
    let want = start;
    for (let i = 0; i < 70000; i++) {
      n.writeUInt32LE(i);
      want = createHash(name.replace('-', '')).update(n).update(want).digest();
    }
    assert.deepEqual(Buffer.from(await openExcel.stir(name, new Uint8Array(start), 70000)), want, name);
  }
  await assert.rejects(openExcel.stir('SHA-1', new Uint8Array(20), 2e9), /encryption/); // a file that wants to keep the Mac busy for days
});

test('an unknown kind of lock is said, not guessed', async () => {
  const bytes = new Uint8Array(readFileSync(`${folder}locked/${files.find(f => f.endsWith('.xls'))}`)),
    at = Buffer.from(bytes).indexOf(Buffer.from([0x2f, 0, 54, 0, 1, 0, 1, 0]));
  bytes[at + 4] = 0; // the 1995 kind
  await assert.rejects(openExcel(bytes, 'demo123'), /encryption/);
});
