"""Shared seller details, buyer directory and grouped products for invoices."""
import base64
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
import time
import uuid

import invoices

SELLER_IMAGE_FIELDS = {'stamp': 'Печать', 'signature': 'Подпись'}
MAX_SELLER_IMAGE_BYTES = 2 * 1024 * 1024
SELLER_REQUEST_LIMIT = 2 * (((MAX_SELLER_IMAGE_BYTES + 2) // 3) * 4) + 64 * 1024
BUYER_FIELDS = {'name': (300, 'Название'), 'inn': (12, 'ИНН'), 'kpp': (9, 'КПП'), 'address': (500, 'Адрес')}

# Проверяет однострочное название или единицу каталога.
# Пустые значения допускаются только для единицы; управляющие символы запрещены.
def text(value, limit, label, *, empty=False):
    if not isinstance(value, str) or len(value) > limit or any(ord(c) < 32 for c in value) or (not empty and not value.strip()):
        raise ValueError(label + ': одна строка до ' + str(limit) + ' символов')
    return value.strip()


# Проверяет идентификатор группы или товара.
# Принимает только канонический UUID, не превращает произвольный ввод в новый ключ.
def identity(value):
    try:
        if str(uuid.UUID(value)) == value:
            return value
    except (ValueError, TypeError, AttributeError):
        pass
    raise ValueError('Не указан идентификатор товара или группы')


# Проверяет единые реквизиты теми же правилами, что и данные счёта.
# Возвращает нормализованную копию без выпуска документа или изменения счетов.
def seller_data(value):
    if not isinstance(value, dict) or set(value) - set(invoices.DEFAULT_SELLER):
        raise ValueError('Неизвестный формат реквизитов исполнителя')
    sample = dict(kind='invoice', number='1', date='2026-01-01', seller=value,
                  items=[dict(name='', quantity='1', unit='шт', price='0')])
    return invoices.validate(sample)['seller']


# Читает единые реквизиты вместе с монотонной версией настроек.
# Прежний ключ seller поддерживается; неизвестные данные не заменяются значениями по умолчанию.
def read_seller(db):
    rows = dict(db.execute("SELECT key,value FROM invoice_settings WHERE key IN ('seller','seller_revision','seller_images')"))
    raw = rows.get('seller_revision', '0')
    if not raw.isascii() or not raw.isdecimal() or str(int(raw)) != raw:
        raise ValueError('Неизвестная версия реквизитов исполнителя')
    try:
        data = seller_data(json.loads(rows['seller']) if 'seller' in rows else dict(invoices.DEFAULT_SELLER))
        images = json.loads(rows.get('seller_images', '{}'))
        if (not isinstance(images, dict) or set(images) - SELLER_IMAGE_FIELDS.keys()
                or any(not isinstance(digest, str) or not re.fullmatch('[0-9a-f]{64}', digest) for digest in images.values())):
            raise ValueError()
    except (ValueError, TypeError):
        raise ValueError('Неизвестный формат реквизитов исполнителя') from None
    return dict(revision=int(raw), seller=data, images=images)


# Читает подготовленные сканы по неизменяемым хешам из настроек или выпуска.
# Возвращает base64 для локального рендера; отсутствие сохранённого файла явно останавливает операцию.
def image_payload(db, images):
    result = {}
    for key, digest in images.items():
        row = db.execute("SELECT png FROM invoice_seller_images WHERE digest=?", (digest,)).fetchone()
        if not row:
            raise ValueError('Сохранённый скан не найден: ' + SELLER_IMAGE_FIELDS[key])
        result[key] = base64.b64encode(row[0]).decode('ascii')
    return result


# Выбирает изображения для нового выпуска или просмотра черновика.
# Изображения применяются только к совпадающему непустому ИНН исполнителя.
def draft_images(db, seller):
    settings = read_seller(db)
    return settings['images'] if seller['inn'] and seller['inn'] == settings['seller']['inn'] else {}


# Дополняет модель для Swift временными данными изображений.
# Base64 передаётся рендереру; в записи счёта сохраняются только хеши.
def printable_images(db, data, images):
    return {**data, 'seller_scans': image_payload(db, images)} if images else data


# Готовит ответ формы с миниатюрами только текущих реквизитов.
# Хеши и исторические сканы остаются в SQLite; браузер получает нормализованные PNG.
def seller_view(db, settings):
    return dict(revision=settings['revision'], seller=settings['seller'],
                images={key: 'data:image/png;base64,' + png for key, png in image_payload(db, settings['images']).items()})


# Проверяет и нормализует присланные сканы до начала записи SQLite.
# Принимает PNG/JPEG до 2 МиБ на файл; null удаляет соответствующее изображение.
def prepare_images(store, value):
    if not isinstance(value, dict) or set(value) - SELLER_IMAGE_FIELDS.keys():
        raise ValueError('Неизвестный формат сканов исполнителя')
    prepared = {}
    for key, source in value.items():
        label = SELLER_IMAGE_FIELDS[key]
        if source is None:
            prepared[key] = None
            continue
        try:
            if not isinstance(source, str) or len(source) > SELLER_REQUEST_LIMIT // 2:
                raise ValueError()
            prefix, encoded = source.split(',', 1)
            if prefix not in {'data:image/png;base64', 'data:image/jpeg;base64'}:
                raise ValueError()
            raw = base64.b64decode(encoded, validate=True)
            if not 0 < len(raw) <= MAX_SELLER_IMAGE_BYTES:
                raise ValueError()
        except ValueError:
            raise ValueError(label + ': выбери PNG или JPEG до 2 МБ') from None
        with tempfile.TemporaryDirectory(prefix='.invoice-image-', dir=store.store.database.parent) as work:
            original, normalized = Path(work) / 'source', Path(work) / 'normalized.png'
            original.write_bytes(raw)
            try:
                subprocess.run([str(invoices.renderer(store.app_dir, store.store.database.parent)),
                                '--normalize-image', str(original), str(normalized)],
                               check=True, capture_output=True, timeout=15)
            except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
                raise ValueError(label + ': не удалось прочитать изображение PNG или JPEG') from None
            prepared[key] = normalized.read_bytes()
    return prepared


# Сохраняет снимок прежней настройки в общей SQLite-истории.
# Вызывается внутри транзакции записи; версии разных ключей независимы.
def history(db, key, previous):
    db.execute('''CREATE TABLE IF NOT EXISTS invoice_settings_history (
        key TEXT NOT NULL, revision INTEGER NOT NULL, value TEXT NOT NULL, saved REAL NOT NULL,
        PRIMARY KEY(key,revision))''')
    db.execute('INSERT INTO invoice_settings_history VALUES (?,?,?,?)',
               (key, previous['revision'], json.dumps(previous, ensure_ascii=False), time.time()))


# Записывает единые реквизиты с проверкой версии и историей одной транзакции.
# Сканы хранятся по хешу; при смене ИНН остаются только заново загруженные сканы.
def write_seller(db, value, revision, image_changes=None):
    previous, data = read_seller(db), seller_data(value)
    if type(revision) is not int or revision != previous['revision']:
        raise invoices.InvoiceConflict('Реквизиты уже изменены. Обнови настройки перед сохранением; ввод остался в форме')
    if not data['inn'] and any((image_changes or {}).values()):
        raise ValueError('Укажи ИНН исполнителя перед сохранением печати или подписи')
    images = dict(previous['images']) if data['inn'] == previous['seller']['inn'] else {}
    for key, png in (image_changes or {}).items():
        if png is None:
            images.pop(key, None)
        else:
            digest = hashlib.sha256(png).hexdigest()
            db.execute("INSERT OR IGNORE INTO invoice_seller_images VALUES (?,?)", (digest, png))
            images[key] = digest
    if data == previous['seller'] and images == previous['images']:
        return previous
    history(db, 'seller', previous)
    db.execute("INSERT INTO invoice_settings VALUES ('seller',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
               (json.dumps(data, ensure_ascii=False),))
    db.execute("INSERT INTO invoice_settings VALUES ('seller_revision',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
               (str(revision + 1),))
    db.execute("INSERT INTO invoice_settings VALUES ('seller_images',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
               (json.dumps(images),))
    return dict(revision=revision + 1, seller=data, images=images)


# Проверяет поля покупателя в справочнике по ограничениям формы счёта.
# ИНН, КПП и адрес необязательны; идентификатор карточки не зависит от названия или ИНН.
def buyer_data(value):
    result = {key: text(value.get(key, ''), length, label, empty=key != 'name')
              for key, (length, label) in BUYER_FIELDS.items()}
    for key, sizes in (('inn', (10, 12)), ('kpp', (9,))):
        field = result[key]
        if field and (not field.isascii() or not field.isdigit() or len(field) not in sizes):
            raise ValueError('Проверь ' + BUYER_FIELDS[key][1] + ' покупателя')
    return result


# Читает версионируемый справочник покупателей, пустой до первой записи.
# Неизвестный формат блокирует чтение и изменения существующих карточек.
def read_buyers(db):
    row = db.execute("SELECT value FROM invoice_settings WHERE key='buyers'").fetchone()
    if not row:
        return dict(version=1, revision=0, buyers=[])
    try:
        result = json.loads(row[0])
        if (not isinstance(result, dict) or set(result) != {'version', 'revision', 'buyers'}
                or type(result['version']) is not int or result['version'] != 1
                or type(result['revision']) is not int or result['revision'] < 0
                or not isinstance(result['buyers'], list) or len(result['buyers']) > 2000):
            raise ValueError()
        seen = set()
        for buyer in result['buyers']:
            if not isinstance(buyer, dict) or set(buyer) != {'id', *BUYER_FIELDS}:
                raise ValueError()
            key = identity(buyer['id'])
            if key in seen or buyer != dict(id=key, **buyer_data(buyer)):
                raise ValueError()
            seen.add(key)
        return result
    except (ValueError, TypeError):
        raise ValueError('Неизвестный формат справочника покупателей') from None


# Сохраняет карточку покупателя по версии справочника, либо удаляет после подтверждения.
# Пишет предыдущий снимок в той же транзакции; реквизиты сохранённых счетов не перечитываются.
def write_buyers(db, payload):
    previous = read_buyers(db)
    if type(payload.get('revision')) is not int or payload['revision'] != previous['revision']:
        raise invoices.InvoiceConflict('Справочник уже изменился. Обнови список и проверь данные')
    key, action = identity(payload.get('id')), payload.get('action')
    buyers = previous['buyers'][:]
    index = next((i for i, buyer in enumerate(buyers) if buyer['id'] == key), None)
    if action == 'create':
        if index is not None:
            raise invoices.InvoiceConflict('Покупатель с таким идентификатором уже добавлен')
        if previous['revision'] and db.execute('''SELECT 1 FROM invoice_settings_history AS h, json_each(h.value,'$.buyers') AS b
                WHERE h.key='buyers' AND json_extract(b.value,'$.id')=? LIMIT 1''', (key,)).fetchone():
            raise invoices.InvoiceConflict('Эта карточка покупателя уже удалена. Создай новую карточку')
        if len(buyers) >= 2000:
            raise ValueError('В справочнике уже 2000 покупателей')
        buyers.append(dict(id=key, **buyer_data(payload)))
    elif action in ('update', 'delete'):
        if index is None:
            raise invoices.InvoiceConflict('Покупатель уже удалён. Обнови справочник')
        if action == 'delete':
            if payload.get('confirmed') is not True:
                raise ValueError('Подтверди удаление покупателя')
            buyers.pop(index)
        else:
            buyers[index] = dict(id=key, **buyer_data(payload))
    else:
        raise ValueError('Неизвестное действие с покупателем')
    if buyers == previous['buyers']:
        return previous
    result = dict(version=1, revision=previous['revision'] + 1, buyers=buyers)
    history(db, 'buyers', previous)
    db.execute("INSERT INTO invoice_settings VALUES ('buyers',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
               (json.dumps(result, ensure_ascii=False),))
    return result


# Проверяет сохранённый каталог групп и товаров известной версии.
# Плоские группы, точные цены и уникальные UUID обязательны; неизвестные поля не отбрасываются молча.
def validate_catalog(value):
    if (not isinstance(value, dict) or set(value) != {'version', 'revision', 'groups', 'products'}
            or type(value['version']) is not int or value['version'] != 1
            or type(value['revision']) is not int or value['revision'] < 0
            or not isinstance(value['groups'], list) or len(value['groups']) > 200
            or not isinstance(value['products'], list) or len(value['products']) > 2000):
        raise ValueError('Неизвестный формат каталога товаров')
    groups, ids = set(), set()
    for group in value['groups']:
        if not isinstance(group, dict) or set(group) != {'id', 'name'}:
            raise ValueError('Неизвестный формат группы товаров')
        key = identity(group['id'])
        if key in ids or text(group['name'], 100, 'Группа') != group['name']:
            raise ValueError('Повтор идентификатора или неверное название группы')
        groups.add(key)
        ids.add(key)
    for product in value['products']:
        if not isinstance(product, dict) or set(product) != {'id', 'group_id', 'name', 'unit', 'price'}:
            raise ValueError('Неизвестный формат товара')
        key = identity(product['id'])
        if key in ids or not isinstance(product['group_id'], str) or (product['group_id'] != '' and product['group_id'] not in groups):
            raise ValueError('Повтор идентификатора или неизвестная группа товара')
        ids.add(key)
        if text(product['name'], 500, 'Товар') != product['name'] or text(product['unit'], 16, 'Единица', empty=True) != product['unit']:
            raise ValueError('Некорректное название или единица товара')
        invoices.decimal(product['price'], 'Цена', 2, invoices.Decimal('999999999.99'))
    return value


# Читает общий каталог только из SQLite без обхода папок или счетов.
# Отсутствие ключа означает пустой каталог; повреждённый JSON вызывает отказ.
def read_catalog(db):
    row = db.execute("SELECT value FROM invoice_settings WHERE key='products'").fetchone()
    if not row:
        return dict(version=1, revision=0, groups=[], products=[])
    try:
        return validate_catalog(json.loads(row[0]))
    except (ValueError, TypeError, KeyError):
        raise ValueError('Неизвестный формат каталога товаров; сохранённые данные не изменены') from None


# Сохраняет группу или товар либо удаляет подтверждённый товар по версии каталога.
# История атомарна; удалённый UUID не воскрешается старой формой, снимки счетов не меняются.
def write_catalog(db, payload):
    previous = read_catalog(db)
    if type(payload.get('revision')) is not int or payload['revision'] != previous['revision']:
        raise invoices.InvoiceConflict('Каталог уже изменён. Обнови список перед сохранением; ввод остался в форме')
    kind, key = payload.get('kind'), identity(payload.get('id'))
    if not isinstance(kind, str) or kind not in {'group', 'product'}:
        raise ValueError('Выбери товар или группу')
    result = json.loads(json.dumps(previous))
    items = result['groups' if kind == 'group' else 'products']
    found = next((i for i, item in enumerate(items) if item['id'] == key), None)
    action = payload.get('action', 'save')
    if not isinstance(action, str) or action not in {'save', 'create', 'update', 'delete'}:
        raise ValueError('Неизвестное действие с каталогом')
    if action == 'delete':
        if kind != 'product' or payload.get('confirmed') is not True:
            raise ValueError('Подтверди удаление товара из каталога')
        if found is None:
            raise invoices.InvoiceConflict('Товар уже удалён из каталога')
        items.pop(found)
    else:
        if action == 'update' and found is None:
            raise invoices.InvoiceConflict('Запись уже удалена. Создай новый товар; ввод остался в форме')
        if action == 'create' and found is not None:
            raise invoices.InvoiceConflict('Этот идентификатор уже занят. Проверь сохранённые изменения')
        if kind == 'product' and found is None and db.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='invoice_settings_history'").fetchone():
            removed = db.execute('''SELECT 1 FROM invoice_settings_history AS h, json_each(h.value,'$.products') AS p
                WHERE h.key='products' AND json_extract(p.value,'$.id')=? LIMIT 1''', (key,)).fetchone()
            if removed:
                raise invoices.InvoiceConflict('Товар с этим идентификатором уже удалён. Создай новый товар')
        node = dict(id=key, name=text(payload.get('name'), 100 if kind == 'group' else 500, 'Название'))
        if kind == 'product':
            price = invoices.decimal(payload.get('price'), 'Цена', 2, invoices.Decimal('999999999.99'))
            node.update(group_id=payload.get('group_id', ''), unit=text(payload.get('unit'), 16, 'Единица', empty=True), price=format(price, '.2f'))
        if found is None:
            items.append(node)
        else:
            items[found] = node
    result['revision'] += 1
    validate_catalog(result)
    history(db, 'products', previous)
    db.execute("INSERT INTO invoice_settings VALUES ('products',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
               (json.dumps(result, ensure_ascii=False),))
    return result


# Обслуживает чтение или явную запись одной общей настройки счёта.
# Все записи используют BEGIN IMMEDIATE; отсутствующий payload означает только чтение.
def resource(store, kind, payload=None):
    image_changes = prepare_images(store, payload['images']) if kind == 'seller' and payload is not None and 'images' in payload else None
    with store.connect() as db:
        if payload is not None:
            db.execute('BEGIN IMMEDIATE')
        if kind == 'seller':
            settings = (read_seller(db) if payload is None
                        else write_seller(db, payload.get('seller'), payload.get('revision'), image_changes))
            return seller_view(db, settings)
        if kind == 'buyers':
            return read_buyers(db) if payload is None else write_buyers(db, payload)
        return read_catalog(db) if payload is None else write_catalog(db, payload)
