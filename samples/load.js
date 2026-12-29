// Reads the practice files in Node the way import.js reads them in the browser.
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const XLSX = require('../src/vendor/xlsx.js');
const { readRows, readPdf } = require('../src/read.js');
const s = require('../src/sense.js');
const { parseData } = require('../src/logic.js');
require('../src/vendor/pdf.js');
const dir = __dirname;

async function open(name) {
  const bytes = readFileSync(path.join(dir, name));
  if (!name.endsWith('.pdf')) {
    const book = XLSX.read(bytes, { cellDates: true, raw: true });
    return readRows(
      XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, raw: true, defval: '' }),
      name,
    );
  }
  return readPdf(await pagesOf(bytes), name);
}
async function pagesOf(bytes) {
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes), password: 'demo123', verbosity: 0 }).promise,
    pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n),
      top = page.view[3];
    pages.push(
      (await page.getTextContent()).items
        .filter(i => i.str)
        .map(i => ({
          s: i.str,
          x: i.transform[4],
          x1: i.transform[4] + i.width,
          y: top - i.transform[5],
          h: i.height,
        })),
    );
  }
  return pages;
}
const load = async () => {
  const data = parseData(JSON.stringify({ app: 'finance-app', incomes: [], debts: [] })),
    files = {};
  for (const f of readdirSync(dir).filter(f => /^\d .*\.(pdf|xls|csv)$/.test(f))) {
    const got = (files[f] = await open(f));
    if (got?.type === 'payments') got.added = s.addStatement(data, got);
    else if (got?.type === 'funds') data.funds = got.funds;
  }
  return { data, files };
};
module.exports = { load, pagesOf };
