# Practice files

Six months of an invented family, in the layouts real banks use. Every name, account and amount is made up.

**Try them:** open Drashta, choose **Add data** and drop all the files from this folder on the window. The password of the locked ones is `demo123`. You should end up with 403 payments and 8 funds.

| File | Shows |
|---|---|
| `1 HDFC salary account (password demo123).pdf` | A locked PDF with a running balance |
| `2 ICICI business account.xls` | An old Excel file with title lines above the table |
| `3 SBI home account.csv` | Plain text, newest first, with separate columns for money out and in |
| `4 HDFC credit card … 2026.pdf` | Six card statements, with refunds and the bill |
| `5 Axis credit card.csv` | A card file where a word, and not a minus, says which way the money went |
| `6 All mutual funds CAS (password demo123).pdf` | All funds in one locked statement |
| `Payment app screenshot.png` | A picture, read on your own computer |
| `locked/` | The same business account as Excel files with a password, old and new kind |

The rest is for the tests and the live demo:

- `make.js` writes all the files, and `truth.json`: what the app has to find in them. It needs Google Chrome and [qpdf](https://qpdf.sourceforge.io). Run it with `node samples/make.js`.
- `build.js` turns them into `family.js`, the family as it looks inside the app.
- `load.js` reads the files in the tests, the way the app does.

`npm test` compares what is read with `truth.json`, to the last paisa.
