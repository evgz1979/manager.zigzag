# static/money-overview.js

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [static/money-overview.js](../../../static/money-overview.js).

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-amountSignClass"></a>

## amountSignClass

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function amountSignClass(amount)
```

Выбирает цвет суммы по её знаку для строк и итогов сводки.

Для нуля возвращает пустой класс, чтобы сохранить обычный цвет.

<a id="symbol-budgetAddKey"></a>

## budgetAddKey

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function budgetAddKey(month, category, sign)
```

Возвращает ключ кнопки добавления для месяца, раздела и знака.

Сохраняет точку возврата фокуса после закрытия редактора.

<a id="symbol-budgetColumn"></a>

## budgetColumn

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function budgetColumn(month, { category, label: heading, rows })
```

Строит колонку бюджета с кнопками добавления положительной и отрицательной суммы в шапке.

Каждая сохранённая строка открывает тот же редактор по UUID.

Непосредственные вызовы: `rows.map`, `escape`, `monthName.format`, `shift`, `[["+", "+", "положительную"], ["-", "−", "отрицательную"]].map`, `controls.join`, `items.join`.

<a id="symbol-budgetSections"></a>

## budgetSections

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function budgetSections(month)
```

Собирает строки и сумму каждой бюджетной колонки выбранного месяца.

Категория отсутствует у прежних записей, которые относятся к «Плану».

Непосредственные вызовы: `Object.entries(BUDGET_LABELS).map`, `Object.entries`.

<a id="symbol-currentMonth"></a>

## currentMonth

[static/money-overview.js](../../../static/money-overview.js) · `ArrowFunctionExpression`.

```javascript
const currentMonth = () =>
```

Вычисляет ключ текущего месяца по Москве.

Использует `Intl.DateTimeFormat`, `Date`.

Непосредственные вызовы: `new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", timeZone: "Europe/Moscow" }).format`, `Intl.DateTimeFormat`, `Date`.

<a id="symbol-escape"></a>

## escape

[static/money-overview.js](../../../static/money-overview.js) · `ArrowFunctionExpression`.

```javascript
const escape = (value) =>
```

Экранирует текст перед вставкой в HTML-разметку или атрибут.

Заменяет &, <, >, кавычки и апостроф на безопасные HTML-сущности.

Непосредственные вызовы: `String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll`, `String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll`, `String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll`, `String(value ?? "").replaceAll("&", "&amp;").replaceAll`, `String(value ?? "").replaceAll`, `String`.

<a id="symbol-focusItem"></a>

## focusItem

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function focusItem(identity)
```

Возвращает клавиатурный фокус строке или кнопке после обновления сводки.

Сопоставляет постоянный ключ элемента и сохраняет положение прокрутки.

Непосредственные вызовы: `[...document.querySelectorAll("#moneyMonths [data-money-item]")]
      .find(node => node.dataset.moneyItem === identity)?.focus`, `[...document.querySelectorAll("#moneyMonths [data-money-item]")]
      .find`, `document.querySelectorAll`.

<a id="symbol-item"></a>

## item

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function item(plan)
```

Строит строку одного платежа помесячной сводки.

Использует `money.format`, `shortDate.format`, `Date`.

Непосредственные вызовы: `money.format`, `shortDate.format`, `Date`, `compactDate.format`, `[plan.client, plan.object, plan.text].filter(Boolean).join`, `[plan.client, plan.object, plan.text].filter`, `[period, plan.operation === "incoming" ? "Приход" : "Расход", amount + " ₽", caption, context, plan.invoice_label].filter(Boolean).join`, `[period, plan.operation === "incoming" ? "Приход" : "Расход", amount + " ₽", caption, context, plan.invoice_label].filter`, `escape`, `encodeURIComponent`.

<a id="symbol-key"></a>

## key

[static/money-overview.js](../../../static/money-overview.js) · `ArrowFunctionExpression`.

```javascript
const key = (date) =>
```

Вычисляет строковый ключ месяца для группировки платежей.

Использует `date.toISOString().slice`, `date.toISOString`.

Непосредственные вызовы: `date.toISOString().slice`, `date.toISOString`.

<a id="symbol-months"></a>

## months

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function months(records, firstMonth)
```

Строит последовательность трёх месяцев сводки.

Использует `Array.from`, `Map`, `result.map`.

Непосредственные вызовы: `Array.from`, `Map`, `result.map`, `["incoming", "outgoing"].includes`, `Number.isSafeInteger`, `byMonth.get`, `plan.date?.slice`, `month[plan.operation].push`, `month[direction].sort`.

Прямые присваивания полям/свойствам: `month[plan.operation === "incoming" ? "income" : "expense"]`.

<a id="symbol-netTotalRow"></a>

## netTotalRow

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function netTotalRow(label, amount)
```

Выводит общий итог месяца с заданной подписью.

Форматирует рубли, знак и цвет по сумме в копейках.

Непосредственные вызовы: `amountSignClass`, `money.format`, `Math.abs`.

<a id="symbol-openBudgetEditor"></a>

## openBudgetEditor

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function openBudgetEditor({ month, category = "plan", row = null, negative = false })
```

Открывает редактор строки выбранного месяца и раздела бюджета.

Для новой отрицательной строки ставит минус, а черновой ввод переживает обновление таблицы.

Непосредственные вызовы: `budgetAddKey`, `freeCalendarIdentity`, `document.getElementById`, `monthName.format`, `shift`, `(row.amount / 100).toFixed(2).replace`, `(row.amount / 100).toFixed`, `updateBudgetSign`, `document.getElementById("moneyBudgetDialog").showModal`, `document.getElementById("moneyBudgetName").focus`.

Прямые присваивания полям/свойствам: `document.getElementById("moneyBudgetTitle").textContent`, `document.getElementById("moneyBudgetMonth").textContent`, `document.getElementById("moneyBudgetName").value`, `amount.value`, `document.getElementById("moneyBudgetState").textContent`, `document.getElementById("moneyBudgetDelete").hidden`, `document.getElementById("moneyBudgetSave").disabled`, `document.getElementById("moneyBudgetDelete").disabled`.

<a id="symbol-render"></a>

## render

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function render()
```

Отображает четыре колонки и итоги месяца с планом и без него.

При изменении данных сохраняет прокрутку и фокус доступной строки.

Непосредственные вызовы: `document.getElementById`, `months`, `key`, `shift`, `currentMonth`, `data.map((month) => {
      const sections = budgetSections(month.key);
      const [regular, plan] = sections;
      const netWithoutPlan = month.income - month.expense + regular.total;
      return '<section class="money-month" aria-label="' + escape(monthName.format(shift(month.key, 0))) + '">' +
        '<h3>' + escape(monthName.format(shift(month.key, 0))) + '</h3><div class="money-month-columns">' +
        ["incoming", "outgoing"].map((direction) => '<div class="money-direction money-' + direction + '"><h4>' + (direction === "incoming" ? 'Приходы' : 'Расходы') + '</h4><ul>' +
          (month[direction].map(item).join("") || '<li class="money-empty">Нет планов</li>') + '</ul></div>').join("") +
        sections.map(section => budgetColumn(month.key, section)).join("") + '</div>' +
        '<footer class="money-totals"><div class="money-total-columns">' +
        '<p class="money-total money-total-incoming"><span>Приходы</span><strong>' + money.format(month.income / 100) + '</strong></p>' +
        '<p class="money-total money-total-outgoing"><span>Расходы</span><strong>' + money.format(month.expense / 100) + '</strong></p>' +
        sections.map(({ label, total }) => '<p class="money-total money-total-budget"><span>' + label + '</span><strong class="' +
          amountSignClass(total) + '">' + money.format(total / 100) + '</strong></p>').join("") + '</div>' +
        netTotalRow("ИТОГО без плана", netWithoutPlan) + netTotalRow("ИТОГО с планом", netWithoutPlan + plan.total) + '</footer></section>';
    }).join`, `data.map`, `document.activeElement?.closest`, `document.querySelector`, `focusItem`.

Прямые присваивания полям/свойствам: `container.innerHTML`, `viewport.scrollLeft`, `pane.scrollTop`.

<a id="symbol-saveBudget"></a>

## saveBudget

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
async function saveBudget(deleted = false)
```

Сохраняет или удаляет строку бюджета с версией открытого редактора.

Подменяет строку ответом сервера, а при конфликте сохраняет ввод и перечитывает сводку.

Непосредственные вызовы: `confirm`, `document.getElementById`, `dialog.querySelectorAll`, `String`, `controls.forEach`, `request`, `budgetRows.findIndex`, `budgetRows.filter`, `budgetRows.push`, `budgetAddKey`, `render`, `dialog.close`, `loadOrders().catch`, `loadOrders`.

Прямые присваивания полям/свойствам: `edit.saving`, `status.textContent`, `budgetRows[index]`, `edit.focus`, `document.getElementById("moneyBudgetSave").disabled`, `document.getElementById("moneyBudgetDelete").disabled`.

<a id="symbol-setExpanded"></a>

## setExpanded

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function setExpanded(expanded)
```

Раскрывает или сворачивает таблицу вместе с навигацией в её шапке.

Обновляет доступное состояние кнопки и выводит свежие планы при раскрытии.

Непосредственные вызовы: `document.getElementById("moneyToggle").setAttribute`, `document.getElementById`, `String`, `render`.

Прямые присваивания полям/свойствам: `document.getElementById("moneyNavigation").hidden`, `document.getElementById("moneyContent").hidden`.

<a id="symbol-shift"></a>

## shift

[static/money-overview.js](../../../static/money-overview.js) · `ArrowFunctionExpression`.

```javascript
const shift = (month, offset) =>
```

Сдвигает ключ месяца на заданное число месяцев.

Использует `Date`, `Date.UTC`, `Number`.

Непосредственные вызовы: `Date`, `Date.UTC`, `Number`, `month.slice`.

<a id="symbol-show"></a>

## show

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function show(records, { anchor, collapsible, loaded = false, error = "" })
```

Монтирует общий блок сводки перед указанным элементом страницы и обновляет планы платежей.

Без элемента сводка скрыта, а на главной используется сохранённое в открытой странице раскрытие.

Непосредственные вызовы: `document.getElementById`, `anchor.before`, `document.getElementById("moneyContent").setAttribute`, `String`, `toggle.addEventListener`, `document.getElementById(id).addEventListener`, `panel.addEventListener`, `amount.addEventListener`, `document.getElementById("moneyBudgetSign").addEventListener`, `document.getElementById("moneyBudgetForm").addEventListener`, `document.getElementById("moneyBudgetDelete").addEventListener`, `document.getElementById("moneyBudgetCancel").addEventListener`, `budgetDialog.addEventListener`, `setExpanded`.

Прямые присваивания полям/свойствам: `panel.hidden`, `toggle.hidden`, `document.getElementById("moneyFixedTitle").hidden`, `document.getElementById("moneyScroll").hidden`, `document.getElementById("moneyState").textContent`.

<a id="symbol-updateBudget"></a>

## updateBudget

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function updateBudget(records, generation)
```

Обновляет строки помесячного бюджета из общего опроса.

Список, запрошенный до или во время записи, не заменяет более новый результат.

Непосредственные вызовы: `Array.isArray`.

<a id="symbol-updateBudgetSign"></a>

## updateBudgetSign

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function updateBudgetSign(input)
```

Обновляет состояние переключателя знака по введённой сумме бюджета.

Учитывает обычный дефис и типографский минус в начале поля.

Непосредственные вызовы: `document.getElementById("moneyBudgetSign").setAttribute`, `document.getElementById`, `String`, `/^\s*[-−]/.test`.

<a id="symbol-writeVersion"></a>

## writeVersion

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function writeVersion()
```

Возвращает поколение сохранений бюджета на начало запроса сводки.

Меняется при начале и завершении записи, чтобы пропускать устаревшие ответы.
