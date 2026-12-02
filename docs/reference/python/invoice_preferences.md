# invoice_preferences.py

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [invoice_preferences.py](../../../invoice_preferences.py).

Shared seller details, buyer directory and grouped products for invoices.

Импорты Python, включая локальные: `base64`, `hashlib`, `invoices`, `json`, `pathlib`, `re`, `subprocess`, `tempfile`, `time`, `uuid`.

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-buyer_data"></a>

## buyer_data

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def buyer_data(value):
```

Проверяет поля покупателя в справочнике по ограничениям формы счёта.

ИНН, КПП и адрес необязательны; идентификатор карточки не зависит от названия или ИНН.

Непосредственные вызовы: `text`, `value.get`, `BUYER_FIELDS.items`, `field.isascii`, `field.isdigit`, `len`, `ValueError`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
result
```

<a id="symbol-draft_images"></a>

## draft_images

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def draft_images(db, seller):
```

Выбирает изображения для нового выпуска или просмотра черновика.

Изображения применяются только к совпадающему непустому ИНН исполнителя.

Непосредственные вызовы: `read_seller`.

Выражения возврата (ветки читаются в исходнике):

```python
settings['images'] if seller['inn'] and seller['inn'] == settings['seller']['inn'] else {}
```

<a id="symbol-history"></a>

## history

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def history(db, key, previous):
```

Сохраняет снимок прежней настройки в общей SQLite-истории.

Вызывается внутри транзакции записи; версии разных ключей независимы.

Непосредственные вызовы: `db.execute`, `json.dumps`, `time.time`.

<a id="symbol-identity"></a>

## identity

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def identity(value):
```

Проверяет идентификатор группы или товара.

Принимает только канонический UUID, не превращает произвольный ввод в новый ключ.

Непосредственные вызовы: `str`, `uuid.UUID`, `ValueError`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
value
```

<a id="symbol-image_payload"></a>

## image_payload

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def image_payload(db, images):
```

Читает подготовленные сканы по неизменяемым хешам из настроек или выпуска.

Возвращает base64 для локального рендера; отсутствие сохранённого файла явно останавливает операцию.

Непосредственные вызовы: `images.items`, `db.execute('SELECT png FROM invoice_seller_images WHERE digest=?', (digest,)).fetchone`, `db.execute`, `ValueError`, `base64.b64encode(row[0]).decode`, `base64.b64encode`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
result
```

<a id="symbol-prepare_images"></a>

## prepare_images

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def prepare_images(store, value):
```

Проверяет и нормализует присланные сканы до начала записи SQLite.

Принимает PNG/JPEG до 2 МиБ на файл; null удаляет соответствующее изображение.

Непосредственные вызовы: `isinstance`, `set`, `SELLER_IMAGE_FIELDS.keys`, `ValueError`, `value.items`, `len`, `source.split`, `base64.b64decode`, `tempfile.TemporaryDirectory`, `Path`, `original.write_bytes`, `subprocess.run`, `str`, `invoices.renderer`, `normalized.read_bytes`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
prepared
```

<a id="symbol-printable_images"></a>

## printable_images

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def printable_images(db, data, images):
```

Дополняет модель для Swift временными данными изображений.

Base64 передаётся рендереру; в записи счёта сохраняются только хеши.

Непосредственные вызовы: `image_payload`.

Выражения возврата (ветки читаются в исходнике):

```python
{**data, 'seller_scans': image_payload(db, images)} if images else data
```

<a id="symbol-read_buyers"></a>

## read_buyers

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def read_buyers(db):
```

Читает версионируемый справочник покупателей, пустой до первой записи.

Неизвестный формат блокирует чтение и изменения существующих карточек.

Непосредственные вызовы: `db.execute("SELECT value FROM invoice_settings WHERE key='buyers'").fetchone`, `db.execute`, `dict`, `json.loads`, `isinstance`, `set`, `type`, `len`, `ValueError`, `identity`, `buyer_data`, `seen.add`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
dict(version=1, revision=0, buyers=[])
result
```

<a id="symbol-read_catalog"></a>

## read_catalog

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def read_catalog(db):
```

Читает общий каталог только из SQLite без обхода папок или счетов.

Отсутствие ключа означает пустой каталог; повреждённый JSON вызывает отказ.

Непосредственные вызовы: `db.execute("SELECT value FROM invoice_settings WHERE key='products'").fetchone`, `db.execute`, `dict`, `validate_catalog`, `json.loads`, `ValueError`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
dict(version=1, revision=0, groups=[], products=[])
validate_catalog(json.loads(row[0]))
```

<a id="symbol-read_seller"></a>

## read_seller

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def read_seller(db):
```

Читает единые реквизиты вместе с монотонной версией настроек.

Прежний ключ seller поддерживается; неизвестные данные не заменяются значениями по умолчанию.

Непосредственные вызовы: `dict`, `db.execute`, `rows.get`, `raw.isascii`, `raw.isdecimal`, `str`, `int`, `ValueError`, `seller_data`, `json.loads`, `isinstance`, `set`, `SELLER_IMAGE_FIELDS.keys`, `any`, `re.fullmatch`, `images.values`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
dict(revision=int(raw), seller=data, images=images)
```

<a id="symbol-resource"></a>

## resource

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def resource(store, kind, payload=None):
```

Обслуживает чтение или явную запись одной общей настройки счёта.

Все записи используют BEGIN IMMEDIATE; отсутствующий payload означает только чтение.

Непосредственные вызовы: `prepare_images`, `store.connect`, `db.execute`, `read_seller`, `write_seller`, `payload.get`, `seller_view`, `read_buyers`, `write_buyers`, `read_catalog`, `write_catalog`.

Выражения возврата (ветки читаются в исходнике):

```python
seller_view(db, settings)
read_buyers(db) if payload is None else write_buyers(db, payload)
read_catalog(db) if payload is None else write_catalog(db, payload)
```

<a id="symbol-seller_data"></a>

## seller_data

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def seller_data(value):
```

Проверяет единые реквизиты теми же правилами, что и данные счёта.

Возвращает нормализованную копию без выпуска документа или изменения счетов.

Непосредственные вызовы: `isinstance`, `set`, `ValueError`, `dict`, `invoices.validate`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
invoices.validate(sample)['seller']
```

<a id="symbol-seller_view"></a>

## seller_view

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def seller_view(db, settings):
```

Готовит ответ формы с миниатюрами только текущих реквизитов.

Хеши и исторические сканы остаются в SQLite; браузер получает нормализованные PNG.

Непосредственные вызовы: `dict`, `image_payload(db, settings['images']).items`, `image_payload`.

Выражения возврата (ветки читаются в исходнике):

```python
dict(revision=settings['revision'], seller=settings['seller'], images={key: 'data:image/png;base64,' + png for (key, png) in image_payload(db, settings['images']).items()})
```

<a id="symbol-text"></a>

## text

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def text(value, limit, label, *, empty=False):
```

Проверяет однострочное название или единицу каталога.

Пустые значения допускаются только для единицы; управляющие символы запрещены.

Непосредственные вызовы: `isinstance`, `len`, `any`, `ord`, `value.strip`, `ValueError`, `str`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
value.strip()
```

<a id="symbol-validate_catalog"></a>

## validate_catalog

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def validate_catalog(value):
```

Проверяет сохранённый каталог групп и товаров известной версии.

Плоские группы, точные цены и уникальные UUID обязательны; неизвестные поля не отбрасываются молча.

Непосредственные вызовы: `isinstance`, `set`, `type`, `len`, `ValueError`, `identity`, `text`, `groups.add`, `ids.add`, `invoices.decimal`, `invoices.Decimal`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
value
```

<a id="symbol-write_buyers"></a>

## write_buyers

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def write_buyers(db, payload):
```

Сохраняет карточку покупателя по версии справочника, либо удаляет после подтверждения.

Пишет предыдущий снимок в той же транзакции; реквизиты сохранённых счетов не перечитываются.

Непосредственные вызовы: `read_buyers`, `type`, `payload.get`, `invoices.InvoiceConflict`, `identity`, `next`, `enumerate`, `db.execute("SELECT 1 FROM invoice_settings_history AS h, json_each(h.value,'$.buyers') AS b\n                WHERE h.key='buyers' AND json_extract(b.value,'$.id')=? LIMIT 1", (key,)).fetchone`, `db.execute`, `len`, `ValueError`, `buyers.append`, `dict`, `buyer_data`, `buyers.pop`, `history`, `json.dumps`.

Явные исключения: `invoices.InvoiceConflict`, `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
previous
result
```

<a id="symbol-write_catalog"></a>

## write_catalog

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def write_catalog(db, payload):
```

Сохраняет группу или товар либо удаляет подтверждённый товар по версии каталога.

История атомарна; удалённый UUID не воскрешается старой формой, снимки счетов не меняются.

Непосредственные вызовы: `read_catalog`, `type`, `payload.get`, `invoices.InvoiceConflict`, `identity`, `isinstance`, `ValueError`, `json.loads`, `json.dumps`, `next`, `enumerate`, `items.pop`, `db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='invoice_settings_history'").fetchone`, `db.execute`, `db.execute("SELECT 1 FROM invoice_settings_history AS h, json_each(h.value,'$.products') AS p\n                WHERE h.key='products' AND json_extract(p.value,'$.id')=? LIMIT 1", (key,)).fetchone`, `dict`, `text`, `invoices.decimal`, `invoices.Decimal`, `node.update`, `format`, `items.append`, `validate_catalog`, `history`.

Явные исключения: `invoices.InvoiceConflict`, `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
result
```

<a id="symbol-write_seller"></a>

## write_seller

[invoice_preferences.py](../../../invoice_preferences.py) · `function`.

```python
def write_seller(db, value, revision, image_changes=None):
```

Записывает единые реквизиты с проверкой версии и историей одной транзакции.

Сканы хранятся по хешу; при смене ИНН остаются только заново загруженные сканы.

Непосредственные вызовы: `read_seller`, `seller_data`, `type`, `invoices.InvoiceConflict`, `any`, `(image_changes or {}).values`, `ValueError`, `dict`, `(image_changes or {}).items`, `images.pop`, `hashlib.sha256(png).hexdigest`, `hashlib.sha256`, `db.execute`, `history`, `json.dumps`, `str`.

Явные исключения: `invoices.InvoiceConflict`, `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
previous
dict(revision=revision + 1, seller=data, images=images)
```
