/* A bounded calendar with weekly order deadlines. Civil dates use Moscow. */
const HomeCalendar = (() => {
  const DAY = 86400000;
  const DEFAULT_VISIBLE_WEEKS = 2;
  const MAX_VISIBLE_WEEKS = 12;
  const RESIZE_STEP = 48;
  const visibleWeeksStorageKey = "zigzag.manager.calendar.visibleWeeks";
  // Inline paths survive PNG capture, which omits the page's SVG sprite.
  const orderMarkers = [
    { field: "is_blue_plus", name: "blue-plus", label: "Синий плюс", content: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>' },
    { field: "is_dollar", name: "dollar", label: "Зелёный доллар", content: '$' },
    { field: "is_flagged", name: "flag", label: "Флажок", content: '<svg viewBox="0 0 24 24"><path d="M5 4c5-4 9 4 14 0v10c-5 4-9-4-14 0Z"/><path d="M5 3v18" fill="none"/></svg>' },
    { field: "is_favorite", name: "favorite", label: "Избранное", content: '★' },
  ];
  // Добавляет или снимает значок выезда у события календаря.
  // Управляет состоянием кнопки; значок можно вставить в отдельную подпись.
  function showTripMark(element, marked, content = element) {
    element.classList.toggle("calendar-trip", marked);
    if (marked) content.insertAdjacentHTML("afterbegin", '<svg class="calendar-trip-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 10 2-6h10l2 6M5 10h14a2 2 0 0 1 2 2v6H3v-6a2 2 0 0 1 2-2ZM5 18v3M19 18v3M7 14h.01M17 14h.01"/></svg>');
  }
  // Обрамляет важный текст календаря знаками >>> и <<<.
  // Переносит подготовленное содержимое в рамку до добавления остальных значков.
  function showImportantMark(element, marked, content = element) {
    element.classList.toggle("calendar-important", marked);
    if (!marked) return;
    const frame = document.createElement("span");
    frame.className = "calendar-important-frame";
    frame.innerHTML = '<span class="calendar-important-arrow" aria-hidden="true">&gt;&gt;&gt;</span> <span class="calendar-important-value"></span> <span class="calendar-important-arrow" aria-hidden="true">&lt;&lt;&lt;</span>';
    frame.children[1].append(...content.childNodes);
    content.append(frame);
  }

  // Добавляет или снимает значок просмотра задач у события заказа.
  // Привязывает кнопку к заказу; значок можно вставить в отдельную подпись.
  function showTodoMark(element, marked, path, content = element) {
    element.classList.toggle("calendar-watch-todos", marked);
    if (marked) {
      element.dataset.calendarTodos = path;
      element.setAttribute("aria-keyshortcuts", "Alt+ArrowDown");
      content.insertAdjacentHTML("afterbegin", '<svg class="calendar-todo-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h11M9 12h11M9 19h11M3 4l1 1 2-2M3 11l1 1 2-2M3 18l1 1 2-2"/></svg>');
    } else {
      delete element.dataset.calendarTodos;
      element.removeAttribute("aria-keyshortcuts");
    }
  }
  // Формирует ключ гражданской даты YYYY-MM-DD.
  // Использует `date.toISOString().slice`, `date.toISOString`.
  const dateKey = (date) => date.toISOString().slice(0, 10);
  // Сдвигает гражданскую UTC-дату на заданное число суток.
  // Использует `Date`, `date.getTime`.
  const shiftDays = (date, days) => new Date(date.getTime() + days * DAY);
  // Возвращает понедельник недели переданной гражданской даты.
  // Использует `shiftDays`, `date.getUTCDay`.
  const monday = (date) => shiftDays(date, -((date.getUTCDay() + 6) % 7));
  // Вычисляет ISO-номер недели через её четверг.
  // Использует `shiftDays`, `monday`, `Math.ceil`.
  const weekNumber = (date) => {
    const thursday = shiftDays(monday(date), 3);
    return Math.ceil(((thursday - new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1))) / DAY + 1) / 7);
  };
  // Преобразует текущее время в гражданскую дату Москвы.
  // Использует `Intl.DateTimeFormat`, `Date`.
  const moscowDate = (now) => {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
    // Извлекает форматированное значение ячейки или части даты.
    // Использует `Number`, `parts.find`.
    const value = (name) => Number(parts.find((part) => part.type === name).value);
    return new Date(Date.UTC(value("year"), value("month") - 1, value("day")));
  };
  // Отбирает дни событий без выполнения и неактуальности.
  // Использует `Object.keys(order.calendar_events || {}).filter`, `Object.keys`.
  const activeOrderDays = (order) => Object.keys(order.calendar_events || {}).filter((day) =>
    !order.calendar_inactive?.day?.includes(day) && !order.calendar_completed?.day?.includes(day));
  // Вычисляет недели строк заказа; просмотр истории возвращает закрытые прошлые записи.
  // Не меняет сроки и отметки; снятые недельные тексты доступны только в прошлой истории.
  function visibleOrderWeeks(order, today, history = false) {
    if (!order.path || order.registered === false) return [];
    const currentWeek = dateKey(monday(today));
    const eventDays = history ? [...new Set([...activeOrderDays(order), ...Object.keys(order.calendar_events || {}).filter(day => day < currentWeek)])] : activeOrderDays(order);
    const eventWeeks = order.calendar_compact === true ? [] : eventDays.map((day) => dateKey(monday(new Date(day + "T00:00:00Z"))));
    const oldWeekly = history && order.calendar_compact !== true ? Object.keys(order.calendar_week_events || {}).filter(week => week < currentWeek) : [];
    const weeks = [...new Set([...(order.deadline_weeks || []), ...eventWeeks, ...oldWeekly])];
    return weeks.filter((week) => {
      if (history || order.calendar_compact === true || week >= currentWeek) return true;
      const end = dateKey(shiftDays(new Date(week + "T00:00:00Z"), 7));
      return [["week", order.calendar_week_events], ["day", order.calendar_events]].some(([period, entries]) => {
        // Unknown event text must remain reachable rather than look like an empty week.
        if (entries === null) return true;
        return Object.entries(entries || {}).some(([key, text]) =>
          (period === "week" ? key === week : key >= week && key < end) && text.trim() &&
          !order.calendar_completed?.[period]?.includes(key) && !order.calendar_inactive?.[period]?.includes(key));
      });
    });
  }
  // Проверяет отсутствие явных отметок выполнения и неактуальности свободной записи/плана.
  // Поддерживает SQLite 0/1 и JSON boolean; неизвестные значения не скрывают запись.
  const pendingRecord = (event) => ![true, 1].includes(event.is_completed) && ![true, 1].includes(event.is_inactive);

  // Вычисляет дату регулярной строки в выбранном месяце по гражданскому календарю.
  // Повтор с 29–31 числа в коротком месяце приходится на его последний день.
  function regularPaymentDate(row, month) {
    if (row.category !== "regular" || !row.payment_date || row.deleted) return "";
    const first = row.payment_date.slice(0, 7);
    if (month === first) return row.payment_date;
    if (row.repeat !== "monthly" || month < first) return "";
    const last = new Date(month + "-01T00:00:00Z");
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    const day = Math.min(Number(row.payment_date.slice(8)), last.getUTCDate());
    return month + "-" + String(day).padStart(2, "0");
  }

  // Проецирует отдельный показ платежа с учётом изменений этой даты.
  // Сохраняет ключ исходной даты при переносе, пропускает удалённые и вышедшие из серии даты.
  function regularOccurrence(row, scheduledDate) {
    if (regularPaymentDate(row, scheduledDate.slice(0, 7)) !== scheduledDate) return null;
    const override = row.occurrence_overrides?.[scheduledDate];
    if (override?.deleted) return null;
    return {
      id: row.id + "@" + scheduledDate, budget_id: row.id, budget_date: scheduledDate, revision: row.revision,
      path: "", date: override?.date || scheduledDate, period: "day", text: row.title,
      operation: row.amount < 0 ? "outgoing" : "incoming", amount: Math.abs(row.amount),
      is_completed: row.completed_dates?.includes(scheduledDate) === true,
      is_inactive: override?.is_inactive === true, is_important: override?.is_important === true,
      is_trip: override?.is_trip === true, is_notified: override?.is_notified === true,
      is_carryover: override?.is_carryover === true,
    };
  }

  // Формирует календарные показы регулярных строк в заданных календарных месяцах.
  // Отбирает по фактической дате, включая переносы из месяцев вне запроса.
  function regularPlans(rows, months) {
    const selectedMonths = new Set(months);
    return rows.flatMap(row => {
      if (row.category !== "regular" || !row.payment_date || row.deleted) return [];
      const dates = new Set(Array.from(selectedMonths, month => regularPaymentDate(row, month)).filter(Boolean));
      for (const [scheduledDate, override] of Object.entries(row.occurrence_overrides || {})) {
        if (override.date && selectedMonths.has(override.date.slice(0, 7))) dates.add(scheduledDate);
      }
      return [...dates].map(date => regularOccurrence(row, date))
        .filter(plan => plan && selectedMonths.has(plan.date.slice(0, 7)));
    });
  }

  // Собирает начальные и вручную перенесённые показы для границ живого календаря.
  // История ежемесячной серии начинается с первой исходной даты.
  function regularRangeAnchors(rows, currentKey, history) {
    return rows.flatMap(row => {
      const dates = new Set(Object.entries(row.occurrence_overrides || {})
        .filter(([, override]) => override.date).map(([scheduledDate]) => scheduledDate));
      if (row.repeat !== "monthly" || row.payment_date >= currentKey) dates.add(row.payment_date);
      const anchors = [...dates].map(date => regularOccurrence(row, date)).filter(Boolean);
      if (history && row.repeat === "monthly" && row.payment_date < currentKey) anchors.push({ date: row.payment_date, period: "day" });
      return anchors;
    });
  }

  // Собирает месяцы, которых касается хотя бы одна из переданных недель.
  // Неделя на границе месяца включает оба месяца.
  function weekMonths(weeks) {
    return [...new Set(weeks.flatMap(week => [week.slice(0, 7), dateKey(shiftDays(new Date(week + "T00:00:00Z"), 6)).slice(0, 7)]))];
  }

  // Возвращает показы регулярных платежей непосредственно перед текущей неделей.
  // Служит общему правилу диапазона сетки и снимка Telegram.
  function previousRegularPlans(rows, current) {
    const previous = dateKey(shiftDays(current, -7)), through = dateKey(current);
    return regularPlans(rows, weekMonths([previous])).filter(plan => pendingRecord(plan) && previous <= plan.date && plan.date < through);
  }
  // Выбирает недели календаря с учётом событий, планов и стикеров.
  // Добавляет будущие недели для открытого размера сетки; закрытое прошлое доступно в истории.
  function calendarRange(now = new Date(), calendarOrders = [], freeEvents = [], plans = [], history = false, stickerWeeks = [], visibleCount = DEFAULT_VISIBLE_WEEKS, expandedThrough) {
    const today = moscowDate(now);
    const current = monday(today), currentKey = dateKey(current), past = new Set();
    let start = current, end = shiftDays(start, visibleCount * 7 - 1);
    // Добавляет корректную дату или неделю в вычисляемый диапазон.
    // Использует `/^\d{4}-\d{2}-\d{2}$/.test`, `Date`, `Number.isFinite`.
    const include = (key, period = "day") => {
      if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
      const date = new Date(key + "T00:00:00Z");
      if (!Number.isFinite(date.getTime()) || dateKey(date) !== key || (period === "week" && date.getUTCDay() !== 1)) return;
      const week = monday(date), last = shiftDays(week, 6);
      if (week < current) { past.add(dateKey(week)); if (week < start) start = week; }
      if (last > end) end = last;
    };
    for (const order of calendarOrders) {
      if (order.work_supplier || !order.path || order.registered === false) continue;
      for (const week of visibleOrderWeeks(order, today, history)) {
        if (history || week >= currentKey || order.calendar_compact !== true) include(week, "week");
      }
    }
    for (const event of [...freeEvents, ...plans]) {
      if (!event.deleted && ["day", "week"].includes(event.period || "day") &&
          (history || event.date >= currentKey || pendingRecord(event))) include(event.date, event.period);
    }
    for (const week of stickerWeeks) include(week, "week");
    if (expandedThrough > currentKey) include(expandedThrough, "week");
    const weeks = history ? [] : [...past].sort();
    for (let week = history ? start : current; week <= end; week = shiftDays(week, 7)) weeks.push(dateKey(week));
    return { today, from: start, through: end, start, end, weeks };
  }

  let range, builtFor = "", initialized = false, frame = 0, weekTops = [], weekHeights = [], orders = [], events = [], invoicePlans = [];
  let scrollAnchor = { index: 0, offset: 0 };
  let layoutHidden = false;
  let showHistory = false;
  let visibleWeekCount = DEFAULT_VISIBLE_WEEKS, expandedThrough, regularThrough;
  let budgetRows = [], hasMonthlyPayments = false;
  // Находит элемент интерфейса по устойчивому DOM-идентификатору.
  // Обращается к DOM текущего документа или переданного контейнера.
  const get = (id) => document.getElementById(id);
  const monthName = new Intl.DateTimeFormat("ru-RU", { month: "long", timeZone: "UTC" });
  const fullDate = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  // Возвращает последний индекс, с которого помещается выбранное число недель.
  // Использует измеренные строки календаря.
  const maxWeekIndex = () => Math.max(0, weekTops.length - visibleWeekCount);
  // Вычисляет максимальную прокрутку календарного контейнера.
  // Учитывает текущее число видимых недель и реальную высоту области прокрутки.
  const maxScroll = () => Math.max(0, Math.min(get("calendarViewport").scrollHeight - get("calendarViewport").clientHeight,
    weekTops[maxWeekIndex()] || 0));

  // Измеряет текущие высоты недель и их положения.
  // Использует `[...get("calendarWeeks").children].map`, `get`, `weekHeights.map`.
  function measureWeeks() {
    weekHeights = [...get("calendarWeeks").children].map((row) => row.getBoundingClientRect().height);
    let top = 0;
    weekTops = weekHeights.map((height) => { const value = top; top += height; return value; });
  }

  // Находит неделю, соответствующую текущей позиции прокрутки.
  // Возвращает индекс измеренной строки до подгонки высоты нового окна.
  function weekIndex(top) {
    let index = 0;
    while (index + 1 < weekTops.length && weekTops[index + 1] <= top + 1) index++;
    return index;
  }

  // Подгоняет высоту окна календаря под выбранное число полных недель.
  // Учитывает закреплённые подписи дней и высоту горизонтальной полосы прокрутки.
  function fitViewport(index) {
    const height = weekHeights.slice(index, index + visibleWeekCount).reduce((sum, value) => sum + value, 0);
    const viewport = get("calendarViewport"), weeks = get("calendarWeeks");
    const extraHeight = viewport.firstElementChild.offsetHeight + viewport.offsetHeight - viewport.clientHeight;
    // Keep the last window reachable when the current window is taller than it.
    const lastHeight = weekHeights.slice(-visibleWeekCount).reduce((sum, value) => sum + value, 0);
    const padding = Math.max(0, height - lastHeight) + "px";
    if (height > viewport.clientHeight) weeks.style.paddingBottom = padding;
    const value = Math.round((height + extraHeight) * 1000) / 1000 + "px";
    if (height && viewport.style.height !== value) viewport.style.height = value;
    weeks.style.paddingBottom = padding;
  }

  // Прокручивает календарь к началу выбранной недели.
  // Использует `Math.max`, `Math.min`, `fitViewport`.
  function scrollToIndex(index) {
    index = Math.max(0, Math.min(index, maxWeekIndex()));
    fitViewport(index);
    get("calendarViewport").scrollTo({ top: Math.min(maxScroll(), weekTops[index] || 0), behavior: "auto" });
    updateHeading();
  }

  // Обновляет заголовок и доступность навигации календаря.
  // В доступное имя добавляет подсказку о горизонтальной прокрутке, когда сетка шире окна.
  function updateHeading() {
    frame = 0;
    const viewport = get("calendarViewport");
    if (!viewport.clientWidth) { layoutHidden = true; return; }
    if (!weekHeights.length) return;
    // ResizeObserver restores the same week after content or window size changes.
    if ([...get("calendarWeeks").children].some((row, i) => Math.abs(row.getBoundingClientRect().height - weekHeights[i]) > .1)) return;
    if (viewport.scrollTop > maxScroll() + 1) viewport.scrollTop = maxScroll();
    const index = Math.min(weekIndex(viewport.scrollTop), maxWeekIndex());
    fitViewport(index);
    scrollAnchor = { index, offset: viewport.scrollTop - (weekTops[index] || 0) };
    const first = new Date(range.weeks[index] + "T00:00:00Z"), last = shiftDays(new Date(range.weeks[index + visibleWeekCount - 1] + "T00:00:00Z"), 6);
    const horizontal = viewport.scrollWidth > viewport.clientWidth ? ", влево и вправо" : "";
    viewport.setAttribute("aria-label", "Календарь: " + fullDate.format(first) + " — " + fullDate.format(last) + " Прокручивай вверх и вниз" + horizontal + "; Home — начало, End — конец.");
    const sameMonth = first.getUTCMonth() === last.getUTCMonth() && first.getUTCFullYear() === last.getUTCFullYear();
    get("calendarTitle").textContent = sameMonth ? monthName.format(first) + " " + first.getUTCFullYear() :
      monthName.format(first) + (first.getUTCFullYear() !== last.getUTCFullYear() ? " " + first.getUTCFullYear() : "") + " — " + monthName.format(last) + " " + last.getUTCFullYear();
    get("calendarEarlier").disabled = viewport.scrollTop < 1;
    get("calendarLater").disabled = viewport.scrollTop >= maxScroll() - 1 && !canExtendRegularCalendar();
  }

  // Проверяет, можно ли раскрыть следующие недели для ежемесячных платежей.
  // Использует конечную гражданскую дату, чтобы не выйти за четырёхзначный год.
  function canExtendRegularCalendar() {
    return hasMonthlyPayments && range?.weeks.at(-1) < "9999-11-29";
  }

  // Показывает заданную неделю или ближайшую следующую сохранившуюся неделю.
  // Поиск по ключам поддерживает пропущенные закрытые недели прошлого.
  function scrollToWeek(date) {
    const key = dateKey(monday(date)), index = range.weeks.findIndex(week => week >= key);
    scrollToIndex(index < 0 ? maxWeekIndex() : index);
  }

  // Читает сохранённое в браузере число видимых недель.
  // Для недоступного хранилища или значения вне диапазона возвращает две недели.
  function readVisibleWeekCount() {
    try {
      const count = Number(localStorage.getItem(visibleWeeksStorageKey));
      if (Number.isInteger(count) && count >= DEFAULT_VISIBLE_WEEKS && count <= MAX_VISIBLE_WEEKS) return count;
    } catch (_) { /* Browser storage is optional. */ }
    return DEFAULT_VISIBLE_WEEKS;
  }

  // Расширяет или сворачивает окно целыми неделями и сохраняет выбранный размер в браузере.
  // Сохраняет верхнюю неделю, пока она доступна в выбранном размере.
  function resizeCalendar(count) {
    count = Math.max(DEFAULT_VISIBLE_WEEKS, Math.min(count, MAX_VISIBLE_WEEKS));
    if (count === visibleWeekCount) return;
    const viewport = get("calendarViewport");
    const first = new Date(range.weeks[weekIndex(viewport.scrollTop)] + "T00:00:00Z");
    expandedThrough = count > DEFAULT_VISIBLE_WEEKS ? dateKey(shiftDays(first, (count - 1) * 7)) : undefined;
    visibleWeekCount = count;
    viewport.classList.toggle("is-expanded", count > DEFAULT_VISIBLE_WEEKS);
    get("calendarResize").setAttribute("aria-valuenow", String(count));
    try { localStorage.setItem(visibleWeeksStorageKey, String(count)); }
    catch (_) { /* Keep the divider usable without browser storage. */ }
    show();
  }

  // Подключает перетаскивание разделителя, клавиатуру и сброс размера.
  // Захватывает указатель без выделения текста, в том числе при перетаскивании пальцем.
  function bindResizeHandle(handle) {
    let drag;
    handle.setAttribute("aria-valuemin", String(DEFAULT_VISIBLE_WEEKS));
    handle.setAttribute("aria-valuemax", String(MAX_VISIBLE_WEEKS));
    handle.setAttribute("aria-valuenow", String(visibleWeekCount));
    handle.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      handle.focus({ preventScroll: true });
      drag = { pointerId: event.pointerId, y: event.clientY, count: visibleWeekCount };
    });
    handle.addEventListener("pointermove", (event) => {
      if (drag?.pointerId !== event.pointerId) return;
      const distance = event.clientY - drag.y;
      resizeCalendar(drag.count + Math.sign(distance) * Math.round(Math.abs(distance) / RESIZE_STEP));
    });
    handle.addEventListener("lostpointercapture", () => { drag = undefined; });
    handle.addEventListener("dblclick", () => resizeCalendar(DEFAULT_VISIBLE_WEEKS));
    handle.addEventListener("keydown", (event) => {
      const counts = { ArrowUp: visibleWeekCount - 1, ArrowDown: visibleWeekCount + 1, Home: DEFAULT_VISIBLE_WEEKS, End: MAX_VISIBLE_WEEKS };
      if (!Object.hasOwn(counts, event.key)) return;
      event.preventDefault();
      resizeCalendar(counts[event.key]);
    });
  }

  // Собирает строки календаря под заголовками клиентов.
  // Сохраняет порядок заказов и различает клиентов по точным путям.
  function orderGroups(source) {
    const groups = new Map();
    for (const order of source) {
      const label = order.client || "Без клиента";
      const identity = order.client_path || order.client || "";
      const key = JSON.stringify(["client", identity.normalize("NFC")]);
      if (!groups.has(key)) groups.set(key, { key, label, path: order.client_path, orders: [] });
      groups.get(key).orders.push(order);
    }
    return groups.values();
  }

  // Обновляет текст, признаки и доступное имя события заказа в календаре или левой колонке.
  // Сохраняет идентичность кнопки; пустой текст не открывает меню сохранённого события.
  function updateOrderEvent(slot, order, key, period, periodLabel, content = slot) {
    const text = (period === "week" ? order.calendar_week_events : order.calendar_events)?.[key] || "";
    const eventColor = !order.work_supplier && text && order.calendar_colors?.[period]?.[key];
    const unselected = period === "week" && Boolean(text) && Array.isArray(order.deadline_weeks) && !order.deadline_weeks.includes(key);
    const flags = ["trip", "watch_todos", "inactive", "completed"].map(flag => Boolean(text && order["calendar_" + flag]?.[period]?.includes(key)));
    const important = Boolean(text && order.calendar_important?.[period]?.includes(key));
    const label = [important && "Важно !", flags[1] && "Смотри ту-ду", flags[3] && "Выполнено", flags[0] && "Выезд", flags[2] && "Неактуально",
      unselected && "Отметка недели снята", text ? "Изменить событие: " + text : "Добавить событие", order.title || order.path, periodLabel].filter(Boolean).join(" · ");
    const signature = JSON.stringify([order.path, key, period, label, eventColor]);
    if (slot.dataset.eventSignature === signature) return;
    slot.dataset.eventSignature = signature;
    slot.dataset.calendarEvent = order.path;
    slot.dataset.calendarDate = key;
    slot.dataset.calendarPeriod = period;
    if (eventColor) slot.dataset.calendarColor = eventColor;
    else delete slot.dataset.calendarColor;
    content.textContent = text;
    showImportantMark(slot, important, content);
    showTripMark(slot, flags[0], content);
    showTodoMark(slot, flags[1], order.path, content);
    slot.classList.toggle("calendar-inactive", flags[2]);
    slot.classList.toggle("calendar-completed", flags[3]);
    slot.classList.toggle("calendar-unselected-week", unselected);
    slot.classList.toggle("has-event", Boolean(text));
    if (text) slot.setAttribute("aria-haspopup", "menu");
    else slot.removeAttribute("aria-haspopup");
    slot.setAttribute("aria-label", label);
  }

  // Обновляет отдельную строку заголовка клиентской группы календаря.
  // Название выводится безопасным текстом.
  function updateGroupHeading(heading, group) {
    heading.className = "calendar-order-group";
    heading.dataset.groupKey = group.key;
    if (!heading.firstElementChild) {
      const label = document.createElement("span");
      label.setAttribute("role", "heading");
      label.setAttribute("aria-level", "3");
      heading.append(label);
    }
    heading.firstElementChild.innerHTML = ClientBadge.markup(group.label, group.path);
    heading.firstElementChild.title = group.label;
  }

  // Строит заголовки клиентов и строки обычных заказов.
  // Переиспользует узлы строк и групп, сохраняя фокус, прокрутку и привязку событий.
  function renderWeekOrders() {
    const byWeek = new Map();
    for (const order of orders) {
      for (const week of visibleOrderWeeks(order, range.today, showHistory)) {
        if (!byWeek.has(week)) byWeek.set(week, []);
        byWeek.get(week).push(order);
      }
    }
    for (const row of get("calendarWeeks").children) {
      const list = row.querySelector(".calendar-orders-list"), eligible = byWeek.get(row.dataset.week) || [];
      const compact = eligible.filter(order => order.calendar_compact === true);
      renderCompactOrders(row.querySelector(".calendar-compact-orders"), compact);
      const weekly = eligible.filter(order => order.calendar_compact !== true);
      const signature = compact.length + ":" + JSON.stringify(weekly.map((order) => [order.id, order.path, order.title, order.client, order.client_path, order.object, order.is_blue_plus, order.is_dollar, order.is_flagged, order.is_favorite, order.deadline_weeks, order.calendar_events, order.calendar_week_events, order.calendar_inactive, order.calendar_completed, order.calendar_trip, order.calendar_watch_todos, order.calendar_important, order.calendar_colors]));
      if (list.dataset.signature === signature) continue;
      list.dataset.signature = signature;
      const top = list.parentElement.scrollTop;
      const focused = list.contains(document.activeElement) ? document.activeElement : null;
      const existing = new Map([...list.children].map((item) => [item.dataset.orderKey, item]));
      const headings = new Map([...list.querySelectorAll(".calendar-order-group")].map(item => [item.dataset.groupKey, item]));
      const retained = new Set();
      let before = list.firstElementChild;
      for (const group of orderGroups(weekly)) {
        const heading = headings.get(group.key) || document.createElement("li");
        updateGroupHeading(heading, group);
        if (heading !== before) list.insertBefore(heading, before);
        before = heading.nextElementSibling;
        retained.add(heading);
        for (const order of group.orders) {
          const key = JSON.stringify([order.id, order.path]);
          let item = existing.get(key);
          if (!item) {
            item = document.createElement("li");
            item.dataset.orderKey = key;
            item.className = "calendar-order-row";
            const link = document.createElement("a"), markers = document.createElement("span"), title = document.createElement("span"), object = document.createElement("small");
            link.className = "calendar-order-link";
            markers.className = "calendar-order-markers";
            markers.setAttribute("aria-hidden", "true");
            markers.innerHTML = orderMarkers.map((marker) => '<span class="calendar-order-marker calendar-order-' + marker.name + '">' + marker.content + '</span>').join("");
            title.className = "calendar-order-title";
            object.className = "calendar-order-object";
            link.append(markers, title, object);
            item.append(link);
            for (let day = -1; day < 7; day++) {
              const slot = document.createElement("button");
              slot.type = "button";
              slot.className = "calendar-event-slot";
              item.append(slot);
            }
          }
          item.dataset.groupKey = group.key;
          const link = item.firstElementChild, title = order.title || order.path;
          const activeMarkers = orderMarkers.filter((marker) => order[marker.field] === true);
          const markers = link.firstElementChild;
          orderMarkers.forEach((marker, index) => { markers.children[index].hidden = order[marker.field] !== true; });
          markers.hidden = !activeMarkers.length;
          link.href = "?path=" + encodeURIComponent(order.path);
          link.dataset.calendarOrder = order.path;
          link.setAttribute("aria-label", [group.label, title, order.object, ...activeMarkers.map((marker) => marker.label)].filter(Boolean).join(" · "));
          link.querySelector(".calendar-order-title").textContent = title;
          const object = link.querySelector(".calendar-order-object");
          object.textContent = order.object || "";
          object.hidden = !order.object;
          const week = new Date(row.dataset.week + "T00:00:00Z");
          for (let day = -1; day < 7; day++) {
            const isWeek = day === -1, date = shiftDays(week, isWeek ? 0 : day);
            const entries = isWeek ? order.calendar_week_events : order.calendar_events;
            const slot = item.children[day + 2];
            slot.classList.toggle("calendar-week-event-slot", isWeek);
            slot.disabled = entries === null || (isWeek ? shiftDays(week, 6) < range.from || week > range.through : date < range.from || date > range.through);
            const periodLabel = isWeek ? "Неделя " + weekNumber(week) + ": " + fullDate.format(week) + " — " + fullDate.format(shiftDays(week, 6)) : fullDate.format(date);
            updateOrderEvent(slot, order, dateKey(date), isWeek ? "week" : "day", periodLabel);
          }
          if (item !== before) list.insertBefore(item, before);
          before = item.nextElementSibling;
          retained.add(item);
        }
      }
      for (const item of [...list.children]) if (!retained.has(item)) item.remove();
      if (!weekly.length && !compact.length) {
        const empty = document.createElement("li");
        empty.className = "calendar-orders-empty";
        empty.textContent = "Нет заказов";
        list.append(empty);
      }
      list.parentElement.scrollTop = top;
      if (focused && document.activeElement !== focused) {
        (focused.isConnected ? focused : list.querySelector("a") || get("calendarViewport")).focus({ preventScroll: true });
      }
    }
  }

  // Показывает синюю среднюю точку и клиента перед названием мелкого заказа.
  // Сохраняет плоский список внизу слева, узлы ссылок и фокус.
  function renderCompactOrders(container, compact) {
    const focused = container.contains(document.activeElement) ? document.activeElement : null;
    const existing = new Map([...container.children].map(link => [link.dataset.calendarOrder, link]));
    const retained = new Set();
    let before = container.firstElementChild;
    for (const order of compact) {
      let link = existing.get(order.path);
      if (!link) { link = document.createElement("a"); link.className = "calendar-order-link calendar-compact-order"; }
      link.href = "?path=" + encodeURIComponent(order.path);
      link.dataset.calendarOrder = order.path;
      const title = order.title || order.path;
      const client = ClientBadge.markup(order.client, order.client_path);
      link.innerHTML = '<span class="calendar-compact-dot" aria-hidden="true">·</span> ' + (client ? client + " · " : "") + ClientBadge.markup(title);
      link.setAttribute("aria-label", ["Мелкий заказ", order.client, title, order.object].filter(Boolean).join(" · "));
      if (link !== before) container.insertBefore(link, before);
      before = link.nextElementSibling; retained.add(link);
    }
    for (const link of [...container.children]) if (!retained.has(link)) link.remove();
    if (focused && document.activeElement !== focused) {
      (focused.isConnected ? focused : get("calendarViewport")).focus({ preventScroll: true });
    }
  }

  // Строит свободные события с отдельным значком непустого комментария.
  // Значок и UUID открывают общее окно просмотра; название, узлы и фокус сохраняются.
  function renderFreeEvents() {
    for (const row of get("calendarWeeks").children) {
      const area = row.querySelector(".calendar-free-events"), week = new Date(row.dataset.week + "T00:00:00Z");
      const weekly = events.filter((event) => /^(day|week)$/.test(event.period) && /^\d{4}-\d{2}-\d{2}$/.test(event.date) && Number.isFinite(new Date(event.date + "T00:00:00Z").getTime()) && dateKey(monday(new Date(event.date + "T00:00:00Z"))) === row.dataset.week);
      const signature = JSON.stringify(weekly);
      if (area.dataset.signature === signature) continue;
      area.dataset.signature = signature;
      const top = area.parentElement.scrollTop;
      const focused = area.contains(document.activeElement) ? document.activeElement : null;
      const existing = new Map([...area.querySelectorAll(".has-event")].map((item) => [item.dataset.calendarFree, item]));
      const retained = new Set();
      for (let day = -1; day < 7; day++) {
        const column = area.children[day + 2], isWeek = day === -1;
        const date = shiftDays(week, isWeek ? 0 : day), key = dateKey(date), period = isWeek ? "week" : "day";
        const label = isWeek ? "Неделя " + weekNumber(week) + ": " + fullDate.format(week) + " — " + fullDate.format(shiftDays(week, 6)) : fullDate.format(date);
        const add = column.lastElementChild;
        add.dataset.calendarDate = key;
        add.dataset.calendarPeriod = period;
        add.disabled = isWeek ? shiftDays(week, 6) < range.from || week > range.through : date < range.from || date > range.through;
        add.setAttribute("aria-label", "Добавить событие без заказа · " + label);
        for (const event of weekly.filter((event) => event.period === period && event.date === key)) {
          let button = existing.get(event.id);
          if (!button) {
            button = document.createElement("button");
            button.type = "button";
            button.className = "calendar-event-slot calendar-free-event has-event";
            button.dataset.calendarEvent = "";
            button.dataset.calendarFree = event.id;
            button.setAttribute("aria-haspopup", "menu");
          }
          const important = event.is_important === 1;
          button.textContent = event.text;
          showImportantMark(button, important);
          showTripMark(button, event.is_trip === 1);
          button.removeAttribute("title");
          button.removeAttribute("aria-description");
          const hasComment = typeof event.comment === "string" && Boolean(event.comment.trim());
          button.classList.toggle("calendar-has-comment", hasComment);
          if (hasComment) {
            button.dataset.calendarComment = event.id;
            button.setAttribute("aria-keyshortcuts", "Alt+ArrowDown");
            button.insertAdjacentHTML("afterbegin", '<svg class="calendar-comment-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a3 3 0 0 1-3 3H8l-5 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3Z"/><path d="M7 8h10M7 12h7"/></svg>');
          } else {
            delete button.dataset.calendarComment;
            button.removeAttribute("aria-keyshortcuts");
          }
          button.dataset.calendarColor = event.color || "gray";
          button.classList.toggle("calendar-inactive", event.is_inactive === 1);
          button.classList.toggle("calendar-completed", event.is_completed === 1);
          button.dataset.calendarDate = key;
          button.dataset.calendarPeriod = period;
          button.disabled = event.version !== 1 || (event.comment !== undefined && typeof event.comment !== "string") || ![0, 1].includes(event.is_inactive) || ![0, 1].includes(event.is_completed ?? 0) || ![0, 1].includes(event.is_trip ?? 0) || !["gray", "red", "orange", "yellow", "green", "blue", "purple"].includes(event.color) || add.disabled;
          button.setAttribute("aria-label", (important ? "Важно ! · " : "") + (hasComment ? "Есть комментарий · " : "") + (button.classList.contains("calendar-completed") ? "Выполнено · " : "") + (button.classList.contains("calendar-trip") ? "Выезд · " : "") + (button.classList.contains("calendar-inactive") ? "Неактуально · " : "") + "Изменить событие без заказа: " + event.text + " · " + label);
          column.insertBefore(button, add);
          retained.add(button);
        }
      }
      for (const button of existing.values()) if (!retained.has(button)) button.remove();
      area.parentElement.scrollTop = top;
      if (focused && document.activeElement !== focused) {
        (focused.isConnected ? focused : area.querySelector(".calendar-free-add:not(:disabled)") || get("calendarViewport")).focus({ preventScroll: true });
      }
    }
  }

  // Строит приходы, расходы и датированные регулярные платежи в сетке.
  // Регулярная запись открывает редактор расписания по UUID исходной строки.
  function renderInvoicePlans(occurrences) {
    const byDate = new Map();
    for (const plan of [...invoicePlans, ...occurrences]) {
      const key = plan.is_carryover === true && ['incoming', 'outgoing'].includes(plan.operation) ?
        'carryover:' + dateKey(monday(new Date(plan.date + 'T00:00:00Z'))) : (plan.period || 'day') + ':' + plan.date;
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(plan);
    }
    for (const area of get("calendarWeeks").querySelectorAll('.calendar-invoice-plans')) {
      const plans = byDate.get(area.dataset.period + ':' + area.dataset.date) || [];
      const signature = JSON.stringify(plans);
      if (area.dataset.signature === signature) continue;
      area.dataset.signature = signature;
      const focused = area.contains(document.activeElement) ? document.activeElement : null;
      const existing = new Map([...area.querySelectorAll('.calendar-invoice-plan')].map((link) => [link.dataset.invoicePlan, link]));
      const targets = { incoming: area.querySelector('[data-plan-column="incoming"]'), outgoing: area.querySelector('[data-plan-column="outgoing"]') };
      const before = new Map(Object.values(targets).map((target) => [target, target.firstElementChild]));
      const retained = new Set();
      for (const plan of plans) {
        let link = existing.get(plan.id);
        if (!link) {
          link = document.createElement(plan.path ? 'a' : 'button'); link.className = 'calendar-invoice-plan';
          if (!plan.path) link.type = 'button';
          link.dataset.invoicePlan = plan.id;
        }
        const operation = plan.operation || 'invoice', payment = operation !== 'invoice';
        const amount = payment ? new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(plan.amount / 100) : '';
        const label = operation === 'incoming' ? 'Запланировано получение оплаты' : operation === 'outgoing' ? 'Запланирован платёж' : 'Запланирована выписка счёта';
        link.dataset.operation = operation;
        link.dataset.calendarDate = plan.date;
        link.dataset.calendarPeriod = plan.period || 'day';
        link.classList.toggle("calendar-inactive", plan.is_inactive === true);
        link.classList.toggle("calendar-completed", plan.is_completed === true);
        link.classList.toggle("calendar-notified", payment && plan.is_notified === true);
        link.setAttribute("aria-haspopup", "menu");
        const signedAmount = payment ? (operation === 'incoming' ? '+' : '−') + amount : '';
        const value = document.createElement('span'), caption = document.createElement('span');
        value.className = 'calendar-plan-amount'; value.textContent = payment ? signedAmount : '+ ****';
        caption.className = 'calendar-plan-caption';
        caption.textContent = plan.path ? plan.title : plan.text || (operation === 'incoming' ? 'поступление' : 'затрата');
        link.replaceChildren(value, caption);
        showImportantMark(link, plan.is_important === true);
        showTripMark(link, plan.is_trip === true);
        showTodoMark(link, Boolean(plan.path) && plan.is_watch_todos === true, plan.path);
        if (plan.path) {
          link.href = '?path=' + encodeURIComponent(plan.path);
          link.dataset.calendarOrder = plan.path;
        } else if (plan.budget_id) {
          link.dataset.calendarBudget = plan.budget_id;
          link.dataset.calendarBudgetDate = plan.budget_date;
        }
        else link.dataset.calendarPlanEdit = plan.id;
        const start = new Date(plan.date + 'T00:00:00Z');
        const periodLabel = plan.period === 'week' ? 'Неделя: ' + fullDate.format(start) + ' — ' + fullDate.format(shiftDays(start, 6)) : fullDate.format(start);
        const description = [plan.is_important === true ? 'Важно !' : '', payment && plan.is_notified === true ? 'Сообщил' : '', plan.is_carryover === true ? 'Перенос слева' : '', plan.is_watch_todos === true ? 'Смотри ту-ду' : '', plan.is_completed === true ? 'Выполнено' : '', plan.is_trip === true ? 'Выезд' : '', plan.is_inactive === true ? 'Неактуально' : '', plan.budget_id ? 'Регулярный платёж' : label, signedAmount ? signedAmount + ' ₽' : '', plan.text, plan.invoice_label, plan.title, plan.client, plan.object, periodLabel].filter(Boolean).join(' · ');
        link.setAttribute('aria-label', description);
        link.title = plan.path ? description : plan.text || '';
        const target = operation === 'outgoing' ? targets.outgoing : targets.incoming, next = before.get(target);
        if (link !== next) target.insertBefore(link, next);
        before.set(target, link.nextElementSibling); retained.add(link);
      }
      for (const link of existing.values()) if (!retained.has(link)) link.remove();
      if (focused && document.activeElement !== focused) (focused.isConnected ? focused : get('calendarViewport')).focus({ preventScroll: true });
    }
    sizeInvoicePlanHeaders();
  }

  // Выравнивает высоту шапки оплат по наполнению недель.
  // Обращается к DOM текущего документа или переданного контейнера.
  function sizeInvoicePlanHeaders() {
    const viewport = get('calendarViewport');
    if (!viewport.clientWidth) { layoutHidden = true; return; }
    if (!get('calendarWeeks').children.length) return;
    const wasHidden = layoutHidden;
    layoutHidden = false;
    const resized = wasHidden || (weekHeights.length && [...get('calendarWeeks').children].some((row, i) => Math.abs(row.getBoundingClientRect().height - weekHeights[i]) > .1));
    const index = resized ? scrollAnchor.index : weekIndex(viewport.scrollTop);
    const offset = resized ? scrollAnchor.offset : viewport.scrollTop - (weekTops[index] || 0);
    const previousHeights = weekHeights;
    for (const amount of get('calendarWeeks').querySelectorAll('.calendar-plan-amount')) {
      amount.style.fontSize = '';
      const available = amount.clientWidth;
      if (available && amount.scrollWidth > available) amount.style.fontSize = (parseFloat(getComputedStyle(amount).fontSize) * available / amount.scrollWidth * .97) + 'px';
    }
    for (const row of get('calendarWeeks').children) {
      const height = Math.max(46, ...[...row.querySelectorAll('.calendar-invoice-plans')].map((area) => Math.ceil(area.getBoundingClientRect().height) + 8));
      const value = height + 'px';
      if (row.style.getPropertyValue('--calendar-header-height') === value) continue;
      const content = row.querySelector('.calendar-week-content'), top = content.scrollTop;
      row.style.setProperty('--calendar-header-height', value);
      row.style.setProperty('--calendar-header-extra', (height - 32) + 'px');
      content.scrollTop = top;
    }
    measureWeeks();
    if (wasHidden || previousHeights.length !== weekHeights.length || weekHeights.some((height, i) => Math.abs(height - previousHeights[i]) > .1)) {
      fitViewport(index);
      viewport.scrollTop = Math.min(maxScroll(), Math.max(0, (weekTops[index] || 0) + offset));
    }
    updateHeading();
  }

  // Строит область планов или ручных переносов платежей.
  // Использует `document.createElement`, `fullDate.format`, `shiftDays`.
  function planHeader(date, label, period = 'day') {
    const controls = document.createElement('div');
    controls.className = 'calendar-payment-add';
    const periodLabel = period === 'week' ? 'Неделя: ' + fullDate.format(date) + ' — ' + fullDate.format(shiftDays(date, 6)) : fullDate.format(date);
    for (const operation of ['incoming', 'outgoing']) {
      const button = document.createElement('button'); button.type = 'button';
      button.textContent = operation === 'incoming' ? '+' : '−';
      button.dataset.calendarPaymentAdd = operation;
      button.dataset.calendarDate = dateKey(date);
      button.dataset.calendarPeriod = period;
      button.disabled = (period === 'week' ? shiftDays(date, 6) : date) < range.from || date > range.through;
      button.setAttribute('aria-label', (operation === 'incoming' ? 'Запланировать получение оплаты' : 'Запланировать платёж') + ' · ' + periodLabel);
      controls.append(button);
    }
    const plans = document.createElement('div');
    plans.className = 'calendar-invoice-plans'; plans.dataset.date = dateKey(date); plans.dataset.period = period;
    const payments = document.createElement('div'); payments.className = 'calendar-payment-columns';
    for (const operation of ['incoming', 'outgoing']) {
      const column = document.createElement('div'); column.className = 'calendar-plan-column';
      column.dataset.planColumn = operation; payments.append(column);
    }
    const rail = document.createElement('div');
    rail.className = 'calendar-date-rail';
    rail.append(controls, label); plans.append(payments, rail);
    return plans;
  }

  // Строит область планов или ручных переносов платежей.
  // Использует `document.createElement`, `dateKey`, `area.setAttribute`.
  function carryoverHeader(week) {
    const area = document.createElement("div"), payments = document.createElement("div");
    area.className = "calendar-invoice-plans calendar-carryover-plans";
    area.dataset.period = "carryover"; area.dataset.date = dateKey(week);
    area.setAttribute("role", "group");
    area.setAttribute("aria-label", "Переносы доходов и расходов · неделя с " + fullDate.format(week));
    payments.className = "calendar-payment-columns";
    for (const operation of ["incoming", "outgoing"]) {
      const column = document.createElement("div"); column.className = "calendar-plan-column";
      column.dataset.planColumn = operation; payments.append(column);
    }
    area.append(payments); return area;
  }

  // Показывает компонент по полученным данным и текущему состоянию в модуле календарной сетки.
  // Восстанавливает размер и рассчитывает регулярные показы только для построенных недель.
  function show(nextOrders, nextEvents, nextInvoicePlans, now = new Date(), nextBudgetRows) {
    if (!initialized && get("calendarResize")) {
      visibleWeekCount = readVisibleWeekCount();
      get("calendarViewport").classList.toggle("is-expanded", visibleWeekCount > DEFAULT_VISIBLE_WEEKS);
    }
    if (Array.isArray(nextOrders)) orders = nextOrders.filter(order => !order.work_supplier);
    if (Array.isArray(nextEvents)) events = nextEvents;
    if (Array.isArray(nextInvoicePlans)) invoicePlans = nextInvoicePlans;
    if (Array.isArray(nextBudgetRows)) budgetRows = nextBudgetRows.filter(row => row.category === "regular" && row.payment_date && !row.deleted);
    hasMonthlyPayments = budgetRows.some(row => row.repeat === "monthly");
    const current = monday(moscowDate(now)), currentKey = dateKey(current);
    const anchors = regularRangeAnchors(budgetRows, currentKey, showHistory);
    const horizon = [expandedThrough, hasMonthlyPayments && (regularThrough || dateKey(shiftDays(current, 28)))].filter(Boolean).sort().at(-1);
    const stickers = typeof CalendarStickers === "undefined" ? null : CalendarStickers;
    const nextRange = calendarRange(now, orders, events, [...invoicePlans, ...anchors, ...previousRegularPlans(budgetRows, current)], showHistory, stickers?.weeks(), visibleWeekCount, horizon);
    if (builtFor !== dateKey(nextRange.today) || !range || range.weeks.join() !== nextRange.weeks.join()) {
      const viewport = get("calendarViewport"), index = weekIndex(viewport.scrollTop);
      const visibleWeek = range ? new Date(range.weeks[index] + "T00:00:00Z") : nextRange.today;
      const offset = range ? viewport.scrollTop - (weekTops[index] || 0) : 0;
      range = nextRange;
      builtFor = dateKey(range.today);
      const weeks = get("calendarWeeks"), existing = new Map([...weeks.children].map((row) => [row.dataset.week, row]));
      const focused = weeks.contains(document.activeElement) ? document.activeElement : null;
      const retained = new Set(range.weeks);
      for (const [key, row] of existing) if (!retained.has(key)) row.remove();
      let before = weeks.firstElementChild;
      for (const key of range.weeks) {
        const week = new Date(key + "T00:00:00Z");
        let row = existing.get(key);
        if (!row) {
          row = document.createElement("div");
          row.className = "calendar-week";
          row.dataset.week = dateKey(week);
          const orderCell = document.createElement("div"), content = document.createElement("div"), list = document.createElement("ul");
          orderCell.className = "calendar-day calendar-orders-cell";
          orderCell.style.gridArea = "1 / 1";
          orderCell.append(carryoverHeader(week));
          content.className = "calendar-week-content";
          list.className = "calendar-orders-list";
          list.setAttribute("aria-label", "Заказы на неделю: " + fullDate.format(week) + " — " + fullDate.format(shiftDays(week, 6)));
          const free = document.createElement("div"), spacer = document.createElement("div");
          free.className = "calendar-free-events";
          spacer.className = "calendar-compact-orders";
          spacer.setAttribute("role", "group");
          spacer.setAttribute("aria-label", "Мелкие заказы · неделя с " + fullDate.format(week));
          free.append(spacer);
          for (let column = 0; column < 8; column++) {
            const cell = document.createElement("div"), add = document.createElement("button");
            cell.className = "calendar-free-column";
            add.type = "button";
            add.className = "calendar-event-slot calendar-free-add";
            add.dataset.calendarEvent = "";
            add.dataset.calendarFree = "new";
            add.textContent = "+";
            cell.append(add);
            free.append(cell);
          }
          content.append(list, free);
          row.append(orderCell);
          const weekCell = document.createElement("div"), weekLabel = document.createElement("span");
          weekCell.className = "calendar-day calendar-week-events-cell";
          weekCell.style.gridArea = "1 / 2";
          weekLabel.className = "calendar-week-number";
          weekLabel.textContent = weekNumber(week);
          weekLabel.setAttribute("aria-label", "Неделя " + weekNumber(week) + ": " + fullDate.format(week) + " — " + fullDate.format(shiftDays(week, 6)));
          weekCell.append(planHeader(week, weekLabel, 'week'));
          row.append(weekCell);
          for (let day = 0; day < 7; day++) {
            const date = shiftDays(week, day), cell = document.createElement("div"), label = document.createElement("time");
            cell.className = "calendar-day" + (day > 4 ? " weekend" : "") + (date < range.from || date > range.through ? " calendar-outside" : "");
            cell.style.gridArea = "1 / " + (day + 3);
            label.dateTime = dateKey(date);
            label.setAttribute("aria-label", fullDate.format(date));
            label.textContent = String(date.getUTCDate());
            cell.append(planHeader(date, label));
            row.append(cell);
          }
          row.append(content);
        }
        for (const label of row.querySelectorAll("time")) {
          label.classList.toggle("calendar-today", label.dateTime === builtFor);
          if (label.dateTime === builtFor) label.setAttribute("aria-current", "date");
          else label.removeAttribute("aria-current");
        }
        if (row !== before) weeks.insertBefore(row, before);
        before = row.nextElementSibling;
      }
      if (focused && !focused.isConnected) viewport.focus({ preventScroll: true });
      measureWeeks();
      scrollToWeek(visibleWeek);
      viewport.scrollTop = Math.max(0, Math.min(maxScroll(), viewport.scrollTop + offset));
      updateHeading();
    } else updateHeading();
    renderWeekOrders();
    renderFreeEvents();
    renderInvoicePlans(regularPlans(budgetRows, weekMonths(range.weeks)));
    stickers?.render();
    if (initialized) return;
    initialized = true;
    const viewport = get("calendarViewport");
    get("calendarToday").addEventListener("click", () => { show(); scrollToWeek(range.today); });
    get("calendarEarlier").addEventListener("click", () => { scrollToIndex(weekIndex(viewport.scrollTop) - 1); });
    get("calendarLater").addEventListener("click", () => {
      const index = weekIndex(viewport.scrollTop);
      if (index >= maxWeekIndex() && canExtendRegularCalendar()) {
        regularThrough = dateKey(shiftDays(range.through, 22));
        show();
      }
      scrollToIndex(index + 1);
    });
    const handle = get("calendarResize");
    if (handle) bindResizeHandle(handle);
    const history = get("calendarHistory");
    if (history) history.addEventListener("change", () => {
      showHistory = history.checked;
      history.parentElement.title = showHistory ? "Скрыть прошедшие недели без актуальных невыполненных событий" : "Показать старые недели, включая выполненные и неактуальные записи";
      show();
    });
    viewport.addEventListener("scroll", () => { if (!frame) frame = requestAnimationFrame(updateHeading); }, { passive: true });
    viewport.addEventListener("keydown", (event) => {
      if (event.target === viewport && (event.key === "Home" || event.key === "End")) {
        event.preventDefault();
        scrollToIndex(event.key === "Home" ? 0 : maxWeekIndex());
      }
    });
    // Refit the viewport when either the week rows or the visible width change.
    const observer = new ResizeObserver(sizeInvoicePlanHeaders);
    observer.observe(get("calendarWeeks"));
    observer.observe(viewport);
  }
  // Выбирает две или три недели снимка независимо от просмотра истории.
  // Предыдущую неделю удерживает актуальное невыполненное событие или регулярный платёж.
  function snapshotRange(now = new Date(), calendarOrders = orders, freeEvents = events, plans = invoicePlans, rules = budgetRows) {
    const today = moscowDate(now), current = monday(today), previous = dateKey(shiftDays(current, -7));
    const hasPrevious = calendarOrders.some(order => !order.work_supplier && order.calendar_compact !== true && visibleOrderWeeks(order, today).includes(previous)) ||
      [...freeEvents, ...plans].some(event => !event.deleted && pendingRecord(event) && event.date >= previous && event.date < dateKey(current)) ||
      previousRegularPlans(rules, current).length > 0;
    const start = hasPrevious ? shiftDays(current, -7) : current, end = shiftDays(current, 13);
    return { start, end, count: hasPrevious ? 3 : 2 };
  }
  // Создаёт отдельный DOM календаря для рендера общего PNG.
  // Исключает стикеры, строки прошлой истории и их пустые заголовки.
  function createSnapshot(now = new Date()) {
    const { start, end, count } = snapshotRange(now);
    const snapshot = document.createElement("section");
    snapshot.className = "home-calendar calendar-snapshot";
    snapshot.setAttribute("aria-hidden", "true");
    snapshot.inert = true;
    const title = document.createElement("h2");
    title.textContent = "Зигзаг · " + fullDate.format(start) + " — " + fullDate.format(end);
    snapshot.append(title, get("homeCalendar").querySelector(".calendar-weekdays").cloneNode(true));
    for (let index = 0; index < count; index++) {
      const key = dateKey(shiftDays(start, index * 7));
      const row = [...get("calendarWeeks").children].find((item) => item.dataset.week === key);
      if (!row) throw new Error("Обнови календарь перед отправкой нужных недель");
      const clone = row.cloneNode(true);
      for (const sticker of clone.querySelectorAll(".calendar-sticker")) sticker.remove();
      const visible = new Set(orders.filter(order => visibleOrderWeeks(order, moscowDate(now)).includes(key)).map(order => JSON.stringify([order.id, order.path])));
      for (const item of clone.querySelectorAll(".calendar-order-row")) if (!visible.has(item.dataset.orderKey)) item.remove();
      for (const heading of clone.querySelectorAll(".calendar-orders-list > .calendar-order-group")) {
        if (heading.nextElementSibling?.dataset.groupKey !== heading.dataset.groupKey) heading.remove();
      }
      snapshot.append(clone);
    }
    for (const element of snapshot.querySelectorAll("[id]")) element.removeAttribute("id");
    return { element: snapshot, start: dateKey(start), through: dateKey(end) };
  }
  return { show, calendarRange, createSnapshot, snapshotRange, updateOrderEvent, regularPaymentDate, regularPlans };
})();
