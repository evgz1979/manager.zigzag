# invoice_pdf.swift

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [invoice_pdf.swift](../../../invoice_pdf.swift).

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-Box"></a>

## Box

[invoice_pdf.swift](../../../invoice_pdf.swift) · `struct`.

```swift
struct Box
```

Хранит прямоугольник заливки или тонкой рамки в координатах вёрстки.

Серый передаётся только для фона, чтобы текст и изображения рисовались поверх.

<a id="symbol-Picture"></a>

## Picture

[invoice_pdf.swift](../../../invoice_pdf.swift) · `struct`.

```swift
struct Picture
```

Хранит изображение вместе с рассчитанным положением на странице.

QR рисуется без интерполяции, сканы масштабируются пропорционально.

<a id="symbol-Rule"></a>

## Rule

[invoice_pdf.swift](../../../invoice_pdf.swift) · `struct`.

```swift
struct Rule
```

Хранит положение и длину горизонтальной линии PDF счёта.

Отрисовывается после расчёта итоговой высоты документа.

<a id="symbol-Text"></a>

## Text

[invoice_pdf.swift](../../../invoice_pdf.swift) · `struct`.

```swift
struct Text
```

Хранит измеренную текстовую область для последующей отрисовки PDF.

Координаты, размер и атрибуты определяются во время предварительной раскладки.

<a id="symbol-attributed"></a>

## attributed

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func attributed(_ text: String, _ size: CGFloat, _ bold: Bool, _ right: Bool) -> NSAttributedString
```

Строит атрибутированный текст с нужным шрифтом и выравниванием.

Возвращает NSAttributedString для измерения и отрисовки PDF.

<a id="symbol-date"></a>

## date

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func date(_ value: String) -> String
```

Переставляет компоненты даты счёта для печатного отображения.

Использует формат входной строки с разделителем дефис.

<a id="symbol-fail"></a>

## fail

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func fail(_ message: String) -> Never
```

Завершает помощник с диагностикой в stderr и ненулевым кодом.

Вызывающий Python получает отказ вместо частичного успешного результата.

<a id="symbol-layout"></a>

## layout

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func layout(_ font: CGFloat)
```

Рассчитывает размещение реквизитов, товарных строк, разделителей и итогов PDF.

Разделители используют ширину таблицы и пропускаются при нумерации и подсчёте позиций.

<a id="symbol-money"></a>

## money

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func money(_ cents: Int) -> String
```

Форматирует денежное значение для PDF или карточки телефона.

Использует сохранённое числовое значение; расчёты базы этим не изменяются.

<a id="symbol-normalizeImage"></a>

## normalizeImage

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func normalizeImage(_ source: URL, _ output: URL)
```

Готовит изображение печати или подписи для SQLite.

Декодирует однокадровый PNG/JPEG, применяет ориентацию и сохраняет PNG до 640 px по длинной стороне.

<a id="symbol-paymentDetails"></a>

## paymentDetails

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func paymentDetails(_ top: CGFloat) -> CGFloat
```

Размещает читаемые банковские реквизиты и QR в общей компактной плашке.

QR занимает только правую часть; длинные реквизиты увеличивают высоту всей плашки.

<a id="symbol-paymentQR"></a>

## paymentQR

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func paymentQR() -> CGImage?
```

Формирует платёжный QR с UTF-8 реквизитами в формате ГОСТ Р 56042-2014.

Использует сумму в копейках; если реквизиты выходят за формат QR, оставляет их в читаемом блоке.

<a id="symbol-picture"></a>

## picture

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func picture(_ image: CGImage, in rect: CGRect, qr: Bool = false)
```

Вписывает изображение в заданную область с сохранением пропорций и центрированием.

Для QR резервирует по четыре модуля белого поля с каждой стороны.

<a id="symbol-rule"></a>

## rule

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func rule(_ top: CGFloat)
```

Добавляет горизонтальную линию в план PDF-документа.

Геометрия использует текущие поля страницы и ширину содержимого.

<a id="symbol-s"></a>

## s

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func s(_ key: String) -> String
```

Извлекает строковое поле входного документа счёта.

Отсутствующее или нестроковое значение становится пустой строкой.

<a id="symbol-scan"></a>

## scan

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func scan(_ key: String) -> CGImage?
```

Открывает подготовленный скан для вёрстки подписи исполнителя.

Декодирует только изображения, переданные сервером из сохранённых PNG.

<a id="symbol-sellerSignoff"></a>

## sellerSignoff

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func sellerSignoff(_ top: CGFloat) -> CGFloat
```

Добавляет строку подписанта и отводит компактные области для загруженных сканов.

Подпись помещается над линией, печать рядом; длинное имя переносится отдельно.

<a id="symbol-text"></a>

## text

[invoice_pdf.swift](../../../invoice_pdf.swift) · `func`.

```swift
func text(_ value: String, _ x: CGFloat, _ top: CGFloat, _ width: CGFloat, _ size: CGFloat? = nil, bold: Bool = false, right: Bool = false) -> CGFloat
```

Измеряет текст и добавляет область в план PDF-документа.

При отрисовке используется ранее вычисленная геометрия и выбранный шрифт.
