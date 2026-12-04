# money_credits.py

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [money_credits.py](../../../money_credits.py).

Credit balances tracked manually in the money overview.

Импорты Python, включая локальные: `calendar_events`, `decimal`, `invoices`, `json`, `local_metadata`, `orders`.

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-listed"></a>

## listed

[money_credits.py](../../../money_credits.py) · `function`.

```python
def listed(db):
```

Читает видимые кредиты и кредитные карты в рабочей транзакции.

Возвращает только неудалённые записи в порядке создания.

Непосредственные вызовы: `record`, `db.execute`.

Выражения возврата (ветки читаются в исходнике):

```python
[record(row) for row in db.execute('SELECT * FROM money_credits WHERE deleted=0 ORDER BY created,id')]
```

<a id="symbol-record"></a>

## record

[money_credits.py](../../../money_credits.py) · `function`.

```python
def record(row):
```

Преобразует запись кредита в публичный формат API.

Служебный список отвязанных платежей остаётся в SQLite.

Выражения возврата (ветки читаются в исходнике):

```python
{field: row[field] for field in ('id', 'revision', 'title', 'kind', 'balance', 'deleted', 'created', 'updated')}
```

<a id="symbol-require_active"></a>

## require_active

[money_credits.py](../../../money_credits.py) · `function`.

```python
def require_active(db, identity):
```

Проверяет, что выбранный кредит доступен для привязки.

Читает внутри той же транзакции, в которой записывается регулярный платёж.

Непосредственные вызовы: `db.execute('SELECT 1 FROM money_credits WHERE id=? AND deleted=0', (identity,)).fetchone`, `db.execute`, `OrderConflict`.

Явные исключения: `OrderConflict`.

<a id="symbol-save"></a>

## save

[money_credits.py](../../../money_credits.py) · `function`.

```python
def save(db, payload, stamp, payment_rows):
```

Сохраняет остаток вручную или удаляет кредит с отвязкой платежей.

Вызывающий код открывает транзакцию; повтор удаления возвращает актуальные отвязанные строки.

Непосредственные вызовы: `CalendarEvents.identity`, `ValueError`, `payload.get`, `type`, `db.execute('SELECT * FROM money_credits WHERE id=?', (identity,)).fetchone`, `db.execute`, `OrderConflict`, `record`, `payment_rows`, `json.dumps`, `isinstance`, `title.strip`, `len`, `any`, `ord`, `int`, `decimal`, `Decimal`.

Явные исключения: `ValueError`, `OrderConflict`.

Выражения возврата (ветки читаются в исходнике):

```python
{**record(row), 'budget_rows': payment_rows(db, identity, stamp, row['detached_payments'])}
{**record(saved), 'budget_rows': affected}
record(row)
record(db.execute('SELECT * FROM money_credits WHERE id=?', (identity,)).fetchone())
```

<a id="symbol-schema"></a>

## schema

[money_credits.py](../../../money_credits.py) · `function`.

```python
def schema(db):
```

Создаёт таблицу кредитов и триггеры истории.

Хранит остатки в копейках, а удалённые записи оставляет для истории и повторов запроса.

Непосредственные вызовы: `local_metadata.schema`, `db.execute`, `local_metadata.audit`.
