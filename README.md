<div align="center">

<img src="docs/art/logo.svg" width="104" alt="Drashta logo: an open eye with three gold lashes">

# Drashta

### See it all. Stay free.

The private, offline personal finance app for Mac.<br>
Drop in your bank and card statements. See spending, budget, loans, investments and net worth in one place.<br>
**No account. No cloud. No tracking.**

[**Live demo**](https://ashishdeshmukh007.github.io/drashta/demo/) · [**Download**](https://github.com/Ashishdeshmukh007/drashta/releases/latest) · [Website](https://ashishdeshmukh007.github.io/drashta/) · [How it works](docs/ARCHITECTURE.md) · [Questions](#questions)

[![Tests](https://img.shields.io/github/actions/workflow/status/Ashishdeshmukh007/drashta/test.yml?branch=main&label=tests&labelColor=14224a&style=flat-square)](https://github.com/Ashishdeshmukh007/drashta/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/Ashishdeshmukh007/drashta?label=release&labelColor=14224a&color=ffb51f&style=flat-square)](https://github.com/Ashishdeshmukh007/drashta/releases/latest)
[![macOS 14 or newer](https://img.shields.io/badge/macOS-14%2B-ffb51f?labelColor=14224a&style=flat-square)](#get-it)
[![Licence: AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-ffb51f?labelColor=14224a&style=flat-square)](LICENSE)

</div>

<a href="https://ashishdeshmukh007.github.io/drashta/demo/"><img src="docs/art/hero.webp" alt="The Home screen of Drashta, half in the dark look and half in the light one: what is safe to spend till month end, the best next step, money in and out by month, and net worth"></a>

## Watch it work

Eleven statement files go in, one password is typed once, and the whole picture is there. Nothing leaves the Mac.

<a href="https://ashishdeshmukh007.github.io/drashta/demo/"><img src="docs/art/film.webp" alt="Short film: files are dropped on the window, a locked PDF asks for its password, then the Home, Loans and Net worth screens fill themselves"></a>

<sub>Every person, bank account and number in the pictures is invented. <a href="docs/SCREENS.md">See every screen, in dark and light</a>.</sub>

## The questions it answers

<table>
<tr>
<td width="50%" valign="top">
<a href="https://ashishdeshmukh007.github.io/drashta/demo/#home"><picture><source media="(prefers-color-scheme: light)" srcset="docs/art/ask-spend-light.webp"><img src="docs/art/ask-spend-dark.webp" alt="Safe to spend till month end, with the best next step beside it"></picture></a>
<b>What can I still spend this month?</b><br>
Bills, loan payments (EMIs) and savings are taken out first. What is left is yours, by the day. Type a price and it says if you can afford it.
</td>
<td width="50%" valign="top">
<a href="https://ashishdeshmukh007.github.io/drashta/demo/#spending"><picture><source media="(prefers-color-scheme: light)" srcset="docs/art/ask-where-light.webp"><img src="docs/art/ask-where-dark.webp" alt="Money in and out by month, and the last month in one minute"></picture></a>
<b>Where does the money go?</b><br>
Every payment gets a kind by itself. Money that only moves between your own accounts is not counted. Every chart can be tapped, and the list follows.
</td>
</tr>
<tr>
<td valign="top">
<a href="https://ashishdeshmukh007.github.io/drashta/demo/#debt"><picture><source media="(prefers-color-scheme: light)" srcset="docs/art/ask-loans-light.webp"><img src="docs/art/ask-loans-dark.webp" alt="Three ways to clear the loans side by side, with the date and interest of each"></picture></a>
<b>When am I free of my loans?</b><br>
Snowball, avalanche and a mix of both, side by side, with the end date and the interest of each. Move a slider and watch the date come closer.
</td>
<td valign="top">
<a href="https://ashishdeshmukh007.github.io/drashta/demo/#worth"><picture><source media="(prefers-color-scheme: light)" srcset="docs/art/ask-worth-light.webp"><img src="docs/art/ask-worth-dark.webp" alt="Net worth, what it is made of, and every item added one by one"></picture></a>
<b>What am I worth?</b><br>
Everything you own minus everything you owe, each item added one by one with the total at the end. Funds, shares, gold, property, pension, cash.
</td>
</tr>
<tr>
<td valign="top">
<a href="https://ashishdeshmukh007.github.io/drashta/demo/#savings"><picture><source media="(prefers-color-scheme: light)" srcset="docs/art/ask-next-light.webp"><img src="docs/art/ask-next-dark.webp" alt="A savings plan with a ladder of goals and three speeds"></picture></a>
<b>What should I do next?</b><br>
One best use of your money right now, then the plan after it: safety money, savings at three speeds, and seven ways to earn more, judged for your own hours and capital.
</td>
<td valign="top">
<a href="docs/example-report.pdf"><img src="docs/art/report.webp" alt="Pages of the printed money report"></a>
<b>Can I have it on paper?</b><br>
A money report the way a good adviser leaves it on the table: where you stand, what it means, what to do first, and how each number was made. <a href="docs/example-report.pdf">Open the example</a>.
</td>
</tr>
</table>

## Get it

**Download.** Take `Drashta.dmg` (6 MB) from the [latest release](https://github.com/Ashishdeshmukh007/drashta/releases/latest), open it and drag the eye into Applications. It runs on macOS 14 or newer, on Apple and Intel chips.

> [!NOTE]
> The first time, macOS says it cannot check the app. Apple checks only apps from its paid developer programme, and Drashta is not in it yet. Open **System Settings, Privacy & Security** and press **Open Anyway**. The two ways below do not show the message.

**Or one line in Terminal.** [`install.sh`](install.sh) gets the same release, compares its SHA-256 and puts it in Applications. It is short: read it first.

```sh
curl -fsSL https://raw.githubusercontent.com/Ashishdeshmukh007/drashta/main/install.sh | sh
```

**Or build it yourself.** It takes a few seconds and needs only Apple's command line tools (`xcode-select --install`). There are no packages to fetch.

```sh
git clone https://github.com/Ashishdeshmukh007/drashta.git
cd drashta && sh mac/build.sh
```

Not on a Mac? Try the [live demo](https://ashishdeshmukh007.github.io/drashta/demo/), or download this repository and open `src/index.html` in a browser. It is the same app without the Mac extras (Touch ID, daily copies, files dropped on the Dock). No server is needed.

## What it reads

| You have | What happens |
|---|---|
| **PDF, Excel, CSV, OpenDocument** from the bank | Payments are read and checked against the printed balance, to the last paisa or cent |
| **Files locked with a password** | It asks once, uses the password only to open the file, and never saves it |
| **Card statements** | Purchases, refunds, fees and the bill. The bill you paid from the bank is not counted twice |
| **Mutual funds, pension, broker** | CAMS, KFintech, CDSL and NPS statements, and holdings exported from a broker |
| **A screenshot or a photo** | Payment app screens and passbooks are read on the Mac. You see every line before it counts |
| **Nothing yet** | Eight ready Excel sheets with an example in each, or type it in the app |

These layouts have a test of their own:

- **India:** HDFC, ICICI, SBI, Axis, Kotak
- **Europe:** N26, Revolut, Sparkasse, DKB, ING, comdirect, Boursorama, Fineco, Nordea, mBank, PostFinance
- **Britain and the US:** Monzo, Starling, Barclays, NatWest, HSBC, Chase, Bank of America, Wells Fargo

A bank it has never seen usually works too: the app looks for the columns, proves them against the balance, and asks when it is not sure. Twelve currencies are written the way each country writes them.

The tests use invented payments in each bank's layout, so your real file may still surprise it. **Something reads wrong, or your bank does not work?** [Send its column names](https://github.com/Ashishdeshmukh007/drashta/issues/new?template=bank.yml), never the statement itself.

## Private, and you can check

Easy to say, so here is how to prove it in a minute:

1. **Switch off the Wi-Fi.** Everything still works, also reading photos.
2. **Read one line.** [`src/index.html`](src/index.html) tells the web engine to refuse every connection: `connect-src 'none'`.
3. **Ask your Mac.** With the app open, this prints nothing: `lsof -i -a -p $(pgrep -x Drashta)`

Your data is one file on your Mac, in `~/Library/Application Support/Drashta`, with a copy for each of the last 14 days you used it. Set a PIN and it is scrambled with AES-256. The PIN and Touch ID work only together with the security chip in your Mac, so a copied file stays shut on any other computer. A paper code gets you back in if you forget the PIN or change to a new Mac. What this protects against, and what it does not, is written down in [SECURITY.md](.github/SECURITY.md).

## Can I trust the numbers?

- **Every number explains itself.** Press **How?** beside it and see the sum, line by line.
- **The app checks its own work.** Bank balances, doubles, transfers and totals are added up a second way, and the result is shown on the Net worth page.
- **The tests are strict.** Interest is compared with the bank formula, and every total must match to the last paisa in all twelve currencies. Run them with `npm test`; there is nothing to install first.
- **When it does not know, it says so.** Guesses are marked as guesses, and a line it could not read is reported, never hidden.

## How it differs

The short comparison, if you are looking for a private and open-source alternative to Mint (closed in 2024), YNAB or your own spreadsheet:

| | Cloud money apps | A spreadsheet | A self-hosted server | **Drashta** |
|---|---|---|---|---|
| Your data is | on their servers | wherever you save it | on a server you look after | **in one file on your Mac** |
| Needs an account | yes | no | your own | **no** |
| Works with Wi-Fi off | rarely | yes | at home | **always** |
| Reads your bank's PDF | rarely | no | some, with rules you write | **yes, also when locked** |
| Tells you what to do next | sometimes | no | rarely | **yes, with the sums** |

Something else may suit you better, and that is fine. For budgeting in envelopes with bank sync, see [Actual](https://github.com/actualbudget/actual). For a server the whole household logs into, see [Firefly III](https://github.com/firefly-iii/firefly-iii). For following a portfolio day by day, see [Ghostfolio](https://github.com/ghostfolio/ghostfolio) or [Wealthfolio](https://github.com/wealthfolio/wealthfolio). For plain-text accounting, see [Paisa](https://github.com/ananthakumaran/paisa).

## How it is built

Plain HTML, CSS and JavaScript in [`src/`](src), and one Swift file, [`mac/Drashta.swift`](mac/Drashta.swift), that makes it a Mac app. No framework, no build step, no `node_modules`. Four open-source readers (PDF, Excel, pictures and their English word list) are kept in [`src/vendor/`](src/vendor), so nothing is fetched when you run it.

```mermaid
flowchart LR
  F["PDF, Excel, CSV, photo"] --> R["read.js<br>finds the payments,<br>proves the balance"]
  R --> S["sense.js<br>who, what for,<br>own transfers"]
  S --> P["plans.js, logic.js<br>budget, loans, savings"]
  P --> H["Screens"]
  P --> D["Printed report"]
  S -. sealed with your PIN .-> K[("One file<br>on your Mac")]
  K ~~~ room[" "]:::none
  classDef none fill:none,stroke:none
```

The longer story, with the reasons, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Questions

<details>
<summary><b>Is it really free?</b></summary>

Yes. It is free software under the AGPL-3.0. There is no paid version and nothing to subscribe to.
</details>

<details>
<summary><b>Can I move my data out again?</b></summary>

Any time: a backup file (plain JSON), your numbers as Excel sheets, or the report as PDF. A backup is not scrambled, so keep it in a safe place.
</details>

<details>
<summary><b>How do I update, and how do I remove it?</b></summary>

Choose **Help, Look for a New Version**. It opens the download page in your browser, because the app itself never goes online. Put the new one over the old one and your data stays. To remove everything, delete the app and the folder `~/Library/Application Support/Drashta`.
</details>

<details>
<summary><b>Why no bank sync?</b></summary>

Bank sync means a company in the middle that holds a key to your accounts. A statement file does the same job once a month and asks nobody for access.
</details>

<details>
<summary><b>What does the name mean?</b></summary>

Drashta (द्रष्टा) is Sanskrit for the one who sees: the calm witness who watches everything and is held by nothing. A good way to look at money.
</details>

<details>
<summary><b>Is this financial advice?</b></summary>

No. It is your own numbers, sorted and explained with common rules of thumb. For a big decision, ask a licensed adviser. The report is a good thing to bring along.
</details>

## Where it is going

- [ ] [More banks](https://github.com/Ashishdeshmukh007/drashta/issues/1), and the formats [OFX and QIF](https://github.com/Ashishdeshmukh007/drashta/issues/2) and [CAMT.053 and MT940](https://github.com/Ashishdeshmukh007/drashta/issues/3)
- [ ] [A build checked by Apple](https://github.com/Ashishdeshmukh007/drashta/issues/5), so the first-start message goes away
- [ ] [The screens in more languages](https://github.com/Ashishdeshmukh007/drashta/issues/6)
- [ ] [Windows and Linux](https://github.com/Ashishdeshmukh007/drashta/issues/7)
- [x] Statements with passwords, photos, twelve currencies, a printed report, Touch ID, a PIN tied to the security chip

Ideas and votes are welcome in [Discussions](https://github.com/Ashishdeshmukh007/drashta/discussions).

## Help build it

You do not have to write code: a bank layout that does not work yet is the most useful thing to report. If you do, `npm test` runs in a few seconds and [CONTRIBUTING.md](.github/CONTRIBUTING.md) shows where everything is, with a guide for adding your own bank. Please never attach a real statement anywhere.

If Drashta helped you see your money, a star ⭐ helps the next person find it.

## Licence

[AGPL-3.0](LICENSE), © 2026 Ashish Deshmukh and contributors. Use it, change it and share it. If you share a changed version, also as a service on a network, share its source under the same licence. The readers in `src/vendor` have their own licence (Apache-2.0), and the website's typeface has the [SIL Open Font License](site/tiro-licence.txt).

Bank, company and product names belong to their owners. They are named only to say which files the app can read, and none of them is connected with this project.
