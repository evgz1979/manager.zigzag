"""Shared annual goals and monthly tasks."""
import time

import local_metadata
from calendar_events import CalendarEvents
from orders import OrderConflict


# Подготавливает общую таблицу целей и задач с историей SQLite.
# Месяц 0 обозначает годовую цель, остальные месяцы могут ссылаться на её UUID.
def schema(db):
    local_metadata.schema(db)
    db.execute("""CREATE TABLE IF NOT EXISTS yearly_plan (
        id TEXT PRIMARY KEY, revision INTEGER NOT NULL, year INTEGER NOT NULL, month INTEGER NOT NULL,
        title TEXT NOT NULL, goal_id TEXT REFERENCES yearly_plan(id), completed INTEGER NOT NULL,
        deleted INTEGER NOT NULL, created REAL NOT NULL, updated REAL NOT NULL)""")
    db.execute("CREATE INDEX IF NOT EXISTS yearly_plan_period ON yearly_plan(year,deleted,month,created,id)")
    local_metadata.audit(db, "yearly_plan")


# Проверяет год и возвращает целое число для запроса к плану.
# Допускает целое значение JSON или строковое представление из URL.
def plan_year(value):
    if isinstance(value, str) and value.isascii() and value.isdecimal() and len(value) <= 4:
        value = int(value)
    if type(value) is not int or not 1 <= value <= 9999:
        raise ValueError("Укажи год плана")
    return value


# Собирает актуальный план выбранного года на открытом соединении.
# Возвращает цели и задачи в порядке месяца, затем создания.
def entries(db, year):
    return [dict(row) for row in db.execute(
        "SELECT * FROM yearly_plan WHERE year=? AND deleted=0 ORDER BY month,created,id", (year,))]


# Загружает план года для плавающей панели.
# Возвращает только действующие строки из общей SQLite.
def listed(store, year):
    year = plan_year(year)
    with store.connect() as db:
        schema(db)
        return entries(db, year)


# Сохраняет цель или задачу и возвращает актуальный план года.
# Проверяет UUID, версию и ссылку на цель; при её удалении отвязывает задачи в той же транзакции.
def save(store, payload):
    try:
        identity, revision = CalendarEvents.identity(payload)
    except ValueError:
        raise ValueError("Укажи идентификатор и версию записи плана") from None
    year = plan_year(payload.get("year"))
    month, title, goal, completed, deleted = (payload.get(key) for key in (
        "month", "title", "goal_id", "completed", "deleted"))
    if type(month) is not int or not 0 <= month <= 12:
        raise ValueError("Укажи месяц задачи или выбери годовую цель")
    if not isinstance(title, str) or not title.strip() or len(title) > 1000 or any(ord(char) < 32 for char in title):
        raise ValueError("Укажи название одной строкой до 1000 символов")
    if type(completed) is not bool or type(deleted) is not bool:
        raise ValueError("Некорректное состояние записи плана")
    if goal is not None and (month == 0 or not isinstance(goal, str)):
        raise ValueError("Привязать к цели можно только задачу месяца")
    with store.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        schema(db)
        row = db.execute("SELECT * FROM yearly_plan WHERE id=?", (identity,)).fetchone()
        fields = (title.strip(), goal, int(completed), int(deleted))
        if row is not None:
            if (row["year"], row["month"]) != (year, month):
                raise OrderConflict("Эта запись относится к другому периоду")
            if deleted:
                fields = (row["title"], row["goal_id"], row["completed"], 1)
            if fields == tuple(row[key] for key in ("title", "goal_id", "completed", "deleted")) and revision in (row["revision"], row["revision"] - 1):
                return entries(db, year)
            if row["deleted"] or row["revision"] != revision:
                raise OrderConflict("Запись изменилась в другом окне")
        elif revision != 0 or deleted:
            raise OrderConflict("Запись плана больше недоступна")
        if not deleted and goal is not None and not db.execute(
                "SELECT 1 FROM yearly_plan WHERE id=? AND year=? AND month=0 AND deleted=0", (goal, year)).fetchone():
            raise OrderConflict("Эта годовая цель больше недоступна")
        stamp = time.time()
        if row is None:
            db.execute("""INSERT INTO yearly_plan
                (id,revision,year,month,title,goal_id,completed,deleted,created,updated) VALUES (?,1,?,?,?,?,?,?,?,?)""",
                       (identity, year, month, *fields, stamp, stamp))
        else:
            db.execute("""UPDATE yearly_plan SET title=?,goal_id=?,completed=?,deleted=?,updated=?,revision=revision+1
                WHERE id=?""", (*fields, stamp, identity))
            if month == 0 and deleted:
                db.execute("""UPDATE yearly_plan SET goal_id=NULL,updated=?,revision=revision+1
                    WHERE goal_id=? AND deleted=0""", (stamp, identity))
        return entries(db, year)
