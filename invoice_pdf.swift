import AppKit
import CoreImage
import CoreImage.CIFilterBuiltins
import CoreText
import ImageIO
import PDFKit

// Завершает помощник с диагностикой в stderr и ненулевым кодом.
// Вызывающий Python получает отказ вместо частичного успешного результата.
func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8)); exit(1)
}

// Готовит изображение печати или подписи для SQLite.
// Декодирует однокадровый PNG/JPEG, применяет ориентацию и сохраняет PNG до 640 px по длинной стороне.
func normalizeImage(_ source: URL, _ output: URL) {
    let options = [kCGImageSourceShouldCache: false] as CFDictionary
    guard let input = CGImageSourceCreateWithURL(source as CFURL, options),
          let type = CGImageSourceGetType(input) as String?, ["public.png", "public.jpeg"].contains(type),
          CGImageSourceGetCount(input) == 1, CGImageSourceGetStatus(input) == .statusComplete,
          let properties = CGImageSourceCopyPropertiesAtIndex(input, 0, options) as? [CFString: Any],
          let width = properties[kCGImagePropertyPixelWidth] as? Int, (1...10000).contains(width),
          let height = properties[kCGImagePropertyPixelHeight] as? Int, (1...10000).contains(height),
          width * height <= 30_000_000 else { fail("Проверь формат и размеры скана") }
    let thumbnailOptions: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                            kCGImageSourceCreateThumbnailWithTransform: true,
                                            kCGImageSourceThumbnailMaxPixelSize: 640]
    guard let image = CGImageSourceCreateThumbnailAtIndex(input, 0, thumbnailOptions as CFDictionary),
          let destination = CGImageDestinationCreateWithURL(output as CFURL, "public.png" as CFString, 1, nil)
    else { fail("Не удалось подготовить скан") }
    CGImageDestinationAddImage(destination, image, nil)
    guard CGImageDestinationFinalize(destination) else { fail("Не удалось сохранить скан") }
}

let args = CommandLine.arguments
if args.count == 4 && args[1] == "--normalize-image" {
    normalizeImage(URL(fileURLWithPath: args[2]), URL(fileURLWithPath: args[3]))
    exit(0)
}
guard args.count == 3, let bytes = try? Data(contentsOf: URL(fileURLWithPath: args[1])),
      let data = (try? JSONSerialization.jsonObject(with: bytes)) as? [String: Any],
      let seller = data["seller"] as? [String: String], let items = data["items"] as? [[String: Any]],
      let total = data["total"] as? Int else { fail("Не удалось прочитать счёт") }
// Извлекает строковое поле входного документа счёта.
// Отсутствующее или нестроковое значение становится пустой строкой.
func s(_ key: String) -> String { data[key] as? String ?? "" }
// Форматирует денежное значение для PDF или карточки телефона.
// Использует сохранённое числовое значение; расчёты базы этим не изменяются.
func money(_ cents: Int) -> String {
    let formatter = NumberFormatter(); formatter.numberStyle = .decimal
    formatter.groupingSeparator = " "; formatter.decimalSeparator = ","
    formatter.minimumFractionDigits = 2; formatter.maximumFractionDigits = 2
    return formatter.string(from: NSDecimalNumber(value: cents).dividing(by: 100)) ?? ""
}
// Переставляет компоненты даты счёта для печатного отображения.
// Использует формат входной строки с разделителем дефис.
func date(_ value: String) -> String { value.split(separator: "-").reversed().joined(separator: ".") }
let contract = s("kind") == "contract"
let pageW: CGFloat = 595.28, pageH: CGFloat = 841.89, margin: CGFloat = 30, contentW: CGFloat = 535.28
let qrPixelsPerModule: CGFloat = 8

// Формирует платёжный QR с UTF-8 реквизитами в формате ГОСТ Р 56042-2014.
// Использует сумму в копейках; если реквизиты выходят за формат QR, оставляет их в читаемом блоке.
func paymentQR() -> CGImage? {
    let required = [("Name", "name", 160), ("PersonalAcc", "account", 20), ("BankName", "bank", 45),
                    ("BIC", "bik", 9), ("CorrespAcc", "correspondent", 20), ("PayeeINN", "inn", 12)]
    var fields = ["ST00012"]
    for (tag, key, limit) in required {
        guard let value = seller[key], !value.isEmpty, value.count <= limit, !value.contains("|") else { return nil }
        fields.append(tag + "=" + value)
    }
    if let kpp = seller["kpp"], !kpp.isEmpty { fields.append("KPP=" + kpp) }
    let purpose = contract ? "Оплата по счёту-договору № " : "Оплата по счёту № "
    fields.append("Purpose=" + purpose + s("number") + " от " + date(s("date")) + ", без НДС")
    fields.append("Sum=" + String(total))
    let filter = CIFilter.qrCodeGenerator()
    filter.message = Data(fields.joined(separator: "|").utf8)
    filter.correctionLevel = "M"
    guard let code = filter.outputImage else { return nil }
    let image = code.transformed(by: CGAffineTransform(scaleX: qrPixelsPerModule, y: qrPixelsPerModule))
    return CIContext(options: [.useSoftwareRenderer: true]).createCGImage(image, from: image.extent)
}

// Открывает подготовленный скан для вёрстки подписи исполнителя.
// Декодирует только изображения, переданные сервером из сохранённых PNG.
func scan(_ key: String) -> CGImage? {
    guard let scans = data["seller_scans"] as? [String: String], let value = scans[key],
          let bytes = Data(base64Encoded: value),
          let source = CGImageSourceCreateWithData(bytes as CFData, nil) else { return nil }
    return CGImageSourceCreateImageAtIndex(source, 0, nil)
}

let qr = paymentQR()
let signature = scan("signature"), stamp = scan("stamp")
// Хранит измеренную текстовую область для последующей отрисовки PDF.
// Координаты, размер и атрибуты определяются во время предварительной раскладки.
struct Text {
    let string: NSAttributedString
    let x: CGFloat, top: CGFloat, width: CGFloat, height: CGFloat
}
// Хранит положение и длину горизонтальной линии PDF счёта.
// Отрисовывается после расчёта итоговой высоты документа.
struct Rule { let x: CGFloat, top: CGFloat, width: CGFloat }
// Хранит прямоугольник заливки или тонкой рамки в координатах вёрстки.
// Серый передаётся только для фона, чтобы текст и изображения рисовались поверх.
struct Box { let rect: CGRect, gray: CGFloat? }
// Хранит изображение вместе с рассчитанным положением на странице.
// QR рисуется без интерполяции, сканы масштабируются пропорционально.
struct Picture { let image: CGImage, rect: CGRect, crisp: Bool }
var texts: [Text] = [], rules: [Rule] = [], boxes: [Box] = [], pictures: [Picture] = [], bottom: CGFloat = 0
var base: CGFloat = 10
// Строит атрибутированный текст с нужным шрифтом и выравниванием.
// Возвращает NSAttributedString для измерения и отрисовки PDF.
func attributed(_ text: String, _ size: CGFloat, _ bold: Bool, _ right: Bool) -> NSAttributedString {
    let p = NSMutableParagraphStyle(); p.alignment = right ? .right : .left
    p.lineBreakMode = .byWordWrapping; p.lineSpacing = 1.8
    return NSAttributedString(string: text, attributes: [.font: bold ? NSFont.boldSystemFont(ofSize: size) : NSFont.systemFont(ofSize: size),
            .foregroundColor: NSColor.black, .paragraphStyle: p])
}
@discardableResult
// Измеряет текст и добавляет область в план PDF-документа.
// При отрисовке используется ранее вычисленная геометрия и выбранный шрифт.
func text(_ value: String, _ x: CGFloat, _ top: CGFloat, _ width: CGFloat,
          _ size: CGFloat? = nil, bold: Bool = false, right: Bool = false) -> CGFloat {
    if value.isEmpty { return 0 }
    let a = attributed(value, size ?? base, bold, right)
    let frame = CTFramesetterCreateWithAttributedString(a)
    let h = ceil(CTFramesetterSuggestFrameSizeWithConstraints(frame, CFRange(location: 0, length: a.length), nil,
                    CGSize(width: width, height: 10000), nil).height) + 2
    texts.append(Text(string: a, x: x, top: top, width: width, height: h))
    return h
}
// Добавляет горизонтальную линию в план PDF-документа.
// Геометрия использует текущие поля страницы и ширину содержимого.
func rule(_ top: CGFloat) { rules.append(Rule(x: margin, top: top, width: contentW)) }

// Вписывает изображение в заданную область с сохранением пропорций и центрированием.
// Для QR резервирует по четыре модуля белого поля с каждой стороны.
func picture(_ image: CGImage, in rect: CGRect, qr: Bool = false) {
    let width = CGFloat(image.width), height = CGFloat(image.height)
    let quiet = qr ? 8 * qrPixelsPerModule : 0
    let scale = min(rect.width / (width + quiet), rect.height / (height + quiet))
    let fit = CGRect(x: rect.midX - width * scale / 2, y: rect.midY - height * scale / 2,
                     width: width * scale, height: height * scale)
    if qr { boxes.append(Box(rect: rect, gray: 1)) }
    pictures.append(Picture(image: image, rect: fit, crisp: qr))
}

// Размещает читаемые банковские реквизиты и QR в общей компактной плашке.
// QR занимает только правую часть; длинные реквизиты увеличивают высоту всей плашки.
func paymentDetails(_ top: CGFloat) -> CGFloat {
    let inset: CGFloat = 10, x = margin + inset
    let qrSize: CGFloat = 102
    let width = contentW - 2 * inset - (qr == nil ? 0 : qrSize + inset)
    var y = top + inset - 1
    y += text("Реквизиты для оплаты", x, y, width, base + 0.5, bold: true) + 2
    y += text(seller["name"] ?? "", x, y, width, base, bold: true)
    let tax = [("ИНН", "inn"), ("КПП", "kpp")].compactMap { label, key in
        (seller[key] ?? "").isEmpty ? nil : label + " " + seller[key]!
    }.joined(separator: "   ·   ")
    y += text(tax, x, y, width, base - 0.5)
    y += text(seller["address"] ?? "", x, y, width, base - 0.5) + 2
    y += text((seller["bank"] ?? "") + "   ·   БИК " + (seller["bik"] ?? ""), x, y, width, base - 0.4)
    y += text("Расчётный счёт   " + (seller["account"] ?? ""), x, y, width, base - 0.4)
    y += text("Корр. счёт   " + (seller["correspondent"] ?? ""), x, y, width, base - 0.4)
    let height = max(y - top + inset - 2, qr == nil ? 0 : qrSize + 12)
    boxes.append(Box(rect: CGRect(x: margin, y: top, width: contentW, height: height), gray: 0.955))
    if let qr {
        picture(qr, in: CGRect(x: margin + contentW - qrSize - 7, y: top + (height - qrSize) / 2,
                               width: qrSize, height: qrSize), qr: true)
    }
    return height
}

// Добавляет строку подписанта и отводит компактные области для загруженных сканов.
// Подпись помещается над линией, печать рядом; длинное имя переносится отдельно.
func sellerSignoff(_ top: CGFloat) -> CGFloat {
    let labelWidth: CGFloat = 81, signWidth: CGFloat = 91
    let signX = margin + labelWidth
    let lineTop = top + (signature == nil && stamp == nil ? 11 : 33)
    let height = max(text("Исполнитель", margin, lineTop - 10, labelWidth, base, bold: true),
                     text(seller["signer"] ?? "", signX + signWidth + 9, lineTop - 10, stamp == nil ? 250 : 111, base))
    rules.append(Rule(x: signX, top: lineTop + 1, width: signWidth))
    if let signature {
        picture(signature, in: CGRect(x: signX + 3, y: top, width: signWidth - 6, height: 32))
    }
    if let stamp {
        picture(stamp, in: CGRect(x: signX + signWidth + 127, y: top, width: 64, height: 64))
    }
    return max(lineTop - top + height + 2, stamp == nil ? 0 : 64)
}

// Рассчитывает размещение реквизитов, товарных строк, разделителей и итогов PDF.
// Разделители используют ширину таблицы и пропускаются при нумерации и подсчёте позиций.
func layout(_ font: CGFloat) {
    base = font; texts = []; rules = []; boxes = []; pictures = []
    var y = margin
    let title = (contract ? "Счёт-договор" : "Счёт на оплату") + " № " + s("number") + " от " + date(s("date"))
    y += text(title, margin, y, contentW, 17, bold: true)
    if !s("due_date").isEmpty { y += text("Оплатить до " + date(s("due_date")), margin, y, contentW, base) }
    y += 8
    y += paymentDetails(y) + 11
    y += text("Покупатель: " + s("buyer_name"), margin, y, contentW, bold: true) + 2
    let buyer = [(s("buyer_inn").isEmpty ? "" : "ИНН " + s("buyer_inn")),
                 (s("buyer_kpp").isEmpty ? "" : "КПП " + s("buyer_kpp")), s("buyer_address")].filter { !$0.isEmpty }.joined(separator: " · ")
    y += text(buyer, margin, y, contentW, base - 0.3) + (buyer.isEmpty ? 7 : 10)
    let widths: [CGFloat] = [24, 246.28, 43, 52, 80, 90]
    let headers = ["№", "Товары, работы, услуги", "Кол-во", "Ед.", "Цена, ₽", "Сумма, ₽"]
    var x = margin
    let tableTop = y
    boxes.append(Box(rect: CGRect(x: margin, y: y, width: contentW, height: 20), gray: 0.925))
    for i in 0..<6 {
        text(headers[i], x + 4, y + 3, widths[i] - 8, base - 1, bold: true, right: i >= 2)
        x += widths[i]
    }
    y += 20; rule(y)
    var position = 0
    for item in items {
        if item["kind"] as? String == "separator" {
            let comment = item["comment"] as? String ?? ""
            let h = max(19, text(comment, margin + 4, y + 3, contentW - 8, base - 0.3, bold: true) + 6)
            boxes.append(Box(rect: CGRect(x: margin, y: y, width: contentW, height: h), gray: 0.965))
            y += h
            rule(y)
            continue
        }
        position += 1
        let qty = (item["quantity"] as? String ?? "").replacingOccurrences(of: ".", with: ",")
        let price = NSDecimalNumber(string: item["price"] as? String ?? "0").multiplying(by: 100).intValue
        let values = [String(position), item["name"] as? String ?? "", qty, item["unit"] as? String ?? "", money(price), money(item["amount"] as? Int ?? 0)]
        x = margin; var rowH: CGFloat = 19
        for i in 0..<6 {
            let h = text(values[i], x + 4, y + 3, widths[i] - 8, base - 0.3, right: i >= 2)
            rowH = max(rowH, h + 6); x += widths[i]
        }
        y += rowH; rule(y)
    }
    boxes.append(Box(rect: CGRect(x: margin, y: tableTop, width: contentW, height: y - tableTop), gray: nil))
    y += 10
    let totalHeight = text("Итого к оплате: " + money(total) + " ₽", margin, y, contentW, 13, bold: true, right: true)
    text("Позиций: " + String(position) + " · Без НДС", margin, y + 2, 180, base - 0.3)
    y += totalHeight + 10
    if !s("note").isEmpty { y += text(s("note"), margin, y, contentW) + 9 }
    if contract {
        y += text("Условия договора", margin, y, contentW, base, bold: true) + 4
        y += text("Начало работ: " + date(s("work_start")) + ". Окончание работ: " + date(s("work_end")) + ".", margin, y, contentW, base - 0.3) + 4
        y += text(s("terms"), margin, y, contentW, base - 0.3) + 13
    } else { y += 5 }
    y += sellerSignoff(y) + 4
    if contract { y += text("Заказчик: __________________", margin, y + 6, contentW, base) + 6 }
    if data["preview"] as? Bool == true { y += text("ПРЕДПРОСМОТР · ЧЕРНОВИК", margin, y + 8, contentW, 9, bold: true) + 8 }
    bottom = y
}
for size: CGFloat in [10, 9.5, 9, 8.5] {
    layout(size)
    if bottom <= pageH - margin { break }
}
guard bottom <= pageH - margin else {
    fail("Содержимое не помещается на одну страницу. Сократи позиции, реквизиты или условия; черновик сохранён.")
}
var bounds = CGRect(x: 0, y: 0, width: pageW, height: pageH)
let output = URL(fileURLWithPath: args[2])
guard let ctx = CGContext(output as CFURL, mediaBox: &bounds, nil) else { fail("Не удалось создать PDF") }
ctx.beginPDFPage(nil); ctx.textMatrix = .identity
ctx.setFillColor(CGColor(gray: 1, alpha: 1)); ctx.fill(bounds)
for box in boxes {
    let rect = CGRect(x: box.rect.minX, y: pageH - box.rect.maxY, width: box.rect.width, height: box.rect.height)
    if let gray = box.gray {
        ctx.setFillColor(CGColor(gray: gray, alpha: 1)); ctx.fill(rect)
    } else {
        ctx.setStrokeColor(CGColor(gray: 0.72, alpha: 1)); ctx.setLineWidth(0.45); ctx.stroke(rect)
    }
}
for r in rules {
    ctx.setStrokeColor(CGColor(gray: 0.7, alpha: 1)); ctx.setLineWidth(0.4)
    ctx.move(to: CGPoint(x: r.x, y: pageH - r.top)); ctx.addLine(to: CGPoint(x: r.x + r.width, y: pageH - r.top)); ctx.strokePath()
}
for p in pictures {
    let rect = CGRect(x: p.rect.minX, y: pageH - p.rect.maxY, width: p.rect.width, height: p.rect.height)
    ctx.interpolationQuality = p.crisp ? .none : .high
    ctx.draw(p.image, in: rect)
}
for t in texts {
    let framesetter = CTFramesetterCreateWithAttributedString(t.string)
    let rect = CGRect(x: t.x, y: pageH - t.top - t.height, width: t.width, height: t.height)
    let frame = CTFramesetterCreateFrame(framesetter, CFRange(location: 0, length: t.string.length), CGPath(rect: rect, transform: nil), nil)
    guard CTFrameGetVisibleStringRange(frame).length == t.string.length else { fail("Текст не поместился в PDF") }
    CTFrameDraw(frame, ctx)
}
ctx.endPDFPage(); ctx.closePDF()
guard let pdf = PDFDocument(url: output), pdf.pageCount == 1 else { fail("Не удалось проверить одностраничный PDF") }
print("{\"pages\":1}")
