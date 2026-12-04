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

<a id="symbol-applyBudgetRecord"></a>

## applyBudgetRecord

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function applyBudgetRecord(saved)
```

Вносит серверную версию строки бюджета в текущую сводку.

Запоздавшее подтверждение не заменяет более свежую ревизию строки.

Непосредственные вызовы: `budgetRows.findIndex`, `budgetRows.filter`, `budgetRows.push`.

Прямые присваивания полям/свойствам: `budgetRows[index]`.

<a id="symbol-applyCreditChange"></a>

## applyCreditChange

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function applyCreditChange(changedPayments)
```

Обновляет сводку после сохранения кредитной записи.

После удаления применяет ревизии платежей, которые сервер отвязал в той же транзакции.

Непосредственные вызовы: `applyBudgetRecord`, `document.getElementById`, `render`.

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

Сохраняет контекст кредита и открывает общий редактор по UUID платежа.

Непосредственные вызовы: `rows.map`, `escape`, `monthName.format`, `shift`, `[["+", "+", "положительную"], ["-", "−", "отрицательную"]].map`, `controls.join`, `items.join`.

<a id="symbol-budgetItemKey"></a>

## budgetItemKey

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function budgetItemKey(month, identity, occurrenceDate = "")
```

Возвращает отдельный ключ строки для каждого её показа.

Исходная дата различает два показа одной серии, перенесённые в один месяц.

Непосредственные вызовы: `occurrenceDate.slice`.

<a id="symbol-budgetRecords"></a>

## budgetRecords

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function budgetRecords()
```

Передаёт календарю последние прочитанные строки денежной сводки.

В расписание попадут только датированные строки «Регулярные».

<a id="symbol-budgetSections"></a>

## budgetSections

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function budgetSections(month)
```

Собирает строки и сумму каждой бюджетной колонки выбранного месяца.

Календарь задаёт фактическую дату; выполненные и неактуальные суммы пропускаются.

Непосредственные вызовы: `Map`, `HomeCalendar.regularPlans`, `bySeries.has`, `bySeries.set`, `bySeries.get(payment.budget_id).push`, `bySeries.get`, `Object.entries(BUDGET_LABELS).map`, `Object.entries`.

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

Сохраняет идентификатор и дату для общего контекстного меню календаря.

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

<a id="symbol-render"></a>

## render

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function render()
```

Обновляет кредитные записи, четыре месячные колонки и три итога.

При изменении данных сохраняет прокрутку и фокус доступной строки.

Непосредственные вызовы: `document.getElementById`, `MoneyCredits.show`, `months`, `key`, `shift`, `currentMonth`, `data.map((month) => {
      const sections = budgetSections(month.key);
      const [regular, plan] = sections;
      const netWithoutPlan = month.income - month.expense + regular.total;
      const negativePlan = plan.rows.reduce((sum, row) => sum + Math.min(0, row.amount), 0);
      const positivePlan = plan.rows.reduce((sum, row) => sum + Math.max(0, row.amount), 0);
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
        '<div class="money-net-totals">' + netTotalRow("ИТОГО без плана", netWithoutPlan) + ' ' +
        netTotalRow("Пессимистичный прогноз", netWithoutPlan + negativePlan) + ' ' +
        netTotalRow("Оптимистичный прогноз", netWithoutPlan + positivePlan) + '</div></footer></section>';
    }).join`, `data.map`, `document.activeElement?.closest`, `document.querySelector`, `focusItem`.

Прямые присваивания полям/свойствам: `container.innerHTML`, `viewport.scrollLeft`, `pane.scrollTop`.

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

Непосредственные вызовы: `document.getElementById`, `anchor.before`, `document.getElementById("moneyContent").setAttribute`, `String`, `toggle.addEventListener`, `document.getElementById(id).addEventListener`, `panel.addEventListener`, `setExpanded`.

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

<a id="symbol-writeBudget"></a>

## writeBudget

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
async function writeBudget(payload, route = "/api/money-budget")
```

Сохраняет строку или отметку регулярного платежа и обновляет сводку.

Отбрасывает ответы опроса до окончания записи и не заменяет более новую ревизию.

Непосредственные вызовы: `request`, `applyBudgetRecord`, `document.getElementById`, `render`.

<a id="symbol-writeVersion"></a>

## writeVersion

[static/money-overview.js](../../../static/money-overview.js) · `FunctionDeclaration`.

```javascript
function writeVersion()
```

Возвращает поколение сохранений бюджета на начало запроса сводки.

Меняется при начале и завершении записи, чтобы пропускать устаревшие ответы.
