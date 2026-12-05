# static/home-calendar.js

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [static/home-calendar.js](../../../static/home-calendar.js).

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-activeOrderDays"></a>

## activeOrderDays

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const activeOrderDays = (order) =>
```

Отбирает дни событий без выполнения и неактуальности.

Использует `Object.keys(order.calendar_events || {}).filter`, `Object.keys`.

Непосредственные вызовы: `Object.keys(order.calendar_events || {}).filter`, `Object.keys`.

<a id="symbol-bindResizeHandle"></a>

## bindResizeHandle

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function bindResizeHandle(handle)
```

Подключает перетаскивание разделителя, клавиатуру и сброс размера.

Захватывает указатель без выделения текста, в том числе при перетаскивании пальцем.

Непосредственные вызовы: `handle.setAttribute`, `String`, `handle.addEventListener`.

<a id="symbol-calendarRange"></a>

## calendarRange

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function calendarRange(now = new Date(), calendarOrders = [], freeEvents = [], plans = [], history = false, stickerWeeks = [], visibleCount = DEFAULT_VISIBLE_WEEKS, expandedThrough)
```

Выбирает недели календаря с учётом событий, планов и стикеров.

Добавляет будущие недели для открытого размера сетки; закрытое прошлое доступно в истории.

Непосредственные вызовы: `moscowDate`, `monday`, `dateKey`, `Set`, `shiftDays`, `visibleOrderWeeks`, `include`, `["day", "week"].includes`, `pendingRecord`, `[...past].sort`, `weeks.push`.

<a id="symbol-calendarRange.include"></a>

## calendarRange.include

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const include = (key, period = "day") =>
```

Добавляет корректную дату или неделю в вычисляемый диапазон.

Использует `/^\d{4}-\d{2}-\d{2}$/.test`, `Date`, `Number.isFinite`.

Непосредственные вызовы: `/^\d{4}-\d{2}-\d{2}$/.test`, `Date`, `Number.isFinite`, `date.getTime`, `dateKey`, `date.getUTCDay`, `monday`, `shiftDays`, `past.add`.

<a id="symbol-canExtendRegularCalendar"></a>

## canExtendRegularCalendar

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function canExtendRegularCalendar()
```

Проверяет, можно ли раскрыть следующие недели для ежемесячных платежей.

Использует конечную гражданскую дату, чтобы не выйти за четырёхзначный год.

Непосредственные вызовы: `range?.weeks.at`.

<a id="symbol-carryoverHeader"></a>

## carryoverHeader

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function carryoverHeader(week)
```

Строит область планов или ручных переносов платежей.

Использует `document.createElement`, `dateKey`, `area.setAttribute`.

Непосредственные вызовы: `document.createElement`, `dateKey`, `area.setAttribute`, `fullDate.format`, `payments.append`, `area.append`.

Прямые присваивания полям/свойствам: `area.className`, `area.dataset.period`, `area.dataset.date`, `payments.className`, `column.className`, `column.dataset.planColumn`.

<a id="symbol-createSnapshot"></a>

## createSnapshot

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function createSnapshot(now = new Date())
```

Создаёт отдельный DOM календаря для рендера общего PNG.

Исключает стикеры, строки прошлой истории и их пустые заголовки.

Непосредственные вызовы: `snapshotRange`, `document.createElement`, `snapshot.setAttribute`, `fullDate.format`, `snapshot.append`, `get("homeCalendar").querySelector(".calendar-weekdays").cloneNode`, `get("homeCalendar").querySelector`, `get`, `dateKey`, `shiftDays`, `[...get("calendarWeeks").children].find`, `Error`, `row.cloneNode`, `clone.querySelectorAll`, `sticker.remove`, `Set`, `orders.filter(order => visibleOrderWeeks(order, moscowDate(now)).includes(key)).map`, `orders.filter`, `visible.has`, `item.remove`, `heading.remove`, `snapshot.querySelectorAll`, `element.removeAttribute`.

Прямые присваивания полям/свойствам: `snapshot.className`, `snapshot.inert`, `title.textContent`.

<a id="symbol-dateKey"></a>

## dateKey

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const dateKey = (date) =>
```

Формирует ключ гражданской даты YYYY-MM-DD.

Использует `date.toISOString().slice`, `date.toISOString`.

Непосредственные вызовы: `date.toISOString().slice`, `date.toISOString`.

<a id="symbol-fitViewport"></a>

## fitViewport

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function fitViewport(index)
```

Подгоняет высоту окна календаря под выбранное число полных недель.

Учитывает закреплённые подписи дней и высоту горизонтальной полосы прокрутки.

Непосредственные вызовы: `weekHeights.slice(index, index + visibleWeekCount).reduce`, `weekHeights.slice`, `get`, `weekHeights.slice(-visibleWeekCount).reduce`, `Math.max`, `Math.round`.

Прямые присваивания полям/свойствам: `weeks.style.paddingBottom`, `viewport.style.height`.

<a id="symbol-get"></a>

## get

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const get = (id) =>
```

Находит элемент интерфейса по устойчивому DOM-идентификатору.

Обращается к DOM текущего документа или переданного контейнера.

Непосредственные вызовы: `document.getElementById`.

<a id="symbol-maxScroll"></a>

## maxScroll

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const maxScroll = () =>
```

Вычисляет максимальную прокрутку календарного контейнера.

Учитывает текущее число видимых недель и реальную высоту области прокрутки.

Непосредственные вызовы: `Math.max`, `Math.min`, `get`, `maxWeekIndex`.

<a id="symbol-maxWeekIndex"></a>

## maxWeekIndex

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const maxWeekIndex = () =>
```

Возвращает последний индекс, с которого помещается выбранное число недель.

Использует измеренные строки календаря.

Непосредственные вызовы: `Math.max`.

<a id="symbol-measureWeeks"></a>

## measureWeeks

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function measureWeeks()
```

Измеряет текущие высоты недель и их положения.

Использует `[...get("calendarWeeks").children].map`, `get`, `weekHeights.map`.

Непосредственные вызовы: `[...get("calendarWeeks").children].map`, `get`, `weekHeights.map`.

<a id="symbol-monday"></a>

## monday

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const monday = (date) =>
```

Возвращает понедельник недели переданной гражданской даты.

Использует `shiftDays`, `date.getUTCDay`.

Непосредственные вызовы: `shiftDays`, `date.getUTCDay`.

<a id="symbol-moscowDate"></a>

## moscowDate

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const moscowDate = (now) =>
```

Преобразует текущее время в гражданскую дату Москвы.

Использует `Intl.DateTimeFormat`, `Date`.

Непосредственные вызовы: `new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts`, `Intl.DateTimeFormat`, `Date`, `Date.UTC`, `value`.

<a id="symbol-moscowDate.value"></a>

## moscowDate.value

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const value = (name) =>
```

Извлекает форматированное значение ячейки или части даты.

Использует `Number`, `parts.find`.

Непосредственные вызовы: `Number`, `parts.find`.

<a id="symbol-orderGroups"></a>

## orderGroups

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function orderGroups(source)
```

Собирает строки календаря под заголовками клиентов.

Сохраняет порядок заказов и различает клиентов по точным путям.

Непосредственные вызовы: `Map`, `JSON.stringify`, `identity.normalize`, `groups.has`, `groups.set`, `groups.get(key).orders.push`, `groups.get`, `groups.values`.

<a id="symbol-pendingRecord"></a>

## pendingRecord

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const pendingRecord = (event) =>
```

Проверяет отсутствие явных отметок выполнения и неактуальности свободной записи/плана.

Поддерживает SQLite 0/1 и JSON boolean; неизвестные значения не скрывают запись.

Непосредственные вызовы: `[true, 1].includes`.

<a id="symbol-planHeader"></a>

## planHeader

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function planHeader(date, label, period = 'day')
```

Строит область планов или ручных переносов платежей.

Использует `document.createElement`, `fullDate.format`, `shiftDays`.

Непосредственные вызовы: `document.createElement`, `fullDate.format`, `shiftDays`, `dateKey`, `button.setAttribute`, `controls.append`, `payments.append`, `rail.append`, `plans.append`.

Прямые присваивания полям/свойствам: `controls.className`, `button.type`, `button.textContent`, `button.dataset.calendarPaymentAdd`, `button.dataset.calendarDate`, `button.dataset.calendarPeriod`, `button.disabled`, `plans.className`, `plans.dataset.date`, `plans.dataset.period`, `payments.className`, `column.className`, `column.dataset.planColumn`, `rail.className`.

<a id="symbol-previousRegularPlans"></a>

## previousRegularPlans

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function previousRegularPlans(rows, current)
```

Возвращает показы регулярных платежей непосредственно перед текущей неделей.

Служит общему правилу диапазона сетки и снимка Telegram.

Непосредственные вызовы: `dateKey`, `shiftDays`, `regularPlans(rows, weekMonths([previous])).filter`, `regularPlans`, `weekMonths`.

<a id="symbol-readVisibleWeekCount"></a>

## readVisibleWeekCount

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function readVisibleWeekCount()
```

Читает сохранённое в браузере число видимых недель.

Для недоступного хранилища или значения вне диапазона возвращает две недели.

Непосредственные вызовы: `Number`, `localStorage.getItem`, `Number.isInteger`.

<a id="symbol-regularOccurrence"></a>

## regularOccurrence

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function regularOccurrence(row, scheduledDate)
```

Проецирует отдельный показ платежа с учётом изменений этой даты.

Сохраняет ключ исходной даты при переносе, пропускает удалённые и вышедшие из серии даты.

Непосредственные вызовы: `regularPaymentDate`, `scheduledDate.slice`, `Math.abs`, `row.completed_dates?.includes`.

<a id="symbol-regularPaymentDate"></a>

## regularPaymentDate

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function regularPaymentDate(row, month)
```

Вычисляет дату регулярной строки в выбранном месяце по гражданскому календарю.

Повтор с 29–31 числа в коротком месяце приходится на его последний день.

Непосредственные вызовы: `row.payment_date.slice`, `Date`, `last.setUTCMonth`, `last.getUTCMonth`, `Math.min`, `Number`, `last.getUTCDate`, `String(day).padStart`, `String`.

<a id="symbol-regularPlans"></a>

## regularPlans

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function regularPlans(rows, months)
```

Формирует календарные показы регулярных строк в заданных календарных месяцах.

Отбирает по фактической дате, включая переносы из месяцев вне запроса.

Непосредственные вызовы: `Set`, `rows.flatMap`.

<a id="symbol-regularRangeAnchors"></a>

## regularRangeAnchors

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function regularRangeAnchors(rows, currentKey, history)
```

Собирает начальные и вручную перенесённые показы для границ живого календаря.

История ежемесячной серии начинается с первой исходной даты.

Непосредственные вызовы: `rows.flatMap`.

<a id="symbol-renderCompactOrders"></a>

## renderCompactOrders

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function renderCompactOrders(container, compact)
```

Показывает синюю среднюю точку и клиента перед названием мелкого заказа.

Сохраняет плоский список внизу слева, узлы ссылок и фокус.

Непосредственные вызовы: `container.contains`, `Map`, `[...container.children].map`, `Set`, `existing.get`, `document.createElement`, `encodeURIComponent`, `ClientBadge.markup`, `link.setAttribute`, `["Мелкий заказ", order.client, title, order.object].filter(Boolean).join`, `["Мелкий заказ", order.client, title, order.object].filter`, `container.insertBefore`, `retained.add`, `retained.has`, `link.remove`, `(focused.isConnected ? focused : get("calendarViewport")).focus`, `get`.

Прямые присваивания полям/свойствам: `link.className`, `link.href`, `link.dataset.calendarOrder`, `link.innerHTML`.

<a id="symbol-renderFreeEvents"></a>

## renderFreeEvents

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function renderFreeEvents()
```

Строит свободные события с отдельным значком непустого комментария.

Значок и UUID открывают общее окно просмотра; название, узлы и фокус сохраняются.

Непосредственные вызовы: `get`, `row.querySelector`, `Date`, `events.filter`, `JSON.stringify`, `area.contains`, `Map`, `[...area.querySelectorAll(".has-event")].map`, `area.querySelectorAll`, `Set`, `shiftDays`, `dateKey`, `weekNumber`, `fullDate.format`, `add.setAttribute`, `weekly.filter`, `existing.get`, `document.createElement`, `button.setAttribute`, `showImportantMark`, `showTripMark`, `button.removeAttribute`, `Boolean`, `event.comment.trim`, `button.classList.toggle`, `button.insertAdjacentHTML`, `[0, 1].includes`, `["gray", "red", "orange", "yellow", "green", "blue", "purple"].includes`, `button.classList.contains`, `column.insertBefore`, `retained.add`, `existing.values`, `retained.has`, `button.remove`, `(focused.isConnected ? focused : area.querySelector(".calendar-free-add:not(:disabled)") || get("calendarViewport")).focus`, `area.querySelector`.

Прямые присваивания полям/свойствам: `area.dataset.signature`, `add.dataset.calendarDate`, `add.dataset.calendarPeriod`, `add.disabled`, `button.type`, `button.className`, `button.dataset.calendarEvent`, `button.dataset.calendarFree`, `button.textContent`, `button.dataset.calendarComment`, `button.dataset.calendarColor`, `button.dataset.calendarDate`, `button.dataset.calendarPeriod`, `button.disabled`, `area.parentElement.scrollTop`.

<a id="symbol-renderInvoicePlans"></a>

## renderInvoicePlans

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function renderInvoicePlans(occurrences)
```

Строит приходы, расходы и датированные регулярные платежи в сетке.

Регулярная запись открывает редактор расписания по UUID исходной строки.

Непосредственные вызовы: `Map`, `['incoming', 'outgoing'].includes`, `dateKey`, `monday`, `Date`, `byDate.has`, `byDate.set`, `byDate.get(key).push`, `byDate.get`, `get("calendarWeeks").querySelectorAll`, `get`, `JSON.stringify`, `area.contains`, `[...area.querySelectorAll('.calendar-invoice-plan')].map`, `area.querySelectorAll`, `area.querySelector`, `Object.values(targets).map`, `Object.values`, `Set`, `existing.get`, `document.createElement`, `new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format`, `Intl.NumberFormat`, `link.classList.toggle`, `link.setAttribute`, `link.replaceChildren`, `showImportantMark`, `showTripMark`, `showTodoMark`, `Boolean`, `encodeURIComponent`, `fullDate.format`, `shiftDays`, `[plan.is_important === true ? 'Важно !' : '', payment && plan.is_notified === true ? 'Сообщил' : '', plan.is_carryover === true ? 'Перенос слева' : '', plan.is_watch_todos === true ? 'Смотри ту-ду' : '', plan.is_completed === true ? 'Выполнено' : '', plan.is_trip === true ? 'Выезд' : '', plan.is_inactive === true ? 'Неактуально' : '', plan.budget_id ? 'Регулярный платёж' : label, signedAmount ? signedAmount + ' ₽' : '', plan.text, plan.invoice_label, plan.title, plan.client, plan.object, periodLabel].filter(Boolean).join`, `[plan.is_important === true ? 'Важно !' : '', payment && plan.is_notified === true ? 'Сообщил' : '', plan.is_carryover === true ? 'Перенос слева' : '', plan.is_watch_todos === true ? 'Смотри ту-ду' : '', plan.is_completed === true ? 'Выполнено' : '', plan.is_trip === true ? 'Выезд' : '', plan.is_inactive === true ? 'Неактуально' : '', plan.budget_id ? 'Регулярный платёж' : label, signedAmount ? signedAmount + ' ₽' : '', plan.text, plan.invoice_label, plan.title, plan.client, plan.object, periodLabel].filter`, `before.get`, `target.insertBefore`, `before.set`, `retained.add`, `existing.values`, `retained.has`, `link.remove`, `(focused.isConnected ? focused : get('calendarViewport')).focus`, `sizeInvoicePlanHeaders`.

Прямые присваивания полям/свойствам: `area.dataset.signature`, `link.className`, `link.type`, `link.dataset.invoicePlan`, `link.dataset.operation`, `link.dataset.calendarDate`, `link.dataset.calendarPeriod`, `value.className`, `value.textContent`, `caption.className`, `caption.textContent`, `link.href`, `link.dataset.calendarOrder`, `link.dataset.calendarBudget`, `link.dataset.calendarBudgetDate`, `link.dataset.calendarPlanEdit`, `link.title`.

<a id="symbol-renderWeekOrders"></a>

## renderWeekOrders

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function renderWeekOrders()
```

Строит заголовки клиентов и строки обычных заказов.

Переиспользует узлы строк и групп, сохраняя фокус, прокрутку и привязку событий.

Непосредственные вызовы: `Map`, `visibleOrderWeeks`, `byWeek.has`, `byWeek.set`, `byWeek.get(week).push`, `byWeek.get`, `get`, `row.querySelector`, `eligible.filter`, `renderCompactOrders`, `JSON.stringify`, `weekly.map`, `list.contains`, `[...list.children].map`, `[...list.querySelectorAll(".calendar-order-group")].map`, `list.querySelectorAll`, `Set`, `orderGroups`, `headings.get`, `document.createElement`, `updateGroupHeading`, `list.insertBefore`, `retained.add`, `existing.get`, `markers.setAttribute`, `orderMarkers.map((marker) => '<span class="calendar-order-marker calendar-order-' + marker.name + '">' + marker.content + '</span>').join`, `orderMarkers.map`, `link.append`, `item.append`, `orderMarkers.filter`, `orderMarkers.forEach`, `encodeURIComponent`, `link.setAttribute`, `[group.label, title, order.object, ...activeMarkers.map((marker) => marker.label)].filter(Boolean).join`, `[group.label, title, order.object, ...activeMarkers.map((marker) => marker.label)].filter`, `activeMarkers.map`, `link.querySelector`, `Date`, `shiftDays`, `slot.classList.toggle`, `weekNumber`, `fullDate.format`, `updateOrderEvent`, `dateKey`, `retained.has`, `item.remove`, `list.append`, `(focused.isConnected ? focused : list.querySelector("a") || get("calendarViewport")).focus`, `list.querySelector`.

Прямые присваивания полям/свойствам: `list.dataset.signature`, `item.dataset.orderKey`, `item.className`, `link.className`, `markers.className`, `markers.innerHTML`, `title.className`, `object.className`, `slot.type`, `slot.className`, `item.dataset.groupKey`, `markers.hidden`, `link.href`, `link.dataset.calendarOrder`, `link.querySelector(".calendar-order-title").textContent`, `object.textContent`, `object.hidden`, `slot.disabled`, `empty.className`, `empty.textContent`, `list.parentElement.scrollTop`.

<a id="symbol-resizeCalendar"></a>

## resizeCalendar

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function resizeCalendar(count)
```

Расширяет или сворачивает окно целыми неделями и сохраняет выбранный размер в браузере.

Сохраняет верхнюю неделю, пока она доступна в выбранном размере.

Непосредственные вызовы: `Math.max`, `Math.min`, `get`, `Date`, `weekIndex`, `dateKey`, `shiftDays`, `viewport.classList.toggle`, `get("calendarResize").setAttribute`, `String`, `localStorage.setItem`, `show`.

<a id="symbol-scrollToIndex"></a>

## scrollToIndex

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function scrollToIndex(index)
```

Прокручивает календарь к началу выбранной недели.

Использует `Math.max`, `Math.min`, `fitViewport`.

Непосредственные вызовы: `Math.max`, `Math.min`, `maxWeekIndex`, `fitViewport`, `get("calendarViewport").scrollTo`, `get`, `maxScroll`, `updateHeading`.

<a id="symbol-scrollToWeek"></a>

## scrollToWeek

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function scrollToWeek(date)
```

Показывает заданную неделю или ближайшую следующую сохранившуюся неделю.

Поиск по ключам поддерживает пропущенные закрытые недели прошлого.

Непосредственные вызовы: `dateKey`, `monday`, `range.weeks.findIndex`, `scrollToIndex`, `maxWeekIndex`.

<a id="symbol-shiftDays"></a>

## shiftDays

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const shiftDays = (date, days) =>
```

Сдвигает гражданскую UTC-дату на заданное число суток.

Использует `Date`, `date.getTime`.

Непосредственные вызовы: `Date`, `date.getTime`.

<a id="symbol-show"></a>

## show

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function show(nextOrders, nextEvents, nextInvoicePlans, now = new Date(), nextBudgetRows)
```

Показывает компонент по полученным данным и текущему состоянию в модуле календарной сетки.

Восстанавливает размер и рассчитывает регулярные показы только для построенных недель.

Непосредственные вызовы: `get`, `readVisibleWeekCount`, `get("calendarViewport").classList.toggle`, `Array.isArray`, `nextOrders.filter`, `nextBudgetRows.filter`, `budgetRows.some`, `monday`, `moscowDate`, `dateKey`, `regularRangeAnchors`, `[expandedThrough, hasMonthlyPayments && (regularThrough || dateKey(shiftDays(current, 28)))].filter(Boolean).sort().at`, `[expandedThrough, hasMonthlyPayments && (regularThrough || dateKey(shiftDays(current, 28)))].filter(Boolean).sort`, `[expandedThrough, hasMonthlyPayments && (regularThrough || dateKey(shiftDays(current, 28)))].filter`, `shiftDays`, `calendarRange`, `previousRegularPlans`, `stickers?.weeks`, `range.weeks.join`, `nextRange.weeks.join`, `weekIndex`, `Date`, `Map`, `[...weeks.children].map`, `weeks.contains`, `Set`, `retained.has`, `row.remove`, `existing.get`, `document.createElement`, `orderCell.append`, `carryoverHeader`, `list.setAttribute`, `fullDate.format`, `spacer.setAttribute`, `free.append`, `cell.append`, `content.append`, `row.append`, `weekNumber`, `weekLabel.setAttribute`, `weekCell.append`, `planHeader`, `label.setAttribute`, `String`, `date.getUTCDate`, `row.querySelectorAll`, `label.classList.toggle`, `label.removeAttribute`, `weeks.insertBefore`, `viewport.focus`, `measureWeeks`, `scrollToWeek`, `Math.max`, `Math.min`, `maxScroll`, `updateHeading`, `renderWeekOrders`, `renderFreeEvents`, `renderInvoicePlans`, `regularPlans`, `weekMonths`, `stickers?.render`, `get("calendarToday").addEventListener`, `get("calendarEarlier").addEventListener`, `get("calendarLater").addEventListener`, `bindResizeHandle`, `history.addEventListener`, `viewport.addEventListener`, `ResizeObserver`, `observer.observe`.

Прямые присваивания полям/свойствам: `row.className`, `row.dataset.week`, `orderCell.className`, `orderCell.style.gridArea`, `content.className`, `list.className`, `free.className`, `spacer.className`, `cell.className`, `add.type`, `add.className`, `add.dataset.calendarEvent`, `add.dataset.calendarFree`, `add.textContent`, `weekCell.className`, `weekCell.style.gridArea`, `weekLabel.className`, `weekLabel.textContent`, `cell.style.gridArea`, `label.dateTime`, `label.textContent`, `viewport.scrollTop`.

<a id="symbol-showImportantMark"></a>

## showImportantMark

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function showImportantMark(element, marked, content = element)
```

Обрамляет важный текст календаря знаками >>> и <<<.

Переносит подготовленное содержимое в рамку до добавления остальных значков.

Непосредственные вызовы: `element.classList.toggle`, `document.createElement`, `frame.children[1].append`, `content.append`.

Прямые присваивания полям/свойствам: `frame.className`, `frame.innerHTML`.

<a id="symbol-showTodoMark"></a>

## showTodoMark

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function showTodoMark(element, marked, path, content = element)
```

Добавляет или снимает значок просмотра задач у события заказа.

Привязывает кнопку к заказу; значок можно вставить в отдельную подпись.

Непосредственные вызовы: `element.classList.toggle`, `element.setAttribute`, `content.insertAdjacentHTML`, `element.removeAttribute`.

Прямые присваивания полям/свойствам: `element.dataset.calendarTodos`.

<a id="symbol-showTripMark"></a>

## showTripMark

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function showTripMark(element, marked, content = element)
```

Добавляет или снимает значок выезда у события календаря.

Управляет состоянием кнопки; значок можно вставить в отдельную подпись.

Непосредственные вызовы: `element.classList.toggle`, `content.insertAdjacentHTML`.

<a id="symbol-sizeInvoicePlanHeaders"></a>

## sizeInvoicePlanHeaders

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function sizeInvoicePlanHeaders()
```

Выравнивает высоту шапки оплат по наполнению недель.

Обращается к DOM текущего документа или переданного контейнера.

Непосредственные вызовы: `get`, `[...get('calendarWeeks').children].some`, `weekIndex`, `get('calendarWeeks').querySelectorAll`, `parseFloat`, `getComputedStyle`, `Math.max`, `[...row.querySelectorAll('.calendar-invoice-plans')].map`, `row.querySelectorAll`, `row.style.getPropertyValue`, `row.querySelector`, `row.style.setProperty`, `measureWeeks`, `weekHeights.some`, `fitViewport`, `Math.min`, `maxScroll`, `updateHeading`.

Прямые присваивания полям/свойствам: `amount.style.fontSize`, `content.scrollTop`, `viewport.scrollTop`.

<a id="symbol-snapshotRange"></a>

## snapshotRange

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function snapshotRange(now = new Date(), calendarOrders = orders, freeEvents = events, plans = invoicePlans, rules = budgetRows)
```

Выбирает две или три недели снимка независимо от просмотра истории.

Предыдущую неделю удерживает актуальное невыполненное событие или регулярный платёж.

Непосредственные вызовы: `moscowDate`, `monday`, `dateKey`, `shiftDays`, `calendarOrders.some`, `[...freeEvents, ...plans].some`, `previousRegularPlans`.

<a id="symbol-updateGroupHeading"></a>

## updateGroupHeading

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function updateGroupHeading(heading, group)
```

Обновляет отдельную строку заголовка клиентской группы календаря.

Название выводится безопасным текстом.

Непосредственные вызовы: `document.createElement`, `label.setAttribute`, `heading.append`, `ClientBadge.markup`.

Прямые присваивания полям/свойствам: `heading.className`, `heading.dataset.groupKey`, `heading.firstElementChild.innerHTML`, `heading.firstElementChild.title`.

<a id="symbol-updateHeading"></a>

## updateHeading

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function updateHeading()
```

Обновляет заголовок и доступность навигации календаря.

В доступное имя добавляет подсказку о горизонтальной прокрутке, когда сетка шире окна.

Непосредственные вызовы: `get`, `[...get("calendarWeeks").children].some`, `maxScroll`, `Math.min`, `weekIndex`, `maxWeekIndex`, `fitViewport`, `Date`, `shiftDays`, `viewport.setAttribute`, `fullDate.format`, `first.getUTCMonth`, `last.getUTCMonth`, `first.getUTCFullYear`, `last.getUTCFullYear`, `monthName.format`, `canExtendRegularCalendar`.

Прямые присваивания полям/свойствам: `viewport.scrollTop`, `get("calendarTitle").textContent`, `get("calendarEarlier").disabled`, `get("calendarLater").disabled`.

<a id="symbol-updateOrderEvent"></a>

## updateOrderEvent

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function updateOrderEvent(slot, order, key, period, periodLabel, content = slot)
```

Обновляет текст, признаки и доступное имя события заказа в календаре или левой колонке.

Сохраняет идентичность кнопки; пустой текст не открывает меню сохранённого события.

Непосредственные вызовы: `Boolean`, `Array.isArray`, `order.deadline_weeks.includes`, `["trip", "watch_todos", "inactive", "completed"].map`, `order.calendar_important?.[period]?.includes`, `[important && "Важно !", flags[1] && "Смотри ту-ду", flags[3] && "Выполнено", flags[0] && "Выезд", flags[2] && "Неактуально",
      unselected && "Отметка недели снята", text ? "Изменить событие: " + text : "Добавить событие", order.title || order.path, periodLabel].filter(Boolean).join`, `[important && "Важно !", flags[1] && "Смотри ту-ду", flags[3] && "Выполнено", flags[0] && "Выезд", flags[2] && "Неактуально",
      unselected && "Отметка недели снята", text ? "Изменить событие: " + text : "Добавить событие", order.title || order.path, periodLabel].filter`, `JSON.stringify`, `showImportantMark`, `showTripMark`, `showTodoMark`, `slot.classList.toggle`, `slot.setAttribute`, `slot.removeAttribute`.

Прямые присваивания полям/свойствам: `slot.dataset.eventSignature`, `slot.dataset.calendarEvent`, `slot.dataset.calendarDate`, `slot.dataset.calendarPeriod`, `slot.dataset.calendarColor`, `content.textContent`.

<a id="symbol-visibleOrderWeeks"></a>

## visibleOrderWeeks

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function visibleOrderWeeks(order, today, history = false)
```

Вычисляет недели строк заказа; просмотр истории возвращает закрытые прошлые записи.

Не меняет сроки и отметки; снятые недельные тексты доступны только в прошлой истории.

Непосредственные вызовы: `dateKey`, `monday`, `Set`, `activeOrderDays`, `Object.keys(order.calendar_events || {}).filter`, `Object.keys`, `eventDays.map`, `Object.keys(order.calendar_week_events || {}).filter`, `weeks.filter`.

<a id="symbol-weekIndex"></a>

## weekIndex

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function weekIndex(top)
```

Находит неделю, соответствующую текущей позиции прокрутки.

Возвращает индекс измеренной строки до подгонки высоты нового окна.

<a id="symbol-weekMonths"></a>

## weekMonths

[static/home-calendar.js](../../../static/home-calendar.js) · `FunctionDeclaration`.

```javascript
function weekMonths(weeks)
```

Собирает месяцы, которых касается хотя бы одна из переданных недель.

Неделя на границе месяца включает оба месяца.

Непосредственные вызовы: `Set`, `weeks.flatMap`.

<a id="symbol-weekNumber"></a>

## weekNumber

[static/home-calendar.js](../../../static/home-calendar.js) · `ArrowFunctionExpression`.

```javascript
const weekNumber = (date) =>
```

Вычисляет ISO-номер недели через её четверг.

Использует `shiftDays`, `monday`, `Math.ceil`.

Непосредственные вызовы: `shiftDays`, `monday`, `Math.ceil`, `Date`, `Date.UTC`, `thursday.getUTCFullYear`.
