"""Monthly budget entries shared by the two views of the money overview."""
import json
import time
from calendar import monthrange
from datetime import date
from decimal import Decimal

import local_metadata
import order_calendar
from calendar_events import CalendarEvents
from invoices import decimal
from orders import OrderConflict


# Перечисляет доступные поля таблицы бюджета.
# Возвращает пустое множество для новой базы.
def budget_columns(db):
    return {row[1] for row in db.execute("PRAGMA table_info(money_budget)")}


# Подготавливает таблицу строк бюджета и обновляет триггеры истории SQLite.
# Сохраняет прежние строки и историю, добавляя поля расписания в транзакции.
def schema(db):
    local_metadata.schema(db)
    db.execute("""CREATE TABLE IF NOT EXISTS money_budget (
        id TEXT PRIMARY KEY, revision INTEGER NOT NULL, month TEXT NOT NULL,
        title TEXT NOT NULL, amount INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
        created REAL NOT NULL, updated REAL NOT NULL,
        category TEXT NOT NULL DEFAULT 'plan' CHECK (category IN ('plan', 'regular')),
        payment_date TEXT NOT NULL DEFAULT '', repeat TEXT NOT NULL DEFAULT '' CHECK (repeat IN ('', 'monthly')),
        completed_dates TEXT NOT NULL DEFAULT '[]')""")
    columns = budget_columns(db)
    if "category" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN category TEXT NOT NULL DEFAULT 'plan' CHECK (category IN ('plan', 'regular'))")
    if "payment_date" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN payment_date TEXT NOT NULL DEFAULT ''")
    if "repeat" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN repeat TEXT NOT NULL DEFAULT '' CHECK (repeat IN ('', 'monthly'))")
    if "completed_dates" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN completed_dates TEXT NOT NULL DEFAULT '[]'")
    if not {"category", "payment_date", "repeat", "completed_dates"} <= columns:
        for event in ("UPDATE", "DELETE"):
            db.execute("DROP TRIGGER IF EXISTS metadata_audit_money_budget_" + event)
    local_metadata.audit(db, "money_budget")


# Подготавливает старую таблицу при первом чтении.
# Блокировка нужна только при добавлении полей или первом создании таблицы.
def prepare_read(db):
    if not {"category", "payment_date", "repeat", "completed_dates"} <= budget_columns(db):
        db.execute("BEGIN IMMEDIATE")
        schema(db)


# Преобразует строку бюджета в формат API.
# Возвращает даты выполнения списком, остальные значения сохраняет как в SQLite.
def record(row):
    return {**dict(row), "completed_dates": json.loads(row["completed_dates"])}


# Читает строки бюджета для финансовой сводки.
# Возвращает неудалённые строки с разделами по месяцу и порядку создания.
def listed(store):
    with store.connect() as db:
        prepare_read(db)
        return [record(row) for row in db.execute(
            "SELECT * FROM money_budget WHERE deleted=0 ORDER BY month,created,id")]


# Читает актуальную строку бюджета для её редактора.
# Проверяет UUID и возвращает 404 для удалённой или отсутствующей строки.
def read(store, identity):
    CalendarEvents.identity({"id": identity, "revision": 0})
    with store.connect() as db:
        prepare_read(db)
        row = db.execute("SELECT * FROM money_budget WHERE id=? AND deleted=0", (identity,)).fetchone()
        if row is None:
            raise FileNotFoundError("Строка бюджета больше недоступна")
        return record(row)


# Вычисляет дату регулярного платежа в запрошенном месяце.
# Месячный повтор сохраняет номер дня, сокращая его до последнего дня короткого месяца.
def occurrence_date(row, month):
    payment_date = row.get("payment_date")
    if row.get("category") != "regular" or not payment_date:
        return None
    first = payment_date[:7]
    if month == first:
        return payment_date
    if row.get("repeat") != "monthly" or month < first:
        return None
    year, number = map(int, month.split("-"))
    return f"{month}-{min(int(payment_date[8:]), monthrange(year, number)[1]):02d}"


# Отмечает или снимает выполнение отдельного показа регулярного платежа.
# Дата должна входить в действующее расписание, ревизия и история принадлежат строке серии.
def set_completed(store, payload):
    identity, revision = CalendarEvents.identity(payload)
    day = order_calendar.validate_date(payload.get("date"))
    enabled = payload.get("is_completed")
    if type(enabled) is not bool or payload.get("period", "day") != "day":
        raise ValueError("Укажи состояние отметки дневного платежа")
    with store.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        schema(db)
        row = db.execute("SELECT * FROM money_budget WHERE id=? AND deleted=0", (identity,)).fetchone()
        if row is None or occurrence_date(dict(row), day[:7]) != day:
            raise OrderConflict("Платёж изменился. Открой его на актуальную дату")
        current = record(row)
        completed = set(current["completed_dates"])
        if (day in completed) == enabled and revision in (row["revision"], row["revision"] - 1):
            return current
        if revision != row["revision"]:
            raise OrderConflict("Платёж изменился в другом окне. Повтори отметку")
        if enabled:
            completed.add(day)
        else:
            completed.discard(day)
        db.execute("UPDATE money_budget SET completed_dates=?,updated=?,revision=revision+1 WHERE id=?",
                   (json.dumps(sorted(completed)), time.time(), identity))
        return record(db.execute("SELECT * FROM money_budget WHERE id=?", (identity,)).fetchone())


# Создаёт, редактирует или удаляет строку бюджета месяца.
# Проверяет UUID, ревизию и раздел в транзакции. Допускает совпадающий повтор записи.
def save(store, payload):
    try:
        identity, revision = CalendarEvents.identity(payload)
    except ValueError as error:
        raise ValueError("Укажи идентификатор и версию строки бюджета") from error
    month, title, deleted = (payload.get(key) for key in ("month", "title", "deleted"))
    category = payload.get("category")
    if "category" in payload and category not in ("plan", "regular"):
        raise ValueError("Выбери раздел «План» или «Регулярные»")
    payment_date, repeat = (payload.get(key) for key in ("payment_date", "repeat"))
    if "payment_date" in payload and payment_date != "":
        try:
            if not isinstance(payment_date, str) or date.fromisoformat(payment_date).isoformat() != payment_date:
                raise ValueError()
        except ValueError:
            raise ValueError("Укажи дату регулярного платежа") from None
    if "repeat" in payload and repeat not in ("", "monthly"):
        raise ValueError("Выбери повторение регулярного платежа")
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
    with store.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        schema(db)
        row = db.execute("SELECT * FROM money_budget WHERE id=?", (identity,)).fetchone()
        stamp = time.time()
        if row is not None and category is not None and row["category"] != category:
            raise OrderConflict("Строка бюджета относится к другому разделу")
        category = row["category"] if row is not None else category or "plan"
        scheduled = payment_date if payment_date is not None else row["payment_date"] if row is not None else ""
        interval = repeat if repeat is not None else row["repeat"] if row is not None else ""
        if category == "plan" and (scheduled or interval):
            raise ValueError("Дата платежа и повторение доступны в разделе «Регулярные»")
        if interval and not scheduled:
            raise ValueError("Для повторения укажи дату первого платежа")
        if scheduled and scheduled[:7] != month:
            raise ValueError("Месяц должен совпадать с датой платежа")
        fields = (month, title.strip(), amount, int(deleted), scheduled, interval)
        if row is None:
            if revision != 0 or deleted:
                raise OrderConflict("Строка бюджета больше недоступна")
            db.execute("""INSERT INTO money_budget (id,revision,month,title,amount,deleted,payment_date,repeat,created,updated,category)
                       VALUES (?,1,?,?,?,?,?,?,?,?,?)""", (identity, *fields, stamp, stamp, category))
        else:
            if row["month"] != month and (category != "regular" or payment_date is None or deleted):
                raise OrderConflict("Строка бюджета относится к другому месяцу")
            previous = tuple(row[key] for key in ("month", "title", "amount", "deleted", "payment_date", "repeat"))
            if deleted:
                fields = (*previous[:3], 1, *previous[4:])
            if previous == fields and revision in (row["revision"], row["revision"] - 1):
                return record(row)
            if row["deleted"] or revision != row["revision"]:
                raise OrderConflict("Строка бюджета изменилась в другом окне. Открой её заново.")
            db.execute("UPDATE money_budget SET month=?,title=?,amount=?,deleted=?,payment_date=?,repeat=?,updated=?,revision=revision+1 WHERE id=?",
                       (*fields, stamp, identity))
        return record(db.execute("SELECT * FROM money_budget WHERE id=?", (identity,)).fetchone())
