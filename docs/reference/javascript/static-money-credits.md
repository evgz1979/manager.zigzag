# static/money-credits.js

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [static/money-credits.js](../../../static/money-credits.js).

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-bind"></a>

## bind

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function bind()
```

Подключает кнопки кредитного блока и события модальной формы.

Редактор регулярных платежей получает UUID кредита и точку возврата фокуса.

Непосредственные вызовы: `$("addMoneyCredit").addEventListener`, `$`, `$("moneyCreditsList").addEventListener`, `$("moneyCreditForm").addEventListener`, `$("cancelMoneyCredit").addEventListener`, `$("deleteMoneyCredit").addEventListener`, `$("moneyCreditDialog").addEventListener`.

<a id="symbol-closeEditor"></a>

## closeEditor

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function closeEditor(key = editing?.key)
```

Закрывает редактор и восстанавливает фокус кредитного блока.

Открытая форма остаётся заблокированной до окончания запроса.

Непосредственные вызовы: `$("moneyCreditDialog").close`, `$`, `focusItem`.

<a id="symbol-controls"></a>

## controls

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function controls()
```

Обновляет доступность формы и кнопок кредитной записи.

При конфликте хранит ввод до закрытия и предлагает повторно открыть запись.

Непосредственные вызовы: `$`.

Прямые присваивания полям/свойствам: `$(id).disabled`, `$("cancelMoneyCredit").disabled`, `$("saveMoneyCredit").disabled`, `$("deleteMoneyCredit").disabled`.

<a id="symbol-focusItem"></a>

## focusItem

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function focusItem(key)
```

Возвращает клавиатурный фокус действию в кредитном блоке.

После удаления записи использует кнопку добавления.

Непосредственные вызовы: `[...$("moneyCredits").querySelectorAll("[data-credit-focus]")]
      .find`, `$("moneyCredits").querySelectorAll`, `$`, `(button || $("addMoneyCredit")).focus`.

<a id="symbol-get"></a>

## get

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function get(identity)
```

Ищет текущую кредитную запись по UUID.

Отсутствующая или удалённая запись недоступна для новой привязки.

Непосредственные вызовы: `credits.find`.

<a id="symbol-openEditor"></a>

## openEditor

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function openEditor(credit, key)
```

Открывает редактор нового или существующего кредита.

Остаток загружается из сохранённой записи и меняется вручную.

Непосредственные вызовы: `freeCalendarIdentity`, `$`, `(credit.balance / 100).toFixed(2).replace`, `(credit.balance / 100).toFixed`, `$("moneyCreditState").classList.remove`, `controls`, `$("moneyCreditDialog").showModal`, `$("moneyCreditTitle").focus`.

Прямые присваивания полям/свойствам: `$("moneyCreditDialogTitle").textContent`, `$("moneyCreditTitle").value`, `$("moneyCreditKind").value`, `$("moneyCreditBalance").value`, `$("deleteMoneyCredit").hidden`, `$("moneyCreditState").textContent`.

<a id="symbol-records"></a>

## records

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function records()
```

Возвращает кредиты, доступные для выбора в редакторе платежа.

Предоставляет текущий список из памяти без отдельного запроса.

<a id="symbol-save"></a>

## save

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
async function save(deleted = false)
```

Записывает кредит по исходному UUID и ожидаемой ревизии.

Удаление отключает привязки; сервер возвращает обновлённые регулярные платежи.

Непосредственные вызовы: `confirm`, `$`, `(draft.credit.balance / 100).toFixed`, `controls`, `status.classList.remove`, `request`, `status.classList.add`, `credits.findIndex`, `credits.filter`, `credits.push`, `MoneyOverview.applyCreditChange`, `closeEditor`, `loadOrders().catch`, `loadOrders`.

Прямые присваивания полям/свойствам: `draft.busy`, `status.textContent`, `draft.conflict`, `credits[index]`.

<a id="symbol-show"></a>

## show

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function show(budgetRows, loaded)
```

Показывает кредиты, остатки и их сумму в левой колонке денежной сводки.

Опрос сохраняет фокус, а число платежей отражает связанные регулярные записи.

Непосредственные вызовы: `$`, `bind`, `Map`, `paymentCounts.set`, `paymentCounts.get`, `credits.map(credit => {
      const title = escapeHtml(credit.title), id = escapeHtml(credit.id), count = paymentCounts.get(credit.id);
      const amount = money.format(credit.balance / 100);
      return '<li class="money-credit-row"><button type="button" class="money-credit-edit" data-credit-action="edit" data-credit-id="' + id +
        '" data-credit-focus="edit-' + id + '" aria-haspopup="dialog" aria-label="Изменить: ' + title + '" title="' + title + '">' + title + '</button>' +
        '<span class="money-credit-balance"><span>Остаток</span> <strong>' + amount + '</strong></span>' +
        '<span class="money-credit-details">' + kinds[credit.kind] + (count ? ' · Платежей: ' + count : '') + '</span>' +
        '<button type="button" class="secondary-button" data-credit-action="payment" data-credit-id="' + id + '" data-credit-focus="payment-' + id +
        '" aria-haspopup="dialog" aria-label="Добавить платёж: ' + title + '">+ Платёж</button></li>';
    }).join`, `credits.map`, `list.contains`, `credits.reduce`, `money.format`, `focusItem`, `Boolean`.

Прямые присваивания полям/свойствам: `$("moneyCredits").hidden`, `list.innerHTML`, `list.hidden`, `$("moneyCreditTotal").textContent`, `$("moneyCreditEmpty").hidden`.

<a id="symbol-update"></a>

## update

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function update(next, generation)
```

Принимает список кредитов из общей серверной сводки.

Фоновый ответ не затрагивает открытый редактор и его исходную ревизию.

Непосредственные вызовы: `Array.isArray`.

<a id="symbol-writeVersion"></a>

## writeVersion

[static/money-credits.js](../../../static/money-credits.js) · `FunctionDeclaration`.

```javascript
function writeVersion()
```

Запоминает поколение локальных записей перед опросом сводки.

Ответ, начатый до или во время записи, не заменяет более свежие кредиты.
