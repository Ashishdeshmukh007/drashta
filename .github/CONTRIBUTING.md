# Helping with Drashta

Thank you for looking in. The most useful help is small: a bank that does not work yet, a sum that looks wrong, a sentence that is hard to understand.

> [!IMPORTANT]
> **Never attach a real statement, backup or screenshot of your own money**, not in an issue, not in a pull request, not "with the numbers blacked out". Column names and one made-up line are all that is needed.

## Get started

You need [Node](https://nodejs.org) 22 or newer for the tests, and Apple's command line tools (`xcode-select --install`) if you want to build the Mac app. There is nothing to install and no build step for the screens.

```sh
git clone https://github.com/Ashishdeshmukh007/drashta.git
cd drashta
npm test                 # all sums and readers, a few seconds
open src/index.html      # the app in your browser
sh mac/build.sh          # the Mac app, into /Applications
sh mac/build.sh ~/Desktop     # or somewhere else
```

The practice files in [`samples/`](../samples) belong to an invented family. Drop them all on the window to see a full app. The password of the locked ones is `demo123`.

[docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) shows the way a statement takes through the code and what each file does.

## Teach it your bank

A table is read by its column headings, so most banks work without any code. When yours does not, this is a good first contribution, and it takes four steps.

**1. Write down three payments in your bank's layout.** Open [`test/banks.test.js`](../test/banks.test.js) and add an entry to `FILES`. Keep the headings exactly as your bank prints them. The payments are always the same three, so the test knows the right answer: 54.30 out, 2,500 in, 100 out.

```js
'My Bank': [
  'EUR',
  'Datum;Tekst;Bedrag\n01-12-2026;Albert Heijn;-54,30\n02-12-2026;ACME salary;2.500,00\n03-12-2026;IKEA;-100,00',
],
```

**2. Run it.** `node --test test/banks.test.js`. If it passes, your bank already works, and the test makes sure it stays that way. Send it.

**3. If it fails, a heading is not known yet.** Add the word to the right line of `COLUMNS` in [`src/read.js`](../src/read.js).

**4. Give the bank its name** in `BANKS`, a little further down in the same file, so the app can say "HDFC Bank" and not "Bank account".

PDF statements work the same way: the app turns the page back into a table first. If a PDF goes wrong, open a [bank report](https://github.com/Ashishdeshmukh007/drashta/issues/new?template=bank.yml) with the headings and one invented line.

## Rules of the house

- **Nothing goes online.** No request, no font, no analytics, no "check for updates". The page forbids it, and a test looks for it.
- **No new dependencies.** The four libraries in `src/vendor` read PDF, Excel and pictures. Everything else is a few lines of plain JavaScript.
- **Sums live apart from screens.** A file that starts with "No screen code" has none, so a test can call it directly.
- **Every sum has a test**, and a test must be able to fail. Break your code on purpose once and see that it does.
- **Money is added in whole paise or cents**, never as fractions that drift.
- **Say what is a guess.** When the app is not sure, it asks or marks the number. It never invents one.
- **Plain words.** A person who has never heard of "amortisation" should understand every screen.
- **Both looks, all widths.** Check a new screen in dark and light, and at 390 pixels wide.

`npm run format` puts the code in the house style (Prettier and Apple's swift-format).

## Checking the real app

`npm run check` builds a test copy of the Mac app with its own data folder and uses it like a person would: it drops files, types PINs, taps every chart and prints the report. It takes about five minutes and leaves your own Drashta alone. Run a part of it with a name: `node mac/check/run.mjs lock report`. Keep the Mac unlocked meanwhile: behind a locked screen the security chip gives no keys, and the checks of the lock cannot pass.

## Sending it

1. Fork, make a branch, keep the change small and about one thing.
2. `npm test` must pass.
3. If a screen changed, add a picture of it, made with the practice files.

By sending a change you agree that it is shared under the [AGPL-3.0](../LICENSE), like the rest. Please be kind to each other: the [code of conduct](CODE_OF_CONDUCT.md) is short.
