const MoneyOverview = (() => {
  const COUNT = 3;
  const BUDGET_SECTIONS = [
    { category: "regular", scenario: "", label: "Регулярные" },
    { category: "plan", scenario: "pessimistic", label: "Пессимистичный" },
    { category: "plan", scenario: "optimistic", label: "Оптимистичный" },
  ];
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
  let budgetRows = [], budgetWrites = 0;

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
  // Сохраняет идентификатор и дату для общего контекстного меню календаря.
  function item(plan) {
    const amount = (plan.operation === "incoming" ? "+" : "−") + money.format(plan.amount / 100);
    const date = shortDate.format(new Date(plan.date + "T00:00:00Z"));
    const period = plan.period === "week" ? "Неделя с " + date : date;
    const inlineDate = (plan.period === "week" ? "нед. " : "") + compactDate.format(new Date(plan.date + "T00:00:00Z"));
    const caption = plan.path ? plan.title : plan.text || "Без заказа";
    const context = plan.path ? [plan.client, plan.object, plan.text].filter(Boolean).join(" · ") : "";
    const description = [period, plan.operation === "incoming" ? "Приход" : "Расход", amount + " ₽", caption, context, plan.invoice_label].filter(Boolean).join(" · ");
    const attrs = ' class="money-item" data-money-item="' + escape(plan.id) + '" title="' + escape(description) + '" aria-label="' + escape(description) +
      '" aria-haspopup="menu" data-money-payment-menu data-invoice-plan="' + escape(plan.id) + '" data-calendar-date="' + escape(plan.date) +
      '" data-calendar-period="' + escape(plan.period || "day") + '"';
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

  // Передаёт календарю последние прочитанные строки денежной сводки.
  // В расписание попадут только датированные строки «Регулярные».
  function budgetRecords() {
    return budgetRows;
  }

  // Выбирает цвет суммы по её знаку для строк и итогов сводки.
  // Для нуля возвращает пустой класс, чтобы сохранить обычный цвет.
  function amountSignClass(amount) {
    if (amount < 0) return "negative";
    return amount > 0 ? "positive" : "";
  }

  // Возвращает ключ кнопки добавления для месяца, раздела, сценария и знака.
  // Сохраняет точку возврата фокуса после закрытия редактора.
  function budgetAddKey(month, category, sign, scenario = "") {
    return "budget-add-" + month + "-" + (scenario || category) + sign;
  }

  // Возвращает отдельный ключ строки для каждого её показа.
  // Исходная дата различает два показа одной серии, перенесённые в один месяц.
  function budgetItemKey(month, identity, occurrenceDate = "") {
    return "budget-" + month + "-" + identity + (occurrenceDate && occurrenceDate.slice(0, 7) !== month ? "-" + occurrenceDate : "");
  }

  // Собирает строки и сумму каждой бюджетной колонки выбранного месяца.
  // Регулярные используют календарь, а строки сценария группируются независимо от знака суммы.
  function budgetSections(month) {
    const bySeries = new Map();
    for (const payment of HomeCalendar.regularPlans(budgetRows, [month])) {
      if (!bySeries.has(payment.budget_id)) bySeries.set(payment.budget_id, []);
      bySeries.get(payment.budget_id).push(payment);
    }
    return BUDGET_SECTIONS.map(section => {
      const { category, scenario } = section;
      const rows = budgetRows.flatMap(row => {
        if ((row.category ?? "plan") !== category) return [];
        if (scenario) {
          const savedScenario = row.scenario || (row.amount < 0 ? "pessimistic" : "optimistic");
          return row.month === month && savedScenario === scenario ? [row] : [];
        }
        if (row.payment_date) {
          return (bySeries.get(row.id) || []).map(payment => ({ ...row, payment }));
        }
        return row.month === month ? [row] : [];
      });
      const total = rows.reduce((sum, row) => row.payment?.is_completed || row.payment?.is_inactive ? sum : sum + row.amount, 0);
      return { ...section, rows, total };
    });
  }

  // Строит колонку бюджета с кнопками добавления положительной и отрицательной суммы в шапке.
  // Передаёт сценарий для новой строки и открывает сохранённую строку по UUID.
  function budgetColumn(month, { category, scenario, label: heading, rows }) {
    const items = rows.map(row => {
      const amount = money.format(row.amount / 100);
      const { payment } = row;
      const credit = row.credit_id ? MoneyCredits.get(row.credit_id) : null;
      const creditLabel = credit ? (credit.kind === "card" ? "Кредитка" : "Кредит") + " «" + credit.title + "»" : "";
      const creditCaption = credit && credit.title !== row.title ? '<span class="money-item-credit"> · ' + escape(credit.title) + '</span>' : '';
      const date = payment?.date, completed = payment?.is_completed, inactive = payment?.is_inactive;
      const dayLabel = date ? compactDate.format(new Date(date + "T00:00:00Z")) : "";
      const label = escape([dayLabel, row.title, creditLabel, amount + " ₽", row.repeat === "monthly" ? "Раз в месяц" : "", completed ? "Выполнено" : "",
        inactive ? "Неактуально" : ""].filter(Boolean).join(" · "));
      const day = dayLabel ? '<span class="money-item-date">' + escape(dayLabel) + '</span>' : '';
      const calendar = payment ? ' aria-haspopup="menu" data-money-payment-menu data-calendar-budget="' + escape(row.id) +
        '" data-calendar-budget-date="' + escape(payment.budget_date) + '" data-calendar-date="' + escape(date) + '" data-invoice-plan="' + escape(payment.id) + '"' : '';
      const classes = "money-item money-budget-item" + (day ? " money-dated-budget-item" : "") +
        (completed ? " money-budget-completed" : "") + (inactive ? " money-budget-inactive" : "");
      return '<li><button type="button"' + calendar + ' class="' + classes + '" data-money-budget="' + escape(row.id) +
        '" data-money-budget-month="' + month + '" data-money-item="' + escape(budgetItemKey(month, row.id, payment?.budget_date)) + '" title="' + label + '" aria-label="' + label +
        '">' + day + '<span class="money-item-caption">' + (completed ? '<span aria-hidden="true">✓ </span>' : '') + escape(row.title) + creditCaption +
        '</span><strong class="money-item-amount ' + amountSignClass(row.amount) + '">' +
        escape(amount) + '</strong></button></li>';
    });
    const period = escape(monthName.format(shift(month, 0)));
    const scenarioAttr = scenario ? ' data-money-budget-scenario="' + scenario + '"' : '';
    const controls = [["+", "+", "положительную"], ["-", "−", "отрицательную"]].map(([sign, glyph, label]) =>
      '<button type="button" data-money-add-budget="' + month + '" data-money-budget-category="' + category + '" data-money-budget-sign="' + sign +
      '"' + scenarioAttr + ' data-money-item="' + budgetAddKey(month, category, sign, scenario) + '" aria-label="Добавить ' + label + ' строку · ' + heading + ' · ' + period +
      '" title="Добавить ' + label + ' строку">' + glyph + '</button>');
    return '<div class="money-direction money-budget" data-money-budget-column="' + category + '"' + scenarioAttr + '><div class="money-budget-heading"><h4>' + heading + '</h4><div class="money-budget-actions">' +
      controls.join("") + '</div></div><ul>' + items.join("") + '</ul></div>';
  }

  // Выводит общий итог месяца с заданной подписью.
  // Форматирует рубли, знак и цвет по сумме в копейках.
  function netTotalRow(label, amount) {
    return '<span class="money-net-total">' + label + ' <strong class="' + amountSignClass(amount) + '">' +
      (amount > 0 ? '+' : amount < 0 ? '−' : '') + money.format(Math.abs(amount) / 100) + ' ₽</strong></span>';
  }

  // Возвращает клавиатурный фокус строке или кнопке после обновления сводки.
  // Сопоставляет постоянный ключ элемента и сохраняет положение прокрутки.
  function focusItem(identity) {
    if (!identity) return;
    [...document.querySelectorAll("#moneyMonths [data-money-item]")]
      .find(node => node.dataset.moneyItem === identity)?.focus({ preventScroll: true });
  }

  // Обновляет кредитные записи, пять месячных колонок и три итога по выбранным сценариям.
  // При изменении данных сохраняет прокрутку и фокус доступной строки.
  function render() {
    const viewport = document.getElementById("moneyScroll");
    MoneyCredits.show(budgetRows, !viewport.hidden);
    const container = document.getElementById("moneyMonths");
    const data = months(plans, key(shift(currentMonth(), offset)));
    const markup = data.map((month) => {
      const sections = budgetSections(month.key);
      const [regular, pessimistic, optimistic] = sections;
      const netWithoutPlan = month.income - month.expense + regular.total;
      return '<section class="money-month" aria-label="' + escape(monthName.format(shift(month.key, 0))) + '">' +
        '<h3>' + escape(monthName.format(shift(month.key, 0))) + '</h3><div class="money-month-columns">' +
        ["incoming", "outgoing"].map((direction) => '<div class="money-direction money-' + direction + '"><h4>' + (direction === "incoming" ? 'Приходы' : 'Расходы') + '</h4><ul>' +
          (month[direction].map(item).join("") || '<li class="money-empty">Нет планов</li>') + '</ul></div>').join("") +
        sections.map(section => budgetColumn(month.key, section)).join("") + '</div>' +
        '<footer class="money-totals"><div class="money-total-columns">' +
        '<p class="money-total money-total-incoming"><span>Приходы</span><strong>' + money.format(month.income / 100) + '</strong></p>' +
        '<p class="money-total money-total-outgoing"><span>Расходы</span><strong>' + money.format(month.expense / 100) + '</strong></p>' +
        sections.map(({ label, total }) => '<p class="money-total money-total-budget"><span>' + label + '</span><strong class="' +
          amountSignClass(total) + '">' + money.format(total / 100) + '</strong></p>').join("") + '</div>' +
        '<div class="money-net-totals">' + netTotalRow("ИТОГО без плана", netWithoutPlan) + ' ' +
        netTotalRow("Пессимистичный прогноз", netWithoutPlan + pessimistic.total) + ' ' +
        netTotalRow("Оптимистичный прогноз", netWithoutPlan + optimistic.total) + '</div></footer></section>';
    }).join("");
    if (rendered === markup) return;
    const focused = document.activeElement?.closest("[data-money-item]")?.dataset.moneyItem;
    const pane = document.querySelector(".content-pane");
    const left = viewport.scrollLeft, top = pane.scrollTop;
    container.innerHTML = markup;
    rendered = markup;
    focusItem(focused);
    viewport.scrollLeft = left;
    pane.scrollTop = top;
  }

  // Вносит серверную версию строки бюджета в текущую сводку.
  // Запоздавшее подтверждение не заменяет более свежую ревизию строки.
  function applyBudgetRecord(saved) {
    const index = budgetRows.findIndex(row => row.id === saved.id);
    if (index !== -1 && budgetRows[index].revision > saved.revision) return;
    if (saved.deleted) budgetRows = budgetRows.filter(row => row.id !== saved.id);
    else if (index === -1) budgetRows.push(saved);
    else budgetRows[index] = saved;
  }

  // Обновляет сводку после сохранения кредитной записи.
  // После удаления применяет ревизии платежей, которые сервер отвязал в той же транзакции.
  function applyCreditChange(changedPayments) {
    if (changedPayments?.length) {
      budgetWrites++;
      for (const payment of changedPayments) applyBudgetRecord(payment);
    }
    if (!document.getElementById("moneyContent").hidden) render();
  }

  // Сохраняет строку или отметку регулярного платежа и обновляет сводку.
  // Отбрасывает ответы опроса до окончания записи и не заменяет более новую ревизию.
  async function writeBudget(payload, route = "/api/money-budget") {
    budgetWrites++;
    try {
      const saved = await request(route, payload);
      applyBudgetRecord(saved);
      if (!document.getElementById("moneyContent").hidden) render();
      return saved;
    } finally {
      budgetWrites++;
    }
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
        const item = event.target.closest("[data-money-budget]");
        const add = event.target.closest("[data-money-add-budget]");
        const row = item && budgetRows.find(record => record.id === item.dataset.moneyBudget);
        if (row || add) document.dispatchEvent(new CustomEvent("manager-plan-payment", { detail: row ? {
          budget: row, focusKey: item.dataset.moneyItem, focusMonth: item.dataset.moneyBudgetMonth,
        } : {
          month: add.dataset.moneyAddBudget, mode: add.dataset.moneyBudgetCategory, operation: add.dataset.moneyBudgetSign === "-" ? "outgoing" : "incoming",
          scenario: add.dataset.moneyBudgetScenario, focusKey: add.dataset.moneyItem,
        } }));
        const button = event.target.closest("[data-money-plan]");
        if (button) document.dispatchEvent(new CustomEvent("manager-plan-payment", { detail: { id: button.dataset.moneyPlan, path: "" } }));
      });
    }
    setExpanded(!collapsible || homeExpanded);
  }

  return { show, months, writeVersion, updateBudget, budgetRecords, writeBudget, applyCreditChange, budgetAddKey, budgetItemKey, focusItem };
})();
