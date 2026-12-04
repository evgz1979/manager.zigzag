# money_budget.py

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [money_budget.py](../../../money_budget.py).

Monthly budget entries shared by the two views of the money overview.

Импорты Python, включая локальные: `calendar`, `calendar_events`, `datetime`, `decimal`, `invoices`, `local_metadata`, `orders`, `time`.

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

Непосредственные вызовы: `store.connect`, `prepare_read`, `dict`, `db.execute`.

Выражения возврата (ветки читаются в исходнике):

```python
[dict(row) for row in db.execute('SELECT * FROM money_budget WHERE deleted=0 ORDER BY month,created,id')]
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

Непосредственные вызовы: `CalendarEvents.identity`, `store.connect`, `prepare_read`, `db.execute('SELECT * FROM money_budget WHERE id=? AND deleted=0', (identity,)).fetchone`, `db.execute`, `FileNotFoundError`, `dict`.

Явные исключения: `FileNotFoundError`.

Выражения возврата (ветки читаются в исходнике):

```python
dict(row)
```

<a id="symbol-save"></a>

## save

[money_budget.py](../../../money_budget.py) · `function`.

```python
def save(store, payload):
```

Создаёт, редактирует или удаляет строку бюджета месяца.

Проверяет UUID, ревизию и раздел в транзакции. Допускает совпадающий повтор записи.

Непосредственные вызовы: `CalendarEvents.identity`, `ValueError`, `payload.get`, `isinstance`, `date.fromisoformat(payment_date).isoformat`, `date.fromisoformat`, `date.fromisoformat(month + '-01').isoformat`, `title.strip`, `len`, `any`, `ord`, `type`, `value.replace`, `Decimal`, `int`, `decimal`, `store.connect`, `db.execute`, `schema`, `db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone`, `time.time`, `OrderConflict`, `tuple`, `dict`.

Явные исключения: `ValueError`, `OrderConflict`.

Выражения возврата (ветки читаются в исходнике):

```python
dict(row)
dict(db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone())
```

<a id="symbol-schema"></a>

## schema

[money_budget.py](../../../money_budget.py) · `function`.

```python
def schema(db):
```

Подготавливает таблицу строк бюджета и обновляет триггеры истории SQLite.

Сохраняет прежние строки, разделы и историю, добавляя дату и повторение в транзакции.

Непосредственные вызовы: `local_metadata.schema`, `db.execute`, `budget_columns`, `local_metadata.audit`.
