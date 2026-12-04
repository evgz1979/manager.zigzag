const MoneyCredits = (() => {
  const kinds = { loan: "Кредит", card: "Кредитная карта" };
  const money = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const editorFields = ["moneyCreditTitle", "moneyCreditKind", "moneyCreditBalance"];
  let credits = [], writes = 0, initialized = false, editing = null, rendered = "";

  // Запоминает поколение локальных записей перед опросом сводки.
  // Ответ, начатый до или во время записи, не заменяет более свежие кредиты.
  function writeVersion() {
    return writes;
  }

  // Принимает список кредитов из общей серверной сводки.
  // Фоновый ответ не затрагивает открытый редактор и его исходную ревизию.
  function update(next, generation) {
    if (Array.isArray(next) && generation === writes) credits = next;
  }

  // Возвращает кредиты, доступные для выбора в редакторе платежа.
  // Предоставляет текущий список из памяти без отдельного запроса.
  function records() {
    return credits;
  }

  // Ищет текущую кредитную запись по UUID.
  // Отсутствующая или удалённая запись недоступна для новой привязки.
  function get(identity) {
    return credits.find(credit => credit.id === identity);
  }

  // Возвращает клавиатурный фокус действию в кредитном блоке.
  // После удаления записи использует кнопку добавления.
  function focusItem(key) {
    if (!key) return;
    const button = [...$("moneyCredits").querySelectorAll("[data-credit-focus]")]
      .find(item => item.dataset.creditFocus === key);
    (button || $("addMoneyCredit")).focus({ preventScroll: true });
  }

  // Обновляет доступность формы и кнопок кредитной записи.
  // При конфликте хранит ввод до закрытия и предлагает повторно открыть запись.
  function controls() {
    for (const id of editorFields) $(id).disabled = editing.busy;
    $("cancelMoneyCredit").disabled = editing.busy;
    $("saveMoneyCredit").disabled = $("deleteMoneyCredit").disabled = editing.busy || editing.conflict;
  }

  // Открывает редактор нового или существующего кредита.
  // Остаток загружается из сохранённой записи и меняется вручную.
  function openEditor(credit, key) {
    editing = { credit, key, id: credit?.id || freeCalendarIdentity(), busy: false, conflict: false };
    $("moneyCreditDialogTitle").textContent = credit ? "Изменить кредитную запись" : "Новая кредитная запись";
    $("moneyCreditTitle").value = credit?.title || "";
    $("moneyCreditKind").value = credit?.kind || "loan";
    $("moneyCreditBalance").value = credit ? (credit.balance / 100).toFixed(2).replace(".", ",") : "";
    $("deleteMoneyCredit").hidden = !credit;
    $("moneyCreditState").textContent = "";
    $("moneyCreditState").classList.remove("error");
    controls();
    $("moneyCreditDialog").showModal();
    $("moneyCreditTitle").focus();
  }

  // Закрывает редактор и восстанавливает фокус кредитного блока.
  // Открытая форма остаётся заблокированной до окончания запроса.
  function closeEditor(key = editing?.key) {
    if (!editing || editing.busy) return;
    editing = null;
    $("moneyCreditDialog").close();
    focusItem(key);
  }

  // Записывает кредит по исходному UUID и ожидаемой ревизии.
  // Удаление отключает привязки; сервер возвращает обновлённые регулярные платежи.
  async function save(deleted = false) {
    const draft = editing;
    if (!draft || draft.busy || draft.conflict || (deleted && !draft.credit)) return;
    if (deleted && !confirm(`Удалить «${draft.credit.title}» из «Кредитных»? Связанные платежи останутся в «Регулярных».`)) return;
    const payload = {
      id: draft.id, revision: draft.credit?.revision || 0, deleted,
      title: deleted ? draft.credit.title : $("moneyCreditTitle").value,
      kind: deleted ? draft.credit.kind : $("moneyCreditKind").value,
      balance: deleted ? (draft.credit.balance / 100).toFixed(2) : $("moneyCreditBalance").value,
    };
    draft.busy = true;
    controls();
    const status = $("moneyCreditState");
    status.textContent = deleted ? "Удаляю…" : "Сохраняю…";
    status.classList.remove("error");
    writes++;
    let saved;
    try {
      saved = await request("/api/money-credit", payload);
    } catch (error) {
      draft.conflict = error.status === 409;
      status.textContent = error.message + (draft.conflict ? " Ввод остался в форме. Открой запись заново." : "");
      status.classList.add("error");
    } finally {
      writes++;
      draft.busy = false;
      controls();
    }
    if (saved) {
      const index = credits.findIndex(credit => credit.id === saved.id);
      if (saved.deleted) credits = credits.filter(credit => credit.id !== saved.id);
      else if (index < 0) credits.push(saved);
      else if (credits[index].revision <= saved.revision) credits[index] = saved;
      MoneyOverview.applyCreditChange(saved.budget_rows);
      closeEditor(saved.deleted ? "new" : "edit-" + saved.id);
    }
    if (draft.conflict) loadOrders().catch(() => {});
  }

  // Подключает кнопки кредитного блока и события модальной формы.
  // Редактор регулярных платежей получает UUID кредита и точку возврата фокуса.
  function bind() {
    $("addMoneyCredit").addEventListener("click", () => openEditor(null, "new"));
    $("moneyCreditsList").addEventListener("click", event => {
      const button = event.target.closest("[data-credit-action]");
      const credit = get(button?.dataset.creditId);
      if (!credit) return;
      const key = button.dataset.creditFocus;
      if (button.dataset.creditAction === "edit") openEditor(credit, key);
      else document.dispatchEvent(new CustomEvent("manager-plan-payment", { detail: {
        mode: "regular", operation: "outgoing", creditId: credit.id, focusCredit: key,
      } }));
    });
    $("moneyCreditForm").addEventListener("submit", event => { event.preventDefault(); save(); });
    $("cancelMoneyCredit").addEventListener("click", () => closeEditor());
    $("deleteMoneyCredit").addEventListener("click", () => save(true));
    $("moneyCreditDialog").addEventListener("cancel", event => { event.preventDefault(); closeEditor(); });
  }

  // Показывает кредиты, остатки и их сумму в левой колонке денежной сводки.
  // Опрос сохраняет фокус, а число платежей отражает связанные регулярные записи.
  function show(budgetRows, loaded) {
    $("moneyCredits").hidden = !loaded;
    if (!loaded) return;
    if (!initialized) { bind(); initialized = true; }
    const paymentCounts = new Map();
    for (const row of budgetRows) {
      if (row.credit_id && !row.deleted) paymentCounts.set(row.credit_id, (paymentCounts.get(row.credit_id) || 0) + 1);
    }
    const markup = credits.map(credit => {
      const title = escapeHtml(credit.title), id = escapeHtml(credit.id), count = paymentCounts.get(credit.id);
      const amount = money.format(credit.balance / 100);
      return '<li class="money-credit-row"><button type="button" class="money-credit-edit" data-credit-action="edit" data-credit-id="' + id +
        '" data-credit-focus="edit-' + id + '" aria-haspopup="dialog" aria-label="Изменить: ' + title + '" title="' + title + '">' + title + '</button>' +
        '<span class="money-credit-balance"><span>Остаток</span> <strong>' + amount + '</strong></span>' +
        '<span class="money-credit-details">' + kinds[credit.kind] + (count ? ' · Платежей: ' + count : '') + '</span>' +
        '<button type="button" class="secondary-button" data-credit-action="payment" data-credit-id="' + id + '" data-credit-focus="payment-' + id +
        '" aria-haspopup="dialog" aria-label="Добавить платёж: ' + title + '">+ Платёж</button></li>';
    }).join("");
    const list = $("moneyCreditsList");
    if (rendered !== markup) {
      const key = list.contains(document.activeElement) ? document.activeElement.dataset.creditFocus : null;
      list.innerHTML = markup;
      rendered = markup;
      list.hidden = !credits.length;
      const total = credits.reduce((sum, credit) => sum + credit.balance, 0);
      $("moneyCreditTotal").textContent = money.format(total / 100);
      focusItem(key);
    }
    $("moneyCreditEmpty").hidden = Boolean(credits.length);
  }

  return { writeVersion, update, records, get, focusItem, show };
})();
