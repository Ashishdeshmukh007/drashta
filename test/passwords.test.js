// Locked Excel files, made by an independent program (msoffcrypto-tool), not by this app. Run all checks with: node --test
const { test } = require('node:test'),
  assert = require('node:assert'),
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

test('an unknown kind of lock is said, not guessed', async () => {
  const bytes = new Uint8Array(readFileSync(`${folder}locked/${files.find(f => f.endsWith('.xls'))}`)),
    at = Buffer.from(bytes).indexOf(Buffer.from([0x2f, 0, 54, 0, 1, 0, 1, 0]));
  bytes[at + 4] = 0; // the 1995 kind
  await assert.rejects(openExcel(bytes, 'demo123'), /encryption/);
});
