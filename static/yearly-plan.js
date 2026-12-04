(() => {
  const api = "/api/yearly-plan";
  const positionKey = "manager.yearlyPlanPosition", openKey = "manager.yearlyPlanOpen";
  const panel = $("yearlyPlan"), toggle = $("yearlyPlanToggle"), grip = $("yearlyPlanGrip");
  const list = $("yearlyPlanList");
  const headings = [...list.parentElement.tHead.rows[0].cells].slice(1);
  const form = $("yearlyPlanEdit"), input = $("yearlyPlanText"), goalSelect = $("yearlyPlanGoal");
  const periods = ["Цели года", "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  list.innerHTML = periods.map((period, month) => '<tr data-plan-month="' + month + '"><th scope="row">' + period + '</th>' +
    [0, 1].map(column => '<td data-plan-column="' + column + '"><div class="yearly-plan-items">' +
      '<ul class="yearly-plan-list"></ul><button class="icon-button" data-plan-add type="button">+</button>' +
      '</div></td>').join("") + '</tr>').join("");
  const periodRows = [...list.rows];
  let year, plans = [[], []], ready = false, loadVersion = 0;
  let editing = null, confirming = false, unavailable = false, saving = false;
  let position = null, drag = null;
  let restoreOpen = false;
  try {
    restoreOpen = localStorage.getItem(openKey) === "1";
    const saved = JSON.parse(localStorage.getItem(positionKey));
    if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) position = saved;
  } catch {}

  // Удерживает плавающую панель в видимой области окна.
  // При перетаскивании сдвигает только панель, после жеста задаёт постоянные координаты.
  function place(target = drag?.target ?? position) {
    if (panel.hidden) return;
    const viewport = window.visualViewport;
    const width = viewport?.width ?? window.innerWidth, height = viewport?.height ?? window.innerHeight;
    const left = (viewport?.offsetLeft ?? 0) + 10, top = (viewport?.offsetTop ?? 0) + 10;
    if (!drag) {
      panel.style.setProperty("--yearly-plan-width", Math.max(0, width - 20) + "px");
      panel.style.setProperty("--yearly-plan-height", Math.max(0, height - 20) + "px");
    }
    const right = left + width - 20 - panel.offsetWidth;
    const bottom = top + height - 20 - panel.offsetHeight;
    const x = Math.max(left, Math.min(target?.x ?? right - 6, right));
    const y = Math.max(top, Math.min(target?.y ?? top + 94, bottom));
    if (drag) {
      panel.style.transform = "translate3d(" + (x - drag.left) + "px, " + (y - drag.top) + "px, 0)";
    } else {
      panel.style.left = x + "px";
      panel.style.top = y + "px";
    }
    return { x, y };
  }

  // Запоминает итог ручного перемещения панели.
  // Настройка действует только в этом браузере, а отказ localStorage не мешает перетаскиванию.
  function rememberPosition(target) {
    if (panel.hidden) return;
    position = place(target);
    try { localStorage.setItem(positionKey, JSON.stringify(position)); } catch {}
  }

  // Завершает захват указателя и возвращает обычное выделение текста.
  // Отменяет ожидающий кадр и сохраняет положение только у завершённого перемещения.
  function endDrag(commit) {
    if (!drag) return;
    const { id, target, frame } = drag;
    drag = null;
    cancelAnimationFrame(frame);
    if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
    panel.style.removeProperty("transform");
    document.documentElement.classList.remove("is-dragging-yearly-plan");
    if (commit) rememberPosition(target);
  }

  // Показывает состояние чтения или сохранения рядом с содержимым панели.
  // Сообщение доступно скринридеру без перевода фокуса.
  function status(message = "", error = false) {
    const line = $("yearlyPlanStatus");
    line.textContent = message;
    line.classList.toggle("error", error);
  }

  // Обновляет ячейки целей и месяцев для двух соседних лет.
  // Каждый столбец показывает записи и связи только своего года, форма остаётся в своей ячейке.
  function renderBrowse() {
    for (const [column, plan] of plans.entries()) {
      const displayedYear = year + column;
      headings[column].textContent = displayedYear;
      const byMonth = periodRows.map(() => []);
      if (ready) for (const row of plan) byMonth[row.month].push(row);
      const goals = new Map(byMonth[0].map(row => [row.id, row.title]));
      periodRows.forEach((period, month) => {
        const cell = period.cells[column + 1];
        const caption = month ? "Добавить задачу · " + periods[month] : "Добавить цель года";
        cell.querySelector("[data-plan-add]").setAttribute("aria-label", caption + " · " + displayedYear);
        cell.querySelector("ul").innerHTML = byMonth[month].map(row => {
          const goal = goals.get(row.goal_id);
          const title = escapeHtml(row.title);
          return '<li data-plan-entry="' + escapeHtml(row.id) + '"><label class="yearly-plan-row"><input type="checkbox"' +
            (row.completed ? ' checked' : '') + '><span><span class="yearly-plan-row-title">' + title + '</span>' +
            (goal ? '<small>' + escapeHtml(goal) + '</small>' : '') + '</span></label>' +
            '<button class="icon-button" data-plan-edit type="button" aria-label="Изменить «' + title + '»" title="Изменить">' +
            '<svg aria-hidden="true"><use href="#icon-edit"/></svg></button></li>';
        }).join("");
      });
    }
    updateControls();
  }

  // Обновляет доступность выбора года и действий в строках.
  // Во время редактирования и записи таблица остаётся видна, управление получает открытая форма.
  function updateControls() {
    const busy = Boolean(editing) || saving;
    $("yearlyPlanPrevious").disabled = busy || year <= 1;
    $("yearlyPlanNext").disabled = busy || year >= 9998;
    for (const control of list.querySelectorAll("[data-plan-add], [data-plan-edit], [data-plan-entry] input")) {
      control.disabled = busy || !ready;
    }
  }

  // Загружает пару лет при открытии, сдвиге на год и повторе после ошибки.
  // Поздние ответы не заменяют данные нового запроса.
  async function load() {
    const version = ++loadVersion;
    ready = false;
    $("yearlyPlanRetry").hidden = true;
    renderBrowse();
    status("Загружаю план…");
    try {
      const result = await Promise.all([year, year + 1].map(period => request(api + "?year=" + period)));
      if (version !== loadVersion) return;
      plans = result;
      ready = true;
      renderBrowse();
      status();
    } catch (error) {
      if (version !== loadVersion) return;
      status(error.message, true);
      $("yearlyPlanRetry").hidden = false;
    }
  }

  // Открывает или скрывает немодальную панель поверх рабочего экрана.
  // Запоминает ручной выбор, при автоматическом открытии сохраняет фокус страницы.
  function setOpen(open, { restore = false } = {}) {
    if (!open) endDrag(false);
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", open);
    if (!restore) {
      try { localStorage.setItem(openKey, open ? "1" : "0"); } catch {}
    }
    if (open) {
      if (!editing && !saving) {
        const today = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Europe/Moscow" });
        year = Math.min(9998, Number(today.format(new Date())));
        load();
      }
      place();
      if (!restore) (editing && !saving ? input : grip).focus({ preventScroll: true });
    } else if (toggle.getClientRects().length) {
      toggle.focus({ preventScroll: true });
    }
  }

  // Заполняет выбор цели доступными записями текущего года.
  // Прежняя привязка выбирается, пока её цель существует.
  function goalOptions(selected) {
    goalSelect.replaceChildren(new Option("Без цели", ""), ...plans[editing.year - year].filter(row => row.month === 0)
      .map(row => new Option(row.title, row.id, false, row.id === selected)));
  }

  // Переключает редактор на подтверждение удаления или обратно.
  // Подтверждение остаётся внутри панели, а задачи удаляемой цели сохраняются.
  function confirmDelete(value) {
    confirming = value;
    const prompt = $("yearlyPlanDeletePrompt");
    prompt.hidden = !value;
    if (value) prompt.textContent = editing.month === 0 ? "Удалить цель? Её задачи останутся в своих месяцах." : "Удалить задачу?";
    $("yearlyPlanDelete").textContent = value ? "Подтвердить удаление" : "Удалить";
    $("yearlyPlanSave").hidden = value;
  }

  // Открывает редактор цели или задачи в ячейке нужного периода.
  // UUID новой записи живёт до закрытия редактора, включая повтор запроса.
  function startEdit(column, month, row) {
    editing = row ?? {
      id: freeCalendarIdentity(), revision: 0, year: year + column, month,
      title: "", goal_id: null, completed: 0,
    };
    periodRows[month].cells[column + 1].append(form);
    form.hidden = false;
    unavailable = false;
    setSaving(false);
    $("yearlyPlanTextLabel").textContent = editing.month ? "Что сделать" : "Цель на год";
    $("yearlyPlanGoalLabel").hidden = editing.month === 0;
    $("yearlyPlanDelete").hidden = !editing.revision;
    input.value = editing.title;
    goalOptions(editing.goal_id);
    confirmDelete(false);
    status();
    input.focus();
  }

  // Возвращает фокус записи или плюсу в строке её периода после действия.
  // При закрытой панели оставляет фокус на рабочем экране.
  function focusBrowse(row, selector) {
    if (panel.hidden) return;
    const cell = periodRows[row.month].cells[row.year - year + 1];
    const control = cell.querySelector('[data-plan-entry="' + CSS.escape(row.id) + '"] ' + selector);
    (control ?? cell.querySelector("[data-plan-add]")).focus({ preventScroll: true });
  }

  // Возвращает из редактора к списку периода.
  // Отбрасывает форму после сохранения или явной отмены.
  function finishEdit() {
    const row = editing;
    editing = null;
    form.hidden = true;
    updateControls();
    focusBrowse(row, "button");
  }

  // Меняет доступность действий во время записи и при удалении из другой вкладки.
  // Закрытие и перетаскивание панели остаются доступными.
  function setSaving(value) {
    saving = value;
    updateControls();
    input.disabled = value;
    input.readOnly = unavailable;
    goalSelect.disabled = $("yearlyPlanSave").disabled = $("yearlyPlanDelete").disabled = value || unavailable;
    $("yearlyPlanCancel").disabled = value;
  }

  // Сохраняет строку и обновляет столбец её года ответом сервера.
  // При конфликте сохраняет введённый текст и требует повторного действия после чтения свежих данных.
  async function write(row, changes, focusSelector) {
    if (saving) return;
    setSaving(true);
    status("Сохраняю…");
    const column = row.year - year;
    let saved = false;
    try {
      plans[column] = await request(api, { ...row, completed: Boolean(row.completed), deleted: false, ...changes });
      saved = true;
      status();
    } catch (error) {
      let message = error.message;
      if (error.status === 409) {
        try {
          plans[column] = await request(api + "?year=" + row.year);
          if (editing) {
            const current = plans[column].find(item => item.id === editing.id);
            unavailable = !current && Boolean(editing.revision);
            const goal = goalSelect.value;
            goalOptions(goal);
            if (current) editing = current;
            confirmDelete(false);
            if (unavailable) message = "Запись удалена в другом окне. Твой текст остался в поле.";
            else if (current) message += ". Текущий текст — «" + current.title + "». Проверь ввод и повтори действие.";
            else message += ". Проверь выбранную цель и сохрани ещё раз.";
          } else {
            message += ". Список обновлён, нажми ещё раз.";
          }
        } catch {
          message += ". Не удалось обновить план.";
        }
      }
      status(message, true);
    } finally {
      setSaving(false);
      renderBrowse();
      if (editing && saved) finishEdit();
      else if (editing && !panel.hidden) (unavailable ? $("yearlyPlanCancel") : input).focus({ preventScroll: true });
      else if (!editing) focusBrowse(row, focusSelector);
    }
  }

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  $("yearlyPlanClose").addEventListener("click", () => setOpen(false));
  $("yearlyPlanRetry").addEventListener("click", load);
  $("yearlyPlanPrevious").addEventListener("click", () => { year--; load(); });
  $("yearlyPlanNext").addEventListener("click", () => { year++; load(); });
  $("yearlyPlanCancel").addEventListener("click", () => {
    if (confirming) confirmDelete(false);
    else { status(); finishEdit(); }
  });
  $("yearlyPlanDelete").addEventListener("click", () => {
    if (confirming) write(editing, { deleted: true }, "button");
    else confirmDelete(true);
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (confirming || unavailable) return;
    const title = input.value.trim();
    if (!title) { status("Введи текст записи.", true); return; }
    write(editing, { title, goal_id: goalSelect.value || null }, "button");
  });
  list.addEventListener("click", event => {
    const button = event.target.closest("[data-plan-add], [data-plan-edit]");
    if (!button || button.disabled) return;
    const month = Number(button.closest("[data-plan-month]").dataset.planMonth);
    const column = Number(button.closest("[data-plan-column]").dataset.planColumn);
    const id = button.closest("[data-plan-entry]")?.dataset.planEntry;
    startEdit(column, month, plans[column].find(row => row.id === id));
  });
  list.addEventListener("change", event => {
    const checkbox = event.target;
    if (!checkbox.matches('[type="checkbox"]')) return;
    const entry = checkbox.closest("[data-plan-entry]");
    const column = Number(entry.closest("[data-plan-column]").dataset.planColumn);
    write(plans[column].find(row => row.id === entry.dataset.planEntry), { completed: checkbox.checked }, "input");
  });
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      setOpen(false);
    }
  });
  grip.addEventListener("keydown", event => {
    const step = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[event.key];
    if (!step || drag) return;
    event.preventDefault();
    rememberPosition({ x: panel.offsetLeft + step[0], y: panel.offsetTop + step[1] });
  });
  grip.addEventListener("pointerdown", event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    grip.focus({ preventScroll: true });
    window.getSelection()?.removeAllRanges();
    const { left, top } = panel.getBoundingClientRect();
    grip.setPointerCapture(event.pointerId);
    drag = {
      id: event.pointerId, left, top, dx: event.clientX - left, dy: event.clientY - top,
      target: { x: left, y: top }, frame: 0,
    };
    document.documentElement.classList.add("is-dragging-yearly-plan");
  });
  grip.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.id) return;
    drag.target = { x: event.clientX - drag.dx, y: event.clientY - drag.dy };
    if (!drag.frame) {
      drag.frame = requestAnimationFrame(() => {
        drag.frame = 0;
        place();
      });
    }
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    grip.addEventListener(type, event => { if (event.pointerId === drag?.id) endDrag(true); });
  }
  window.addEventListener("blur", () => endDrag(true));
  new ResizeObserver(() => place()).observe(panel);
  window.addEventListener("resize", () => place());
  window.visualViewport?.addEventListener("resize", () => place());
  window.visualViewport?.addEventListener("scroll", () => place());
  if (restoreOpen) setOpen(true, { restore: true });
})();
