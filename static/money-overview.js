const MoneyOverview = (() => {
  const COUNT = 3;
  const money = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
  const monthName = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });
  const shortDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" });
  const compactDate = new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
  // Экранирует текст перед вставкой в HTML-разметку или атрибут.
  // Заменяет &, <, >, кавычки и апостроф на безопасные HTML-сущности.
  const escape = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  // Вычисляет строковый ключ месяца для группировки платежей.
  // Использует `date.toISOString().slice`, `date.toISOString`.
  const key = (date) => date.toISOString().slice(0, 7);
  // Сдвигает ключ месяца на заданное число месяцев.
  // Использует `Date`, `Date.UTC`, `Number`.
  const shift = (month, offset) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + offset, 1));
  // Вычисляет ключ текущего месяца по Москве.
  // Использует `Intl.DateTimeFormat`, `Date`.
  const currentMonth = () => new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", timeZone: "Europe/Moscow" }).format(new Date());
  let offset = 0, plans = [], initialized = false, rendered = "", homeExpanded = false;
  let budgetRows = [], budgetEdit = null, budgetWrites = 0;

  // Строит последовательность трёх месяцев сводки.
  // Использует `Array.from`, `Map`, `result.map`.
  function months(records, firstMonth) {
    const result = Array.from({ length: COUNT }, (_, index) => ({
      key: key(shift(firstMonth, index)), incoming: [], outgoing: [], income: 0, expense: 0,
    }));
    const byMonth = new Map(result.map((month) => [month.key, month]));
    for (const plan of records) {
      if (!["incoming", "outgoing"].includes(plan.operation) || !Number.isSafeInteger(plan.amount) || plan.amount <= 0 ||
          (plan.is_inactive === undefined ? false : plan.is_inactive) !== false ||
          (plan.is_completed === undefined ? false : plan.is_completed) !== false) continue;
      // Weekly plans belong wholly to the month of their calendar Monday.
      const month = byMonth.get(plan.date?.slice(0, 7));
      if (!month) continue;
      month[plan.operation].push(plan);
      month[plan.operation === "incoming" ? "income" : "expense"] += plan.amount;
    }
    for (const month of result) {
      for (const direction of ["incoming", "outgoing"]) month[direction].sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
    }
    return result;
  }

  // Строит строку одного платежа помесячной сводки.
  // Использует `money.format`, `shortDate.format`, `Date`.
  function item(plan) {
    const amount = (plan.operation === "incoming" ? "+" : "−") + money.format(plan.amount / 100);
    const date = shortDate.format(new Date(plan.date + "T00:00:00Z"));
    const period = plan.period === "week" ? "Неделя с " + date : date;
    const inlineDate = (plan.period === "week" ? "нед. " : "") + compactDate.format(new Date(plan.date + "T00:00:00Z"));
    const caption = plan.path ? plan.title : plan.text || "Без заказа";
    const context = plan.path ? [plan.client, plan.object, plan.text].filter(Boolean).join(" · ") : "";
    const description = [period, plan.operation === "incoming" ? "Приход" : "Расход", amount + " ₽", caption, context, plan.invoice_label].filter(Boolean).join(" · ");
    const attrs = ' class="money-item" data-money-item="' + escape(plan.id) + '" title="' + escape(description) + '" aria-label="' + escape(description) + '"';
    const contents = '<span class="money-item-date">' + escape(inlineDate) + '</span><span class="money-item-caption">' + escape(caption) +
      '</span><strong class="money-item-amount">' + escape(amount) + '</strong>';
    return '<li>' + (plan.path ? '<a href="?path=' + encodeURIComponent(plan.path) + '" data-money-path="' + escape(plan.path) + '"' + attrs + '>' + contents + '</a>' :
      '<button type="button"' + attrs + ' data-money-plan="' + escape(plan.id) + '">' + contents + '</button>') + '</li>';
  }

  // Возвращает поколение сохранений бюджета на начало запроса сводки.
  // Меняется при начале и завершении записи, чтобы пропускать устаревшие ответы.
  function writeVersion() {
    return budgetWrites;
  }

  // Обновляет строки помесячного бюджета из общего опроса.
  // Список, запрошенный до или во время записи, не заменяет более новый результат.
  function updateBudget(records, generation) {
    if (Array.isArray(records) && generation === budgetWrites) budgetRows = records;
  }

  // Выбирает цвет суммы по её знаку для строк и итогов сводки.
  // Для нуля возвращает пустой класс, чтобы сохранить обычный цвет.
  function amountSignClass(amount) {
    if (amount < 0) return "negative";
    return amount > 0 ? "positive" : "";
  }

  // Строит колонку бюджета с кнопками добавления положительной и отрицательной суммы в шапке.
  // Каждая сохранённая строка открывает тот же редактор по UUID.
  function budgetColumn(month, rows) {
    const items = rows.map(row => {
      const amount = money.format(row.amount / 100);
      const label = escape(row.title + " · " + amount + " ₽");
      return '<li><button type="button" class="money-item money-budget-item" data-money-budget="' + escape(row.id) +
        '" data-money-item="budget-' + escape(row.id) + '" title="' + label + '" aria-label="' + label +
        '"><span class="money-item-caption">' + escape(row.title) + '</span><strong class="money-item-amount ' + amountSignClass(row.amount) + '">' +
        escape(amount) + '</strong></button></li>';
    });
    const period = escape(monthName.format(shift(month, 0)));
    const controls = [["+", "+", "положительную"], ["-", "−", "отрицательную"]].map(([sign, glyph, label]) =>
      '<button type="button" data-money-add-budget="' + month + '" data-money-budget-sign="' + sign + '" data-money-item="budget-add-' + month + sign +
      '" aria-label="Добавить ' + label + ' строку бюджета · ' + period + '" title="Добавить ' + label + ' строку">' + glyph + '</button>');
    return '<div class="money-direction money-budget"><div class="money-budget-heading"><h4>Бюджет/План</h4><div class="money-budget-actions">' +
      controls.join("") + '</div></div><ul>' + items.join("") + '</ul></div>';
  }

  // Возвращает клавиатурный фокус строке или кнопке после обновления сводки.
  // Сопоставляет постоянный ключ элемента и сохраняет положение прокрутки.
  function focusItem(identity) {
    if (!identity) return;
    [...document.querySelectorAll("#moneyMonths [data-money-item]")]
      .find(node => node.dataset.moneyItem === identity)?.focus({ preventScroll: true });
  }

  // Отображает планы платежей, бюджет и общий итог месяца с учётом знаков.
  // При изменении данных сохраняет прокрутку и фокус доступной строки.
  function render() {
    const container = document.getElementById("moneyMonths");
    const data = months(plans, key(shift(currentMonth(), offset)));
    const markup = data.map((month) => {
      const budget = budgetRows.filter(row => row.month === month.key);
      const budgetTotal = budget.reduce((total, row) => total + row.amount, 0);
      const netTotal = month.income - month.expense + budgetTotal;
      return '<section class="money-month" aria-label="' + escape(monthName.format(shift(month.key, 0))) + '">' +
        '<h3>' + escape(monthName.format(shift(month.key, 0))) + '</h3><div class="money-month-columns">' +
        ["incoming", "outgoing"].map((direction) => '<div class="money-direction money-' + direction + '"><h4>' + (direction === "incoming" ? 'Приходы' : 'Расходы') + '</h4><ul>' +
          (month[direction].map(item).join("") || '<li class="money-empty">Нет планов</li>') + '</ul></div>').join("") + budgetColumn(month.key, budget) + '</div>' +
        '<footer class="money-totals"><div class="money-total-columns">' +
        '<p class="money-total money-total-incoming"><span>Приходы</span><strong>' + money.format(month.income / 100) + '</strong></p>' +
        '<p class="money-total money-total-outgoing"><span>Расходы</span><strong>' + money.format(month.expense / 100) + '</strong></p>' +
        '<p class="money-total money-total-budget"><span>Бюджет/План</span><strong class="' + amountSignClass(budgetTotal) + '">' +
        money.format(budgetTotal / 100) + '</strong></p></div>' +
        '<p class="money-net-total">ИТОГО <strong class="' + amountSignClass(netTotal) + '">' +
        (netTotal > 0 ? '+' : netTotal < 0 ? '−' : '') + money.format(Math.abs(netTotal) / 100) + ' ₽</strong></p></footer></section>';
    }).join("");
    if (rendered === markup) return;
    const focused = document.activeElement?.closest("[data-money-item]")?.dataset.moneyItem;
    const viewport = document.getElementById("moneyScroll"), pane = document.querySelector(".content-pane");
    const left = viewport.scrollLeft, top = pane.scrollTop;
    container.innerHTML = markup;
    rendered = markup;
    focusItem(focused);
    viewport.scrollLeft = left;
    pane.scrollTop = top;
  }

  // Обновляет состояние переключателя знака по введённой сумме бюджета.
  // Учитывает обычный дефис и типографский минус в начале поля.
  function updateBudgetSign(input) {
    document.getElementById("moneyBudgetSign").setAttribute("aria-pressed", String(/^\s*[-−]/.test(input.value)));
  }

  // Открывает редактор сохранённой или новой строки бюджета выбранного месяца.
  // Для новой отрицательной строки ставит минус, а черновой ввод переживает обновление таблицы.
  function openBudgetEditor(month, row = null, negative = false) {
    budgetEdit = { row, month, id: row?.id || freeCalendarIdentity(), focus: row ? "budget-" + row.id : "budget-add-" + month + (negative ? "-" : "+"), saving: false };
    document.getElementById("moneyBudgetMonth").textContent = monthName.format(shift(month, 0));
    document.getElementById("moneyBudgetName").value = row?.title || "";
    const amount = document.getElementById("moneyBudgetAmount");
    amount.value = row ? (row.amount / 100).toFixed(2).replace(".", ",") : negative ? "-" : "";
    updateBudgetSign(amount);
    document.getElementById("moneyBudgetState").textContent = "";
    document.getElementById("moneyBudgetDelete").hidden = !row;
    document.getElementById("moneyBudgetSave").disabled = document.getElementById("moneyBudgetDelete").disabled = false;
    document.getElementById("moneyBudgetDialog").showModal();
    document.getElementById("moneyBudgetName").focus();
  }

  // Сохраняет или удаляет строку бюджета с версией открытого редактора.
  // Подменяет строку ответом сервера, а при конфликте сохраняет ввод и перечитывает сводку.
  async function saveBudget(deleted = false) {
    const edit = budgetEdit;
    if (!edit || edit.saving || (deleted && !confirm("Удалить строку бюджета?"))) return;
    const dialog = document.getElementById("moneyBudgetDialog");
    const status = document.getElementById("moneyBudgetState");
    const controls = dialog.querySelectorAll("button, input");
    const title = deleted ? edit.row.title : document.getElementById("moneyBudgetName").value;
    const amount = deleted ? String(edit.row.amount / 100) : document.getElementById("moneyBudgetAmount").value;
    let conflict = false;
    edit.saving = true;
    budgetWrites++;
    controls.forEach(control => { control.disabled = true; });
    status.textContent = "Сохранение…";
    try {
      const saved = await request("/api/money-budget", { id: edit.id, revision: edit.row?.revision || 0, month: edit.month, title, amount, deleted });
      const index = budgetRows.findIndex(row => row.id === saved.id);
      if (saved.deleted) budgetRows = budgetRows.filter(row => row.id !== saved.id);
      else if (index === -1) budgetRows.push(saved);
      else budgetRows[index] = saved;
      edit.focus = saved.deleted ? "budget-add-" + edit.month + (saved.amount < 0 ? "-" : "+") : "budget-" + saved.id;
      render();
      dialog.close();
    } catch (error) {
      status.textContent = error.message;
      conflict = error.status === 409;
    } finally {
      budgetWrites++;
      edit.saving = false;
      controls.forEach(control => { control.disabled = false; });
      document.getElementById("moneyBudgetSave").disabled = document.getElementById("moneyBudgetDelete").disabled = conflict;
    }
    if (conflict) loadOrders().catch(() => {});
  }

  // Раскрывает или сворачивает таблицу вместе с навигацией в её шапке.
  // Обновляет доступное состояние кнопки и выводит свежие планы при раскрытии.
  function setExpanded(expanded) {
    document.getElementById("moneyToggle").setAttribute("aria-expanded", String(expanded));
    document.getElementById("moneyNavigation").hidden = !expanded;
    document.getElementById("moneyContent").hidden = !expanded;
    if (expanded) render();
  }

  // Монтирует общий блок сводки перед указанным элементом страницы и обновляет планы платежей.
  // Без элемента сводка скрыта, а на главной используется сохранённое в открытой странице раскрытие.
  function show(records, { anchor, collapsible, loaded = false, error = "" }) {
    const panel = document.getElementById("moneyOverview");
    panel.hidden = !anchor;
    if (!anchor) return;
    if (panel.nextElementSibling !== anchor) anchor.before(panel);
    const toggle = document.getElementById("moneyToggle");
    toggle.hidden = !collapsible;
    document.getElementById("moneyFixedTitle").hidden = collapsible;
    plans = records;
    document.getElementById("moneyScroll").hidden = !loaded;
    document.getElementById("moneyState").textContent = error ? (loaded ? "Нет связи с сервером · показаны последние загруженные планы" : "Не удалось загрузить планы календаря") :
      loaded ? "" : "Загрузка планов календаря…";
    document.getElementById("moneyContent").setAttribute("aria-busy", String(!loaded && !error));
    if (!initialized) {
      initialized = true;
      toggle.addEventListener("click", () => { homeExpanded = !homeExpanded; setExpanded(homeExpanded); });
      for (const [id, step] of [["moneyEarlier", -1], ["moneyLater", 1], ["moneyToday", 0]]) {
        document.getElementById(id).addEventListener("click", () => { offset = step ? offset + step : 0; render(); });
      }
      panel.addEventListener("click", (event) => {
        const rowId = event.target.closest("[data-money-budget]")?.dataset.moneyBudget;
        const add = event.target.closest("[data-money-add-budget]");
        const row = rowId && budgetRows.find(record => record.id === rowId);
        if (row) openBudgetEditor(row.month, row);
        else if (add) openBudgetEditor(add.dataset.moneyAddBudget, null, add.dataset.moneyBudgetSign === "-");
        const button = event.target.closest("[data-money-plan]");
        if (button) document.dispatchEvent(new CustomEvent("manager-plan-payment", { detail: { id: button.dataset.moneyPlan, path: "" } }));
      });
      const budgetDialog = document.getElementById("moneyBudgetDialog");
      const amount = document.getElementById("moneyBudgetAmount");
      amount.addEventListener("input", () => updateBudgetSign(amount));
      document.getElementById("moneyBudgetSign").addEventListener("click", () => {
        const value = amount.value.trimStart();
        amount.value = /^[-−]/.test(value) ? value.slice(1).trimStart() : "-" + value.replace(/^\+/, "");
        updateBudgetSign(amount);
        amount.focus();
      });
      document.getElementById("moneyBudgetForm").addEventListener("submit", (event) => { event.preventDefault(); saveBudget(); });
      document.getElementById("moneyBudgetDelete").addEventListener("click", () => saveBudget(true));
      document.getElementById("moneyBudgetCancel").addEventListener("click", () => budgetDialog.close());
      budgetDialog.addEventListener("cancel", (event) => { if (budgetEdit?.saving) event.preventDefault(); });
      budgetDialog.addEventListener("close", () => { focusItem(budgetEdit?.focus); budgetEdit = null; });
    }
    setExpanded(!collapsible || homeExpanded);
  }

  return { show, months, writeVersion, updateBudget };
})();
