# money_budget.py

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [money_budget.py](../../../money_budget.py).

Monthly budget entries shared by the two views of the money overview.

Импорты Python, включая локальные: `calendar`, `calendar_events`, `datetime`, `decimal`, `invoices`, `json`, `local_metadata`, `order_calendar`, `orders`, `time`.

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

<a id="symbol-listed"></a>

## listed

[money_budget.py](../../../money_budget.py) · `function`.

```python
def listed(store):
```

Читает строки бюджета для финансовой сводки.

Возвращает неудалённые строки с разделами по месяцу и порядку создания.

Непосредственные вызовы: `store.connect`, `prepare_read`, `record`, `db.execute`.

Выражения возврата (ветки читаются в исходнике):

```python
[record(row) for row in db.execute('SELECT * FROM money_budget WHERE deleted=0 ORDER BY month,created,id')]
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

Возвращает даты выполнения списком, остальные значения сохраняет как в SQLite.

Непосредственные вызовы: `dict`, `json.loads`.

Выражения возврата (ветки читаются в исходнике):

```python
{**dict(row), 'completed_dates': json.loads(row['completed_dates'])}
```

<a id="symbol-save"></a>

## save

[money_budget.py](../../../money_budget.py) · `function`.

```python
def save(store, payload):
```

Создаёт, редактирует или удаляет строку бюджета месяца.

Проверяет UUID, ревизию и раздел в транзакции. Допускает совпадающий повтор записи.

Непосредственные вызовы: `CalendarEvents.identity`, `ValueError`, `payload.get`, `isinstance`, `date.fromisoformat(payment_date).isoformat`, `date.fromisoformat`, `date.fromisoformat(month + '-01').isoformat`, `title.strip`, `len`, `any`, `ord`, `type`, `value.replace`, `Decimal`, `int`, `decimal`, `store.connect`, `db.execute`, `schema`, `db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone`, `time.time`, `OrderConflict`, `tuple`, `record`.

Явные исключения: `ValueError`, `OrderConflict`.

Выражения возврата (ветки читаются в исходнике):

```python
record(row)
record(db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone())
```

<a id="symbol-schema"></a>

## schema

[money_budget.py](../../../money_budget.py) · `function`.

```python
def schema(db):
```

Подготавливает таблицу строк бюджета и обновляет триггеры истории SQLite.

Сохраняет прежние строки и историю, добавляя поля расписания в транзакции.

Непосредственные вызовы: `local_metadata.schema`, `db.execute`, `budget_columns`, `local_metadata.audit`.

<a id="symbol-set_completed"></a>

## set_completed

[money_budget.py](../../../money_budget.py) · `function`.

```python
def set_completed(store, payload):
```

Отмечает или снимает выполнение отдельного показа регулярного платежа.

Дата должна входить в действующее расписание, ревизия и история принадлежат строке серии.

Непосредственные вызовы: `CalendarEvents.identity`, `order_calendar.validate_date`, `payload.get`, `type`, `ValueError`, `store.connect`, `db.execute`, `schema`, `db.execute('SELECT * FROM money_budget WHERE id=? AND deleted=0', (identity,)).fetchone`, `occurrence_date`, `dict`, `OrderConflict`, `record`, `set`, `completed.add`, `completed.discard`, `json.dumps`, `sorted`, `time.time`, `db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone`.

Явные исключения: `ValueError`, `OrderConflict`.

Выражения возврата (ветки читаются в исходнике):

```python
current
record(db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone())
```
