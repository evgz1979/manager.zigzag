# yearly_plan.py

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [yearly_plan.py](../../../yearly_plan.py).

Shared annual goals and monthly tasks.

Импорты Python, включая локальные: `calendar_events`, `local_metadata`, `orders`, `time`.

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-entries"></a>

## entries

[yearly_plan.py](../../../yearly_plan.py) · `function`.

```python
def entries(db, year):
```

Собирает актуальный план выбранного года на открытом соединении.

Возвращает цели и задачи в порядке месяца, затем создания.

Непосредственные вызовы: `dict`, `db.execute`.

Выражения возврата (ветки читаются в исходнике):

```python
[dict(row) for row in db.execute('SELECT * FROM yearly_plan WHERE year=? AND deleted=0 ORDER BY month,created,id', (year,))]
```

<a id="symbol-listed"></a>

## listed

[yearly_plan.py](../../../yearly_plan.py) · `function`.

```python
def listed(store, year):
```

Загружает план года для плавающей панели.

Возвращает только действующие строки из общей SQLite.

Непосредственные вызовы: `plan_year`, `store.connect`, `schema`, `entries`.

Выражения возврата (ветки читаются в исходнике):

```python
entries(db, year)
```

<a id="symbol-plan_year"></a>

## plan_year

[yearly_plan.py](../../../yearly_plan.py) · `function`.

```python
def plan_year(value):
```

Проверяет год и возвращает целое число для запроса к плану.

Допускает целое значение JSON или строковое представление из URL.

Непосредственные вызовы: `isinstance`, `value.isascii`, `value.isdecimal`, `len`, `int`, `type`, `ValueError`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
value
```

<a id="symbol-save"></a>

## save

[yearly_plan.py](../../../yearly_plan.py) · `function`.

```python
def save(store, payload):
```

Сохраняет цель или задачу и возвращает актуальный план года.

Проверяет UUID, версию и ссылку на цель; при её удалении отвязывает задачи в той же транзакции.

Непосредственные вызовы: `CalendarEvents.identity`, `ValueError`, `plan_year`, `payload.get`, `type`, `isinstance`, `title.strip`, `len`, `any`, `ord`, `store.connect`, `db.execute`, `schema`, `db.execute('SELECT * FROM yearly_plan WHERE id=?', (identity,)).fetchone`, `int`, `OrderConflict`, `tuple`, `entries`, `db.execute('SELECT 1 FROM yearly_plan WHERE id=? AND year=? AND month=0 AND deleted=0', (goal, year)).fetchone`, `time.time`.

Явные исключения: `ValueError`, `OrderConflict`.

Выражения возврата (ветки читаются в исходнике):

```python
entries(db, year)
```

<a id="symbol-schema"></a>

## schema

[yearly_plan.py](../../../yearly_plan.py) · `function`.

```python
def schema(db):
```

Подготавливает общую таблицу целей и задач с историей SQLite.

Месяц 0 обозначает годовую цель, остальные месяцы могут ссылаться на её UUID.

Непосредственные вызовы: `local_metadata.schema`, `db.execute`, `local_metadata.audit`.
