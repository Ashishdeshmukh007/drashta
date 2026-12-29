// Drashta as a Mac application: a window around the screens in this folder, plus what a page cannot do by itself:
// its own data file with a copy for every day, the fingerprint, menus, printing, and files dropped on the Dock icon.
import Cocoa
import CryptoKit
import LocalAuthentication
import PDFKit
import UniformTypeIdentifiers
import WebKit

// ---- the data file ----
// Everything the screens keep, in ~/Library/Application Support/Drashta. A copy for each day of use lies next to it.
final class Store {
  let folder: URL, file: URL, copies: URL
  private(set) var items: [String: String] = [:]
  private(set) var repaired = ""  // said once, when a copy had to be opened
  private var day = Store.today  // the last day that was looked after

  init(_ folder: URL) {
    self.folder = folder
    file = folder.appendingPathComponent("data.json")
    copies = folder.appendingPathComponent("Copies")
    try? FileManager.default.createDirectory(at: copies, withIntermediateDirectories: true)
    try? FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: folder.path)  // no other user of this Mac may look in
    guard let raw = try? Data(contentsOf: file) else { return }
    if let saved = Self.read(file) {
      items = saved
      copyDay()
      return
    }
    try? raw.write(to: folder.appendingPathComponent("unreadable-\(Int(Date().timeIntervalSince1970)).json"))  // kept, never written over
    // A copy keeps the time of its last change, so the newest one is the closest to what was lost.
    let when = { (copy: URL) in
      (try? copy.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast
    }
    guard let good = days.filter({ Self.read($0) != nil }).max(by: { when($0) < when($1) }) else {
      repaired = "There is no earlier copy yet, so it starts empty."
      return
    }
    items = Self.read(good)!
    repaired =
      "It opened the last good copy instead, from \(DateFormatter.localizedString(from: when(good), dateStyle: .long, timeStyle: .short))."
  }
  static func read(_ file: URL) -> [String: String]? {
    (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode([String: String].self, from: $0) }
  }
  static var today: String {
    #if CHECK
      if !fake.isEmpty { return fake }
    #endif
    let name = DateFormatter()
    name.locale = Locale(identifier: "en_US_POSIX")
    name.dateFormat = "yyyy-MM-dd"
    return name.string(from: Date())
  }
  func set(_ key: String, _ value: String?) throws {
    if day != Self.today { copyDay() }  // open since yesterday
    items[key] = value
    try save()
  }
  func save() throws { try JSONEncoder().encode(items).write(to: file, options: .atomic) }

  var days: [URL] {
    ((try? FileManager.default.contentsOfDirectory(at: copies, includingPropertiesForKeys: nil)) ?? []).filter {
      $0.pathExtension == "json"
    }.sorted { $0.path < $1.path }
  }
  // The first use of a day keeps what the last one left behind. `fresh` drops everything older, also a damaged file that was kept:
  // it would open with an old PIN, or with none.
  func copyDay(fresh: Bool = false) {
    if fresh {
      let all = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
      for old in days + all.filter({ $0.lastPathComponent.hasPrefix("unreadable-") }) {
        try? FileManager.default.removeItem(at: old)
      }
    }
    day = Self.today
    let copy = copies.appendingPathComponent(day + ".json")
    if !FileManager.default.fileExists(atPath: copy.path) { try? FileManager.default.copyItem(at: file, to: copy) }
    days.dropLast(14).forEach { try? FileManager.default.removeItem(at: $0) }
  }
  func said() { repaired = "" }
  func goBack(to day: URL) throws {
    guard let old = Self.read(day) else { throw CocoaError(.fileReadCorruptFile) }
    let now = copies.appendingPathComponent("before-going-back.json")
    try? FileManager.default.removeItem(at: now)
    try? FileManager.default.copyItem(at: file, to: now)
    items = old
    try save()
  }
}

#if CHECK
  var fake = ""  // the day a test pretends it is
#endif

// ---- the security chip ----
// A secret is wrapped by a second key that never leaves the security chip of this Mac, so a copied file is of no use anywhere else.
// For the fingerprint, the chip uses that key only after a matching finger, and forgets it for good when the fingerprints on this Mac change.
enum Chip {
  static var ready: Bool { SecureEnclave.isAvailable }
  static var finger: Bool {
    ready && LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
  }
  private static func wrap(_ secret: SharedSecret) -> SymmetricKey {
    secret.hkdfDerivedSymmetricKey(
      using: SHA256.self, salt: Data(), sharedInfo: Data("drashta".utf8), outputByteCount: 32)
  }

  static func seal(_ key: Data, finger: Bool) throws -> String {
    #if CHECK
      let rule: SecAccessControlCreateFlags = [.privateKeyUsage]  // a test has no finger
    #else
      let rule: SecAccessControlCreateFlags = finger ? [.privateKeyUsage, .biometryCurrentSet] : [.privateKeyUsage]
    #endif
    let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, rule, nil)!
    let chip = try SecureEnclave.P256.KeyAgreement.PrivateKey(accessControl: access)
    let once = P256.KeyAgreement.PrivateKey()
    let shut = try AES.GCM.seal(key, using: wrap(once.sharedSecretFromKeyAgreement(with: chip.publicKey)))
    return [chip.dataRepresentation, once.publicKey.rawRepresentation, shut.combined!].map { $0.base64EncodedString() }
      .joined(separator: ".")
  }
  static func open(_ blob: String, _ context: LAContext = LAContext()) throws -> Data {
    let part = blob.split(separator: ".").compactMap { Data(base64Encoded: String($0)) }
    guard part.count == 3 else { throw CocoaError(.coderInvalidValue) }
    let chip = try SecureEnclave.P256.KeyAgreement.PrivateKey(
      dataRepresentation: part[0], authenticationContext: context)
    let secret = try chip.sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(rawRepresentation: part[1]))
    return try AES.GCM.open(AES.GCM.SealedBox(combined: part[2]), using: wrap(secret))
  }
}

// ---- the window ----
final class App: NSObject, NSApplicationDelegate, NSMenuDelegate, WKNavigationDelegate, WKUIDelegate,
  WKDownloadDelegate, WKScriptMessageHandlerWithReply
{
  #if CHECK
    let home = Bundle.main.resourceURL!.appendingPathComponent(
      ProcessInfo.processInfo.environment["DRASHTA_WEB"] ?? "web")  // with or without the made-up family
  #else
    let home = Bundle.main.resourceURL!.appendingPathComponent("web")
  #endif
  let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("Drashta")
  lazy var store = Store(
    ProcessInfo.processInfo.environment["DRASHTA_FOLDER"].map { URL(fileURLWithPath: $0) } ?? support)
  var window: NSWindow!, web: WKWebView!
  var asking: LAContext?
  var early: [URL] = []  // files that came before the screens were there
  var saved: URL?, afterPaper: (() -> Void)?  // the report: its place, and what happens when its pages are ready
  var loaded = false

  func applicationWillFinishLaunching(_ note: Notification) {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()  // the web engine keeps nothing: the data file is ours
    config.mediaTypesRequiringUserActionForPlayback = []  // the welcome sound
    config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "drashta")
    #if CHECK
      config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")  // else every error is only called "Script error"
    #endif
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1380, height: 880), configuration: config)
    web.navigationDelegate = self
    web.uiDelegate = self
    web.allowsLinkPreview = false
    web.setValue(false, forKey: "drawsBackground")  // no white flash before the first picture
    window = NSWindow(
      contentRect: web.frame, styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
      backing: .buffered, defer: false)
    window.title = "Drashta"
    window.titleVisibility = .hidden
    window.titlebarAppearsTransparent = true
    window.isReleasedWhenClosed = false
    window.minSize = NSSize(width: 420, height: 600)
    window.backgroundColor = NSColor(name: nil) {
      $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
        ? NSColor(red: 0.024, green: 0.043, blue: 0.09, alpha: 1)
        : NSColor(red: 0.894, green: 0.918, blue: 0.965, alpha: 1)
    }
    window.contentView = web
    look(store.items["finance-app-theme"])
    menus()
  }
  func applicationDidFinishLaunching(_ note: Notification) {
    #if CHECK
      check()
    #else
      window.center()
      window.setFrameAutosaveName("main")
      window.makeKeyAndOrderFront(nil)
      NSApp.activate(ignoringOtherApps: true)
    #endif
    web.loadFileURL(home.appendingPathComponent("index.html"), allowingReadAccessTo: home)
    // Locked the moment you leave: the Mac's own lock screen, sleep, or another user.
    DistributedNotificationCenter.default().addObserver(
      self, selector: #selector(away), name: Notification.Name("com.apple.screenIsLocked"), object: nil)
    for name in [NSWorkspace.willSleepNotification, NSWorkspace.sessionDidResignActiveNotification] {
      NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(away), name: name, object: nil)
    }
  }
  @objc func away() { web.evaluateJavaScript("lockNow()") }
  func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
  // The last typed number is saved before the app goes away.
  func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
    guard loaded else { return .terminateNow }
    var answered = false
    let leave = {
      if !answered {
        answered = true
        app.reply(toApplicationShouldTerminate: true)
      }
    }
    web.callAsyncJavaScript("document.activeElement?.blur(); await writing", arguments: [:], in: nil, in: .page) { _ in
      leave()
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 2, execute: leave)
    return .terminateLater
  }

  // ---- what the screens get from the Mac ----
  func handOver() {
    let saved = String(decoding: (try? JSONEncoder().encode(store.items)) ?? Data("{}".utf8), as: UTF8.self)
    let script = """
      (() => {
        const items = new Map(Object.entries(\(saved))), mac = webkit.messageHandlers.drashta;
        const tell = (key, value) => mac.postMessage({ what: 'keep', key, value }).then(() => notSaved(false), () => notSaved(true));
        Object.defineProperty(window, 'localStorage', { value: {
          getItem: k => items.get(k) ?? null,
          setItem: (k, v) => { items.set(k, String(v)); tell(k, String(v)); },
          removeItem: k => { if (items.delete(k)) tell(k, null); },
        } });
        window.DRASHTA = { chip: \(Chip.ready), finger: \(Chip.finger), letter: \(NSPrintInfo.shared.paperSize.height < 800) };
        window.print = () => mac.postMessage({ what: 'print' });
        document.documentElement.classList.add('mac');
        addEventListener('contextmenu', e => { if (!e.target.closest('input, textarea') && !String(getSelection())) e.preventDefault(); });
      })();
      """
    let user = web.configuration.userContentController
    user.removeAllUserScripts()
    user.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    #if CHECK
      user.addUserScript(WKUserScript(source: Self.watch, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    #endif
  }
  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage,
    replyHandler reply: @escaping (Any?, String?) -> Void
  ) {
    let ask = message.body as? [String: Any] ?? [:]
    let text = { (key: String) in ask[key] as? String }
    switch text("what") {
    case "keep":
      do {
        try store.set(text("key") ?? "", text("value"))
        reply(true, nil)
      } catch { reply(nil, "not saved") }
    case "copies":
      store.copyDay(fresh: true)
      reply(true, nil)
    case "look":
      look(text("value"))
      reply(true, nil)
    case "print":
      #if CHECK
        paper(to: store.folder.appendingPathComponent("print.pdf"), NSPrintInfo.shared.paperSize)
      #else
        guard window.attachedSheet == nil else { return reply(true, nil) }  // a double-click opens one Print window
        let job = web.printOperation(with: .shared)
        job.view?.frame = web.bounds
        job.runModal(for: window, delegate: self, didRun: #selector(printed), contextInfo: nil)
      #endif
      reply(true, nil)
    case "where":  // the report asks for its place first, so amounts that are hidden stay hidden until then
      #if CHECK
        saved = store.folder.appendingPathComponent(text("name") ?? "report.pdf")
        reply(true, nil)
      #else
        let panel = NSSavePanel()
        panel.nameFieldStringValue = text("name") ?? "Money report.pdf"
        panel.allowedContentTypes = [.pdf]
        panel.beginSheetModal(for: window) { answer in
          if answer == .OK { self.saved = panel.url }
          reply(answer == .OK, nil)
        }
      #endif
    case "pdf":
      guard let to = saved else { return reply(false, nil) }
      let raw = FileManager.default.temporaryDirectory.appendingPathComponent("drashta-\(UUID().uuidString).pdf")
      let title = text("title") ?? "Money report"
      let pass = text("pass") ?? ""
      afterPaper = {
        defer { try? FileManager.default.removeItem(at: raw) }  // the open copy never stays behind
        guard let made = PDFDocument(url: raw) else { return reply(false, nil) }
        // the web engine fills 841 of the 842 points of A4, which left a white hair above every blue band
        for page in (0..<made.pageCount).compactMap(made.page(at:)) where page.bounds(for: .mediaBox).height == 842 {
          for box in [PDFDisplayBox.mediaBox, .cropBox] {
            page.setBounds(NSRect(x: 0, y: 0, width: 595, height: 841), for: box)
          }
        }
        made.documentAttributes = [
          PDFDocumentAttribute.titleAttribute: title, PDFDocumentAttribute.creatorAttribute: "Drashta",
        ]
        let lock: [PDFDocumentWriteOption: Any] =
          pass.isEmpty ? [:] : [.userPasswordOption: pass, .ownerPasswordOption: pass]
        var good = made.write(to: to, withOptions: lock)
        // the Mac writes an open file, without a word, when it cannot use a password; an open file is not what was asked for
        if good, !pass.isEmpty, PDFDocument(url: to)?.isLocked != true {
          good = false
          try? FileManager.default.removeItem(at: to)
        }
        reply(good, nil)
      }
      paper(
        to: raw,
        ask["letter"] as? Bool == true ? NSSize(width: 612, height: 792) : NSSize(width: 595.28, height: 841.89))
    case "show":
      #if !CHECK
        if let saved { NSWorkspace.shared.open(saved) }
      #endif
      reply(true, nil)
    case "seal":
      guard let key = Data(base64Encoded: text("key") ?? ""), let blob = try? Chip.seal(key, finger: true) else {
        return reply(nil, "no")
      }
      reply(blob, nil)
    case "open": openWithFinger(text("blob") ?? "", reply)
    case "tie":  // the same for the PIN, without a finger
      guard let key = Data(base64Encoded: text("key") ?? ""), let blob = try? Chip.seal(key, finger: false) else {
        return reply(nil, "no")
      }
      reply(blob, nil)
    case "untie":
      guard let key = try? Chip.open(text("blob") ?? "") else { return reply(nil, "gone") }
      reply(key.base64EncodedString(), nil)
    case "stop":
      asking?.invalidate()
      reply(true, nil)
    default: reply(nil, "unknown")
    }
  }
  func openWithFinger(_ blob: String, _ reply: @escaping (Any?, String?) -> Void) {
    asking?.invalidate()
    let context = LAContext()
    asking = context
    let use = {
      DispatchQueue.global().async {
        let key = try? Chip.open(blob, context)
        DispatchQueue.main.async { key == nil ? reply(nil, "gone") : reply(key!.base64EncodedString(), nil) }
      }
    }
    #if CHECK
      use()
    #else
      context.localizedFallbackTitle = "Type the PIN"
      context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "open your numbers") { ok, _ in
        if ok { use() } else { DispatchQueue.main.async { reply(nil, "stopped") } }
      }
    #endif
  }
  func look(_ theme: String?) {
    window.appearance =
      theme == "dark" ? NSAppearance(named: .darkAqua) : theme == "light" ? NSAppearance(named: .aqua) : nil
  }
  // Prints what is on the screen into a file, without asking anything.
  func paper(to file: URL, _ size: NSSize) {
    let info = NSPrintInfo()
    info.paperSize = size
    info.jobDisposition = .save
    info.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = file
    let job = web.printOperation(with: info)
    job.showsPrintPanel = false
    job.showsProgressPanel = false
    job.view?.frame = web.bounds
    job.runModal(for: window, delegate: self, didRun: #selector(printed), contextInfo: nil)
  }
  // The printer calls back on its own thread, and a web view used from there ends the whole app.
  @objc func printed(_ job: NSPrintOperation, ok: Bool, context: UnsafeMutableRawPointer?) {
    DispatchQueue.main.async {
      if let next = self.afterPaper {
        self.afterPaper = nil
        next()
      } else {
        self.web.evaluateJavaScript("dispatchEvent(new Event('afterprint'))")
      }
    }
  }

  // ---- files coming in ----
  func application(_ app: NSApplication, open urls: [URL]) { take(urls) }
  func take(_ urls: [URL]) {
    guard loaded else {
      early += urls
      return
    }
    let files = urls.compactMap { url in
      (try? Data(contentsOf: url)).map { [url.lastPathComponent, $0.base64EncodedString()] }
    }
    if !files.isEmpty { web.callAsyncJavaScript("takeFromMac(files)", arguments: ["files": files], in: nil, in: .page) }
  }
  static let kinds =
    [UTType.pdf, .commaSeparatedText, .tabSeparatedText, .plainText, .json, .image]
    + ["xls", "xlsx", "ods"].compactMap { UTType(filenameExtension: $0) }
  @objc func addFiles() {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = true
    panel.allowedContentTypes = Self.kinds
    panel.message = "Bank files, card bills, fund statements, filled sheets or pictures"
    panel.prompt = "Add"
    panel.beginSheetModal(for: window) { if $0 == .OK { self.take(panel.urls) } }
  }
  func webView(
    _ web: WKWebView, runOpenPanelWith wish: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo,
    completionHandler done: @escaping ([URL]?) -> Void
  ) {
    #if CHECK
      if !picked.isEmpty {
        defer { picked = [] }
        return done(picked)
      }
    #endif
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = wish.allowsMultipleSelection
    panel.allowedContentTypes = Self.kinds
    panel.beginSheetModal(for: window) { done($0 == .OK ? panel.urls : nil) }
  }

  // ---- files going out ----
  func webView(
    _ web: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler decide: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    if action.shouldPerformDownload { return decide(.download) }
    guard let url = action.request.url, url.isFileURL, url.path.hasPrefix(home.path) else { return decide(.cancel) }  // only our own screens, nothing from the internet
    handOver()
    decide(.allow)
  }
  func webView(_ web: WKWebView, navigationAction action: WKNavigationAction, didBecome download: WKDownload) {
    download.delegate = self
  }
  func download(
    _ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename name: String,
    completionHandler done: @escaping (URL?) -> Void
  ) {
    #if CHECK
      done(store.folder.appendingPathComponent(name))
    #else
      let panel = NSSavePanel()
      panel.nameFieldStringValue = name
      panel.beginSheetModal(for: window) { answer in
        guard answer == .OK, let url = panel.url else {
          if name.hasPrefix("drashta-backup") { self.web.evaluateJavaScript("backupStopped()") }
          return done(nil)
        }
        try? FileManager.default.removeItem(at: url)  // the panel has already asked about replacing it
        done(url)
      }
    #endif
  }
  func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
    if (error as NSError).code != NSURLErrorCancelled {
      say("The file could not be saved.", error.localizedDescription)
    }
  }

  func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
    loaded = true
    if !early.isEmpty {
      take(early)
      early = []
    }
    if !store.repaired.isEmpty {
      say("Your data file was damaged.", store.repaired + " The damaged file is kept next to it.")
      store.said()
    }
  }
  func webViewWebContentProcessDidTerminate(_ web: WKWebView) {
    loaded = false
    web.reload()
  }

  // ---- questions from the screens ----
  @discardableResult func say(_ title: String, _ text: String = "", cancel: Bool = false, field: NSTextField? = nil)
    -> Bool
  {
    #if CHECK
      print("DIALOG " + title.replacingOccurrences(of: "\n", with: " "))
      return true
    #else
      let alert = NSAlert()
      alert.messageText = title
      alert.informativeText = text
      alert.accessoryView = field
      alert.addButton(withTitle: "OK")
      if cancel { alert.addButton(withTitle: "Cancel") }
      return alert.runModal() == .alertFirstButtonReturn
    #endif
  }
  func webView(
    _ web: WKWebView, runJavaScriptAlertPanelWithMessage text: String, initiatedByFrame frame: WKFrameInfo,
    completionHandler done: @escaping () -> Void
  ) {
    say(text)
    done()
  }
  func webView(
    _ web: WKWebView, runJavaScriptConfirmPanelWithMessage text: String, initiatedByFrame frame: WKFrameInfo,
    completionHandler done: @escaping (Bool) -> Void
  ) { done(say(text, cancel: true)) }
  func webView(
    _ web: WKWebView, runJavaScriptTextInputPanelWithPrompt text: String, defaultText: String?,
    initiatedByFrame frame: WKFrameInfo, completionHandler done: @escaping (String?) -> Void
  ) {
    let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
    field.stringValue = defaultText ?? ""
    done(say(text, cancel: true, field: field) ? field.stringValue : nil)
  }

  // ---- menus ----
  func menus() {
    let bar = NSMenu()
    func menu(_ title: String, _ items: [NSMenuItem]) {
      let top = NSMenuItem()
      let menu = NSMenu(title: title)
      items.forEach(menu.addItem)
      top.submenu = menu
      bar.addItem(top)
    }
    func mac(
      _ title: String, _ action: Selector?, _ key: String = "", _ with: NSEvent.ModifierFlags = .command,
      _ target: AnyObject? = nil
    ) -> NSMenuItem {
      let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
      item.keyEquivalentModifierMask = with
      item.target = target
      return item
    }
    func does(_ title: String, _ key: String, _ script: String, _ with: NSEvent.ModifierFlags = .command) -> NSMenuItem
    {
      let item = mac(title, #selector(run), key, with, self)
      item.representedObject = script
      return item
    }
    let line = { NSMenuItem.separator() }
    menu(
      "Drashta",
      [
        mac("About Drashta", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
        line(),
        does(
          "Settings…", ",",
          "location.hash = '#add'; setTimeout(() => document.getElementById('settings').scrollIntoView({ block: 'center' }), 200)"
        ),
        does("Lock Now", "l", "vault ? lockNow() : setUpLock()"),
        line(),
        mac("Hide Drashta", #selector(NSApplication.hide(_:)), "h"),
        mac("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
        mac("Show All", #selector(NSApplication.unhideAllApplications(_:))),
        line(),
        mac("Quit Drashta", #selector(NSApplication.terminate(_:)), "q"),
      ])
    let days = NSMenuItem(title: "Go Back to an Earlier Day", action: nil, keyEquivalent: "")
    days.submenu = NSMenu()
    days.submenu!.delegate = self
    menu(
      "File",
      [
        mac("Add Files…", #selector(addFiles), "o", .command, self),
        does("Save a Backup…", "s", "saveBackup()"),
        days,
        line(),
        does(
          "Save the Money Report as PDF…", "e",
          "location.hash = '#report'; setTimeout(() => main.querySelector('[data-act=paper-pdf]')?.click(), 500)"),
        does(
          "Print the Money Report…", "p",
          "location.hash = '#report'; setTimeout(() => main.querySelector('[data-act=paper-print]')?.click(), 500)"),
        does(
          "Print the Family Sheet…", "p",
          "location.hash = '#family'; setTimeout(() => main.querySelector('[data-act=print]').click(), 500)",
          [.command, .option]),
        line(),
        mac("Close", #selector(NSWindow.performClose(_:)), "w"),
      ])
    menu(
      "Edit",
      [
        mac("Undo", #selector(undoLast), "z", .command, self),
        mac("Redo", Selector(("redo:")), "z", [.command, .shift]),
        line(),
        mac("Cut", #selector(NSText.cut(_:)), "x"),
        mac("Copy", #selector(NSText.copy(_:)), "c"),
        mac("Paste", #selector(NSText.paste(_:)), "v"),
        mac("Select All", #selector(NSText.selectAll(_:)), "a"),
        line(),
        does("Find a Payment…", "f", "openSearch()"),
      ])
    let pages = [
      ("Home", "home"), ("Add Data", "add"), ("Spending", "spending"), ("Payments", "payments"), ("Loans", "debt"),
      ("Investments", "funds"), ("Net Worth", "worth"), ("Savings Plan", "savings"), ("Earn More", "income"),
    ]
    menu(
      "View",
      pages.enumerated().map { does($1.0, "\($0 + 1)", "location.hash = '#\($1.1)'") } + [
        does("Report", "0", "location.hash = '#report'"),
        line(),
        does("Search Payments", "k", "openSearch()"),
        does("Hide or Show Amounts", "h", "hideAmounts(!coin.hidden)", [.command, .shift]),
        line(),
        mac("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
      ])
    menu(
      "Window",
      [
        mac("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
        mac("Zoom", #selector(NSWindow.performZoom(_:))),
      ])
    // These open in the browser. The app itself never goes online, so it cannot look for a new version by itself.
    let page = { (title: String, end: String) -> NSMenuItem in
      let item = mac(title, #selector(self.openPage), "", .command, self)
      item.representedObject = "https://github.com/Ashishdeshmukh007/drashta" + end
      return item
    }
    menu(
      "Help",
      [
        does("Show Me Around", "", "startTour()"),
        does("Show the Welcome Again", "", "openWelcome()"),
        line(),
        page("Look for a New Version", "/releases/latest"),
        page("Report a Problem", "/issues/new/choose"),
        page("Drashta on GitHub", ""),
      ])
    NSApp.mainMenu = bar
  }
  // Nothing in a menu works while the door is shut or the welcome is open.
  static let free = "!locked && !doorShown() && !box.open"
  @objc func run(_ item: NSMenuItem) {
    web.evaluateJavaScript("if (\(Self.free)) { \(item.representedObject as! String) }")
  }
  @objc func openPage(_ item: NSMenuItem) { NSWorkspace.shared.open(URL(string: item.representedObject as! String)!) }
  // In a box: the last letters. Anywhere else: the last thing deleted or changed.
  @objc func undoLast(_ item: NSMenuItem) {
    web.evaluateJavaScript(
      "(() => { if (document.activeElement?.matches(TYPING)) return true; if (\(Self.free)) undo(); })()"
    ) { typing, _ in
      if typing as? Bool == true { self.web.undoManager?.undo() }
    }
  }
  func menuNeedsUpdate(_ menu: NSMenu) {
    menu.removeAllItems()
    let read = DateFormatter()
    let show = DateFormatter()
    read.dateFormat = "yyyy-MM-dd"
    show.dateFormat = "EEEE, d MMMM"
    for day in store.days.reversed() {
      let name = day.deletingPathExtension().lastPathComponent
      let item = NSMenuItem(
        title: read.date(from: name).map { "How it was when you opened it on " + show.string(from: $0) }
          ?? "How it was before you went back", action: #selector(goBack), keyEquivalent: "")
      item.target = self
      item.representedObject = day
      menu.addItem(item)
    }
    if menu.items.isEmpty {
      menu.addItem(NSMenuItem(title: "The first copy is made tomorrow", action: nil, keyEquivalent: ""))
    }
  }
  @objc func goBack(_ item: NSMenuItem) {
    web.evaluateJavaScript("locked") { shut, _ in
      guard shut as? Bool == false,
        self.say(
          "Go back to this day?",
          "Everything you changed after it is put aside. You can still return to it from the same menu.", cancel: true)
      else { return }
      do {
        try self.store.goBack(to: item.representedObject as! URL)
        self.loaded = false
        self.web.reload()
      } catch { self.say("That copy could not be read.", "Nothing was changed.") }
    }
  }
}

#if CHECK
  // Only in the test build: a window far outside the screen, orders on standard input, answers on standard output.
  extension App {
    static let watch =
      "window.watched = []; addEventListener('error', e => watched.push(e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno)); addEventListener('unhandledrejection', e => watched.push('promise: ' + (e.reason?.message || e.reason))); addEventListener('securitypolicyviolation', e => watched.push('blocked: ' + e.blockedURI));"
    func check() {
      NSApp.setActivationPolicy(.accessory)
      web.setValue(false, forKey: "windowOcclusionDetectionEnabled")
      window.setFrameOrigin(NSPoint(x: -6000, y: 0))
      window.orderFrontRegardless()
      DispatchQueue.global().async {
        while let line = readLine() { DispatchQueue.main.async { self.order(line) } }
        exit(0)
      }
    }
    func order(_ line: String) {
      guard let ask = (try? JSONSerialization.jsonObject(with: Data(line.utf8))) as? [String: Any],
        let id = ask["id"] as? Int
      else { return }
      let answer = { (value: Any?) in
        let data = try! JSONSerialization.data(
          withJSONObject: ["id": id, "value": value ?? NSNull()], options: [.fragmentsAllowed])
        print("ANSWER " + String(decoding: data, as: UTF8.self))
        fflush(stdout)
      }
      let number = { (key: String) in CGFloat((ask[key] as? NSNumber)?.doubleValue ?? 0) }
      switch ask["do"] as? String {
      case "run":
        // First as one value, which may be a promise. Several lines in a row are run as they are.
        let js = ask["js"] as! String
        let wrong = { (e: Error) in
          (e as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? e.localizedDescription
        }
        web.callAsyncJavaScript(
          "const r = await (\(js)\n); return JSON.stringify([r ?? null, watched.splice(0)])", arguments: [:], in: nil,
          in: .page
        ) { r in
          switch r {
          case .success(let v): answer(["ok": v])
          case .failure(let e):
            guard wrong(e).contains("SyntaxError") else { return answer(["bad": wrong(e)]) }
            self.web.evaluateJavaScript(
              "\(js)\n;JSON.stringify([null, watched.splice(0).filter(x => x !== 'Script error. :0')])"
            ) { v, e in answer(e.map { ["bad": wrong($0)] } ?? ["ok": v ?? "[null,[]]"]) }
          }
        }
      case "size":
        window.setContentSize(NSSize(width: number("w"), height: number("h")))
        answer(true)
      case "reload":
        loaded = false
        web.reload()
        answer(true)
      case "loaded": answer(loaded)
      case "files":
        take((ask["paths"] as! [String]).map { URL(fileURLWithPath: $0) })
        answer(true)
      case "pick":
        picked = (ask["paths"] as! [String]).map { URL(fileURLWithPath: $0) }
        answer(true)  // what the next "choose files" window answers
      case "drop":  // files held over the window and let go, as the Finder does it
        let held = Held(
          (ask["paths"] as! [String]).map { URL(fileURLWithPath: $0) },
          NSPoint(x: number("x"), y: web.bounds.height - number("y")), window)
        let later = { (s: Double, f: @escaping () -> Void) in
          DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: f)
        }
        _ = web.draggingEntered(held)
        later(0.2) { _ = self.web.draggingUpdated(held) }
        later(0.4) {
          answer(
            self.web.draggingUpdated(held) != [] && self.web.prepareForDragOperation(held)
              && self.web.performDragOperation(held))
        }
      case "shot":
        let how = WKSnapshotConfiguration()
        how.afterScreenUpdates = ask["now"] == nil
        if ask["h"] != nil {
          how.rect = NSRect(x: number("x"), y: number("y"), width: number("w"), height: number("h"))
        }
        if ask["wide"] != nil { how.snapshotWidth = NSNumber(value: Double(number("wide"))) }
        web.takeSnapshot(with: how) { image, _ in
          guard let image, let tiff = image.tiffRepresentation, let map = NSBitmapImageRep(data: tiff),
            let png = map.representation(using: .png, properties: [:])
          else { return answer(false) }
          try? png.write(to: URL(fileURLWithPath: ask["path"] as! String))
          answer(true)
        }
      case "key":  // as if typed on the keyboard
        window.makeFirstResponder(web)
        let mods = NSEvent.ModifierFlags(rawValue: UInt(number("mods")))
        let sign = ask["sign"] as! String
        for kind in [NSEvent.EventType.keyDown, .keyUp] {
          if let e = NSEvent.keyEvent(
            with: kind, location: .zero, modifierFlags: mods, timestamp: ProcessInfo.processInfo.systemUptime,
            windowNumber: window.windowNumber, context: nil, characters: sign, charactersIgnoringModifiers: sign,
            isARepeat: false, keyCode: UInt16(number("code")))
          {
            NSApp.sendEvent(e)
          }
        }
        answer(true)
      case "click":  // a real mouse press in the page
        let spot = NSPoint(x: number("x"), y: web.bounds.height - number("y"))
        window.makeFirstResponder(web)
        for kind in [NSEvent.EventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
          guard
            let e = NSEvent.mouseEvent(
              with: kind, location: spot, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
              windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: kind == .mouseMoved ? 0 : 1,
              pressure: 1)
          else { continue }
          kind == .mouseMoved
            ? web.mouseMoved(with: e) : kind == .leftMouseDown ? web.mouseDown(with: e) : web.mouseUp(with: e)
        }
        answer(true)
      case "day":
        fake = ask["name"] as! String
        answer(true)
      case "clip":  // what the user had copied is put back after the test
        let board = NSPasteboard.general
        if ask["back"] == nil {
          clip = (board.pasteboardItems ?? []).map { old in
            let item = NSPasteboardItem()
            old.types.forEach { t in old.data(forType: t).map { _ = item.setData($0, forType: t) } }
            return item
          }
          if let text = ask["text"] as? String {
            board.clearContents()
            board.setString(text, forType: .string)
          }
          answer(true)
        } else {
          let text = board.string(forType: .string) ?? ""
          board.clearContents()
          board.writeObjects(clip)
          answer(text)
        }
      case "buttons":
        answer(
          [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton].compactMap {
            window.standardWindowButton($0)
          }.map { b -> [CGFloat] in
            let r = b.convert(b.bounds, to: nil)
            return [r.minX, web.bounds.height - r.maxY, r.maxX, web.bounds.height - r.minY]
          })
      case "self":  // the window as the screen shows it, with its buttons and glass; an app may look at its own window
        typealias Grab = @convention(c) (CGRect, UInt32, UInt32, UInt32) -> Unmanaged<CGImage>?
        guard let f = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage"),
          let image = unsafeBitCast(f, to: Grab.self)(.null, 8, UInt32(window.windowNumber), 9)?.takeRetainedValue()
        else { return answer(false) }
        try? NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])!.write(
          to: URL(fileURLWithPath: ask["path"] as! String))
        answer([image.width, image.height])
      case "menu":  // the menu item with this name
        func submenu(_ m: NSMenu) {
          m.items.forEach {
            if let s = $0.submenu {
              if s.delegate === self { menuNeedsUpdate(s) }
              submenu(s)
            }
          }
        }
        submenu(NSApp.mainMenu!)
        func find(_ m: NSMenu) -> NSMenuItem? {
          m.items.lazy.compactMap { $0.title == ask["name"] as? String ? $0 : $0.submenu.flatMap(find) }.first
        }
        if let item = find(NSApp.mainMenu!), let action = item.action {
          answer(NSApp.sendAction(action, to: item.target, from: item))
        } else {
          answer(false)
        }  // false when another app is in front: a menu only works in the front app
      case "away":
        away()
        answer(true)
      case "quit":
        answer(true)
        NSApp.terminate(nil)
      default: answer("unknown")
      }
    }
  }
#endif

#if CHECK
  var clip: [NSPasteboardItem] = []
  var picked: [URL] = []
  final class Held: NSObject, NSDraggingInfo {
    let board = NSPasteboard(name: .init("drashta-check")), spot: NSPoint, over: NSWindow
    init(_ files: [URL], _ at: NSPoint, _ window: NSWindow) {
      spot = at
      over = window
      super.init()
      board.clearContents()
      board.writeObjects(files as [NSURL])
    }
    var draggingDestinationWindow: NSWindow? { over }
    var draggingSourceOperationMask: NSDragOperation { .copy }
    var draggingLocation: NSPoint { spot }
    var draggedImageLocation: NSPoint { spot }
    var draggedImage: NSImage? { nil }
    var draggingPasteboard: NSPasteboard { board }
    var draggingSource: Any? { nil }
    var draggingSequenceNumber: Int { 1 }
    var draggingFormation = NSDraggingFormation.default
    var animatesToDestination = false
    var numberOfValidItemsForDrop = 1
    var springLoadingHighlight: NSSpringLoadingHighlight { .none }
    func slideDraggedImage(to: NSPoint) {}
    func resetSpringLoading() {}
    func enumerateDraggingItems(
      options: NSDraggingItemEnumerationOptions, for view: NSView?, classes: [AnyClass],
      searchOptions: [NSPasteboard.ReadingOptionKey: Any],
      using block: @escaping (NSDraggingItem, Int, UnsafeMutablePointer<ObjCBool>) -> Void
    ) {}
  }
#endif
let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.run()
