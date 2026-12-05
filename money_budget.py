"""Monthly budget entries shared by the two views of the money overview."""
import json
import time
from calendar import monthrange
from datetime import date, timedelta
from decimal import Decimal

import local_metadata
import money_credits
import order_calendar
from calendar_events import CalendarEvents
from invoices import decimal
from orders import OrderConflict


BUDGET_FIELDS = {"category", "payment_date", "repeat", "completed_dates", "occurrence_overrides", "credit_id", "scenario"}
PLAN_SCENARIOS = ("pessimistic", "optimistic")
OCCURRENCE_ACTIONS = {"is_completed", "is_important", "is_trip", "is_inactive", "is_notified", "is_carryover", "days", "deleted"}


# Перечисляет доступные поля таблицы бюджета.
# Возвращает пустое множество для новой базы.
def budget_columns(db):
    return {row[1] for row in db.execute("PRAGMA table_info(money_budget)")}


# Подготавливает таблицу строк бюджета и обновляет триггеры истории SQLite.
# Добавляет недостающие поля и распределяет прежние планы без изменения их ревизий и истории.
def schema(db):
    money_credits.schema(db)
    db.execute("""CREATE TABLE IF NOT EXISTS money_budget (
        id TEXT PRIMARY KEY, revision INTEGER NOT NULL, month TEXT NOT NULL,
        title TEXT NOT NULL, amount INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
        created REAL NOT NULL, updated REAL NOT NULL,
        category TEXT NOT NULL DEFAULT 'plan' CHECK (category IN ('plan', 'regular')),
        payment_date TEXT NOT NULL DEFAULT '', repeat TEXT NOT NULL DEFAULT '' CHECK (repeat IN ('', 'monthly')),
        completed_dates TEXT NOT NULL DEFAULT '[]', occurrence_overrides TEXT NOT NULL DEFAULT '{}',
        credit_id TEXT NOT NULL DEFAULT '',
        scenario TEXT NOT NULL DEFAULT '' CHECK (scenario IN ('', 'pessimistic', 'optimistic')))""")
    columns = budget_columns(db)
    if "category" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN category TEXT NOT NULL DEFAULT 'plan' CHECK (category IN ('plan', 'regular'))")
    if "payment_date" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN payment_date TEXT NOT NULL DEFAULT ''")
    if "repeat" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN repeat TEXT NOT NULL DEFAULT '' CHECK (repeat IN ('', 'monthly'))")
    if "completed_dates" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN completed_dates TEXT NOT NULL DEFAULT '[]'")
    if "occurrence_overrides" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN occurrence_overrides TEXT NOT NULL DEFAULT '{}'")
    if "credit_id" not in columns:
        db.execute("ALTER TABLE money_budget ADD COLUMN credit_id TEXT NOT NULL DEFAULT ''")
    if "scenario" not in columns:
        db.execute("""ALTER TABLE money_budget ADD COLUMN scenario TEXT NOT NULL DEFAULT ''
                       CHECK (scenario IN ('', 'pessimistic', 'optimistic'))""")
    if not BUDGET_FIELDS <= columns:
        for event in ("UPDATE", "DELETE"):
            db.execute("DROP TRIGGER IF EXISTS metadata_audit_money_budget_" + event)
    if "scenario" not in columns:
        db.execute("""UPDATE money_budget SET scenario=CASE WHEN amount < 0 THEN 'pessimistic' ELSE 'optimistic' END
                       WHERE category='plan'""")
    local_metadata.audit(db, "money_budget")


# Подготавливает старую таблицу при первом чтении.
# Блокировка нужна только при добавлении полей или первом создании таблицы.
def prepare_read(db):
    if not BUDGET_FIELDS <= budget_columns(db):
        db.execute("BEGIN IMMEDIATE")
        schema(db)


# Выбирает исходный сценарий для записи без явно заданного сценария.
# Прежние планы распределяются по знаку, регулярные платежи находятся вне сценариев.
def default_scenario(amount, category):
    if category != "plan":
        return ""
    return "pessimistic" if amount < 0 else "optimistic"


# Преобразует строку бюджета в формат API.
# Декодирует отметки и определяет сценарий для планов, созданных прежней версией после отката.
def record(row):
    return {**dict(row), "scenario": row["scenario"] or default_scenario(row["amount"], row["category"]),
            "completed_dates": json.loads(row["completed_dates"]),
            "occurrence_overrides": json.loads(row["occurrence_overrides"])}


# Читает кредиты и строки бюджета для финансовой сводки.
# Один снимок SQLite согласует активные кредиты со ссылками регулярных платежей.
def snapshot(store):
    with store.connect() as db:
        prepare_read(db)
        if not db.in_transaction:
            db.execute("BEGIN")
        return {
            "money_credits": money_credits.listed(db),
            "money_budget": [record(row) for row in db.execute(
                "SELECT * FROM money_budget WHERE deleted=0 ORDER BY month,created,id")],
        }


# Отвязывает активные платежи при удалении кредита или читает результат исходного удаления.
# В той же транзакции сохраняет расписания, отметки и историю каждой строки.
def detach_credit_payments(db, identity, stamp, detached=None):
    if detached is None:
        identities = [row["id"] for row in db.execute(
            "SELECT id FROM money_budget WHERE credit_id=? AND deleted=0 ORDER BY month,created,id", (identity,))]
        db.execute("UPDATE money_budget SET credit_id='',updated=?,revision=revision+1 WHERE credit_id=? AND deleted=0",
                   (stamp, identity))
        detached = json.dumps(identities)
    return [record(row) for row in db.execute(
        "SELECT * FROM money_budget WHERE deleted=0 AND id IN (SELECT value FROM json_each(?)) ORDER BY month,created,id",
        (detached,))]


# Сохраняет запись блока «Кредитные».
# Остаток меняется вручную, а удаление отвязывает регулярные платежи в той же транзакции.
def save_credit(store, payload):
    with store.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        schema(db)
        return money_credits.save(db, payload, time.time(), detach_credit_payments)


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


# Проверяет единственное действие над показом и вычисляет дату переноса.
# Отметки принимают только boolean, перенос — допустимый сдвиг дневного платежа.
def occurrence_change(payload, day):
    actions = OCCURRENCE_ACTIONS & payload.keys()
    if len(actions) != 1 or payload.get("period", "day") != "day":
        raise ValueError("Выбери одно действие для даты регулярного платежа")
    field = actions.pop()
    value = payload[field]
    if field == "days":
        if type(value) is not int or value not in {-7, -1, 1, 2, 3, 4, 5, 6, 7}:
            raise ValueError("Дневной платёж можно сдвинуть на 1–7 дней вперёд, день или неделю назад")
        try:
            return "date", (date.fromisoformat(day) + timedelta(days=value)).isoformat()
        except OverflowError:
            raise ValueError("Дата переноса выходит за допустимый диапазон") from None
    if type(value) is not bool:
        raise ValueError("Укажи логическое состояние отметки дневного платежа")
    return field, value


# Сохраняет действие только для указанного показа регулярного платежа.
# Проверяет исходную и отображаемую даты, ревизию серии и сохраняет историю изменений.
def set_occurrence(store, payload):
    identity, revision = CalendarEvents.identity(payload)
    scheduled = order_calendar.validate_date(payload.get("occurrence_date"))
    day = order_calendar.validate_date(payload.get("date"))
    field, value = occurrence_change(payload, day)
    with store.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        schema(db)
        row = db.execute("SELECT * FROM money_budget WHERE id=? AND deleted=0", (identity,)).fetchone()
        if row is None or occurrence_date(dict(row), scheduled[:7]) != scheduled:
            raise OrderConflict("Платёж изменился. Открой его на актуальную дату")
        current = record(row)
        overrides = current["occurrence_overrides"]
        occurrence = overrides.get(scheduled, {})
        if day != occurrence.get("date", scheduled):
            raise OrderConflict("Дата платежа изменилась. Открой его заново")
        if occurrence.get("deleted") and field != "deleted":
            raise OrderConflict("Платёж удалён. Восстанови его перед изменением")
        completed = set(current["completed_dates"])
        default = scheduled if field == "date" else False
        previous = scheduled in completed if field == "is_completed" else occurrence.get(field, default)
        if previous == value and revision in (row["revision"], row["revision"] - 1):
            return current
        if revision != row["revision"]:
            raise OrderConflict("Платёж изменился в другом окне. Открой его заново")
        if field == "is_completed":
            if value:
                completed.add(scheduled)
            else:
                completed.discard(scheduled)
        else:
            if value == default:
                occurrence.pop(field, None)
            else:
                occurrence[field] = value
            if occurrence:
                overrides[scheduled] = occurrence
            else:
                overrides.pop(scheduled, None)
        db.execute("UPDATE money_budget SET completed_dates=?,occurrence_overrides=?,updated=?,revision=revision+1 WHERE id=?",
                   (json.dumps(sorted(completed)), json.dumps(overrides, sort_keys=True), time.time(), identity))
        return record(db.execute("SELECT * FROM money_budget WHERE id=?", (identity,)).fetchone())


# Отмечает выполнение по прежнему запросу с одной исходной датой.
# Действует на немодифицированную дату показа и использует общие правила сохранения.
def set_completed(store, payload):
    fields = ("id", "revision", "date", "period", "is_completed")
    request = {key: payload[key] for key in fields if key in payload}
    return set_occurrence(store, {**request, "occurrence_date": payload.get("date")})


# Создаёт, редактирует или удаляет строку бюджета месяца.
# Проверяет UUID, ревизию, раздел и сценарий в транзакции. Допускает совпадающий повтор записи.
def save(store, payload):
    try:
        identity, revision = CalendarEvents.identity(payload)
    except ValueError as error:
        raise ValueError("Укажи идентификатор и версию строки бюджета") from error
    month, title, deleted = (payload.get(key) for key in ("month", "title", "deleted"))
    category = payload.get("category")
    if "category" in payload and category not in ("plan", "regular"):
        raise ValueError("Выбери раздел «План» или «Регулярные»")
    scenario = payload.get("scenario")
    if "scenario" in payload and scenario not in ("", *PLAN_SCENARIOS):
        raise ValueError("Выбери сценарий плана")
    payment_date, repeat = (payload.get(key) for key in ("payment_date", "repeat"))
    credit_id = payload.get("credit_id", "")
    if credit_id != "":
        try:
            CalendarEvents.identity({"id": credit_id, "revision": 0})
        except ValueError as error:
            raise ValueError("Выбери кредит из блока «Кредитные»") from error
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
        original_scenario = (row["scenario"] or default_scenario(row["amount"], category)) if row is not None else ""
        if scenario is None:
            scenario = original_scenario if row is not None else default_scenario(amount, category)
        if scenario not in (PLAN_SCENARIOS if category == "plan" else ("",)):
            raise ValueError("Пессимистичный и оптимистичный сценарии доступны только для плана" if category == "regular"
                             else "Выбери сценарий плана")
        scheduled = payment_date if payment_date is not None else row["payment_date"] if row is not None else ""
        interval = repeat if repeat is not None else row["repeat"] if row is not None else ""
        credit = row["credit_id"] if row is not None and "credit_id" not in payload else credit_id
        if category == "plan" and (scheduled or interval):
            raise ValueError("Дата платежа и повторение доступны в разделе «Регулярные»")
        if interval and not scheduled:
            raise ValueError("Для повторения укажи дату первого платежа")
        if scheduled and scheduled[:7] != month:
            raise ValueError("Месяц должен совпадать с датой платежа")
        if not deleted and credit:
            if category != "regular" or amount >= 0:
                raise ValueError("К кредиту можно привязать только регулярный расход")
            money_credits.require_active(db, credit)
        fields = (month, title.strip(), amount, int(deleted), scheduled, interval, credit, scenario)
        if row is None:
            if revision != 0 or deleted:
                raise OrderConflict("Строка бюджета больше недоступна")
            db.execute("""INSERT INTO money_budget (id,revision,month,title,amount,deleted,payment_date,repeat,credit_id,scenario,created,updated,category)
                       VALUES (?,1,?,?,?,?,?,?,?,?,?,?,?)""", (identity, *fields, stamp, stamp, category))
        else:
            if row["month"] != month and (category != "regular" or payment_date is None or deleted):
                raise OrderConflict("Строка бюджета относится к другому месяцу")
            previous = tuple(row[key] for key in ("month", "title", "amount", "deleted", "payment_date", "repeat", "credit_id"))
            previous = (*previous, original_scenario)
            if deleted:
                fields = (*previous[:3], 1, *previous[4:])
            if previous == fields and revision in (row["revision"], row["revision"] - 1):
                return record(row)
            if row["deleted"] or revision != row["revision"]:
                raise OrderConflict("Строка бюджета изменилась в другом окне. Открой её заново.")
            db.execute("UPDATE money_budget SET month=?,title=?,amount=?,deleted=?,payment_date=?,repeat=?,credit_id=?,scenario=?,updated=?,revision=revision+1 WHERE id=?",
                       (*fields, stamp, identity))
        return record(db.execute("SELECT * FROM money_budget WHERE id=?", (identity,)).fetchone())
