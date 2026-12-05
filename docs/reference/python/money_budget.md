# money_budget.py

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [money_budget.py](../../../money_budget.py).

Monthly budget entries shared by the two views of the money overview.

Импорты Python, включая локальные: `calendar`, `calendar_events`, `datetime`, `decimal`, `invoices`, `json`, `local_metadata`, `money_credits`, `order_calendar`, `orders`, `time`.

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-budget_columns"></a>

## budget_columns

[money_budget.py](../../../money_budget.py) · `function`.

```python
def budget_columns(db):
```

Перечисляет доступные поля таблицы бюджета.

Возвращает пустое множество для новой базы.

Непосредственные вызовы: `db.execute`.

Выражения возврата (ветки читаются в исходнике):

```python
{row[1] for row in db.execute('PRAGMA table_info(money_budget)')}
```

<a id="symbol-default_scenario"></a>

## default_scenario

[money_budget.py](../../../money_budget.py) · `function`.

```python
def default_scenario(amount, category):
```

Выбирает исходный сценарий для записи без явно заданного сценария.

Прежние планы распределяются по знаку, регулярные платежи находятся вне сценариев.

Выражения возврата (ветки читаются в исходнике):

```python
''
'pessimistic' if amount < 0 else 'optimistic'
```

<a id="symbol-detach_credit_payments"></a>

## detach_credit_payments

[money_budget.py](../../../money_budget.py) · `function`.

```python
def detach_credit_payments(db, identity, stamp, detached=None):
```

Отвязывает активные платежи при удалении кредита или читает результат исходного удаления.

В той же транзакции сохраняет расписания, отметки и историю каждой строки.

Непосредственные вызовы: `db.execute`, `json.dumps`, `record`.

Выражения возврата (ветки читаются в исходнике):

```python
[record(row) for row in db.execute('SELECT * FROM money_budget WHERE deleted=0 AND id IN (SELECT value FROM json_each(?)) ORDER BY month,created,id', (detached,))]
```

<a id="symbol-occurrence_change"></a>

## occurrence_change

[money_budget.py](../../../money_budget.py) · `function`.

```python
def occurrence_change(payload, day):
```

Проверяет единственное действие над показом и вычисляет дату переноса.

Отметки принимают только boolean, перенос — допустимый сдвиг дневного платежа.

Непосредственные вызовы: `payload.keys`, `len`, `payload.get`, `ValueError`, `actions.pop`, `type`, `(date.fromisoformat(day) + timedelta(days=value)).isoformat`, `date.fromisoformat`, `timedelta`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
('date', (date.fromisoformat(day) + timedelta(days=value)).isoformat())
(field, value)
```

<a id="symbol-occurrence_date"></a>

## occurrence_date

[money_budget.py](../../../money_budget.py) · `function`.

```python
def occurrence_date(row, month):
```

Вычисляет дату регулярного платежа в запрошенном месяце.

Месячный повтор сохраняет номер дня, сокращая его до последнего дня короткого месяца.

Непосредственные вызовы: `row.get`, `map`, `month.split`, `min`, `int`, `monthrange`.

Выражения возврата (ветки читаются в исходнике):

```python
None
payment_date
f'{month}-{min(int(payment_date[8:]), monthrange(year, number)[1]):02d}'
```

<a id="symbol-prepare_read"></a>

## prepare_read

[money_budget.py](../../../money_budget.py) · `function`.

```python
def prepare_read(db):
```

Подготавливает старую таблицу при первом чтении.

Блокировка нужна только при добавлении полей или первом создании таблицы.

Непосредственные вызовы: `budget_columns`, `db.execute`, `schema`.

<a id="symbol-read"></a>

## read

[money_budget.py](../../../money_budget.py) · `function`.

```python
def read(store, identity):
```

Читает актуальную строку бюджета для её редактора.

Проверяет UUID и возвращает 404 для удалённой или отсутствующей строки.

Непосредственные вызовы: `CalendarEvents.identity`, `store.connect`, `prepare_read`, `db.execute('SELECT * FROM money_budget WHERE id=? AND deleted=0', (identity,)).fetchone`, `db.execute`, `FileNotFoundError`, `record`.

Явные исключения: `FileNotFoundError`.

Выражения возврата (ветки читаются в исходнике):

```python
record(row)
```

<a id="symbol-record"></a>

## record

[money_budget.py](../../../money_budget.py) · `function`.

```python
def record(row):
```

Преобразует строку бюджета в формат API.

Декодирует отметки и определяет сценарий для планов, созданных прежней версией после отката.

Непосредственные вызовы: `dict`, `default_scenario`, `json.loads`.

Выражения возврата (ветки читаются в исходнике):

```python
{**dict(row), 'scenario': row['scenario'] or default_scenario(row['amount'], row['category']), 'completed_dates': json.loads(row['completed_dates']), 'occurrence_overrides': json.loads(row['occurrence_overrides'])}
```

<a id="symbol-save"></a>

## save

[money_budget.py](../../../money_budget.py) · `function`.

```python
def save(store, payload):
```

Создаёт, редактирует или удаляет строку бюджета месяца.

Проверяет UUID, ревизию, раздел и сценарий в транзакции. Допускает совпадающий повтор записи.

Непосредственные вызовы: `CalendarEvents.identity`, `ValueError`, `payload.get`, `isinstance`, `date.fromisoformat(payment_date).isoformat`, `date.fromisoformat`, `date.fromisoformat(month + '-01').isoformat`, `title.strip`, `len`, `any`, `ord`, `type`, `value.replace`, `Decimal`, `int`, `decimal`, `store.connect`, `db.execute`, `schema`, `db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone`, `time.time`, `OrderConflict`, `default_scenario`, `money_credits.require_active`, `tuple`, `record`.

Явные исключения: `ValueError`, `OrderConflict`.

Выражения возврата (ветки читаются в исходнике):

```python
record(row)
record(db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone())
```

<a id="symbol-save_credit"></a>

## save_credit

[money_budget.py](../../../money_budget.py) · `function`.

```python
def save_credit(store, payload):
```

Сохраняет запись блока «Кредитные».

Остаток меняется вручную, а удаление отвязывает регулярные платежи в той же транзакции.

Непосредственные вызовы: `store.connect`, `db.execute`, `schema`, `money_credits.save`, `time.time`.

Выражения возврата (ветки читаются в исходнике):

```python
money_credits.save(db, payload, time.time(), detach_credit_payments)
```

<a id="symbol-schema"></a>

## schema

[money_budget.py](../../../money_budget.py) · `function`.

```python
def schema(db):
```

Подготавливает таблицу строк бюджета и обновляет триггеры истории SQLite.

Добавляет недостающие поля и распределяет прежние планы без изменения их ревизий и истории.

Непосредственные вызовы: `money_credits.schema`, `db.execute`, `budget_columns`, `local_metadata.audit`.

<a id="symbol-set_completed"></a>

## set_completed

[money_budget.py](../../../money_budget.py) · `function`.

```python
def set_completed(store, payload):
```

Отмечает выполнение по прежнему запросу с одной исходной датой.

Действует на немодифицированную дату показа и использует общие правила сохранения.

Непосредственные вызовы: `set_occurrence`, `payload.get`.

Выражения возврата (ветки читаются в исходнике):

```python
set_occurrence(store, {**request, 'occurrence_date': payload.get('date')})
```

<a id="symbol-set_occurrence"></a>

## set_occurrence

[money_budget.py](../../../money_budget.py) · `function`.

```python
def set_occurrence(store, payload):
```

Сохраняет действие только для указанного показа регулярного платежа.

Проверяет исходную и отображаемую даты, ревизию серии и сохраняет историю изменений.

Непосредственные вызовы: `CalendarEvents.identity`, `order_calendar.validate_date`, `payload.get`, `occurrence_change`, `store.connect`, `db.execute`, `schema`, `db.execute('SELECT * FROM money_budget WHERE id=? AND deleted=0', (identity,)).fetchone`, `occurrence_date`, `dict`, `OrderConflict`, `record`, `overrides.get`, `occurrence.get`, `set`, `completed.add`, `completed.discard`, `occurrence.pop`, `overrides.pop`, `json.dumps`, `sorted`, `time.time`, `db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone`.

Явные исключения: `OrderConflict`.

Выражения возврата (ветки читаются в исходнике):

```python
current
record(db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone())
```

<a id="symbol-snapshot"></a>

## snapshot

[money_budget.py](../../../money_budget.py) · `function`.

```python
def snapshot(store):
```

Читает кредиты и строки бюджета для финансовой сводки.

Один снимок SQLite согласует активные кредиты со ссылками регулярных платежей.

Непосредственные вызовы: `store.connect`, `prepare_read`, `db.execute`, `money_credits.listed`, `record`.

Выражения возврата (ветки читаются в исходнике):

```python
{'money_credits': money_credits.listed(db), 'money_budget': [record(row) for row in db.execute('SELECT * FROM money_budget WHERE deleted=0 ORDER BY month,created,id')]}
```
