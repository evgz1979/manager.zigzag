# invoice_buyer_lookup.py

Сгенерировано из текущих объявлений. [Все модули](../README.md).

Исходник: [invoice_buyer_lookup.py](../../../invoice_buyer_lookup.py).

Fill buyer details through the documented DaData endpoint.

Импорты Python, включая локальные: `http.client`, `invoice_preferences`, `json`, `os`, `pathlib`, `re`, `tempfile`, `threading`.

Непосредственные вызовы извлечены из синтаксиса. Динамический dispatch, вызываемые callbacks и побочные эффекты вложенных функций могут находиться в других объявлениях. Комментарии описывают назначение, тело исходника остаётся точным контрактом.

<a id="symbol-BuyerLookupError"></a>

## BuyerLookupError

[invoice_buyer_lookup.py](../../../invoice_buyer_lookup.py) · `class`.

```python
class BuyerLookupError(RuntimeError):
```

Обозначает безопасную для показа пользователю ошибку поиска.

Код HTTP передаётся отдельно; тело ответа провайдера и ключ не выводятся.

<a id="symbol-BuyerLookupError.__init__"></a>

## BuyerLookupError.__init__

[invoice_buyer_lookup.py](../../../invoice_buyer_lookup.py) · `function`.

```python
def __init__(self, message, status):
```

Сохраняет сообщение формы и код ответа Менеджера.

Не принимает HTTP-заголовки, внешнее тело ответа или секретные данные.

Непосредственные вызовы: `super().__init__`, `super`.

Прямые присваивания полям/свойствам: `self.status`.

<a id="symbol-candidate"></a>

## candidate

[invoice_buyer_lookup.py](../../../invoice_buyer_lookup.py) · `function`.

```python
def candidate(entry, inn, kpp, kind):
```

Проверяет совпадение записи DaData с запрошенным ИНН, видом и филиалом.

Из полной записи извлекает только поля карточки, признак действующей записи и тип подразделения.

Непосредственные вызовы: `isinstance`, `entry.get`, `data.get`, `all`, `name.get`, `label.strip`, `len`, `invoice_preferences.buyer_data`, `address.get`, `state.get`.

Выражения возврата (ветки читаются в исходнике):

```python
None
(buyer, state.get('status') == 'ACTIVE', branch == 'BRANCH')
```

<a id="symbol-configure"></a>

## configure

[invoice_buyer_lookup.py](../../../invoice_buyer_lookup.py) · `function`.

```python
def configure(data_dir, payload):
```

Проверяет новый ключ на публичном примере DaData и сохраняет атомарно с правами 0600.

Ошибка проверки оставляет прежний ключ; действие remove удаляет только локальный ключ.

Непосредственные вызовы: `token_path`, `payload.get`, `path.unlink`, `status`, `isinstance`, `re.fullmatch`, `token.strip`, `ValueError`, `request_party`, `path.parent.mkdir`, `tempfile.NamedTemporaryFile`, `Path`, `stream.write`, `stream.flush`, `os.fsync`, `stream.fileno`, `temporary.replace`, `temporary.unlink`.

Явные исключения: `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
status(data_dir)
```

<a id="symbol-lookup"></a>

## lookup

[invoice_buyer_lookup.py](../../../invoice_buyer_lookup.py) · `function`.

```python
def lookup(data_dir, payload):
```

Ищет юрлицо или ИП по точному ИНН с необязательным КПП филиала.

Возвращает предложенные поля формы без записи справочника или счёта.

Непосредственные вызовы: `payload.get`, `isinstance`, `re.fullmatch`, `ValueError`, `token_path(data_dir).read_text(encoding='ascii').strip`, `token_path(data_dir).read_text`, `token_path`, `BuyerLookupError`, `len`, `request_party`, `candidate`, `found.append`.

Явные исключения: `ValueError`, `BuyerLookupError`.

Выражения возврата (ветки читаются в исходнике):

```python
{'buyer': buyer, 'active': is_active, 'branch': branch, 'kind': kind}
```

<a id="symbol-request_party"></a>

## request_party

[invoice_buyer_lookup.py](../../../invoice_buyer_lookup.py) · `function`.

```python
def request_party(token, query):
```

Запрашивает реквизиты у DaData по фиксированному HTTPS-адресу.

Запросы ограничены числом одновременных соединений, временем ожидания и размером ответа.

Непосредственные вызовы: `REQUEST_SLOTS.acquire`, `BuyerLookupError`, `http.client.HTTPSConnection`, `connection.request`, `json.dumps(query).encode`, `json.dumps`, `connection.getresponse`, `response.read`, `len`, `ValueError`, `json.loads`, `isinstance`, `data.get`, `connection.close`, `REQUEST_SLOTS.release`.

Явные исключения: `BuyerLookupError`, `ValueError`.

Выражения возврата (ветки читаются в исходнике):

```python
data['suggestions']
```

<a id="symbol-status"></a>

## status

[invoice_buyer_lookup.py](../../../invoice_buyer_lookup.py) · `function`.

```python
def status(data_dir):
```

Проверяет состояние настройки без чтения ключа в ответ браузеру.

Если ключ удалён, ручное заполнение карточки остаётся доступным.

Непосредственные вызовы: `token_path(data_dir).is_file`, `token_path`.

Выражения возврата (ветки читаются в исходнике):

```python
{'configured': token_path(data_dir).is_file()}
```

<a id="symbol-token_path"></a>

## token_path

[invoice_buyer_lookup.py](../../../invoice_buyer_lookup.py) · `function`.

```python
def token_path(data_dir):
```

Возвращает локальный путь ключа DaData внутри каталога установки.

Ключ не входит в SQLite, репозиторий, комплект восстановления и API-ответы.

Непосредственные вызовы: `Path`.

Выражения возврата (ветки читаются в исходнике):

```python
Path(data_dir) / 'invoice-lookup.token'
```
