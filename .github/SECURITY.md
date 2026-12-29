# Security

## Found a hole?

Please [report it privately](https://github.com/Ashishdeshmukh007/drashta/security/advisories/new) and not in a public issue. Say what you did and what you saw. **Never send a real statement or backup.** This is a free-time project, so an answer can take a few days. Fixes go into the newest release only.

## Who is kept out, and who is not

| Somebody who | Can they see your numbers? |
|---|---|
| watches your network | **No.** The app opens no connection at all |
| sits at your unlocked Mac while Drashta is locked | **No.** They need your finger, your PIN or your paper code, and each wrong try from the fifth on costs more time |
| copies the data file, and you have a PIN | **No.** The PIN works only together with the security chip of your Mac. An older Intel Mac without that chip is the exception, see below |
| copies the data file, and you have no PIN | **Yes.** It is readable text |
| finds a backup file, an Excel export or the printed report | **Yes.** A backup is plain on purpose, so you can always get your data back. The report can have a password |
| already runs programs on your Mac under your name | **Yes.** No app can protect you from that |

**Switch on FileVault** (System Settings, Privacy & Security). It scrambles the whole disk and closes most of the gaps in this table.

### How the lock works

One random key scrambles the data with AES-256-GCM. That key is never stored as it is. There are only sealed copies of it:

- one sealed with your **PIN** (PBKDF2 with SHA-256, 600,000 rounds, its own salt), and then once more by the **Secure Enclave**, the security chip of this Mac,
- one sealed with your **paper code** of 16 random signs, in the same way as the PIN but without the chip, so it works on every Mac,
- one that only the Secure Enclave can open, after a **finger** that was enrolled when you set it up. It stops working when the fingerprints on the Mac change.

When you change the PIN, or choose a new one after using the paper code, all older copies of the data on this Mac are removed. They would still open with the old PIN.

**The honest limit:** a PIN has six digits, so there are only one million of them. The locked screen slows wrong tries down, and the chip makes a copied file useless on another computer. But an Intel Mac without that chip, and the browser, have nothing to tie the PIN to. There, somebody who has *copied the file* can try all the numbers on a strong computer. The paper code is far too long for that.

If you lose the PIN, the paper code and the finger, nobody can open the data. There is no back door.

## Offline, and how to check it

- [`src/index.html`](../src/index.html) carries a content security policy with `default-src 'none'` and `connect-src 'none'`. The web engine itself refuses every request, form and frame.
- [`mac/Drashta.swift`](../mac/Drashta.swift) opens only its own screens. Three items in the Help menu open GitHub in your browser, when you click them.
- While the app is open, `lsof -i -a -p $(pgrep -x Drashta)` prints nothing.
- One thing a content security policy does not cover: a page can ask WebKit to *prepare* a connection (`<link rel="preconnect">`), which opens an empty line and sends no data. Drashta has no such line, and a [test](../test/names.test.js) fails if somebody adds one, or any web address at all.

Passwords of locked statements are kept in memory until you close the app, to try them on the next file. They are never saved. Account, card and IBAN numbers are cut out of every payment before it is stored.

## What you download

- Releases are built by [GitHub Actions](workflows/release.yml) from the tagged source, for Apple and Intel chips.
- Every release has a `SHA256SUMS` file, and [`install.sh`](../install.sh) compares it for you.
- Every release carries a signed statement of where it was built. Check it with the GitHub command line tool:

  ```sh
  gh attestation verify Drashta.dmg --repo Ashishdeshmukh007/drashta
  ```

- The app is **not** checked by Apple yet, because that needs a paid developer account. That is why macOS warns you the first time. If you would rather trust nobody, build it yourself: `sh mac/build.sh`.

The four libraries in [`src/vendor`](../src/vendor) are copies of public releases. Nothing is fetched when you build or run the app.
