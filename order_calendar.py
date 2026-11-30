"""Per-order calendar entries, independent of weekly deadline marks."""
import json
import re
from datetime import date, timedelta

import order_deadlines

BLOCK = "События календаря"
WEEK_BLOCK = "События календаря на неделю"
MAX_EVENTS = 5200
WEEKLY_EVENTS_UNIFIED_VERSION = 1
CALENDAR_RELEVANCE_VERSION = 1
INACTIVE_BLOCK = "Неактуальные события календаря"
CALENDAR_COMPLETION_VERSION = 1
COMPLETED_BLOCK = "Выполненные события календаря"
CALENDAR_TRIP_VERSION = 1
TRIP_BLOCK = "Выезды календаря"
CALENDAR_WATCH_TODOS_VERSION = 1
WATCH_TODOS_BLOCK = "Смотри ту-ду календаря"
CALENDAR_IMPORTANT_VERSION = 1
IMPORTANT_BLOCK = "Важные события календаря"
ORDER_CALENDAR_COLORS_VERSION = 1
COLORS_BLOCK = "Цвета событий календаря"
COLORS = {"gray", "red", "orange", "yellow", "green", "blue", "purple"}


# Выбирает имя блока карточки для дневных или недельных событий.
# При недопустимом состоянии возбуждает ValueError.
def block_name(period):
    if period not in ("day", "week"):
        raise ValueError("Некорректный период события")
    return WEEK_BLOCK if period == "week" else BLOCK


# Проверяет ключ события с учётом выбранного периода.
# При недопустимом состоянии возбуждает ValueError.
def validate_key(value, period):
    value = validate_date(value)
    if period == "week" and date.fromisoformat(value).weekday() != 0:
        raise ValueError("Событие на неделю должно быть привязано к дате понедельника")
    return value


# Проверяет реальную календарную дату и канонический формат ключа.
# При недопустимом состоянии возбуждает ValueError.
def validate_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("Укажи дату события в формате ГГГГ-ММ-ДД")
    try:
        date.fromisoformat(value)
    except ValueError:
        raise ValueError("Некорректная дата события") from None
    return value


# Проверяет длину и допустимость текста события.
# При недопустимом состоянии возбуждает ValueError.
def validate_text(value):
    if not isinstance(value, str) or len(value) > 1000 or any(char in value for char in "\r\n\0"):
        raise ValueError("Событие — одна строка до 1000 символов")
    if value and not value.strip():
        raise ValueError("Введи название события")
    return value


# Разбирает строгий JSON-блок календарных текстов выбранного периода.
# Разбирает JSON; вызывающий код должен учитывать ошибки или неизвестный формат.
def _read(blocks, period="day"):
    block = block_name(period)
    if block not in blocks:
        return {}
    try:
        value = json.loads(blocks[block])
        if not isinstance(value, dict) or set(value) != {"version", "events"} or type(value["version"]) is not int or value["version"] != 1:
            return None
        events = value["events"]
        if not isinstance(events, dict) or len(events) > MAX_EVENTS:
            return None
        for day, text in events.items():
            validate_key(day, period)
            if not validate_text(text):
                return None
        return events
    except (ValueError, TypeError):
        return None


# Объединяет известные прежние недельные записи без подмены разных текстов.
# При недопустимом состоянии возбуждает ValueError.
def unify_weekly_blocks(blocks):
    """Convert known legacy comments without overwriting different texts."""
    if order_deadlines.COMMENTS_BLOCK not in blocks:
        return blocks
    old = order_deadlines.read_legacy_comments(blocks)
    events = _read(blocks, "week")
    if old is None or events is None:
        raise ValueError("Недельные события или прежние комментарии имеют неизвестный формат. Данные оставлены без изменений")
    merged = dict(events)
    for week, text in old.items():
        if not text.strip():
            continue
        if week in merged and merged[week] != text:
            raise ValueError("На неделю " + week + " сохранены разные тексты комментария и события. Оба оставлены без изменений")
        merged[week] = text
    if len(merged) > MAX_EVENTS:
        raise ValueError("Сохранено слишком много недельных событий")
    result = {**blocks, WEEK_BLOCK: json.dumps({"version": 1, "events": merged}, ensure_ascii=False)}
    result.pop(order_deadlines.COMMENTS_BLOCK)
    return result


# Нормализует известные недельные блоки при первоначальном импорте.
# Возвращает `unify_weekly_blocks(blocks)`; либо `blocks`.
def normalize_weekly_blocks(blocks):
    """New imports convert known data; unknown legacy blocks remain intact."""
    try:
        return unify_weekly_blocks(blocks)
    except ValueError:
        return blocks


# Читает дневные или недельные события из дополнительных блоков заказа.
# Возвращает `None`; либо `_read(blocks, period)`.
def read(blocks, period="day"):
    if period == "week":
        try:
            blocks = unify_weekly_blocks(blocks)
        except ValueError:
            return None
    return _read(blocks, period)


# Читает независимые отметки неактуальности дневных и недельных событий.
# Возвращает `_read_flags(blocks, INACTIVE_BLOCK)`.
def read_inactive(blocks):
    return _read_flags(blocks, INACTIVE_BLOCK)


# Читает независимые отметки выполнения дневных и недельных событий.
# Возвращает `_read_flags(blocks, COMPLETED_BLOCK)`.
def read_completed(blocks):
    return _read_flags(blocks, COMPLETED_BLOCK)


# Читает независимые отметки выездов дневных и недельных событий.
# Возвращает `_read_flags(blocks, TRIP_BLOCK)`.
def read_trip(blocks):
    return _read_flags(blocks, TRIP_BLOCK)


# Читает независимые отметки показа задач у событий заказа.
# Возвращает `_read_flags(blocks, WATCH_TODOS_BLOCK)`.
def read_watch_todos(blocks):
    return _read_flags(blocks, WATCH_TODOS_BLOCK)


# Читает отметки важности дневных и недельных событий заказа.
# Пустой блок даёт пустые массивы, неизвестный формат даёт None.
def read_important(blocks):
    return _read_flags(blocks, IMPORTANT_BLOCK)


# Разбирает строгие массивы независимых отметок календаря.
# Разбирает JSON; вызывающий код должен учитывать ошибки или неизвестный формат.
def _read_flags(blocks, block):
    if block not in blocks:
        return {"day": [], "week": []}
    try:
        value = json.loads(blocks[block])
        if not isinstance(value, dict) or set(value) != {"version", "day", "week"} or type(value["version"]) is not int or value["version"] != 1:
            return None
        for period in ("day", "week"):
            days = value[period]
            if not isinstance(days, list) or len(days) > MAX_EVENTS or [validate_key(day, period) for day in days] != sorted(set(days)):
                return None
        return {period: value[period] for period in ("day", "week")}
    except (ValueError, TypeError):
        return None


# Читает или сериализует строгий блок индивидуальных цветов событий.
# Разбирает JSON; вызывающий код должен учитывать ошибки или неизвестный формат.
def read_colors(blocks):
    if COLORS_BLOCK not in blocks:
        return {"day": {}, "week": {}}
    try:
        value = json.loads(blocks[COLORS_BLOCK])
        if not isinstance(value, dict) or set(value) != {"version", "day", "week"} or type(value["version"]) is not int or value["version"] != 1:
            return None
        for period in ("day", "week"):
            entries = value[period]
            if not isinstance(entries, dict) or len(entries) > MAX_EVENTS:
                return None
            for day, color in entries.items():
                validate_key(day, period)
                if not isinstance(color, str) or color not in COLORS:
                    return None
        return {period: value[period] for period in ("day", "week")}
    except (ValueError, TypeError):
        return None


# Читает или сериализует строгий блок индивидуальных цветов событий.
# Возвращает `{**blocks, COLORS_BLOCK: json.dumps({'version': 1, **colors, period: entries}, ensure_ascii=False)}`.
def _write_colors(blocks, colors, period, entries):
    return {**blocks, COLORS_BLOCK: json.dumps({"version": 1, **colors, period: entries}, ensure_ascii=False)}


# Меняет выбранный цвет события, сохраняя остальные признаки.
# При недопустимом состоянии возбуждает ValueError.
def set_color(blocks, day, color, period="day"):
    block_name(period)
    day = validate_key(day, period)
    if not isinstance(color, str) or color not in COLORS:
        raise ValueError("Выбери цвет события")
    colors, events = read_colors(blocks), read(blocks, period)
    if colors is None or events is None:
        raise ValueError("Формат события или цветов неизвестен. Данные сохранены без изменений")
    if day not in events:
        raise ValueError("Событие на этой дате отсутствует. Обнови календарь")
    entries = {**colors[period], day: color}
    if len(entries) > MAX_EVENTS:
        raise ValueError("Сохранено слишком много цветов событий")
    return _write_colors(blocks, colors, period, entries)


# Записывает использование версионного контракта актуальности календаря.
# Работает с таблицами metadata_settings.
def mark_relevance_contract(db):
    import local_metadata
    local_metadata.schema(db)
    db.execute("INSERT INTO metadata_settings VALUES ('calendar_event_relevance','1') ON CONFLICT(key) DO UPDATE SET value=excluded.value")


# Записывает использование версионного контракта выполнения календаря.
# Работает с таблицами metadata_settings.
def mark_completion_contract(db):
    import local_metadata
    local_metadata.schema(db)
    db.execute("INSERT INTO metadata_settings VALUES ('calendar_event_completion','1') ON CONFLICT(key) DO UPDATE SET value=excluded.value")


# Записывает использование версионного контракта выездов календаря.
# Работает с таблицами metadata_settings.
def mark_trip_contract(db):
    import local_metadata
    local_metadata.schema(db)
    db.execute("INSERT INTO metadata_settings VALUES ('calendar_event_trip','1') ON CONFLICT(key) DO UPDATE SET value=excluded.value")


# Обрабатывает общий контракт независимой отметки календаря.
# Записывает признак совместимости для отката в той же транзакции.
def mark_flag_contract(db, field):
    import calendar_layout
    {"is_completed": mark_completion_contract, "is_inactive": mark_relevance_contract,
     "is_trip": mark_trip_contract, "is_watch_todos": mark_watch_todos_contract, "is_important": mark_important_contract,
     "is_carryover": calendar_layout.mark_contract}[field](db)


# Записывает использование контракта показа задач календаря.
# Работает с таблицами metadata_settings.
def mark_watch_todos_contract(db):
    import local_metadata
    local_metadata.schema(db)
    db.execute("INSERT INTO metadata_settings VALUES ('calendar_watch_todos','1') ON CONFLICT(key) DO UPDATE SET value=excluded.value")


# Отмечает использование сохраняемой важности в базе.
# Маркер проверяется перед откатом к старому коду.
def mark_important_contract(db):
    import local_metadata
    local_metadata.schema(db)
    db.execute("INSERT OR IGNORE INTO metadata_settings VALUES ('calendar_event_important','1')")


# Меняет только отметку показа задач у события заказа.
# Передаёт проверку и запись общему обработчику отметок.
def set_watch_todos(blocks, day, marked, period="day"):
    return _set_event_mark(blocks, day, marked, period, WATCH_TODOS_BLOCK, "Смотри ту-ду")


# Меняет только отметку важности у события заказа.
# Записывает новую отметку только для существующего события известного формата.
def set_important(blocks, day, marked, period="day"):
    return _set_event_mark(blocks, day, marked, period, IMPORTANT_BLOCK, "Важно !")


# Записывает независимую отметку существующего события.
# Проверяет период, логическое значение и весь прежний блок отметок.
def _set_event_mark(blocks, day, marked, period, block, label):
    block_name(period)
    if period == "week":
        blocks = unify_weekly_blocks(blocks)
    day = validate_key(day, period)
    if type(marked) is not bool:
        raise ValueError(f'Укажи состояние отметки «{label}»')
    flags, events = _read_flags(blocks, block), read(blocks, period)
    if flags is None or events is None:
        raise ValueError(f'Формат события или отметок «{label}» неизвестен. Данные сохранены без изменений')
    if day not in events:
        raise ValueError('Событие на этой дате отсутствует. Обнови календарь')
    selected = set(flags[period])
    if marked:
        selected.add(day)
    else:
        selected.discard(day)
    if len(selected) > MAX_EVENTS:
        raise ValueError(f'Сохранено слишком много отметок «{label}»')
    return {**blocks, block: json.dumps({"version": 1, **flags, period: sorted(selected)}, ensure_ascii=False)}


# Меняет только независимую отметку выезда события.
# При недопустимом состоянии возбуждает ValueError.
def set_trip(blocks, day, trip, period="day"):
    block_name(period)
    if period == "week":
        blocks = unify_weekly_blocks(blocks)
    day = validate_key(day, period)
    if type(trip) is not bool:
        raise ValueError("Укажи состояние отметки «Выезд»")
    flags, events = read_trip(blocks), read(blocks, period)
    if flags is None or events is None:
        raise ValueError("Формат события или выездов неизвестен. Данные сохранены без изменений")
    if day not in events:
        raise ValueError("Событие на этой дате отсутствует. Обнови календарь")
    selected = set(flags[period])
    if trip:
        selected.add(day)
    else:
        selected.discard(day)
    if len(selected) > MAX_EVENTS:
        raise ValueError("Сохранено слишком много отметок выезда")
    return {**blocks, TRIP_BLOCK: json.dumps({"version": 1, **flags, period: sorted(selected)}, ensure_ascii=False)}


# Меняет только независимую отметку выполнения события.
# При недопустимом состоянии возбуждает ValueError.
def set_completed(blocks, day, completed, period="day"):
    block_name(period)
    if period == "week":
        blocks = unify_weekly_blocks(blocks)
    day = validate_key(day, period)
    if type(completed) is not bool:
        raise ValueError("Укажи состояние выполнения события")
    flags, events = read_completed(blocks), read(blocks, period)
    if flags is None or events is None:
        raise ValueError("Формат события или выполнения неизвестен. Данные сохранены без изменений")
    if day not in events:
        raise ValueError("Событие на этой дате отсутствует. Обнови календарь")
    selected = set(flags[period])
    if completed:
        selected.add(day)
    else:
        selected.discard(day)
    if len(selected) > MAX_EVENTS:
        raise ValueError("Сохранено слишком много отметок выполнения")
    return {**blocks, COMPLETED_BLOCK: json.dumps({"version": 1, **flags, period: sorted(selected)}, ensure_ascii=False)}


# Меняет только независимую отметку неактуальности события.
# При недопустимом состоянии возбуждает ValueError.
def set_inactive(blocks, day, inactive, period="day"):
    block_name(period)
    if period == "week":
        blocks = unify_weekly_blocks(blocks)
    day = validate_key(day, period)
    if type(inactive) is not bool:
        raise ValueError("Укажи состояние актуальности события")
    flags, events = read_inactive(blocks), read(blocks, period)
    if flags is None or events is None:
        raise ValueError("Формат события или актуальности неизвестен. Данные сохранены без изменений")
    if day not in events:
        raise ValueError("Событие на этой дате отсутствует. Обнови календарь")
    selected = set(flags[period])
    if inactive:
        selected.add(day)
    else:
        selected.discard(day)
    if len(selected) > MAX_EVENTS:
        raise ValueError("Сохранено слишком много отметок актуальности")
    flags = {**flags, period: sorted(selected)}
    return {**blocks, INACTIVE_BLOCK: json.dumps({"version": 1, **flags}, ensure_ascii=False)}


# Меняет текст одной календарной даты без замены других событий и отметок.
# При недопустимом состоянии возбуждает ValueError.
def write(blocks, day, text, period="day"):
    block = block_name(period)
    if period == "week":
        blocks = unify_weekly_blocks(blocks)
    day, text = validate_key(day, period), validate_text(text)
    events = read(blocks, period)
    if events is None:
        raise ValueError("События календаря имеют неизвестный формат и оставлены без изменений")
    events = {**events}
    if text:
        events[day] = text
    elif day in events:
        return set_inactive(blocks, day, True, period)
    if len(events) > MAX_EVENTS:
        raise ValueError("Сохранено слишком много событий календаря")
    return {**blocks, block: json.dumps({"version": 1, "events": events}, ensure_ascii=False)}


# Удаляет дневное событие и соответствующие независимые отметки.
# При недопустимом состоянии возбуждает ValueError.
def remove(blocks, day, period="day"):
    if period != 'day':
        raise ValueError('Удалять можно только события на день')
    return _remove_entry(blocks, day, period)


# Явно очищает общее недельное событие при сохранении пустого комментария.
# Возвращает `_remove_entry(unify_weekly_blocks(blocks), week, 'week', missing_ok=True)`.
def clear_week_comment(blocks, week):
    """An empty card comment explicitly clears the shared weekly event."""
    return _remove_entry(unify_weekly_blocks(blocks), week, 'week', missing_ok=True)


# Удаляет выбранную запись из известного блока без замены остальных.
# При недопустимом состоянии возбуждает ValueError.
def _remove_entry(blocks, day, period, *, missing_ok=False):
    day = validate_key(day, period)
    events, flags, colors = read(blocks, period), read_inactive(blocks), read_colors(blocks)
    completed, trip = read_completed(blocks), read_trip(blocks)
    watch_todos, important = read_watch_todos(blocks), read_important(blocks)
    if any(value is None for value in (events, flags, colors, completed, trip, watch_todos, important)):
        raise ValueError('Формат события, актуальности или цветов неизвестен. Данные сохранены без изменений')
    if day not in events and not missing_ok:
        raise ValueError('Событие на этой дате уже отсутствует. Обнови календарь')
    remaining = {key: value for key, value in events.items() if key != day}
    result = {**blocks, block_name(period): json.dumps({'version': 1, 'events': remaining}, ensure_ascii=False)}
    if day in flags[period]:
        result[INACTIVE_BLOCK] = json.dumps({'version': 1, **flags, period: [key for key in flags[period] if key != day]}, ensure_ascii=False)
    if day in completed[period]:
        result[COMPLETED_BLOCK] = json.dumps({'version': 1, **completed, period: [key for key in completed[period] if key != day]}, ensure_ascii=False)
    if day in trip[period]:
        result[TRIP_BLOCK] = json.dumps({'version': 1, **trip, period: [key for key in trip[period] if key != day]}, ensure_ascii=False)
    for name, marks in ((WATCH_TODOS_BLOCK, watch_todos), (IMPORTANT_BLOCK, important)):
        if day in marks[period]:
            result[name] = json.dumps({'version': 1, **marks, period: [key for key in marks[period] if key != day]}, ensure_ascii=False)
    if day in colors[period]:
        result = _write_colors(result, colors, period, {key: value for key, value in colors[period].items() if key != day})
    return result


# Возвращает удалённый текст вместе с его отметками, не занимая чужую дату.
# При недопустимом состоянии возбуждает ValueError.
def restore(blocks, day, text, inactive, period="day", color=None, completed=False, trip=False, watch_todos=False, important=False):
    if period != 'day':
        raise ValueError('Восстановление удаления доступно только для событий на день')
    day, text = validate_key(day, period), validate_text(text)
    if not text or any(type(mark) is not bool for mark in (inactive, completed, trip, watch_todos, important)):
        raise ValueError('Не указаны текст и актуальность удалённого события')
    events = read(blocks)
    if (events is None or read_inactive(blocks) is None or read_colors(blocks) is None or read_completed(blocks) is None
            or read_trip(blocks) is None or read_watch_todos(blocks) is None or read_important(blocks) is None):
        raise ValueError('Формат событий неизвестен. Данные сохранены без изменений')
    if day in events:
        raise ValueError('На этой дате уже есть событие. Оно сохранено без изменений')
    result = set_inactive(write(blocks, day, text), day, inactive)
    if completed or COMPLETED_BLOCK in blocks:
        result = set_completed(result, day, completed)
    if trip or TRIP_BLOCK in blocks:
        result = set_trip(result, day, trip)
    if watch_todos or WATCH_TODOS_BLOCK in blocks:
        result = set_watch_todos(result, day, watch_todos)
    if important or IMPORTANT_BLOCK in blocks:
        result = set_important(result, day, important)
    return set_color(result, day, color) if color is not None else result


# Переносит объект или событие с проверкой исходного и целевого состояния.
# При недопустимом состоянии возбуждает ValueError.
def move(blocks, day, days, period="day"):
    block = block_name(period)
    if period == "week":
        blocks = unify_weekly_blocks(blocks)
    day = validate_key(day, period)
    if type(days) is not int or days not in ({-7, 7} if period == "week" else {-7, -1, 1, 2, 3, 4, 5, 6, 7}):
        if period == "week":
            raise ValueError("Недельное событие можно сдвинуть на неделю вперёд или назад")
        raise ValueError("Событие можно сдвинуть на 1–7 дней вперёд, день или неделю назад")
    events = read(blocks, period)
    if events is None:
        raise ValueError("События календаря имеют неизвестный формат и оставлены без изменений")
    if day not in events:
        raise ValueError("Событие на этой дате уже отсутствует. Обнови календарь")
    source_date = date.fromisoformat(day)
    try:
        target_date = source_date + timedelta(days=days)
    except (ValueError, OverflowError):
        raise ValueError("Дата переноса выходит за допустимый диапазон") from None
    target = target_date.isoformat()
    if target in events:
        raise ValueError("На выбранную дату у этого заказа уже есть событие. Оба события оставлены на своих местах")
    flags, colors, completed = read_inactive(blocks), read_colors(blocks), read_completed(blocks)
    trip, watch_todos, important = read_trip(blocks), read_watch_todos(blocks), read_important(blocks)
    if any(value is None for value in (flags, colors, completed, trip, watch_todos, important)):
        raise ValueError("Формат актуальности или цветов неизвестен. Событие сохранено на прежней дате")
    moved = {**events}
    moved[target] = moved.pop(day)
    result = {**blocks, block: json.dumps({"version": 1, "events": moved}, ensure_ascii=False)}
    if day in flags[period]:
        selected = set(flags[period]); selected.remove(day); selected.add(target)
        result[INACTIVE_BLOCK] = json.dumps({"version": 1, **flags, period: sorted(selected)}, ensure_ascii=False)
    if COMPLETED_BLOCK in blocks:
        selected = set(completed[period]) - {day, target}
        if day in completed[period]:
            selected.add(target)
        result[COMPLETED_BLOCK] = json.dumps({"version": 1, **completed, period: sorted(selected)}, ensure_ascii=False)
    if TRIP_BLOCK in blocks:
        selected = set(trip[period]) - {day, target}
        if day in trip[period]:
            selected.add(target)
        result[TRIP_BLOCK] = json.dumps({"version": 1, **trip, period: sorted(selected)}, ensure_ascii=False)
    for name, marks in ((WATCH_TODOS_BLOCK, watch_todos), (IMPORTANT_BLOCK, important)):
        if name in blocks:
            selected = set(marks[period]) - {day, target}
            if day in marks[period]:
                selected.add(target)
            result[name] = json.dumps({"version": 1, **marks, period: sorted(selected)}, ensure_ascii=False)
    if COLORS_BLOCK in blocks:
        entries = {**colors[period]}
        entries.pop(target, None)
        color = entries.pop(day, None)
        if color is not None:
            entries[target] = color
        result = _write_colors(result, colors, period, entries)
    source_week = source_date - timedelta(days=source_date.weekday())
    target_week = target_date - timedelta(days=target_date.weekday())
    if target_week != source_week:
        result = order_deadlines.write(result, target_week.isoformat(), True)
    return result
