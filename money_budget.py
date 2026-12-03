"""Monthly budget entries shared by the two views of the money overview."""
import time
from datetime import date
from decimal import Decimal

import local_metadata
from calendar_events import CalendarEvents
from invoices import decimal
from orders import OrderConflict


# Подготавливает таблицу строк бюджета и общие триггеры истории SQLite.
# Хранит месяц отдельно от UUID, сумму в копейках и удаление как отметку.
def schema(db):
    local_metadata.schema(db)
    db.execute("""CREATE TABLE IF NOT EXISTS money_budget (
        id TEXT PRIMARY KEY, revision INTEGER NOT NULL, month TEXT NOT NULL,
        title TEXT NOT NULL, amount INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
        created REAL NOT NULL, updated REAL NOT NULL)""")
    local_metadata.audit(db, "money_budget")


# Читает строки бюджета для финансовой сводки.
# Возвращает текущие неудалённые строки по месяцу и порядку создания.
def listed(store):
    with store.connect() as db:
        schema(db)
        return [dict(row) for row in db.execute(
            "SELECT * FROM money_budget WHERE deleted=0 ORDER BY month,created,id")]


# Создаёт, редактирует или удаляет строку бюджета месяца.
# Проверяет UUID и ревизию в транзакции, совпадающий повтор возвращает сохранённую строку.
def save(store, payload):
    try:
        identity, revision = CalendarEvents.identity(payload)
    except ValueError as error:
        raise ValueError("Укажи идентификатор и версию строки бюджета") from error
    month, title, deleted = (payload.get(key) for key in ("month", "title", "deleted"))
    try:
        if not isinstance(month, str) or date.fromisoformat(month + "-01").isoformat()[:7] != month:
            raise ValueError()
    except ValueError:
        raise ValueError("Укажи месяц бюджета") from None
    if not isinstance(title, str) or not title.strip() or len(title) > 250 or any(ord(char) < 32 for char in title):
        raise ValueError("Укажи название одной строкой до 250 символов")
    if type(deleted) is not bool:
        raise ValueError("Некорректный признак удаления строки бюджета")
    value = payload.get("amount")
    if isinstance(value, str):
        value = value.replace("−", "-")
    maximum = Decimal("999999999.99")
    amount = int(decimal(value, "Сумма", 2, maximum, minimum=-maximum) * 100)
    fields = (title.strip(), amount, int(deleted))
    with store.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        schema(db)
        row = db.execute("SELECT * FROM money_budget WHERE id=?", (identity,)).fetchone()
        stamp = time.time()
        if row is None:
            if revision != 0 or deleted:
                raise OrderConflict("Строка бюджета больше недоступна")
            db.execute("INSERT INTO money_budget (id,revision,month,title,amount,deleted,created,updated) VALUES (?,1,?,?,?,?,?,?)",
                       (identity, month, *fields, stamp, stamp))
        else:
            if row["month"] != month:
                raise OrderConflict("Строка бюджета относится к другому месяцу")
            if deleted:
                fields = (row["title"], row["amount"], 1)
            if (row["title"], row["amount"], row["deleted"]) == fields and revision in (row["revision"], row["revision"] - 1):
                return dict(row)
            if row["deleted"] or revision != row["revision"]:
                raise OrderConflict("Строка бюджета изменилась в другом окне. Открой её заново.")
            db.execute("UPDATE money_budget SET title=?,amount=?,deleted=?,updated=?,revision=revision+1 WHERE id=?",
                       (*fields, stamp, identity))
        return dict(db.execute("SELECT * FROM money_budget WHERE id=?", (identity,)).fetchone())
