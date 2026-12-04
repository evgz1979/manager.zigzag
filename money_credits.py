"""Credit balances tracked manually in the money overview."""
import json
from decimal import Decimal

import local_metadata
from calendar_events import CalendarEvents
from invoices import decimal
from orders import OrderConflict


# Создаёт таблицу кредитов и триггеры истории.
# Хранит остатки в копейках, а удалённые записи оставляет для истории и повторов запроса.
def schema(db):
    local_metadata.schema(db)
    db.execute("""CREATE TABLE IF NOT EXISTS money_credits (
        id TEXT PRIMARY KEY, revision INTEGER NOT NULL,
        title TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('loan', 'card')),
        balance INTEGER NOT NULL CHECK (balance >= 0),
        deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
        detached_payments TEXT NOT NULL DEFAULT '[]',
        created REAL NOT NULL, updated REAL NOT NULL)""")
    local_metadata.audit(db, "money_credits")


# Преобразует запись кредита в публичный формат API.
# Служебный список отвязанных платежей остаётся в SQLite.
def record(row):
    return {field: row[field] for field in ("id", "revision", "title", "kind", "balance", "deleted", "created", "updated")}


# Читает видимые кредиты и кредитные карты в рабочей транзакции.
# Возвращает только неудалённые записи в порядке создания.
def listed(db):
    return [record(row) for row in db.execute("SELECT * FROM money_credits WHERE deleted=0 ORDER BY created,id")]


# Проверяет, что выбранный кредит доступен для привязки.
# Читает внутри той же транзакции, в которой записывается регулярный платёж.
def require_active(db, identity):
    if not db.execute("SELECT 1 FROM money_credits WHERE id=? AND deleted=0", (identity,)).fetchone():
        raise OrderConflict("Кредит больше недоступен. Обнови сводку и выбери кредит заново.")


# Сохраняет остаток вручную или удаляет кредит с отвязкой платежей.
# Вызывающий код открывает транзакцию; повтор удаления возвращает актуальные отвязанные строки.
def save(db, payload, stamp, payment_rows):
    try:
        identity, revision = CalendarEvents.identity(payload)
    except ValueError as error:
        raise ValueError("Укажи идентификатор и версию кредита") from error
    deleted = payload.get("deleted")
    if type(deleted) is not bool:
        raise ValueError("Некорректный признак удаления кредита")
    row = db.execute("SELECT * FROM money_credits WHERE id=?", (identity,)).fetchone()
    if deleted:
        if row is None:
            raise OrderConflict("Кредит больше недоступен.")
        if row["deleted"] and revision in (row["revision"], row["revision"] - 1):
            return {**record(row), "budget_rows": payment_rows(db, identity, stamp, row["detached_payments"])}
        if row["deleted"] or revision != row["revision"]:
            raise OrderConflict("Кредит изменился в другом окне. Открой его заново.")
        affected = payment_rows(db, identity, stamp)
        db.execute("UPDATE money_credits SET deleted=1,detached_payments=?,updated=?,revision=revision+1 WHERE id=?",
                   (json.dumps([item["id"] for item in affected]), stamp, identity))
        saved = db.execute("SELECT * FROM money_credits WHERE id=?", (identity,)).fetchone()
        return {**record(saved), "budget_rows": affected}
    title, kind = payload.get("title"), payload.get("kind")
    if not isinstance(title, str) or not title.strip() or len(title) > 150 or any(ord(char) < 32 for char in title):
        raise ValueError("Укажи название кредита одной строкой до 150 символов")
    if kind not in ("loan", "card"):
        raise ValueError("Выбери кредит или кредитную карту")
    balance = int(decimal(payload.get("balance"), "Остаток долга", 2, Decimal("999999999.99")) * 100)
    fields = (title.strip(), kind, balance)
    if row is None:
        if revision != 0:
            raise OrderConflict("Кредит больше недоступен.")
        db.execute("INSERT INTO money_credits(id,revision,title,kind,balance,created,updated) VALUES (?,1,?,?,?,?,?)",
                   (identity, *fields, stamp, stamp))
    else:
        if not row["deleted"] and fields == (row["title"], row["kind"], row["balance"]) and revision in (row["revision"], row["revision"] - 1):
            return record(row)
        if row["deleted"] or revision != row["revision"]:
            raise OrderConflict("Кредит изменился в другом окне. Открой его заново.")
        db.execute("UPDATE money_credits SET title=?,kind=?,balance=?,updated=?,revision=revision+1 WHERE id=?",
                   (*fields, stamp, identity))
    return record(db.execute("SELECT * FROM money_credits WHERE id=?", (identity,)).fetchone())
