"""Fill buyer details through the documented DaData endpoint."""
import http.client
import json
import os
from pathlib import Path
import re
import tempfile
import threading

import invoice_preferences

HOST = 'suggestions.dadata.ru'
ENDPOINT = '/suggestions/api/4_1/rs/findById/party'
MAX_RESPONSE = 512 * 1024
REQUEST_SLOTS = threading.BoundedSemaphore(3)


# Обозначает безопасную для показа пользователю ошибку поиска.
# Код HTTP передаётся отдельно; тело ответа провайдера и ключ не выводятся.
class BuyerLookupError(RuntimeError):
    # Сохраняет сообщение формы и код ответа Менеджера.
    # Не принимает HTTP-заголовки, внешнее тело ответа или секретные данные.
    def __init__(self, message, status):
        super().__init__(message)
        self.status = status


# Возвращает локальный путь ключа DaData внутри каталога установки.
# Ключ не входит в SQLite, репозиторий, комплект восстановления и API-ответы.
def token_path(data_dir):
    return Path(data_dir) / 'invoice-lookup.token'


# Проверяет состояние настройки без чтения ключа в ответ браузеру.
# Если ключ удалён, ручное заполнение карточки остаётся доступным.
def status(data_dir):
    return {'configured': token_path(data_dir).is_file()}


# Запрашивает реквизиты у DaData по фиксированному HTTPS-адресу.
# Запросы ограничены числом одновременных соединений, временем ожидания и размером ответа.
def request_party(token, query):
    if not REQUEST_SLOTS.acquire(blocking=False):
        raise BuyerLookupError('Поиск занят. Попробуй через несколько секунд', 429)
    connection = None
    try:
        connection = http.client.HTTPSConnection(HOST, timeout=5)
        connection.request('POST', ENDPOINT, body=json.dumps(query).encode('utf-8'),
                           headers={'Accept': 'application/json', 'Content-Type': 'application/json',
                                    'Authorization': 'Token ' + token})
        with connection.getresponse() as response:
            if response.status in (401, 403):
                raise BuyerLookupError('DaData не приняла API-ключ. Проверь ключ и подтверждение почты', 422)
            if response.status in (402, 429):
                raise BuyerLookupError('DaData ограничила запросы. Проверь лимит в личном кабинете', 429)
            if response.status != 200:
                raise BuyerLookupError('DaData временно недоступна', 502)
            body = response.read(MAX_RESPONSE + 1)
        if len(body) > MAX_RESPONSE:
            raise ValueError()
        data = json.loads(body)
        if not isinstance(data, dict) or not isinstance(data.get('suggestions'), list):
            raise ValueError()
        return data['suggestions']
    except (OSError, http.client.HTTPException, ValueError, RecursionError):
        raise BuyerLookupError('Не удалось получить реквизиты от DaData. Попробуй ещё раз', 502) from None
    finally:
        if connection is not None:
            connection.close()
        REQUEST_SLOTS.release()


# Проверяет новый ключ на публичном примере DaData и сохраняет атомарно с правами 0600.
# Ошибка проверки оставляет прежний ключ; действие remove удаляет только локальный ключ.
def configure(data_dir, payload):
    path = token_path(data_dir)
    if payload.get('action') == 'remove':
        path.unlink(missing_ok=True)
        return status(data_dir)
    token = payload.get('token')
    if payload.get('action') != 'save' or not isinstance(token, str) or not re.fullmatch(r'[A-Za-z0-9_-]{20,128}', token.strip()):
        raise ValueError('Введи API-ключ из личного кабинета DaData')
    token = token.strip()
    request_party(token, {'query': '7707083893', 'count': 1, 'branch_type': 'MAIN'})
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='ascii', dir=path.parent, prefix='.invoice-lookup-', delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(token + '\n')
            stream.flush()
            os.fsync(stream.fileno())
        temporary.replace(path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return status(data_dir)


# Проверяет совпадение записи DaData с запрошенным ИНН, видом и филиалом.
# Из полной записи извлекает только поля карточки, признак действующей записи и тип подразделения.
def candidate(entry, inn, kpp, kind):
    data = entry.get('data') if isinstance(entry, dict) else None
    if not isinstance(data, dict) or data.get('inn') != inn or data.get('type') != kind:
        return None
    branch = data.get('branch_type')
    if kind == 'LEGAL' and (data.get('kpp') != kpp if kpp else branch != 'MAIN'):
        return None
    name = data.get('name') or {}
    address = data.get('address') or {}
    state = data.get('state') or {}
    if not all(isinstance(item, dict) for item in (name, address, state)):
        return None
    for label in (name.get('full_with_opf'), name.get('short_with_opf'), entry.get('value')):
        if isinstance(label, str) and label.strip() and len(label) <= 300:
            break
    else:
        return None
    buyer = invoice_preferences.buyer_data({
        'name': label, 'inn': inn, 'kpp': (data.get('kpp') or '') if kind == 'LEGAL' else '',
        'address': address.get('unrestricted_value') or address.get('value') or '',
    })
    return buyer, state.get('status') == 'ACTIVE', branch == 'BRANCH'


# Ищет юрлицо или ИП по точному ИНН с необязательным КПП филиала.
# Возвращает предложенные поля формы без записи справочника или счёта.
def lookup(data_dir, payload):
    inn, kpp = payload.get('inn'), payload.get('kpp', '')
    if not isinstance(inn, str) or not re.fullmatch(r'[0-9]{10}|[0-9]{12}', inn):
        raise ValueError('Введи ИНН из 10 или 12 цифр')
    if not isinstance(kpp, str) or (kpp and not re.fullmatch(r'[0-9]{9}', kpp)):
        raise ValueError('Введи КПП из 9 цифр или оставь его пустым')
    try:
        token = token_path(data_dir).read_text(encoding='ascii').strip()
    except (FileNotFoundError, UnicodeError):
        raise BuyerLookupError('Подключи DaData в настройках поиска справочника', 422) from None
    if not re.fullmatch(r'[A-Za-z0-9_-]{20,128}', token):
        raise BuyerLookupError('Проверь сохранённый API-ключ в настройках поиска', 422)
    kind = 'LEGAL' if len(inn) == 10 else 'INDIVIDUAL'
    query = {'query': inn, 'type': kind, 'count': 10}
    if kind == 'LEGAL':
        if kpp:
            query['kpp'] = kpp
        else:
            query['branch_type'] = 'MAIN'
    found = []
    for entry in request_party(token, query):
        try:
            match = candidate(entry, inn, kpp, kind)
        except ValueError:
            continue
        if match and match not in found:
            found.append(match)
    active = [match for match in found if match[1]]
    if len(found) != 1 and len(active) != 1:
        if found:
            raise BuyerLookupError('DaData вернула несколько записей. Уточни КПП или заполни карточку вручную', 409)
        hint = '. Оставь КПП пустым для поиска головной организации' if kind == 'LEGAL' and kpp else ''
        raise BuyerLookupError('Реквизиты по введённым данным не найдены' + hint, 404)
    buyer, is_active, branch = (active or found)[0]
    return {'buyer': buyer, 'active': is_active, 'branch': branch, 'kind': kind}
