import AppKit
// pages <pdf> <outprefix> [password] : every page as a picture, 1.6 pixels per point. Prints page count, size and whether it is locked.
import PDFKit

let a = CommandLine.arguments
guard let d = PDFDocument(url: URL(fileURLWithPath: a[1])) else {
  print("no pdf")
  exit(1)
}
let was = d.isLocked
if was { print("locked, opens:", a.count > 3 ? d.unlock(withPassword: a[3]) : false) }
print(
  "pages", d.pageCount, "size", d.page(at: 0).map { "\($0.bounds(for: .mediaBox).size)" } ?? "-", "encrypted",
  d.isEncrypted, "title", d.documentAttributes?[PDFDocumentAttribute.titleAttribute] ?? "-")
if d.isLocked { exit(0) }
for i in 0..<d.pageCount {
  let p = d.page(at: i)!
  let b = p.bounds(for: .mediaBox)
  let k: CGFloat = 1.6
  let w = Int(b.width * k)
  let h = Int(b.height * k)
  let c = CGContext(
    data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  c.setFillColor(.white)
  c.fill(CGRect(x: 0, y: 0, width: w, height: h))
  c.scaleBy(x: k, y: k)
  p.draw(with: .mediaBox, to: c)
  try! NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!.write(
    to: URL(fileURLWithPath: "\(a[2])-\(String(format: "%02d", i + 1)).png"))
}
if a.contains("text") { for i in 0..<d.pageCount { print("--- \(i + 1)\n" + (d.page(at: i)!.string ?? "")) } }
