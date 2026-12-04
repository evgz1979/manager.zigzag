# money_budget.py

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [money_budget.py](../../../money_budget.py).

Monthly budget entries shared by the two views of the money overview.

Импорты Python, включая локальные: `calendar_events`, `datetime`, `decimal`, `invoices`, `local_metadata`, `orders`, `time`.

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-has_category"></a>

## has_category

[money_budget.py](../../../money_budget.py) · `function`.

```python
def has_category(db):
```

Проверяет, хранит ли таблица раздел каждой строки бюджета.

Возвращает False для новой базы и для таблицы до разделения бюджета.

Непосредственные вызовы: `any`, `db.execute`.

Выражения возврата (ветки читаются в исходнике):

```python
any((row[1] == 'category' for row in db.execute('PRAGMA table_info(money_budget)')))
```

<a id="symbol-listed"></a>

## listed

[money_budget.py](../../../money_budget.py) · `function`.

```python
def listed(store):
```

Читает строки бюджета для финансовой сводки.

Возвращает неудалённые строки с разделами по месяцу и порядку создания.

Непосредственные вызовы: `store.connect`, `has_category`, `db.execute`, `schema`, `dict`.

Выражения возврата (ветки читаются в исходнике):

```python
[dict(row) for row in db.execute('SELECT * FROM money_budget WHERE deleted=0 ORDER BY month,created,id')]
```

<a id="symbol-save"></a>

## save

[money_budget.py](../../../money_budget.py) · `function`.

```python
def save(store, payload):
```

Создаёт, редактирует или удаляет строку бюджета месяца.

Проверяет UUID, ревизию и раздел в транзакции. Допускает совпадающий повтор записи.

Непосредственные вызовы: `CalendarEvents.identity`, `ValueError`, `payload.get`, `isinstance`, `date.fromisoformat(month + '-01').isoformat`, `date.fromisoformat`, `title.strip`, `len`, `any`, `ord`, `type`, `value.replace`, `Decimal`, `int`, `decimal`, `store.connect`, `db.execute`, `schema`, `db.execute('SELECT * FROM money_budget WHERE id=?', (identity,)).fetchone`, `time.time`, `OrderConflict`, `dict`.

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

В транзакции относит прежние строки к «Плану» без новой ревизии.

Непосредственные вызовы: `local_metadata.schema`, `db.execute`, `has_category`, `local_metadata.audit`.
