# How Drashta works

Drashta is one web page and one small Mac program around it. The page does all the thinking. The Mac program gives it a window, a safe place for its data, a fingerprint reader, menus and a printer.

There is no server, no framework, no build step for the page, and nothing to install. You can open [`src/index.html`](../src/index.html) in a browser and it works.

## The way of a statement

```mermaid
flowchart TD
  drop["A file is dropped"] --> kind{"What is it?"}
  kind -->|PDF| pdf["pdf.js gives words with positions<br><b>read.js</b> puts them back into rows"]
  kind -->|Excel, CSV, ODS| table["xlsx.js gives rows"]
  kind -->|photo or scan| photo["<b>photo.js</b> reads the letters,<br>then goes the PDF way"]
  kind -->|a filled Drashta sheet| sheet["<b>sheets.js</b>"]
  pdf --> cols["<b>read.js</b> finds the columns"]
  table --> cols
  photo --> cols
  cols --> proof{"Does the running<br>balance add up?"}
  proof -->|yes| save["Added to your data"]
  proof -->|no, or no balance| ask["Said on the screen,<br>and asked where it matters"]
  ask --> save
  sheet --> look["Shown to you first"] --> save
  photo -.-> look
  save --> sense["<b>sense.js</b> gives every payment a name and a kind,<br>pairs up your own transfers, finds what repeats"]
  sense --> screens["Screens, report, plans"]
```

Three ideas carry most of it:

**The balance is the proof.** A statement prints a balance beside each payment. If the app read a line wrong, or missed one, the next balance does not fit. So the app does not have to trust itself: it recalculates the balance line by line, and says when it does not add up. The same trick tells which column is money out when a bank does not say so.

**Your own money moving is not spending.** The same amount leaves one account and arrives in another within a few days, or a card bill is paid from the bank. `sense.js` finds both halves and leaves them out of income and spending. Without this, every total would be too big.

**A guess is marked as a guess.** Kinds, rates and forecasts that the app worked out by itself can be changed, and where a number rests on one, the screen says so.

## What is where

The files in `src/` are plain scripts that share one page. They are loaded in the order in which `index.html` lists them. The ones marked "sums" contain no screen code, so the tests load them directly in Node.

| File | What it does | |
|---|---|---|
| `logic.js` | Currencies, money, dates, and the three ways to clear loans | sums |
| `read.js` | Statement text or table → payments and fund holdings. Column names and bank names are here | sums |
| `sense.js` | Who, what for, own transfers, repeating bills, the monthly plan, the best next step | sums |
| `plans.js` | Savings, spending leaks, income streams, side business scores, salary talks | sums |
| `ahead.js` | The next weeks in the bank, bad days, what changed this month, reminders | sums |
| `explain.js` | "How is this worked out?", and the app checking its own sums | sums |
| `report.js` | What stands in the printed report | sums |
| `sheets.js` | The fill-in Excel sheets and the same form inside the app | sums |
| `passwords.js` | Opens Excel files that have a password | sums |
| `lock.js` | PIN, paper code and fingerprint | |
| `photo.js` | Picture → words with positions, which then go the PDF way | |
| `import.js`, `review.js`, `fill.js` | Add data: drop, check, type | |
| `app.js` | Pages, saving, settings | |
| `home.js`, `pays.js`, `tools.js`, `extras.js`, `paper.js`, `welcome.js` | The screens | |
| `charts.js`, `eye.js`, `sound.js` | Charts, the living logo, the welcome sound | |

| Folder | What is in it |
|---|---|
| `mac/` | `Drashta.swift` (the whole Mac program), the icon, and `check/`, which uses the real app like a person would |
| `test/` | Tests for every sum and reader. `npm test` |
| `samples/` | Statements of an invented family, and the script that makes them |
| `site/` | The website and the live demo |
| `docs/` | This page, the pictures and an example report |

## The Mac program

[`mac/Drashta.swift`](../mac/Drashta.swift) opens the page in WebKit, the engine that is already part of macOS. That keeps the app at 12 MB, most of which is the letter reader for photos.

The page talks to the Mac through one door, `webkit.messageHandlers.drashta`, with a handful of words: `keep` (save this), `print`, `pdf`, `seal` and `open` (the fingerprint), `tie` and `untie` (the PIN and the security chip), `look` (dark or light). The page's `localStorage` is replaced by the app's own file, so the screens save in the same way in the browser and on the Mac.

The data is one JSON file in `~/Library/Application Support/Drashta`. It is written in one step, so a crash never leaves half a file. On the first use of each day the last version is put aside, and 14 of those copies are kept. **File, Go Back to an Earlier Day** opens them. If the file is ever damaged, the newest good copy is opened and the damaged one is kept too.

## Staying offline

The page's own security policy says `default-src 'none'; connect-src 'none'; form-action 'none'`, the Mac program refuses to open any page that is not its own, and a test reads the source for web addresses and for every browser function that could send something. What this covers, and what it does not, is in [SECURITY.md](../.github/SECURITY.md).

## Money without rounding drift

Computers cannot store 0.10 exactly, and a thousand small errors make a visible one. Every list is therefore added in whole paise or cents, and rounded at one place only. The tests compare each total with a second way to work it out: loans with the bank's formula and month by month, net worth item by item, a year with its twelve months. They do it in all twelve currencies, with made-up people who have far too much or almost nothing.

The app does the same for you. **Net worth, The app checks its own sums** runs those comparisons on your real numbers.

## Why it is built this way

| Choice | Reason |
|---|---|
| No framework, no packages | A finance app should be readable to the end. Fewer parts also means fewer strangers to trust |
| A web page inside a Mac program | One set of screens works in the app, in the browser and in the demo, and the sums can be tested in seconds |
| Libraries stored in the repository | Nothing is fetched, so nothing can change behind your back. Versions are in [`src/vendor/README.md`](../src/vendor/README.md) |
| Files instead of bank sync | Sync needs a company that holds the key to your accounts. A file needs nobody |
| Plain words on every screen | The people who need this most have never opened a finance book |
