# static/yearly-plan.js

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [static/yearly-plan.js](../../../static/yearly-plan.js).

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-confirmDelete"></a>

## confirmDelete

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function confirmDelete(value)
```

Переключает редактор на подтверждение удаления или обратно.

Подтверждение остаётся внутри панели, а задачи удаляемой цели сохраняются.

Непосредственные вызовы: `$`.

Прямые присваивания полям/свойствам: `prompt.hidden`, `prompt.textContent`, `$("yearlyPlanDelete").textContent`, `$("yearlyPlanSave").hidden`.

<a id="symbol-endDrag"></a>

## endDrag

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function endDrag(commit)
```

Завершает захват указателя и возвращает обычное выделение текста.

Отменяет ожидающий кадр и сохраняет положение только у завершённого перемещения.

Непосредственные вызовы: `cancelAnimationFrame`, `grip.hasPointerCapture`, `grip.releasePointerCapture`, `panel.style.removeProperty`, `document.documentElement.classList.remove`, `rememberPosition`.

<a id="symbol-finishEdit"></a>

## finishEdit

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function finishEdit()
```

Возвращает из редактора к списку периода.

Отбрасывает форму после сохранения или явной отмены.

Непосредственные вызовы: `updateControls`, `focusBrowse`.

Прямые присваивания полям/свойствам: `form.hidden`.

<a id="symbol-focusBrowse"></a>

## focusBrowse

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function focusBrowse(row, selector)
```

Возвращает фокус записи или плюсу в строке её периода после действия.

При закрытой панели оставляет фокус на рабочем экране.

Непосредственные вызовы: `cell.querySelector`, `CSS.escape`, `(control ?? cell.querySelector("[data-plan-add]")).focus`.

<a id="symbol-goalOptions"></a>

## goalOptions

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function goalOptions(selected)
```

Заполняет выбор цели доступными записями текущего года.

Прежняя привязка выбирается, пока её цель существует.

Непосредственные вызовы: `goalSelect.replaceChildren`, `Option`, `plans[editing.year - year].filter(row => row.month === 0)
      .map`, `plans[editing.year - year].filter`.

<a id="symbol-load"></a>

## load

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
async function load()
```

Загружает пару лет при открытии, сдвиге на год и повторе после ошибки.

Поздние ответы не заменяют данные нового запроса.

Непосредственные вызовы: `$`, `renderBrowse`, `status`, `Promise.all`, `[year, year + 1].map`.

Прямые присваивания полям/свойствам: `$("yearlyPlanRetry").hidden`.

<a id="symbol-place"></a>

## place

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function place(target = drag?.target ?? position)
```

Удерживает плавающую панель в видимой области окна.

При перетаскивании сдвигает только панель, после жеста задаёт постоянные координаты.

Непосредственные вызовы: `panel.style.setProperty`, `Math.max`, `Math.min`.

Прямые присваивания полям/свойствам: `panel.style.transform`, `panel.style.left`, `panel.style.top`.

<a id="symbol-rememberPosition"></a>

## rememberPosition

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function rememberPosition(target)
```

Запоминает итог ручного перемещения панели.

Настройка действует только в этом браузере, а отказ localStorage не мешает перетаскиванию.

Непосредственные вызовы: `place`, `localStorage.setItem`, `JSON.stringify`.

<a id="symbol-renderBrowse"></a>

## renderBrowse

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function renderBrowse()
```

Обновляет ячейки целей и месяцев для двух соседних лет.

Каждый столбец показывает записи и связи только своего года, форма остаётся в своей ячейке.

Непосредственные вызовы: `plans.entries`, `periodRows.map`, `byMonth[row.month].push`, `Map`, `byMonth[0].map`, `periodRows.forEach`, `updateControls`.

Прямые присваивания полям/свойствам: `headings[column].textContent`.

<a id="symbol-setOpen"></a>

## setOpen

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function setOpen(open, { restore = false } = {})
```

Открывает или скрывает немодальную панель поверх рабочего экрана.

Запоминает ручной выбор, при автоматическом открытии сохраняет фокус страницы.

Непосредственные вызовы: `endDrag`, `toggle.setAttribute`, `localStorage.setItem`, `Intl.DateTimeFormat`, `Math.min`, `Number`, `today.format`, `Date`, `load`, `place`, `(editing && !saving ? input : grip).focus`, `toggle.getClientRects`, `toggle.focus`.

Прямые присваивания полям/свойствам: `panel.hidden`.

<a id="symbol-setSaving"></a>

## setSaving

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function setSaving(value)
```

Меняет доступность действий во время записи и при удалении из другой вкладки.

Закрытие и перетаскивание панели остаются доступными.

Непосредственные вызовы: `updateControls`, `$`.

Прямые присваивания полям/свойствам: `input.disabled`, `input.readOnly`, `goalSelect.disabled`, `$("yearlyPlanSave").disabled`, `$("yearlyPlanDelete").disabled`, `$("yearlyPlanCancel").disabled`.

<a id="symbol-startEdit"></a>

## startEdit

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function startEdit(column, month, row)
```

Открывает редактор цели или задачи в ячейке нужного периода.

UUID новой записи живёт до закрытия редактора, включая повтор запроса.

Непосредственные вызовы: `freeCalendarIdentity`, `periodRows[month].cells[column + 1].append`, `setSaving`, `$`, `goalOptions`, `confirmDelete`, `status`, `input.focus`.

Прямые присваивания полям/свойствам: `form.hidden`, `$("yearlyPlanTextLabel").textContent`, `$("yearlyPlanGoalLabel").hidden`, `$("yearlyPlanDelete").hidden`, `input.value`.

<a id="symbol-status"></a>

## status

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function status(message = "", error = false)
```

Показывает состояние чтения или сохранения рядом с содержимым панели.

Сообщение доступно скринридеру без перевода фокуса.

Непосредственные вызовы: `$`, `line.classList.toggle`.

Прямые присваивания полям/свойствам: `line.textContent`.

<a id="symbol-updateControls"></a>

## updateControls

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
function updateControls()
```

Обновляет доступность выбора года и действий в строках.

Во время редактирования и записи таблица остаётся видна, управление получает открытая форма.

Непосредственные вызовы: `Boolean`, `$`, `list.querySelectorAll`.

Прямые присваивания полям/свойствам: `$("yearlyPlanPrevious").disabled`, `$("yearlyPlanNext").disabled`, `control.disabled`.

<a id="symbol-write"></a>

## write

[static/yearly-plan.js](../../../static/yearly-plan.js) · `FunctionDeclaration`.

```javascript
async function write(row, changes, focusSelector)
```

Сохраняет строку и обновляет столбец её года ответом сервера.

При конфликте сохраняет введённый текст и требует повторного действия после чтения свежих данных.

Непосредственные вызовы: `setSaving`, `status`, `request`, `Boolean`, `plans[column].find`, `goalOptions`, `confirmDelete`, `renderBrowse`, `finishEdit`, `(unavailable ? $("yearlyPlanCancel") : input).focus`, `$`, `focusBrowse`.

Прямые присваивания полям/свойствам: `plans[column]`.
