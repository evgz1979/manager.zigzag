// Находит элемент интерфейса по устойчивому DOM-идентификатору.
// Обращается к DOM текущего документа или переданного контейнера.
const $ = (id) => document.getElementById(id);
const statusLabels = { new: "Новый", measure: "Замеры", process: "Расчеты", awaiting_client: "Жду от клиента", awaiting_payment: "На оплате", done_unpaid: "Готово, но не оплачено", related: "Связанный", waiting: "Жду", offer_later: "Предложить позже", workshop: "В цех", install: "Монтаж", rework: "Переделка/доделка", finishing: "Завершение/добивка", prepare_ahead: "Подготовить заранее", small_tasks: "Мелочь/мелочи", deferred: "Отложен/возможно", done: "Готово и оплачено", done_but: "Готово, но…", cancelled: "Отменён", unspecified: "Не указан", personal_work: "Личное/в работе", personal_done: "Личное/готово" };
const supplierStatusLabels = { work: "В работе", cancelled: "Отменён", archived: "В архив" };
const orderStatusGroups = [
  { key: "preparation", statuses: ["new", "measure", "process"] },
  { key: "client_waiting", statuses: ["awaiting_client", "awaiting_payment"] },
  { key: "done_unpaid", statuses: ["done_unpaid"] },
  { key: "production", statuses: ["workshop", "install"] },
  { key: "completion", statuses: ["rework", "finishing", "prepare_ahead", "small_tasks"] },
  { key: "other", statuses: [] },
  { key: "personal", statuses: ["personal_work", "personal_done"] },
];
const financialStatusLabels = { unspecified: "Не указан", payment: "На оплате", partial: "Частично оплачен", paid: "Оплачен" };
const eventRelevanceLabels = { none: "Без статуса", active: "Актуально", check: "Проверить", inactive: "Неактуально" };
const todoColorLabels = { red: "Красный", orange: "Оранжевый", yellow: "Жёлтый", green: "Зелёный", blue: "Синий", purple: "Фиолетовый", "": "Без цвета" };
const typeLabels = { all: "Все", images: "Фото", pdf: "PDF", design: "Макеты", docs: "Документы", video: "Видео", audio: "Аудио", other: "Другое" };
const state = {
  purchaseSuppliers: null, purchaseSupplierRequest: 0,
  tree: [], groups: [], auxiliary: [], nodes: new Map(), children: new Map(), expanded: new Set(),
  treeQuery: "", searchTree: null, folder: null, selected: "",
  showInactive: false, clientActivitySaving: false,
  fileQuery: "", fileType: "all", fileSort: "folders", limit: 120,
  folderRequest: null, navigation: 0, preview: null, dirty: false, saving: null,
  printTask: null, printSaving: null, printQuery: "",
  view: "orders", orders: [], orderQuery: "", orderSort: "updated", orderDirection: -1, scan: null, ordersRequest: 0,
  unregistrations: [], removeOrder: null, removingOrder: false,
  objectOrders: [], objectOrdersError: "", objectRemovedPaths: [], workOrderGroups: [], workArchivedOrders: [], workArchivedPaths: [], orderListScope: "",
  collapsedOrderGroups: new Map(),
  markerSaving: new Set(), favoriteSaving: new Set(), orderStatusSaving: new Set(), deadlineSaving: new Set(), deadlineWeekOptions: [], favoriteOrders: [], favoriteOrdersMarkup: null,
  deadlineHighlights: new Set(), deadlineHighlightRevision: -1,
  supplierFavoriteSaving: new Set(), supplierFavoriteFocus: null,
  fileComment: null, fileCommentSaving: null,
  selectedFiles: new Set(), imageReport: null,
  fileRemoval: null, fileRemoving: false, trashRestoring: false,
  upload: null,
  newOrderParent: null, creatingOrderFolder: false,
  newObjectParent:null, creatingObject:false, objectYears:null, groupingYears:false,
  eventPlan: null, eventBusy: false,
  folderRename: null, folderRenaming: false,
  clientColor: null,
  eventRemoval: null, eventRemoving: false,
  trashEventsOnly: false,
  orderTodoPath: null, orderTodoMarkup: null, orderTodoKind: "todos",
  orderLinks: null,
  cardLinksMarkup: null,
  calendarEvent: null,
  calendarSupplierOrders: [],
  calendarEvents: [],
  calendarInvoicePlans: [],
  calendarPlansLoaded: false, calendarPlansError: "",
  calendarMenu: null, calendarMoving: new Set(), todoColorMenu: null,
};
let searchTimer, toastTimer, todoSaveTimer, previewVersion = 0, treeSearchVersion = 0, printReadVersion = 0;
// Строит SVG-значок из локального набора символов.
// Результат вычисляется из переданных аргументов и текущего состояния компонента.
const icon = (name) => '<svg aria-hidden="true"><use href="#icon-' + name + '"/></svg>';
// Экранирует текст перед вставкой в HTML-разметку или атрибут.
// Заменяет &, <, >, кавычки и апостроф на безопасные HTML-сущности.
const escapeHtml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");

// Копирует полный исходный текст в буфер браузера.
// В обычном HTTP использует событие copy, восстанавливает фокус и выделение.
async function copyText(text) {
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const focused = document.activeElement, selection = window.getSelection();
    const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i).cloneRange()) : [];
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    field.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.append(field);
    let copied = false;
    // Подставляет исходный текст в буфер по событию копирования.
    // Сохраняет точное значение, включая пробелы и переводы строк.
    const onCopy = event => {
      if (!event.clipboardData) return;
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
      copied = true;
    };
    document.addEventListener("copy", onCopy, true);
    try {
      field.focus({ preventScroll: true });
      field.select();
      field.setSelectionRange(0, field.value.length);
      if (!document.execCommand("copy") || !copied) throw new Error("copy failed");
    } finally {
      document.removeEventListener("copy", onCopy, true);
      field.remove();
      if (focused?.isConnected) focused.focus({ preventScroll: true });
      if (selection) { selection.removeAllRanges(); ranges.forEach(range => selection.addRange(range)); }
    }
  } catch (_) {
    throw new Error("Не удалось скопировать текст. Выдели его и скопируй вручную");
  }
}

// Нормализует строку для поиска и сравнения без учёта регистра.
// Использует `String(value).normalize("NFC").toLocaleLowerCase`, `String(value).normalize`, `String`.
const normalize = (value) => String(value).normalize("NFC").toLocaleLowerCase("ru");
// Определяет производственную область по относительному пути заказа.
// Использует `/^#\s*work$/i.test`, `String(path || "").split`, `String`.
const isWorkOrderPath = (path) => /^#\s*work$/i.test(String(path || "").split("/")[0]);
// Собирает URL запроса с безопасным кодированием параметров.
// Использует `URLSearchParams`.
const apiUrl = (route, path = "", extra = {}) => route + "?" + new URLSearchParams({ path, ...extra });
// Собирает URL запроса с безопасным кодированием параметров.
// Использует `/api/tree`.
const treeUrl = (path = "", extra = {}) => apiUrl("/api/tree", path, { show_inactive: state.showInactive ? "1" : "0", ...extra });
// Собирает URL запроса с безопасным кодированием параметров.
// Использует `/api/folder`.
const folderUrl = (path) => apiUrl("/api/folder", path, { show_inactive: state.showInactive ? "1" : "0" });
// Форматирует размер файла для интерфейса.
// Использует `Math.round`, `(bytes / 1024 ** 2).toFixed`, `(bytes / 1024 ** 3).toFixed`.
const formatSize = (bytes) => {
  if (bytes < 1024) return bytes + " Б";
  if (bytes < 1024 ** 2) return Math.round(bytes / 1024) + " КБ";
  if (bytes < 1024 ** 3) return (bytes / 1024 ** 2).toFixed(1) + " МБ";
  return (bytes / 1024 ** 3).toFixed(1) + " ГБ";
};
// Форматирует сохранённую дату для показа пользователю.
// Использует `new Date(seconds * 1000).toLocaleDateString`, `Date`.
const formatDate = (seconds) => new Date(seconds * 1000).toLocaleDateString("ru", { day: "numeric", month: "short", year: "numeric" });
// Выбирает русскую подпись количества заданий печати.
// Использует `new Intl.PluralRules("ru").select`, `Intl.PluralRules`.
const printCountLabel = (count) => count + " " + ({ one: "задание", few: "задания", many: "заданий", other: "задания" }[new Intl.PluralRules("ru").select(count)]);
// Вычисляет относительный путь родительской папки.
// Использует `path.split("/").slice(0, -1).join`, `path.split("/").slice`, `path.split`.
const folderParent = (path) => path.split("/").slice(0, -1).join("/");

// Обновляет прогресс и результаты текущей последовательной загрузки файлов.
// Использует `$`, `Boolean`, `formatSize`.
function renderUpload() {
  const job = state.upload;
  $("uploadPanel").hidden = !job;
  $("chooseUploadFiles").disabled = Boolean(job?.busy);
  $("uploadDropHint").textContent = state.folder?.upload ? "Или перетащи файлы в " + (state.folder.frezaTask ? "задание" : "открытое событие") + " · до " + state.folder.upload.maxFiles + " файлов, каждый до " + formatSize(state.folder.upload.maxBytes) : "";
  if (!job) return;
  $("uploadTitle").textContent = job.busy ? "Загрузка · " + job.index + " из " + job.total : "Загрузка завершена";
  $("uploadDestination").textContent = "В папку: " + job.path;
  $("uploadDestination").title = job.path;
  $("uploadDestination").setAttribute("aria-label", "Открыть папку назначения: " + job.path);
  $("uploadCurrent").textContent = job.busy ? (job.sent < job.size ? "Передаю: " : "Сохраняю файл: ") + job.filename : "";
  $("uploadProgress").hidden = !job.busy;
  $("uploadProgress").value = job.size ? Math.round(100 * job.sent / job.size) : 100;
  $("closeUploadPanel").hidden = job.busy;
  const errors = job.results.filter((item) => item.error).length;
  $("uploadSummary").textContent = job.busy ? "" : "Сохранено: " + (job.results.length - errors) + " из " + job.total + (errors ? " · не удалось: " + errors : "") + (job.refreshError ? " · " + job.refreshError : "");
  $("uploadSummary").classList.toggle("error", Boolean(errors || job.refreshError));
  const markup = job.results.map((item) => '<li' + (item.error ? ' class="error"' : '') + '>' + escapeHtml(item.error ? item.original + " — " + item.error : item.name + " · сохранён") + '</li>').join("");
  if ($("uploadResults").innerHTML !== markup) $("uploadResults").innerHTML = markup;
}

// Передаёт один файл с привязкой к открытой папке и обновлением прогресса.
// Использует `/api/file-upload`.
function sendUpload(file, job) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", apiUrl("/api/file-upload", job.path, { token:job.token, name:file.name }));
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("X-Manager-Upload", "1");
    xhr.responseType = "json";
    let painted = 0;
    xhr.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable) return;
      job.sent = event.loaded;
      if (Date.now()-painted>200 || event.loaded===event.total) { painted=Date.now(); renderUpload(); }
    });
    xhr.addEventListener("load", () => {
      if (xhr.status===201 && xhr.response?.path) resolve(xhr.response);
      else { const error=new Error(xhr.response?.error || "Не удалось загрузить файл · HTTP " + xhr.status); error.status=xhr.status; reject(error); }
    });
    xhr.addEventListener("error", () => reject(new Error("Нет связи с менеджером. Проверь файл в папке назначения перед повтором")));
    xhr.send(file);
  });
}

// Перечитывает содержимое папки после успешных загрузок.
// Дожидается серверного ответа; ошибку передаёт вызывающему обработчику.
async function refreshUploadedFiles(job) {
  const folder = state.folder;
  if (state.view!=="folder" || folder?.path!==job.path || folder.upload?.token!==job.token) return;
  const data = await request(folderUrl(job.path));
  if (state.folder!==folder || data.upload?.token!==job.token) return;
  for (const key of ["files","directories","counts","fileCount","folderCount","totalSize"]) folder[key]=data[key];
  state.limit = Math.max(state.limit, 120 + job.results.filter((item) => !item.error).length);
  renderFiles();
  $("folderSummary").textContent = folder.fileCount + " файлов · " + folder.folderCount + " папок · " + formatSize(folder.totalSize);
}

// Последовательно загружает выбранные файлы с сохранением отдельных результатов.
// Использует `notify`, `$`, `renderUpload`.
async function uploadFiles(files) {
  if (state.upload?.busy) { notify("Дождись завершения текущей загрузки",true); return; }
  const folder = state.folder;
  if (state.view!=="folder" || !folder?.upload) { notify("Открой событие или папку внутри заказа для добавления файлов",true); return; }
  if (!files.length) return;
  if (files.length>folder.upload.maxFiles) { notify("За один раз можно добавить до " + folder.upload.maxFiles + " файлов",true); return; }
  const job = state.upload = { path:folder.path,token:folder.upload.token,maxBytes:folder.upload.maxBytes,busy:true,total:files.length,index:0,filename:"",size:0,sent:0,results:[] };
  $("uploadDetails").open = false;
  try {
    for (const file of files) {
      job.index++; job.filename=file.name; job.size=file.size; job.sent=0; renderUpload();
      try {
        if (file.size>job.maxBytes) throw new Error("Размер больше " + formatSize(job.maxBytes));
        job.results.push({ original:file.name,...await sendUpload(file,job) });
      } catch(error) {
        job.results.push({ original:file.name,error:error.message });
        if (error.status===404 || error.status===409) {
          for (const pending of files.slice(job.index)) job.results.push({ original:pending.name,error:"Не передан: папка назначения изменилась" });
          break;
        }
      }
    }
    if (job.results.some((item) => !item.error)) await refreshUploadedFiles(job).catch(() => { job.refreshError="Файлы приняты; обнови список в папке"; });
  } finally {
    job.busy=false;
    renderUpload();
  }
}

// Отправляет запрос серверу и преобразует HTTP-ошибку в исключение интерфейса.
// Использует `/api/reconciliation-save`, `/api/invoice-reconciliation`.
async function request(url, payload, options = {}) {
  const response = await fetch(url, payload === undefined ? options : {
    ...options,
    method: "POST", headers: { "Content-Type": "application/json", ...options.headers, ...(['/api/reconciliation-save', '/api/invoice-reconciliation'].includes(url) ? { 'X-Manager-Reconciliations': '1' } : {}) }, body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "Не удалось выполнить действие");
    error.status = response.status;
    throw error;
  }
  return result;
}

// Показывает сообщение пользователю и предусмотренное действие отмены.
// Подключает обработчики событий к существующим элементам компонента.
function notify(message, error = false, action = null) {
  clearTimeout(toastTimer);
  $("toast").textContent = message;
  if (action) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = action.label;
    button.addEventListener('click', async () => {
      button.disabled = true;
      try { await action.run(); }
      catch (failure) { notify(failure.message, true, action); }
    });
    $("toast").append(button);
  }
  $("toast").classList.toggle("error", error);
  $("toast").hidden = false;
  if (!action) toastTimer = setTimeout(() => { $("toast").hidden = true; }, error ? 7000 : 3000);
}

// Запоминает узлы дерева для последующих раскрытий и навигации.
// Использует `state.nodes.set`, `registerNodes`.
function registerNodes(nodes) {
  for (const node of nodes) {
    state.nodes.set(node.path, node);
    if (node.children) registerNodes(node.children);
  }
}

// Строит разметку ветвей дерева из полученных узлов.
// Использует `nodes.map`.
function treeMarkup(nodes, depth = 0, searching = false) {
  return nodes.map((node, index) => {
    const open = searching ? Boolean(node.children?.length) : state.expanded.has(node.path);
    const children = searching ? node.children || [] : state.children.get(node.path) || [];
    const selected = node.path === state.selected;
    const tabIndex = selected || (!state.selected && depth === 0 && index === 0) ? 0 : -1;
    return '<div class="tree-branch" role="none"><div class="tree-row' + (selected ? " selected" : "") + (node.inactive ? " inactive" : "") +
      '" role="treeitem" tabindex="' + tabIndex + '" aria-selected="' + selected + '"' +
      (node.hasChildren ? ' aria-expanded="' + open + '"' : "") + ' aria-level="' + (depth + 1) +
      '" data-path="' + escapeHtml(node.path) + '" style="--depth:' + depth + '" title="' + escapeHtml(node.name + (node.inactive ? " · Неактивная папка" : "")) + '">' +
      '<button class="tree-toggle' + (open ? " expanded" : "") + '" tabindex="-1" aria-label="' +
      (open ? "Свернуть " : "Раскрыть ") + escapeHtml(node.name) + '"' + (!node.hasChildren ? ' disabled aria-hidden="true"' : "") + ">" +
      icon("chevron") + "</button>" + icon("folder") + '<span class="tree-name">' + ClientBadge.markup(node.name, node.isClient ? node.path : "") +
      '</span></div>' + (open && children.length ? '<div role="group">' + treeMarkup(children, depth + 1, searching) + "</div>" : "") + "</div>";
  }).join("");
}

// Показывает избранные заказы в панели навигации.
// Показывает флажок над меню заказа и восстанавливает фокус и прокрутку при обновлении.
function renderFavoriteOrders() {
  const container = $("favoriteOrders");
  const favorites = state.favoriteOrders.filter((order) => order.is_favorite === true && order.supplier_status !== "archived").sort((a,b) =>
    (a.client || "").localeCompare(b.client || "", "ru", { numeric:true }) || a.title.localeCompare(b.title,"ru",{ numeric:true }) || a.path.localeCompare(b.path,"ru"));
  const markup = favorites.map((order) => {
    const active = state.view !== "orders" && (state.selected === order.path || state.selected.startsWith(order.path + "/"));
    const flagged = order.is_flagged === true;
    const path = escapeHtml(order.path);
    return '<div class="favorite-order-entry' + (active ? ' active' : '') + (flagged ? ' flagged' : '') + '">' +
      '<button type="button" class="favorite-order-button" data-path="' + path + '" data-calendar-todos="' + path +
      '" title="' + escapeHtml(order.title + " · " + (order.client || "") + "\n" + order.path) + '"' +
      (active ? ' aria-current="page"' : '') + '><span class="favorite-order-star" aria-hidden="true">★</span>' +
      '<span class="favorite-order-text"><span class="favorite-order-title">' + escapeHtml(order.title) + '</span>' +
      (order.client ? '<span class="favorite-order-client">' + ClientBadge.markup(order.client, order.client_path) + '</span>' : '') + '</span>' +
      (flagged ? '<span class="visually-hidden">С флажком</span>' : '') + '</button>' +
      '<div class="favorite-order-actions">' + (flagged ? '<span class="favorite-order-flag">' + icon("flag") + '</span>' : '') +
      '<button type="button" class="favorite-order-menu" data-favorite-menu="' + path +
      '" aria-haspopup="menu" aria-controls="calendarEventMenu" aria-expanded="false" aria-label="' +
      escapeHtml("Действия с избранным заказом · " + order.title) + '">⋯</button></div></div>';
  }).join("");
  if (state.favoriteOrdersMarkup !== markup) {
    if (state.calendarMenu?.favorite) closeCalendarEventMenu();
    const focused = container.contains(document.activeElement) ? document.activeElement : null;
    const focusPath = focused?.dataset.favoriteMenu ?? focused?.dataset.path, focusMenu = focused?.hasAttribute("data-favorite-menu");
    const scroll = container.scrollTop;
    container.innerHTML = markup;
    state.favoriteOrdersMarkup = markup;
    container.scrollTop = scroll;
    if (focusPath) [...container.querySelectorAll(focusMenu ? "[data-favorite-menu]" : "[data-path]")]
      .find(button => (focusMenu ? button.dataset.favoriteMenu : button.dataset.path) === focusPath)?.focus({ preventScroll: true });
  }
  container.hidden = !favorites.length;
  if (calendarTodoPreview.anchor?.closest("#favoriteOrders")) renderCalendarTodoPreview();
}

// Показывает сохранённое расписание поставщиков между общими папками и избранным.
// Показывает названия без номеров и список комментариев к срокам начиная с текущей недели Москвы.
function renderSupplierSchedule() {
  const list = $("supplierSchedule"), focused = list.contains(document.activeElement) ? document.activeElement : null;
  const oldCard = focused?.closest(".supplier-schedule-order");
  const cards = new Map([...list.children].map(card => [card.dataset.orderKey, card]));
  const orders = [...state.calendarSupplierOrders].sort((a, b) =>
    compareOrderText(a.work_supplier, b.work_supplier) || compareOrderText(a.title, b.title) || compareOrderText(a.path, b.path));
  const currentWeek = state.deadlineWeekOptions[0]?.start;
  let next = list.firstElementChild;
  for (const order of orders) {
    if (!order.work_supplier || !order.path || order.registered === false) continue;
    const selectedWeeks = (order.deadline_weeks || []).filter(week => week >= currentWeek);
    const weeks = selectedWeeks.filter(week => order.calendar_week_events?.[week]?.trim()).sort();
    const uncommentedWeek = selectedWeeks.length === 1 && !weeks.length && order.calendar_week_events !== null
      ? deadlineWeekInfo(selectedWeeks[0]) : null;
    if (!weeks.length && !uncommentedWeek) continue;
    const key = JSON.stringify([order.id, order.path]), color = order.work_supplier_color;
    let card = cards.get(key);
    if (!card) {
      card = document.createElement("div");
      card.dataset.orderKey = key;
      card.className = "supplier-schedule-order";
      card.innerHTML = '<a class="supplier-schedule-title"></a><ul class="supplier-schedule-events" role="list"></ul>';
    }
    cards.delete(key);
    const link = card.firstElementChild, events = card.lastElementChild;
    const label = order.work_supplier + " · " + (order.title || order.path);
    link.href = "?path=" + encodeURIComponent(order.path);
    link.dataset.calendarOrder = order.path;
    if (link.textContent !== label) link.textContent = label;
    if (uncommentedWeek) {
      link.title = label + "\nНеделя " + uncommentedWeek.number + " · " + uncommentedWeek.label;
      link.setAttribute("aria-label", link.title);
    } else {
      link.title = label;
      link.removeAttribute("aria-label");
    }
    if (state.view === "folder" && state.selected === order.path) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
    card.classList.toggle("supplier-neutral", Boolean(color?.neutral));
    card.style.setProperty("--supplier-hue", String(color?.hue ?? 0));
    events.hidden = !weeks.length;
    const rows = new Map([...events.children].map(row => [row.dataset.key, row]));
    let nextRow = events.firstElementChild;
    for (const week of weeks) {
      const info = deadlineWeekInfo(week);
      let row = rows.get(week);
      if (!row) {
        row = document.createElement("li");
        row.dataset.key = week;
        row.className = "supplier-schedule-row";
        row.innerHTML = '<button type="button" class="supplier-schedule-event"><span class="supplier-schedule-comment"></span></button>' +
          '<button type="button" class="supplier-schedule-menu" aria-haspopup="menu">⋯</button>';
      }
      rows.delete(week);
      const slot = row.firstElementChild, comment = slot.firstElementChild, menu = row.lastElementChild;
      const periodLabel = "Неделя " + info.number + " · " + info.label;
      HomeCalendar.updateOrderEvent(slot, order, week, "week", periodLabel, comment);
      slot.title = slot.getAttribute("aria-label");
      menu.setAttribute("aria-label", "Действия с событием · " + label + " · " + periodLabel);
      if (row !== nextRow) events.insertBefore(row, nextRow);
      nextRow = row.nextElementSibling;
    }
    for (const row of rows.values()) row.remove();
    if (card !== next) list.insertBefore(card, next);
    next = card.nextElementSibling;
  }
  for (const card of cards.values()) card.remove();
  list.hidden = !list.firstElementChild;
  if (focused && document.activeElement !== focused) {
    (focused.isConnected && !focused.hidden ? focused : oldCard?.isConnected ? oldCard.firstElementChild : list.querySelector("a") || $("homeButton")).focus({ preventScroll: true });
  }
  renderCalendarTodoPreview();
}

// Обновляет DOM дерева для текущего состояния навигации.
// Обращается к DOM текущего документа или переданного контейнера.
function renderTree() {
  const focused = document.activeElement?.closest(".tree-row")?.dataset.path;
  const focusedGroup = document.activeElement?.closest("[data-catalog-group]")?.dataset.catalogGroup;
  const data = state.searchTree || { children: state.tree, groups: state.groups };
  const searching = Boolean(state.searchTree);
  // Формирует HTML текущего компонента из переданных данных.
  // Использует `treeMarkup`.
  const markup = (nodes) => nodes.length ? treeMarkup(nodes, 0, searching) : '<p class="tree-empty">Папки не найдены</p>';
  $("folderTree").innerHTML = '<section class="catalog-tree-section"><div class="tree-heading catalog-tree-heading"><span>Клиенты</span><span id="clientCount">' + data.children.length + '</span></div><div role="tree" aria-label="Основное дерево клиентов">' + markup(data.children) + '</div></section>' +
    data.groups.map((group) => '<section class="catalog-tree-section"><div class="tree-heading catalog-tree-heading"><button type="button" data-catalog-group="' + escapeHtml(group.path) + '" title="Открыть группу ' + escapeHtml(group.name) + '"' + (state.selected === group.path ? ' aria-current="page"' : '') + '>' + escapeHtml(group.name) + '</button><span>' + (group.error ? "—" : group.children.length) + '</span></div><div role="tree" aria-label="Группа ' + escapeHtml(group.name) + '">' + (group.error ? '<p class="tree-empty" role="status">' + escapeHtml(group.error) + '</p>' : markup(group.children)) + '</div></section>').join("");
  for (const tree of $("folderTree").querySelectorAll('[role="tree"]')) {
    const rows = [...tree.querySelectorAll(".tree-row")];
    const active = rows.find((row) => row.dataset.path === state.selected) || rows[0];
    rows.forEach((row) => { row.tabIndex = row === active ? 0 : -1; });
  }
  if (focused) focusTree(focused);
  if (focusedGroup) [...$("folderTree").querySelectorAll("[data-catalog-group]")].find((button) => button.dataset.catalogGroup === focusedGroup)?.focus({ preventScroll: true });
  $("auxiliaryButtons").innerHTML = state.auxiliary.map((node) =>
    '<button class="auxiliary-button' + (state.selected === node.path || state.selected.startsWith(node.path + "/") ? " active" : "") +
    '" data-path="' + escapeHtml(node.path) + '" title="' + escapeHtml(node.name) + '">' + icon("folder") +
    '<span>' + escapeHtml(node.name) + "</span></button>").join("");
  $("auxiliaryButtons").hidden = !state.auxiliary.length;
  renderSupplierSchedule();
  renderFavoriteOrders();
}

// Сохраняет первый выбор типа на странице открытой группы.
// При конфликте показывает уже заданный тип, сохраняя ввод в заметке.
async function saveCatalogGroup() {
  const folder = state.folder;
  const record = folder?.catalogGroup;
  const select = $("catalogGroupType");
  if (!record || record.type || folder.savingCatalogGroupType || !select.value) return;
  const type = select.value;
  let label = select.selectedOptions[0].textContent;
  let saved;
  folder.savingCatalogGroupType = true;
  select.disabled = $("submitCatalogGroupType").disabled = true;
  try {
    saved = await request("/api/catalog-group-type", { path: folder.path, type, revision: record.revision });
    notify("Тип группы сохранён");
  } catch (error) {
    if (error.status === 409 && state.folder === folder) {
      const current = await request(folderUrl(folder.path));
      saved = current.catalogGroup;
      label = current.folderKindLabel;
    }
    throw error;
  } finally {
    folder.savingCatalogGroupType = false;
    if (saved) {
      folder.catalogGroup = saved;
      folder.folderKindLabel = label;
      folder.canCreateClientFolder = saved.type === "clients";
    }
    if (state.folder === folder) renderFolder(true);
  }
}

// Возвращает клавиатурный фокус в нужный узел дерева.
// Обращается к DOM текущего документа или переданного контейнера.
function focusTree(path) {
  const row = [...$("folderTree").querySelectorAll(".tree-row")].find((item) => item.dataset.path === path);
  if (row) {
    row.closest('[role="tree"]').querySelectorAll(".tree-row").forEach((item) => { item.tabIndex = -1; });
    row.tabIndex = 0;
    row.focus({ preventScroll: true });
  }
}

// Загружает непосредственных потомков раскрываемого узла.
// Дожидается серверного ответа; ошибку передаёт вызывающему обработчику.
async function loadChildren(path) {
  if (!state.children.has(path)) {
    const data = await request(treeUrl(path));
    registerNodes(data.children);
    state.children.set(path, data.children);
  }
  return state.children.get(path);
}

// Раскрывает или сворачивает ветвь дерева папок.
// Использует `state.expanded.has`, `state.expanded.delete`, `loadChildren`.
async function toggleFolder(path, forceOpen = false) {
  if (state.treeQuery) return;
  if (state.expanded.has(path) && !forceOpen) {
    state.expanded.delete(path);
  } else {
    await loadChildren(path);
    state.expanded.add(path);
  }
  renderTree();
}

// Последовательно раскрывает дерево до выбранной папки.
// Обращается к DOM текущего документа или переданного контейнера.
async function revealPath(path, navigation) {
  if (!path || state.treeQuery || state.auxiliary.some((item) => path === item.path || path.startsWith(item.path + "/"))) return;
  const parts = path.split("/");
  for (let index = 1; index < parts.length; index++) {
    if (navigation !== state.navigation) return;
    const ancestor = parts.slice(0, index).join("/");
    await loadChildren(ancestor);
    state.expanded.add(ancestor);
  }
  if (navigation === state.navigation) {
    renderTree();
    const selected = $("folderTree").querySelector(".tree-row.selected");
    selected?.scrollIntoView({ block: "nearest" });
  }
}

// Загружает дерево текущего корня с учётом поиска и области.
// Дожидается серверного ответа; ошибку передаёт вызывающему обработчику.
async function loadTree() {
  const data = await request(treeUrl());
  state.tree = data.children;
  state.groups = data.groups || [];
  state.auxiliary = data.auxiliary;
  state.nodes.clear();
  state.children.clear();
  registerNodes([...state.tree, ...state.groups, ...state.auxiliary]);
  for (const group of state.groups) state.children.set(group.path, group.children);
  $("rootLabel").textContent = data.rootName;
  $("rootLabel").title = data.root;
  for (const path of [...state.expanded].sort((a, b) => a.split("/").length - b.split("/").length)) {
    try { await loadChildren(path); } catch { state.expanded.delete(path); }
  }
  renderTree();
}

// Перечитывает деревья клиентов после изменения индекса активности.
// Дожидается серверного ответа; ошибку передаёт вызывающему обработчику.
async function reloadClientTrees() {
  ++treeSearchVersion;
  clearTimeout(searchTimer);
  state.searchTree = null;
  await loadTree();
  if (state.treeQuery.trim()) {
    const version = ++treeSearchVersion;
    const result = await request(treeUrl("", { q: state.treeQuery }));
    if (version !== treeSearchVersion) return;
    state.searchTree = { children: result.children, groups: result.groups || [] };
    registerNodes([...state.searchTree.children, ...state.searchTree.groups]);
    renderTree();
  }
}

// Выбирает состояние активности папки текущей роли.
// Результат вычисляется из переданных аргументов и текущего состояния компонента.
function folderActivity(folder) {
  return folder?.objectActivity || folder?.clientActivity;
}

// Выбирает API активности клиента или объекта.
// Использует `/api/object-activity`, `/api/client-activity`.
function activityRoute(folder) {
  return folder?.objectActivity ? "/api/object-activity" : "/api/client-activity";
}

// Применяет подтверждённую активность к локальному состоянию интерфейса.
// Результат вычисляется из переданных аргументов и текущего состояния компонента.
function updateFolderActivity(folder, activity) {
  folder[folder.objectActivity ? "objectActivity" : "clientActivity"] = activity;
}

// Показывает состояние активности клиента или объекта и действия пользователя.
// Использует `folderActivity`, `$`, `Boolean`.
function renderClientActivity() {
  const folder = state.folder, activity = folderActivity(folder);
  $("clientActivityCard").hidden = !activity;
  if (!activity) return;
  const object = Boolean(folder.objectActivity), entity = object ? "объекта" : "клиента";
  $("clientActivityCard").setAttribute("aria-label", object ? "Активность объекта" : "Активность клиента");
  $("activityLabel").textContent = object ? "Неактивный объект" : "Неактивный клиент";
  $("activityHint").textContent = "Заказы и To-do неактивного " + entity + " скрыты на главной. Сними отметку, чтобы вернуть их.";
  $("clientInactive").checked = activity.inactive;
  $("clientInactive").disabled = state.clientActivitySaving || !activity.editable;
  $("clientActivityState").textContent = state.clientActivitySaving ? "Сохраняю…" : activity.storage === "database" ? "Сохранено в базе" : activity.sync_error || (activity.sync_pending ? "Сохранено в базе · ожидает выгрузки в !.txt" : "Сохранено в !.txt " + entity);
  $("clientActivityState").classList.toggle("error", Boolean(activity.sync_error));
  $("clientActivityAcceptFile").hidden = !activity.sync_pending || !activity.sync_error;
  $("clientActivityAcceptFile").disabled = state.clientActivitySaving;
}

const clientColorInputs = ["clientColorR", "clientColorG", "clientColorB"].map(id => $(id));

// Синхронизирует три канала RGB с цветом системной палитры.
// Передаёт точные целые значения от 0 до 255 в числовые поля.
function fillClientColor(color) {
  $("clientColorPicker").value = color;
  clientColorInputs.forEach((input, index) => { input.value = parseInt(color.slice(1 + index * 2, 3 + index * 2), 16); });
}

// Читает введённый RGB для предпросмотра и сохранения.
// Возвращает шестизначный цвет только при валидности всех трёх полей.
function chosenClientColor() {
  return clientColorInputs.every(input => input.validity.valid) ?
    "#" + clientColorInputs.map(input => input.valueAsNumber.toString(16).padStart(2, "0")).join("") : null;
}

// Показывает состояние редактора цвета клиента и доступные действия.
// Конфликт блокирует запись до явной проверки сохранённого значения.
function renderClientColorEditor(edit) {
  const disabled = edit.busy || edit.check || !edit.record?.editable;
  $("saveClientColor").disabled = disabled;
  $("clearClientColor").hidden = !edit.record?.color;
  $("clearClientColor").disabled = disabled;
  $("refreshClientColor").hidden = !edit.check;
  $("refreshClientColor").disabled = edit.busy;
  $("cancelClientColor").disabled = edit.busy;
  $("clientColorPicker").disabled = edit.busy;
  clientColorInputs.forEach(input => { input.readOnly = edit.busy; });
  $("clientColorState").textContent = edit.message;
}

// Читает последнюю версию цвета клиента для открытой формы.
// При проверке после ошибки сохраняет введённый пользователем RGB.
async function readClientColor(edit, initial = false) {
  edit.busy = true;
  edit.message = "Загружаю цвет…";
  renderClientColorEditor(edit);
  try {
    edit.record = await request(apiUrl("/api/client-color", edit.path), undefined, { signal: AbortSignal.timeout(15000) });
    edit.check = false;
    const color = edit.record.color;
    if (initial) fillClientColor(color || "#ffffff");
    edit.message = !edit.record.editable ? "У сохранённого цвета неизвестный формат" : color ?
      "Сохранённый цвет: RGB(" + color.slice(1).match(/../g).map(channel => parseInt(channel, 16)).join(", ") + ")" : "Цвет пока не задан";
  } catch (error) {
    edit.check = true;
    edit.message = error.message;
  } finally {
    edit.busy = false;
    if (state.clientColor === edit) renderClientColorEditor(edit);
  }
}

// Открывает ручной выбор RGB в карточке клиента.
// Форма привязана к точному пути открытого клиента.
function openClientColor() {
  const folder = state.folder;
  if (folder?.folderKind !== "client") return;
  const edit = { path: folder.path, record: null, busy: false, check: false, message: "" };
  state.clientColor = edit;
  $("clientColorName").innerHTML = ClientBadge.markup(folder.name, folder.path);
  fillClientColor("#ffffff");
  $("clientColorDialog").showModal();
  readClientColor(edit, true);
}

// Сохраняет выбранный RGB или снимает цвет через тот же API.
// Обновляет видимые плашки после подтверждения сервера и оставляет форму при ошибке.
async function saveClientColor(color) {
  const edit = state.clientColor;
  if (!edit || edit.busy || edit.check || !edit.record?.editable || state.folder?.path !== edit.path) return;
  edit.busy = true;
  edit.message = "Сохраняю цвет…";
  renderClientColorEditor(edit);
  try {
    const saved = await request("/api/client-color", { path: edit.path, color, revision: edit.record.revision }, { signal: AbortSignal.timeout(15000) });
    ++state.ordersRequest;
    ClientBadge.set(edit.path, saved.color);
    $("clientColorDialog").close();
  } catch (error) {
    edit.check = true;
    edit.message = error.message;
  } finally {
    edit.busy = false;
    if (state.clientColor === edit) renderClientColorEditor(edit);
  }
}

// Сохраняет выбранную активность с версией текущей записи.
// Дожидается серверного ответа; ошибку передаёт вызывающему обработчику.
async function saveClientActivity(inactive, acceptFile = false) {
  const folder = state.folder;
  if (!folderActivity(folder) || state.clientActivitySaving) return;
  state.clientActivitySaving = true;
  renderClientActivity();
  try {
    await saveCurrentStatus();
    updateFolderActivity(folder, await request(activityRoute(folder) + (acceptFile ? "-file" : ""), {
      path: folder.path, revision: folderActivity(folder).revision, inactive,
    }));
    await reloadClientTrees();
    await loadOrders();
  } catch (error) {
    if (error.status === 409) {
      try { updateFolderActivity(folder, await request(apiUrl(activityRoute(folder), folder.path))); } catch { /* Сохраняем последнее состояние. */ }
    }
    throw error;
  } finally {
    state.clientActivitySaving = false;
    if (state.folder === folder) renderClientActivity();
  }
}

// Строит ссылку скачивания оригинала на устройство текущего браузера.
// Использует прежний `/api/file?download=1`, не запуская приложение на сервере.
function fileDownloadButton(file) {
  return '<a class="secondary-button file-download" data-download-file="' + escapeHtml(file.path) + '" href="' +
    escapeHtml(apiUrl("/api/file", file.path, { download: "1" })) + '" download="' + escapeHtml(file.name) +
    '" title="' + escapeHtml("Скачать на это устройство: " + file.name) + '" aria-label="' + escapeHtml("Скачать файл: " + file.name) + '">Скачать</a>';
}

// Показывает переключатели служебных папок в подвале клиентского заказа.
// При опросе обновляет существующие кнопки, сохраняя их фокус и текущий порядок.
function renderServiceFolderControls() {
  const folder = state.folder, group = $("serviceFolderControls");
  group.hidden = !folder.canManageServiceFolders || !folder.serviceFolders;
  if (group.hidden) return;
  const items = folder.serviceFolders.folders;
  if (!group.querySelector("[data-service-kind]")) {
    group.insertAdjacentHTML("afterbegin", items.map(({ kind }) => '<button type="button" class="service-folder-switch" role="switch" data-service-kind="' + escapeHtml(kind) + '"><span class="service-folder-track" aria-hidden="true"></span><span># ' + escapeHtml(kind) + '</span></button>').join(""));
  }
  for (const [index, button] of [...group.querySelectorAll("[data-service-kind]")].entries()) {
    const item = items[index];
    const reason = folder.serviceFoldersUnavailable ? "Не удалось обновить состояние папок" : item.reason;
    button.setAttribute("aria-checked", String(item.enabled));
    button.disabled = Boolean(reason);
    button.setAttribute("aria-disabled", String(Boolean(reason || folder.serviceFolderSaving)));
    button.title = reason || (item.enabled ? "Удалить пустую папку " : "Создать папку ") + item.name;
    button.setAttribute("aria-description", reason);
  }
  renderNasArchive();
}

// Показывает переключатель, открытие и копирование пути SMB-архива заказа.
// Непустой архив можно открыть в Finder сервера даже при заблокированном выключении.
function renderNasArchive() {
  const folder = state.folder, item = folder.nasArchive;
  $("nasArchiveControls").hidden = !folder.canManageServiceFolders;
  const button = $("nasArchiveToggle"), status = $("nasArchiveStatus");
  button.disabled = !item || Boolean(item.reason);
  button.setAttribute("aria-checked", String(Boolean(item?.enabled)));
  button.setAttribute("aria-disabled", String(button.disabled || Boolean(folder.nasSaving)));
  button.title = item?.reason || (item?.enabled ? "Удалить пустую папку # nas" : "Создать # nas на сетевом томе");
  button.setAttribute("aria-description", item?.reason || "");
  $("openNasArchive").hidden = $("copyNasArchivePath").hidden = !item?.enabled || !item.finder_path;
  const message = item?.revision ? "" : item?.reason || "Проверяю NAS…";
  if (status.textContent !== message) status.textContent = message;
  status.hidden = !message;
}

// Читает или меняет архив отдельным запросом к сетевому тому.
// Поздний опрос не заменяет ответ записи или состояние другого заказа.
async function updateNasArchive(folder, change) {
  if (!folder?.canManageServiceFolders || folder.nasSaving || (!change && folder.nasRequest)) return;
  const token = {};
  folder.nasRequest = token;
  folder.nasSaving = Boolean(change);
  if (state.folder === folder) renderNasArchive();
  try {
    const data = change ? await request("/api/order-nas", { path: folder.path, ...change }, { headers: { "X-Manager-Nas": "1" } }) :
      await request(apiUrl("/api/order-nas", folder.path), undefined, { signal: AbortSignal.timeout(12000) });
    if (folder.nasRequest === token) folder.nasArchive = data;
  } catch (error) {
    if (folder.nasRequest === token) folder.nasArchive = { reason: change ? error.message : "Не удалось проверить NAS" };
    if (change) throw error;
  } finally {
    if (folder.nasRequest === token) {
      folder.nasSaving = false;
      folder.nasRequest = null;
      if (state.folder === folder) renderNasArchive();
    }
  }
}

// Обновляет зависимые блоки файлов и кэш дерева без перерисовки карточки заказа.
// Применяет список только для той же страницы и того же состояния переключателей.
async function refreshServiceFolderBlocks(folder) {
  const snapshot = folder.serviceFolders;
  const data = await request(folderUrl(folder.path));
  if (state.folder !== folder || folder.serviceFolders !== snapshot) return;
  const directoriesChanged = JSON.stringify(folder.directories.map(item => item.path)) !== JSON.stringify(data.directories.map(item => item.path));
  for (const key of ["directories", "files", "sketches", "orderFileFolders", "counts", "fileCount", "folderCount", "totalSize"]) folder[key] = data[key];
  folder.serviceFolderBlocksStale = false;
  $("folderSummary").textContent = folder.folderCount + " папок · файлы доступны в событиях";
  renderSketches();
  renderOrderFileFolders();
  if (directoriesChanged) {
    const children = data.directories.map(({ name, path, hasChildren, isClient, inactive }) => ({ name, path, hasChildren, isClient, inactive }));
    const node = state.nodes.get(folder.path);
    if (node) node.hasChildren = Boolean(children.length);
    registerNodes(children);
    state.children.set(folder.path, children);
    renderTree();
  }
}

// Перечитывает присутствие и пустоту папок открытого клиентского заказа.
// Опрос читает короткий снимок, а файловые блоки обновляет при изменении состояния.
async function refreshServiceFolderControls(folder) {
  if (!folder?.canManageServiceFolders || folder.serviceFolderSaving || folder.serviceFolderPolling) return;
  const previous = folder.serviceFolders;
  folder.serviceFolderPolling = true;
  try {
    const current = await request(apiUrl("/api/order-service-folders", folder.path));
    if (state.folder !== folder || folder.serviceFolderSaving || folder.serviceFolders !== previous) return;
    if (JSON.stringify(previous) !== JSON.stringify(current)) {
      folder.serviceFolders = current;
      folder.serviceFolderBlocksStale = true;
    }
    folder.serviceFoldersUnavailable = false;
    renderServiceFolderControls();
    if (folder.serviceFolderBlocksStale) await refreshServiceFolderBlocks(folder).catch(() => {});
  } catch {
    if (state.folder === folder && !folder.serviceFolderSaving && folder.serviceFolders === previous) {
      folder.serviceFoldersUnavailable = true;
      renderServiceFolderControls();
    }
  } finally {
    folder.serviceFolderPolling = false;
  }
}

// Отправляет изменение одного переключателя с проверенным снимком состояния.
// При конфликте перечитывает папки, сохраняя открытый заказ и введённые поля.
async function saveServiceFolder(kind) {
  const folder = state.folder, snapshot = folder.serviceFolders;
  const item = snapshot?.folders.find(entry => entry.kind === kind);
  if (!item || item.reason || folder.serviceFolderSaving || folder.serviceFoldersUnavailable) return;
  folder.serviceFolderSaving = true;
  renderServiceFolderControls();
  try {
    folder.serviceFolders = await request("/api/order-service-folders", {
      path: folder.path, kind, enabled: !item.enabled, parent: snapshot.parent, revision: item.revision,
    });
    folder.serviceFolderBlocksStale = true;
    if (state.folder !== folder) return;
    renderServiceFolderControls();
    await refreshServiceFolderBlocks(folder);
  } finally {
    folder.serviceFolderSaving = false;
    if (state.folder === folder) {
      renderServiceFolderControls();
      if (folder.serviceFolders === snapshot) await refreshServiceFolderControls(folder);
    }
  }
}

// Строит переход к реальной непосредственной папке счетов или эскизов.
// Учитывает варианты написания и сохраняет исходное имя для кнопки.
function serviceFolderLinks(kind) {
  const folder = state.folder;
  if (!folder.canManageServiceFolders) return "";
  return folder.directories.filter(item => /^#\s*/.test(item.name) && item.name.slice(1).trim().toLowerCase() === kind)
    .map(item => '<button type="button" class="secondary-button" data-path="' + escapeHtml(item.path) + '">' + escapeHtml("Открыть " + item.name) + '</button>').join("");
}

// Показывает непосредственные CDR, скачивание и актуальность в карточке заказа.
// Использует `/api/thumbnail` и `/api/file`; сохраняет фокус статуса или скачивания.
function renderSketches() {
  const folder = state.folder, files = folder.sketches || [];
  const focusSelector = "[data-sketch-status], [data-download-file]";
  const focused = document.activeElement?.closest(focusSelector);
  const focusPath = focused?.dataset.sketchFile || focused?.dataset.downloadFile, focusValue = focused?.dataset.sketchStatus;
  const links = serviceFolderLinks("cdr");
  if ($("orderSketchFolders").innerHTML !== links) $("orderSketchFolders").innerHTML = links;
  $("sketchSection").hidden = !files.length && !links;
  $("sketchEmpty").hidden = Boolean(files.length) || !links;
  $("sketchCount").textContent = files.length;
  $("sketchTiles").innerHTML = files.map((item) => {
    const relevance = item.relevance, saving = folder.sketchSavingFolders?.has(item.folder);
    const message = saving ? "Сохраняю…" : relevance.error || (relevance.sync_pending
      ? relevance.sync_error ? "В базе сохранено · не выгружено: " + relevance.sync_error : "В базе сохранено · ожидает выгрузки" : "");
    return '<div class="event-folder sketch-tile" data-relevance-state="' + escapeHtml(relevance.value || "none") + '">' +
      '<button class="subfolder sketch-open" data-sketch-open="' + escapeHtml(item.path) + '" data-sketch-key="' + escapeHtml(item.key) + '" title="' + escapeHtml(item.name + " · Открыть в CorelDRAW на Mac с менеджером") + '" aria-label="' + escapeHtml("Открыть в CorelDRAW на Mac с менеджером: " + item.name) + '"' + (item.opening ? ' disabled' : '') + '>' +
      '<span class="sketch-picture"><img data-thumbnail-path="' + escapeHtml(item.path) + '" data-thumbnail-key="' + escapeHtml(item.thumbnail_key) + '" src="' + escapeHtml(apiUrl("/api/thumbnail", item.path, { v: item.thumbnail_key })) + '" alt="" loading="lazy" decoding="async"><span class="sketch-fallback">CDR</span></span><span class="sketch-name">' + escapeHtml(item.name) + '</span></button>' +
      fileDownloadButton(item) +
      '<div class="event-relevance" role="group" aria-label="' + escapeHtml("Актуальность эскиза " + item.name) + '">' +
      Object.entries(eventRelevanceLabels).map(([value, label]) => '<button type="button" data-sketch-file="' + escapeHtml(item.path) + '" data-sketch-status="' + value +
        '" aria-pressed="' + (value === relevance.value) + '"' + (saving || relevance.error || !relevance.revision ? ' disabled' : '') + '>' + label + '</button>').join("") + '</div>' +
      (message ? '<p class="event-export' + (relevance.error || relevance.sync_error ? ' error' : '') + '" role="status">' + escapeHtml(message) + '</p>' : '') + '</div>';
  }).join("");
  if (focusPath) [...$("sketchTiles").querySelectorAll(focusSelector)].find((button) => (button.dataset.sketchFile || button.dataset.downloadFile) === focusPath && button.dataset.sketchStatus === focusValue)?.focus();
}

// Показывает служебные блоки заказа и # docs в сверках и записях зарплаты.
// Использует общий просмотрщик и группирует вложенные файлы по относительной папке.
function renderOrderFileFolders() {
  const folder = state.folder, folders = folder.orderFileFolders || [];
  const container = $("orderFileFolders");
  const billLinks = serviceFolderLinks("bills");
  const displayedBillLinks = folder.order ? billLinks : "";
  if ($("orderBillFolders").innerHTML !== displayedBillLinks) $("orderBillFolders").innerHTML = displayedBillLinks;
  const standaloneBills = !folder.order && billLinks ? '<section class="folder-section"><div class="section-heading"><h2>Счета</h2>' + billLinks + '</div></section>' : "";
  container.hidden = !folders.length && !standaloneBills;
  container.innerHTML = standaloneBills + folders.map((item) => {
    const files = folder.files.filter((file) => file.path.startsWith(item.path + "/"));
    const groups = new Map();
    for (const file of files) {
      if (!groups.has(file.folder)) groups.set(file.folder, []);
      groups.get(file.folder).push(file);
    }
    return '<section class="folder-section" aria-label="' + escapeHtml(item.name) + '">' +
      '<div class="section-heading"><h2>' + escapeHtml(item.name) + '</h2><span>' + files.length + '</span>' +
      '<button type="button" class="secondary-button" data-path="' + escapeHtml(item.path) + '">Открыть папку</button></div>' +
      [...groups.entries()].map(([path, group]) => '<section class="file-group">' +
        (path !== item.path.slice(folder.path.length + 1) ? '<button type="button" class="file-group-heading" data-path="' +
          escapeHtml(folder.path + "/" + path) + '">' + icon("folder") + '<span>' + escapeHtml(path) + '</span></button>' : '') +
        '<div class="file-grid">' + group.map((file) => fileCard(file, false)).join("") + '</div></section>').join("") +
      (!files.length ? '<p class="todo-empty">В этой папке пока нет файлов</p>' : '') + '</section>';
  }).join("");
}

// Применяет полученную группу актуальности эскизов к локальному состоянию.
// Использует `item.name.normalize`, `JSON.stringify`.
function applySketchGroup(folder, path, record) {
  let changed = false;
  for (const item of folder.sketches || []) {
    if (item.folder !== path) continue;
    const { states, ...metadata } = record;
    const relevance = { ...metadata, value: states ? states[item.name.normalize("NFC")] || "none" : null };
    if (JSON.stringify(relevance) !== JSON.stringify(item.relevance)) { item.relevance = relevance; changed = true; }
  }
  return changed;
}

// Перечитывает сохранённую актуальность эскизов из базы.
// Использует `/api/sketch-relevance`.
async function refreshSketchRelevance(folder) {
  if (!(folder.sketches || []).length || state.folder !== folder) return;
  const records = await request(apiUrl("/api/sketch-relevance", folder.path));
  if (state.folder !== folder) return;
  let changed = false;
  for (const [path, record] of Object.entries(records)) {
    if (!folder.sketchSavingFolders?.has(path)) changed = applySketchGroup(folder, path, record) || changed;
  }
  if (changed) renderSketches();
}

// Сохраняет актуальность конкретного эскиза с проверочной привязкой.
// Использует `/api/sketch-relevance`.
async function saveSketchRelevance(path, value) {
  const folder = state.folder, item = folder?.sketches?.find((file) => file.path === path);
  if (!item || folder.sketchSavingFolders?.has(item.folder) || item.relevance.value === value) return;
  folder.sketchSavingFolders ||= new Set();
  folder.sketchSavingFolders.add(item.folder);
  renderSketches();
  try {
    const result = await request("/api/sketch-relevance", { path, key: item.key, value, revision: item.relevance.revision });
    if (result.path !== item.path || result.key !== item.key || result.folder !== item.folder) throw new Error("Ответ относится к другому эскизу. Обнови страницу");
    applySketchGroup(folder, result.folder, result.status);
  } catch (error) {
    if (error.status === 409) {
      try {
        const records = await request(apiUrl("/api/sketch-relevance", folder.path));
        if (records[item.folder]) applySketchGroup(folder, item.folder, records[item.folder]);
      } catch { /* Оставляем последнее известное состояние. */ }
    }
    throw error;
  } finally {
    folder.sketchSavingFolders.delete(item.folder);
    if (state.folder === folder) renderSketches();
  }
}

// Запрашивает открытие исходного CDR на серверном Mac.
// Использует `/api/sketch-open`.
async function openSketch(path, key) {
  const folder = state.folder, item = folder?.sketches?.find((file) => file.path === path && file.key === key);
  if (!item || item.opening) return;
  item.opening = true;
  renderSketches();
  try {
    await request("/api/sketch-open", { path, key });
    notify("Эскиз открыт в CorelDRAW на Mac с менеджером");
  } finally {
    item.opening = false;
    if (state.folder === folder) renderSketches();
  }
}

// Строит кнопку подпапки с ролью и доступными действиями.
// Использует `Number.isSafeInteger`, `Number`, `escapeHtml`.
function subfolderButton(item) {
  const color = item.supplierColor;
  const count = Number.isSafeInteger(item.supplierPurchaseCount) ? item.supplierPurchaseCount : null;
  const openLabel = item.name + (count === null ? "" : " · Невыполненных закупок: " + count);
  const open = '<button type="button" class="subfolder' + (item.inactive ? ' inactive' : '') + (color ? ' work-supplier-button' + (color.neutral ? ' supplier-neutral' : '') : '') +
    '"' + (color ? ' style="--supplier-hue:' + Number(color.hue) + '"' : '') + ' data-path="' + escapeHtml(item.path) + '" title="' + escapeHtml(openLabel) + '" aria-label="' + escapeHtml(openLabel) + '">' +
    icon("folder") + '<span>' + ClientBadge.markup(item.name, item.isClient ? item.path : "") + '</span>' + (count === null ? "" : '<span class="supplier-purchase-count" aria-hidden="true">' + count + '</span>') + icon("chevron") + "</button>";
  const favorite = item.supplierFavorite;
  if (!favorite) return open;
  const label = (favorite.is_favorite ? "Убрать раздел из избранного: " : "Добавить раздел в избранное: ") + item.name;
  return '<div class="work-supplier-tile" data-supplier-tile="' + escapeHtml(item.path) + '">' + open +
    '<button type="button" class="order-favorite-button work-supplier-star" data-supplier-favorite="' + escapeHtml(item.path) +
    '" aria-pressed="' + Boolean(favorite.is_favorite) + '" aria-label="' + escapeHtml(label) + '" title="' +
    escapeHtml(favorite.editable ? label : "Неизвестная отметка избранного сохранена без изменений") + '"' +
    (state.supplierFavoriteSaving.has(item.path) || !favorite.editable ? ' disabled' : '') + '><span aria-hidden="true">' +
    (favorite.is_favorite ? "★" : "☆") + '</span></button></div>';
}

// Показывает подпапки текущей папки согласно их ролям.
// Скрывает плитки заказов из таблицы и снятые с учёта заказы объекта.
function renderSubfolders() {
  const folder = state.folder;
  $("subfolders").classList.toggle("work-section-buttons", folder.folderKind === "work_root");
  const focused = document.activeElement?.closest("[data-relevance]");
  const focusPath = focused?.dataset.eventPath, focusValue = focused?.dataset.relevance;
  const focusedSupplier = document.activeElement?.closest("[data-supplier-favorite]")?.dataset.supplierFavorite;
  const focusedFolder = document.activeElement?.closest("#subfolders [data-path]")?.dataset.path;
  const scroll = document.querySelector(".content-pane").scrollTop;
  const visibleDirectories = folder.directories.filter((item) => (["work_root", "moneys_root", "bills_root"].includes(folder.folderKind) || !item.name.startsWith("#")) &&
    !(isWorkOrderList() && folder.folderKind !== "work_root") &&
    !(isWorkOrderList() && state.workArchivedPaths.includes(item.path.normalize("NFC"))) &&
    !(isObjectOrderList() && state.objectRemovedPaths.includes(item.path.normalize("NFC"))) &&
    !(isFolderOrderList() && state.objectOrders.some((order) => order.path.normalize("NFC") === item.path.normalize("NFC"))));
  $("frezaTaskSearchLabel").hidden = !folder.frezaSection;
  $("subfolders").classList.toggle("freza-task-grid", Boolean(folder.frezaSection));
  $("frezaLegacyFolders").hidden = !folder.frezaTask || !folder.directories.length;
  if (folder.frezaTask) {
    $("folderSection").hidden = true;
    $("workOrdersSection").hidden = true;
    $("printLegacyFolders").hidden = true;
    $("frezaLegacyCount").textContent = folder.directories.length;
    $("frezaLegacyList").innerHTML = folder.directories.map(subfolderButton).join("");
    return;
  }
  if (folder.frezaSection) {
    const query = normalize($("frezaTaskSearch").value.trim());
    const tasks = visibleDirectories.filter((item) => !query || normalize(item.name).includes(query)).sort((a, b) => b.name.localeCompare(a.name, "ru", { numeric: true }));
    $("folderSection").hidden = false;
    $("workOrdersSection").hidden = true;
    $("printLegacyFolders").hidden = true;
    $("subfolders").classList.remove("with-event-relevance");
    $("foldersTitle").textContent = "Задания на фрезеровку";
    $("directoryCount").textContent = tasks.length;
    $("subfolders").innerHTML = tasks.map((item) => '<button type="button" class="subfolder freza-task" data-path="' + escapeHtml(item.path) + '"><span class="freza-task-picture"><img data-thumbnail-folder="' + escapeHtml(item.path) + '" src="' + escapeHtml(apiUrl("/api/thumbnail-cover", item.path)) + '" alt="" loading="lazy" decoding="async"><span class="thumbnail-fallback">' + icon("file") + '</span></span><span>' + escapeHtml(item.name) + '</span>' + icon("chevron") + '</button>').join("") || '<p class="todo-empty">' + (query ? 'Задания не найдены' : 'Создай первое задание и добавь файлы') + '</p>';
    return;
  }
  if (folder.folderKind === 'reconciliations_root') {
    $("folderSection").hidden = true;
    $("workOrdersSection").hidden = true;
    $("printLegacyFolders").hidden = true;
    return;
  }
  const workRoot = folder.folderKind === "work_root";
  let directories = workRoot ? visibleDirectories.filter((item) => item.name.startsWith("#")) : visibleDirectories;
  let supplierDividerAfter = 0;
  if (workRoot) {
    const primary = directories.filter((item) => item.supplierFavorite?.is_favorite === true).sort((a,b) =>
      Number(/^#\s*etc\s*$/i.test(a.name)) - Number(/^#\s*etc\s*$/i.test(b.name)) ||
      (a.supplierFavorite.position ?? Number.MAX_SAFE_INTEGER) - (b.supplierFavorite.position ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name, "ru", { numeric: true }));
    const other = directories.filter((item) => item.supplierFavorite?.is_favorite !== true);
    directories = [...primary, ...other];
    if (primary.length && other.length) supplierDividerAfter = primary.length;
  }
  const workOrders = workRoot ? visibleDirectories.filter((item) => !item.name.startsWith("#") && !state.objectOrders.some((order) => order.path.normalize("NFC") === item.path.normalize("NFC"))) : [];
  $("workOrdersSection").hidden = !isWorkOrderList();
  $("workOrdersTitle").textContent = workRoot ? "Заказы производства" : "Заказы поставщику";
  $("workOrdersSection").setAttribute("aria-label", $("workOrdersTitle").textContent);
  $("workOrdersSection").classList.toggle("with-sections", Boolean(directories.length));
  $("workOrderFolders").innerHTML = workOrders.map(subfolderButton).join("");
  const printView = folder.view === "print";
  $("printLegacyFolders").hidden = !printView || !folder.directories.length;
  if (printView) {
    $("folderSection").hidden = true;
    $("printLegacyFolderCount").textContent = folder.directories.length;
    $("printLegacyFolderList").innerHTML = folder.directories.map((item) => '<button type="button" class="subfolder" data-path="' + escapeHtml(item.path) + '">' + icon("folder") + '<span>' + escapeHtml(item.name) + '</span>' + icon("chevron") + '</button>').join("");
    return;
  }
  $("subfolders").classList.toggle("with-event-relevance", directories.some((item) => item.eventRelevance));
  $("folderSection").hidden = !directories.length;
  $("foldersTitle").textContent = folder.folderKind === 'reconciliations_root' ? 'Сверки' : folder.reconciliation ? 'Документы и папки' : folder.canCreateEventFolder ? "События" : isWorkOrderList() && !workRoot ? "Другие папки" : ["supplier_root", "work_section"].includes(folder.folderKind) ? "Заказы поставщикам" : folder.folderKind === "moneys_section" ? "Финансовые записи" : workRoot ? "Разделы производства" : folder.folderKind === "moneys_root" ? "Финансовые разделы" : folder.path ? "Подпапки" : "Папки";
  $("directoryCount").textContent = directories.length;
  $("subfolders").innerHTML = directories.map((item, index) => {
    const open = subfolderButton(item);
    const relevance = item.eventRelevance;
    if (!relevance) return (supplierDividerAfter && index === supplierDividerAfter ? '<hr class="work-supplier-divider">' : "") + open;
    const message = item.relevanceSaving ? "Сохраняю…" : relevance.error || (relevance.sync_pending
      ? relevance.sync_error ? "В базе сохранено · не выгружено: " + relevance.sync_error : "В базе сохранено · ожидает выгрузки" : "");
    return '<div class="event-folder" data-relevance-state="' + escapeHtml(relevance.value || "none") + '" aria-busy="' + Boolean(item.relevanceSaving) + '">' + open +
      '<div class="event-relevance" role="group" aria-label="Актуальность события ' + escapeHtml(item.name) + '">' +
      Object.entries(eventRelevanceLabels).map(([value, label]) => '<button type="button" data-event-path="' + escapeHtml(item.path) + '" data-relevance="' + value +
        '" aria-pressed="' + (value === relevance.value) + '"' + (item.relevanceSaving || relevance.error || !relevance.revision ? " disabled" : "") + '>' + label + '</button>').join("") +
      '</div>' + (message ? '<p class="event-export' + (relevance.error || relevance.sync_error ? " error" : "") + '" role="status">' + escapeHtml(message) + '</p>' : "") + '</div>';
  }).join("");
  if (focusPath) [...$("subfolders").querySelectorAll("[data-relevance]")].find((button) => button.dataset.eventPath === focusPath && button.dataset.relevance === focusValue)?.focus();
  if (focusedSupplier) focusSupplierStar(focusedSupplier);
  if (focusedFolder) [...$("subfolders").querySelectorAll("[data-path]")].find(button => button.dataset.path === focusedFolder)?.focus({ preventScroll: true });
  if (workRoot) document.querySelector(".content-pane").scrollTop = scroll;
}

// Возвращает фокус на звезду выбранного раздела поставщика.
// Обращается к DOM текущего документа или переданного контейнера.
function focusSupplierStar(path) {
  [...$("subfolders").querySelectorAll("[data-supplier-favorite]")].find((button) => button.dataset.supplierFavorite === path)?.focus({ preventScroll: true });
}

// Перечитывает сохранённые звёзды и порядок разделов производства.
// Использует `/api/work-supplier-favorites`.
async function refreshSupplierFavorites(folder) {
  if (folder?.folderKind !== "work_root" || state.folder !== folder) return;
  const records = await request(apiUrl("/api/work-supplier-favorites", folder.path));
  if (state.folder !== folder) return;
  let changed = false;
  for (const item of folder.directories) {
    const saved = records[String(item.path).normalize("NFC")];
    const currentRevision = String(item.supplierFavorite?.revision || "").split(":"), savedRevision = String(saved?.revision || "").split(":");
    const older = savedRevision[0] === currentRevision[0] && Number(savedRevision[1]) < Number(currentRevision[1]);
    if (saved && !older && !state.supplierFavoriteSaving.has(item.path) && JSON.stringify(saved) !== JSON.stringify(item.supplierFavorite)) {
      item.supplierFavorite = saved;
      changed = true;
    }
  }
  if (changed) renderSubfolders();
}

// Сохраняет изменение избранного раздела поставщика.
// Использует `/api/work-supplier-favorite`.
async function toggleSupplierFavorite(path) {
  const folder = state.folder, item = folder?.directories.find((entry) => entry.path === path);
  if (folder?.folderKind !== "work_root" || !item?.supplierFavorite?.editable || state.supplierFavoriteSaving.has(path)) return;
  state.supplierFavoriteSaving.add(path);
  state.supplierFavoriteFocus = path;
  renderSubfolders();
  try {
    item.supplierFavorite = await request("/api/work-supplier-favorite", {
      path, revision: item.supplierFavorite.revision, is_favorite: !item.supplierFavorite.is_favorite,
    });
  } catch (error) {
    if (error.status === 409) {
      state.supplierFavoriteSaving.delete(path);
      await refreshSupplierFavorites(folder);
    }
    throw error;
  } finally {
    state.supplierFavoriteSaving.delete(path);
    if (state.folder === folder) {
      renderSubfolders();
      await loadOrders();
      if (state.supplierFavoriteFocus === path && document.activeElement === document.body) focusSupplierStar(path);
    }
  }
}

// Перечитывает актуальность событий из SQLite без повторного чтения файлов.
// Использует `/api/event-relevance`.
async function refreshEventRelevance(folder) {
  if (!folder.canCreateEventFolder || state.folder !== folder) return;
  const records = await request(apiUrl("/api/event-relevance", folder.path));
  if (state.folder !== folder) return;
  let changed = false;
  for (const item of folder.directories) {
    if (!item.relevanceSaving && item.eventRelevance && records[item.path] && JSON.stringify(item.eventRelevance) !== JSON.stringify(records[item.path])) {
      item.eventRelevance = records[item.path];
      changed = true;
    }
  }
  if (changed) renderSubfolders();
}

// Сохраняет актуальность выбранной папки события.
// Использует `/api/event-relevance`.
async function saveEventRelevance(path, value) {
  const folder = state.folder, item = folder?.directories.find((directory) => directory.path === path);
  if (!item?.eventRelevance || item.relevanceSaving || item.eventRelevance.value === value) return;
  item.relevanceSaving = true;
  renderSubfolders();
  try {
    item.eventRelevance = await request("/api/event-relevance", { path, value, revision: item.eventRelevance.revision });
  } catch (error) {
    if (error.status === 409) {
      try {
        const records = await request(apiUrl("/api/event-relevance", folder.path));
        if (records[path]) item.eventRelevance = records[path];
      } catch { /* Сохраняем последнее известное состояние. */ }
    }
    throw error;
  } finally {
    item.relevanceSaving = false;
    if (state.folder === folder) renderSubfolders();
  }
}

// Собирает представление открытой папки и доступные её роли блоки интерфейса.
// Вызывает `mountOrderList`, чтобы применить режим списка для открытой папки.
function renderFolder(preserveForm = false) {
  const folder = state.folder;
  const reconciliation = folder.reconciliation;
  document.dispatchEvent(new CustomEvent("manager-folder-rendered"));
  renderClientActivity();
  const printView = folder.view === "print";
  const service = Boolean(folder.service);
  const noteOnly = service || Boolean(folder.noteOnly);
  const supplierCard = Boolean(folder.order && Object.hasOwn(folder.order, "supplier_status"));
  const workCard = isWorkOrderPath(folder.path) || supplierCard;
  const hasTodo = Boolean(folder.path) && (Boolean(reconciliation) || !noteOnly || Boolean(folder.eventFolder));
  const showFinance = hasDescendantTodos(folder) && !workCard;
  const showDeadlines = hasCardDeadlines(folder);
  const weeklyPlan = hasTodo && usesTodoWeekLayout(folder);
  $("orderFinanceOverview").hidden = !showFinance || !folder.order;
  $("purchasePanel").hidden = !showFinance;
  $("orderOverview").hidden = !folder.path || folder.folderKind === "work_root" || (printView && !folder.eventFolder);
  $("orderOverview").classList.toggle("with-todos", hasTodo || showDeadlines);
  $("todoPanel").hidden = !hasTodo;
  $("orderTasksColumn").hidden = !hasTodo && !showDeadlines && !folder.purchaseSupplierPath;
  $("orderPlanning").hidden = !hasTodo && !showDeadlines;
  $("orderPlanning").classList.toggle("with-weekly-plan", weeklyPlan);
  $("orderDeadlineComments").hidden = weeklyPlan;
  const commentStatus = $("deadlineCommentStatus");
  const commentAnchor = weeklyPlan ? $("todoList") : $("orderDeadlineComments");
  if (commentAnchor.nextElementSibling !== commentStatus) commentAnchor.after(commentStatus);
  $("breadcrumbs").innerHTML = folder.breadcrumbs.map((part, index) =>
    (index ? '<span class="breadcrumb-divider">/</span>' : "") +
    '<button data-path="' + escapeHtml(part.path) + '"' + (index === folder.breadcrumbs.length - 1 ? ' aria-current="page"' : "") + ">" +
    ClientBadge.markup(part.name, part.path && part.path.normalize("NFC") === folder.client_path?.normalize("NFC") ? part.path : "") + "</button>").join("");
  renderOrderHeading();
  renderServiceFolderControls();
  if (!folder.nasArchive) updateNasArchive(folder);
  renderOrderCardLinks();
  const clientLabel = folder.frezaSection || folder.frezaTask ? "ФРЕЗЕРОВКА" : printView ? "ШИРОКОФОРМАТНАЯ ПРОДУКЦИЯ" : service ? "СЛУЖЕБНАЯ ПАПКА" : folder.folderKindLabel && folder.folderKind !== "order" ? folder.folderKindLabel : folder.client || folder.name;
  $("clientLabel").innerHTML = ClientBadge.markup(clientLabel, clientLabel === folder.client ? folder.client_path : "");
  const chooseGroupType = folder.catalogGroup?.type === "";
  $("clientLabel").hidden = chooseGroupType;
  $("catalogGroupTypeForm").hidden = !chooseGroupType;
  if (!preserveForm) $("catalogGroupType").value = "";
  $("catalogGroupType").disabled = $("submitCatalogGroupType").disabled = Boolean(folder.savingCatalogGroupType);
  $("editClientColor").hidden = folder.folderKind !== "client";
  $("folderSummary").textContent = folder.frezaSection ? printCountLabel(folder.directories.filter((item) => !item.name.startsWith("#")).length) + " · превью и файлы" : printView ? printCountLabel(folder.fileCount) + " · название, ссылка и описание" : folder.filesLoading ? "Карточка из локальной базы · подпапки загружаются…" : folder.filesUnavailable ? "Карточка из локальной базы · папка сейчас недоступна" : folder.frezaTask ? "Файлов: " + folder.fileCount + " · " + formatSize(folder.totalSize) + " · добавляй файлы прямо в задание" : folder.filesScope === "events" ? folder.folderCount + " папок · файлы доступны в событиях" : folder.filesScope === "subfolders" ? folder.folderCount + " папок" : folder.path
    ? folder.fileCount + " файлов · " + folder.folderCount + " папок · " + formatSize(folder.totalSize)
    : "Выберите клиента или заказ в дереве слева";
  const foldersAnchor = folder.folderKind === 'bills_root' ? $("billsCatalog") : folder.canCreateEventFolder ? $("orderOverview") : $("frezaLegacyFolders");
  if ($("folderSection").nextElementSibling !== foldersAnchor) foldersAnchor.before($("folderSection"));
  renderSubfolders();
  renderSketches();
  renderOrderFileFolders();
  renderDescendantTodos();
  $("orderDetails").hidden = !folder.path;
  $("folderDetailsTitle").textContent = reconciliation ? "Сверка" : folder.frezaTask ? "Задание на фрезеровку" : noteOnly ? "Заметка" : "Карточка заказа";
  $("statusLabel").hidden = noteOnly || workCard;
  $("orderStatusFields").hidden = noteOnly || workCard;
  $("supplierStatusLabel").hidden = !supplierCard;
  $("supplierStatusLabel").firstChild.textContent = folder.order?.can_group_supplier_orders ? "Статус заказа производства" : "Статус заказа поставщику";
  $("orderTitleLabel").hidden = !reconciliation && (noteOnly || !folder.order);
  $("orderTitleLabel").firstChild.textContent = reconciliation ? "Название сверки" : folder.frezaTask ? "Название задания" : "Название заказа";
  $("reconciliationClientLabel").hidden = !reconciliation;
  $("financialFields").hidden = noteOnly || workCard || !folder.order;
  $("statusForm").classList.toggle("with-finances", !$("financialFields").hidden);
  $("statusForm").classList.toggle("note-only", noteOnly);
  $("orderNote").placeholder = reconciliation ? "Заметка к сверке" : folder.frezaTask ? "Материал, толщина, размеры, количество и другие детали задания…" : noteOnly ? "Заметка к этой папке" : "Что важно по этому заказу";
  $("removeOrderButton").hidden = !folder.order;
  $("archiveOrderButton").hidden = Boolean(folder.order) || !folder.orderWasRegistered || !folder.canManageServiceFolders;
  $("addOrderButton").textContent = isWorkOrderPath(folder.path) ? "+ Добавить в производство" : "+ Добавить в список заказов";
  $("removeOrderButton").textContent = isWorkOrderPath(folder.path) ? "Убрать из производства" : "Убрать из списка заказов";
  $("createObjectFolderButton").hidden = !folder.canCreateObjectFolder && !folder.canCreateClientFolder;
  $("createObjectFolderButton").textContent = folder.canCreateClientFolder ? "+ Создать клиента" : "+ Создать объект";
  $("groupObjectYearsButton").hidden = folder.canGroupOrdersByYear !== true;
  $("createOrderFolderButton").hidden = folder.canCreateOrderFolder !== true;
  $("createOrderFolderButton").textContent = folder.folderKind === 'reconciliations_root' ? '+ Создать сверку' : folder.frezaSection ? "+ Новое задание" : folder.folderKind === "moneys_section" ? "+ Создать запись" : ["supplier_root", "work_section"].includes(folder.folderKind) ? "+ Создать заказ поставщику" : "+ Создать заказ";
  $("createEventFolderButton").hidden = folder.canCreateEventFolder !== true;
  $("renameFolderButton").hidden = folder.canRenameFolder !== true;
  $("moveObjectButton").hidden = folder.canMoveObject !== true;
  $("deleteEventButton").hidden = folder.canDeleteEvent !== true;
  $("openEventTrash").hidden = folder.hasEventTrash !== true;
  if (!preserveForm) {
    folder.todo_items = folder.order ? folder.order.todo_items : folder.todo_items === undefined ? [] : folder.todo_items;
    folder.purchase_items = folder.order ? folder.order.purchase_items : folder.purchase_items === undefined ? [] : folder.purchase_items;
    if (hasTodo) $("todoNewText").value = "";
    $("purchaseNewText").value = "";
    renderPurchases();
    $("orderDetails").open = noteOnly || Boolean(folder.note || folder.order);
    $("orderTitleInput").value = reconciliation?.title || folder.order?.title || folder.draftCard?.title || folder.name;
    $("reconciliationClient").value = reconciliation?.client || '';
    for (const [field, key] of [["orderAmount", "amount"], ["orderCosts", "costs"], ["orderPaid", "paid"]]) {
      const card = folder.order || folder.draftCard;
      $(field).value = card?.[key] == null ? "" : (card[key] / 100).toFixed(2);
    }
    $("addOrderButton").hidden = !folder.path || service || folder.canRegisterOrder !== true || Boolean(folder.order);
    renderOrderCalculated();
    renderExportState();
    $("statusSelect").value = folder.status || "new";
    const supplierStatus = folder.order?.supplier_status;
    $("supplierStatusSelect").innerHTML = Object.entries(supplierStatusLabels).map(([key, label]) => '<option value="' + key + '">' + label + '</option>').join("") +
      (supplierStatus === null ? '<option value="unknown">Неизвестный статус</option>' : '');
    $("supplierStatusSelect").value = supplierStatus === null ? "unknown" : supplierStatus || "work";
    $("supplierStatusSelect").disabled = supplierStatus === null;
    $("supplierStatusSelect").title = supplierStatus === null ? "Неизвестный статус сохранён без изменений" : "";
    $("financialStatusSelect").value = folder.financial_status || "unspecified";
    $("orderNote").value = folder.note;
    resizeOrderNote();
    renderStatus();
  }
  if (hasTodo && (!preserveForm || $("todoList").classList.contains("order-composition") !== Boolean(folder.todoComposition))) renderTodos();
  $("loadOrderFilesButton").hidden = !folder.filesUnavailable;
  const warnings = [...folder.warnings];
  if (folder.order && folder.canRegisterOrder === false && !folder.filesLoading && !folder.filesUnavailable) warnings.push(folder.registrationHint + " Эта папка уже зарегистрирована; убрать её из списка можно с подтверждением.");
  if (folder.registrationPending) warnings.push(folder.registrationError ? "Убрано из списка. Не удалось сохранить карточку в папку: " + folder.registrationError : "Убрано из списка. Карточка сохраняется в папку.");
  $("notice").hidden = !warnings.length;
  $("notice").textContent = warnings.join(" · ");
  $("fileSearch").value = state.fileQuery;
  $("filesSection").hidden = printView || folder.folderKind === 'bills_inbox' || ["events", "subfolders"].includes(folder.filesScope) || Boolean(folder.filesLoading || folder.filesUnavailable);
  $("uploadDropZone").hidden = !folder.upload;
  renderUpload();
  $("printWorkspace").hidden = !printView;
  if (printView) {
    state.printQuery = "";
    $("printTaskSearch").value = "";
    renderPrintList();
    $("printEditorForm").hidden = true;
    $("printEditorEmpty").hidden = false;
    $("printEditorEmpty").textContent = "Выберите задание или создайте новое";
    const requested = new URLSearchParams(location.search).get("task");
    const first = printFiles().find((file) => file.path === requested) || printFiles()[0];
    if (first) run(() => openPrintTask(first.path));
  } else if (!$("filesSection").hidden) renderFiles();
  else $("files").replaceChildren();
  renderCardDeadlines();
  mountOrderList();
  if (isFolderOrderList()) renderOrders();
}

// Подгоняет высоту поля заметки под его текущее содержимое.
// Использует `$`, `Math.min`, `Math.max`.
function resizeOrderNote() {
  const note = $("orderNote");
  if (!$("orderDetails").open) return;
  note.style.height = "auto";
  note.style.height = Math.min(480, Math.max(note.value.trim() ? 160 : 54, note.scrollHeight + 2)) + "px";
}

// Показывает заголовок карточки заказа и его независимые отметки.
// Использует `$`, `supplierLabel.setAttribute`, `supplierLabel.style.setProperty`.
function renderOrderHeading() {
  const folder = state.folder;
  const order = folder?.order;
  const supplier = folder?.workSupplier ?? order?.work_supplier ?? "";
  const supplierLabel = $("workSupplierName");
  supplierLabel.hidden = !supplier;
  supplierLabel.textContent = supplier;
  supplierLabel.setAttribute("aria-label", "Поставщик: " + supplier);
  const color = folder?.workSupplierColor ?? order?.work_supplier_color;
  supplierLabel.style.setProperty("--supplier-hue", String(color?.hue ?? 0));
  supplierLabel.classList.toggle("supplier-neutral", Boolean(color?.neutral));
  const title = folder?.frezaSection ? "Задания на фрезеровку" : folder?.view === "print" ? "Задания на печать" : folder?.path ? folder.reconciliation?.title || order?.title || folder.draftCard?.title || folder.name : "Клиенты и заказы";
  $("folderTitleText").innerHTML = ClientBadge.markup(title, folder?.folderKind === "client" ? folder.path : "");
  const showFolderName = Boolean(folder?.reconciliation || order || folder?.folderKind === "order");
  $("orderFolderName").hidden = !showFolderName;
  $("orderFolderName").textContent = showFolderName ? "Папка: " + folder.name : "";
  const headingMeta = $("folderHeadingMeta"), besideActions = showFolderName && Boolean(folder.canCreateEventFolder);
  const createEvent = $("createEventFolderButton"), metaParent = besideActions ? createEvent.parentElement : $("orderHeadingTitle");
  if (headingMeta.parentElement !== metaParent) {
    if (besideActions) createEvent.before(headingMeta);
    else metaParent.append(headingMeta);
  }
  headingMeta.classList.toggle("beside-actions", besideActions);
  $("orderHeadingTitle").parentElement.classList.toggle("with-order-meta", besideActions);
  const button = $("orderPageFavorite");
  button.hidden = !order;
  if (!order) return;
  const label = (order.is_favorite ? "Убрать из избранного" : "Добавить в избранное") + " · " + order.title;
  button.setAttribute("aria-pressed", String(Boolean(order.is_favorite)));
  button.setAttribute("aria-label", label);
  button.title = order.is_favorite === null ? "Неизвестный раздел «Избранное» сохранён без изменений" : label;
  button.disabled = order.is_favorite === null || orderRowSaving(order.path);
  button.firstElementChild.textContent = order.is_favorite ? "★" : "☆";
}

// Заполняет редактор сохранённого состояния текущей карточки.
// Использует `Boolean`, `Object.hasOwn`, `isWorkOrderPath`.
function renderStatus() {
  const supplierCard = Boolean(state.folder.order && Object.hasOwn(state.folder.order, "supplier_status"));
  const hideStatuses = state.folder.service || state.folder.noteOnly || (isWorkOrderPath(state.folder.path) && !supplierCard);
  $("statusBadge").hidden = hideStatuses || !supplierCard;
  $("statusBadge").textContent = supplierCard ? supplierStatusLabels[state.folder.order.supplier_status] || "Неизвестный статус" : statusLabels[state.folder.status] || state.folder.status;
  $("statusBadge").dataset.status = supplierCard ? "supplier-" + state.folder.order.supplier_status : state.folder.status;
  $("statusSelect").dataset.status = $("statusSelect").value;
  $("financialStatusSelect").dataset.financialStatus = $("financialStatusSelect").value;
  $("saveStatusButton").textContent = state.dirty ? "Сохранить изменения" : "Сохранить";
  const folderNote = state.folder.folderNote || (state.folder.reconciliation ? { storage: 'database' } : null);
  $("todoSaveState").textContent = state.saving ? "Сохраняю…" : state.dirty ? "Есть несохранённые изменения" : folderNote?.storage === "database" ? "Сохранено в базе" : folderNote?.sync_error ? "Сохранено в базе. Выгрузка: " + folderNote.sync_error : folderNote?.sync_pending ? "Сохранено в базе · ожидает выгрузки в папку" : folderNote ? folderNote.file_exists ? "Сохранено в базе и в !.txt этой папки" : "Автоматическое сохранение в эту папку" : "Сохранено";
  renderPurchaseSaveState();
  renderCardDeadlines();
}

// Показывает состояние сохранения закупок и доступность повторной проверки.
// Использует `$`.
function renderPurchaseSaveState() {
  const order = state.folder?.order;
  $("purchaseSaveState").textContent = state.saving ? "Сохраняю…" : state.dirty ? "Есть несохранённые изменения" : order?.storage === "database" ? "Сохранено в базе" : order?.sync_error ? "Сохранено в базе · выгрузка: " + order.sync_error : order?.sync_pending ? "Сохранено в базе · ожидает выгрузки в папку" : order ? "Выгружено в !.txt" : "Автоматическое сохранение в !.txt заказа";
}

// Строит переключатели назначений поставщиков одной закупки.
// Использует `(state.purchaseSuppliers || []).map`, `(item.suppliers || []).filter`.
function purchaseSupplierButtons(item) {
  const available = (state.purchaseSuppliers || []).map(row => row.name);
  const names = [...available, ...(item.suppliers || []).filter(name => !available.includes(name))];
  return names.map(name => {
    const selected = (item.suppliers || []).includes(name), inactive = !available.includes(name);
    const label = inactive ? "Снять назначение " + name + " · поставщик без звезды или недоступен" : "Отметить поставщика " + name;
    return '<button type="button" data-purchase-supplier="' + escapeHtml(name) + '" aria-pressed="' + selected + '" title="' + escapeHtml(label) + '"' +
      (inactive ? ' class="purchase-supplier-retained"' : '') + '>' + escapeHtml(name) + (inactive ? ' ×' : '') + '</button>';
  }).join("") || '<span class="purchase-suppliers-empty">' + (state.purchaseSuppliers === null ? 'Загрузка поставщиков…' : 'Отметь поставщиков звёздочкой в # work') + '</span>';
}

// Обновляет назначения строки закупки в существующем редакторе.
// Обращается к DOM текущего документа или переданного контейнера.
function updatePurchaseSupplierButtons() {
  const focused = document.activeElement, name = focused?.dataset.purchaseSupplier;
  const index = focused?.closest("[data-purchase-index]")?.dataset.purchaseIndex;
  const scroll = document.querySelector(".content-pane").scrollTop;
  for (const row of $("purchaseList").querySelectorAll("[data-purchase-index]")) {
    const item = state.folder?.purchase_items?.[Number(row.dataset.purchaseIndex)];
    if (!item) continue;
    const group = row.querySelector(".purchase-suppliers"), next = purchaseSupplierButtons(item);
    if (group.innerHTML !== next) group.innerHTML = next;
  }
  if (name && !focused.isConnected) {
    const row = $("purchaseList").querySelector('[data-purchase-index="' + Number(index) + '"]');
    ([...(row?.querySelectorAll("[data-purchase-supplier]") || [])].find(button => button.dataset.purchaseSupplier === name) || row?.querySelector(".todo-text"))?.focus({ preventScroll: true });
  }
  document.querySelector(".content-pane").scrollTop = scroll;
}

// Загружает доступные избранные разделы поставщиков.
// Использует `/api/purchase-suppliers`.
async function refreshPurchaseSuppliers() {
  const folder = state.folder;
  if (state.view !== "folder" || !folder || (folder.folderKind !== "work_root" && isWorkOrderPath(folder.path))) return;
  const version = ++state.purchaseSupplierRequest;
  const data = await request("/api/purchase-suppliers");
  if (state.folder !== folder || version !== state.purchaseSupplierRequest) return;
  state.purchaseSuppliers = data.suppliers;
  updatePurchaseSupplierButtons();
  if (folder.folderKind === "work_root") {
    for (const item of folder.directories) {
      if (!Number.isSafeInteger(item.supplierPurchaseCount)) continue;
      const name = item.supplierPurchaseName;
      item.supplierPurchaseCount = data.counts[name] || 0;
      const button = [...$("subfolders").querySelectorAll("[data-path]")].find(node => node.dataset.path === item.path);
      const badge = button?.querySelector(".supplier-purchase-count");
      if (badge) badge.textContent = item.supplierPurchaseCount;
      if (button) {
        button.title = item.name + " · Невыполненных закупок: " + item.supplierPurchaseCount;
        button.setAttribute("aria-label", button.title);
      }
    }
  }
}

document.addEventListener("manager-folder-rendered", () => { refreshPurchaseSuppliers().catch(() => {}); });

// Строит пункты контекстного меню цвета задачи или закупки.
// Пустое значение снимает цвет, текущий вариант отмечается через aria-checked.
function todoColorOptions(color) {
  const selected = Object.hasOwn(todoColorLabels, color) ? color : "";
  return Object.entries(todoColorLabels).map(([key, label]) =>
    '<button class="todo-color-option" type="button" role="menuitemradio" tabindex="-1" data-todo-swatch="' + key + '" title="' + label +
    '" aria-label="' + label + '" aria-checked="' + (key === selected) + '"><span class="todo-color-dot" aria-hidden="true"></span></button>').join("");
}

// Добавляет цвет к строке редактора или сводки.
// Использует только имена из списка допустимых вариантов.
function todoColorAttribute(item) {
  return item.color && Object.hasOwn(todoColorLabels, item.color) ? ' data-todo-color="' + item.color + '"' : "";
}

// Показывает меню цвета и удаление в компактной группе действий строки.
// Название строки включается в доступное имя обеих кнопок.
function renderTodoRowActions(item, deleteLabel) {
  const text = escapeHtml(item.text);
  return '<span class="todo-row-actions"><button class="todo-color-trigger" type="button" aria-label="Цвет строки: ' + text +
    '" aria-haspopup="menu" aria-expanded="false" aria-controls="todoColorMenu" title="Цвет строки">⋯</button>' +
    '<button class="todo-delete" type="button" aria-label="' + deleteLabel + text + '">×</button></span>';
}

// Закрывает меню цветов и при необходимости возвращает фокус.
// При переходе или перерисовке строки вызывается без переноса фокуса.
function closeTodoColorMenu(restoreFocus = false) {
  const trigger = state.todoColorMenu?.trigger;
  if (!trigger) return;
  const menu = $("todoColorMenu");
  state.todoColorMenu = null;
  trigger.setAttribute("aria-expanded", "false");
  menu.hidePopover?.();
  menu.hidden = true;
  if (restoreFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
}

// Открывает кружки возле кнопки или в точке правого клика.
// Помещает меню в текущий редактор, чтобы его фокус учитывался при опросе.
function openTodoColorMenu(trigger, color, choose, point = null) {
  const wasOpen = state.todoColorMenu?.trigger === trigger;
  closeTodoColorMenu();
  if (wasOpen && !point) { trigger.focus({ preventScroll: true }); return; }
  closeCalendarEventMenu(false);
  const menu = $("todoColorMenu"), host = trigger.closest("dialog, #todoPanel, #purchasePanel");
  if (menu.parentElement !== host) host.append(menu);
  menu.innerHTML = todoColorOptions(color);
  menu.hidden = false;
  menu.showPopover?.();
  state.todoColorMenu = { trigger, color, choose };
  trigger.setAttribute("aria-expanded", "true");
  const bounds = trigger.getBoundingClientRect();
  positionContextMenu(menu, point?.clientX ?? bounds.left, point?.clientY ?? bounds.bottom);
  menu.querySelector('[aria-checked="true"]').focus({ preventScroll: true });
}

// Подключает кнопку, правый клик и клавиатурное меню к редактируемым строкам.
// Перед изменением проверяет, что строка и объект данных остались в исходной карточке.
function bindTodoColorMenu(list, itemsKey, indexKey) {
  // Находит редактор строки, на которой вызвано меню.
  // Выбор относится к этой строке, даже если текст другой задачи совпадает.
  function open(event) {
    const row = event.target.closest(".todo-row"), trigger = row?.querySelector(".todo-color-trigger");
    const folder = state.folder, items = folder?.[itemsKey], index = Number(row?.dataset[indexKey]), item = items?.[index];
    if (!trigger || !item) return;
    event.preventDefault();
    openTodoColorMenu(trigger, item.color || "", (value) => {
      if (state.folder === folder && folder[itemsKey]?.[index] === item && row.isConnected) changeTodoColor(row, item, value);
    }, event.type === "contextmenu" && event.button === 2 ? event : null);
  }
  list.addEventListener("click", (event) => { if (event.target.closest(".todo-color-trigger")) open(event); });
  list.addEventListener("contextmenu", open);
  list.addEventListener("keydown", (event) => {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) open(event);
  });
}

// Применяет цвет к строке после выбора из контекстного меню.
// Планирует обычное сохранение карточки вместе с текстом задачи.
function changeTodoColor(row, item, value) {
  if (value) {
    item.color = value;
    row.dataset.todoColor = value;
  } else {
    delete item.color;
    delete row.dataset.todoColor;
  }
  saveTodosSoon();
}

// Показывает редактор исходных закупок текущего заказа.
// Использует `Array.isArray`, `$`, `Boolean`.
function renderPurchases() {
  const folder = state.folder, items = folder.purchase_items;
  if ($("purchaseList").contains(state.todoColorMenu?.trigger)) closeTodoColorMenu();
  const editable = Array.isArray(items);
  $("purchaseLegacy").hidden = editable;
  $("purchaseLegacyText").textContent = editable ? "" : (folder.order?.extra_blocks || folder.extra_blocks || {})["Закупки и затраты"] || "";
  $("purchaseAddForm").hidden = !editable;
  $("purchaseEmpty").hidden = !editable || Boolean(items.length);
  $("purchaseCount").textContent = editable ? items.filter((item) => item.done).length + " / " + items.length : "";
  $("purchaseList").innerHTML = editable ? items.map((item, index) => '<div class="todo-row' + (item.done ? ' done' : '') + '" data-purchase-index="' + index + '"' + todoColorAttribute(item) + '>' +
    '<input class="todo-check" type="checkbox" aria-label="Закупка выполнена: ' + escapeHtml(item.text) + '"' + (item.done ? ' checked' : '') + '>' +
    '<input class="todo-text" type="text" maxlength="1000" size="' + Math.max(4, Array.from(item.text).length + 1) + '" aria-label="Текст закупки или затраты" value="' + escapeHtml(item.text) + '">' +
    '<div class="purchase-suppliers" role="group" aria-label="Поставщики для закупки: ' + escapeHtml(item.text) + '">' + purchaseSupplierButtons(item) + '</div>' +
    renderTodoRowActions(item, "Удалить закупку: ") + '</div>').join("") : "";
  renderPurchaseSaveState();
}

// Применяет фоновое изменение закупок с проверкой локального черновика.
// Использует `$`, `unchanged`, `JSON.stringify`.
function applyRemotePurchaseUpdate(folder, order) {
  const previous = folder.order;
  if (state.folder !== folder || state.dirty || state.saving || order.id !== previous?.id || order.revision <= previous.revision ||
      document.activeElement?.closest("#purchasePanel") || $("purchaseNewText").value) return false;
  // A partial purchase update may advance the card only when all other saved fields agree.
  // Сравнивает данные редактора с сохранённым исходным состоянием.
  // Использует `JSON.stringify`.
  const unchanged = record => {
    const blocks = { ...record.extra_blocks };
    delete blocks["Закупки и затраты"];
    return JSON.stringify([...["path", "id", "title", "status", "financial_status", "note", "amount", "costs", "paid", "updated"].map(key => record[key]), blocks]);
  };
  if (unchanged(previous) !== unchanged(order) || JSON.stringify(previous.purchase_items) === JSON.stringify(order.purchase_items)) return false;
  folder.order = order;
  folder.purchase_items = Array.isArray(order.purchase_items) ? order.purchase_items.map(item => ({ ...item, suppliers: [...item.suppliers] })) : null;
  renderPurchases(); renderExportState();
  return true;
}

// Показывает собственные задачи текущей карточки.
// В заказе и сверке добавляет булавки и ручки, в недельном плане вставляет заголовки через редактор сроков.
function renderTodos() {
  const folder = state.folder, items = folder.todo_items, list = $("todoList");
  const composition = Boolean(folder.todoComposition);
  const canCopy = composition && !folder.reconciliation;
  const card = folder.reconciliation ? "сверки" : "заказа";
  if (list.contains(state.todoColorMenu?.trigger)) closeTodoColorMenu();
  clearTodoDrag();
  const editable = Array.isArray(items);
  const locked = usesTodoWeekLayout(folder) && folder.order.todo_week_layout === null;
  $("todoTitle").textContent = composition ? "Состав " + card + " и туду" : "To-do";
  list.classList.toggle("order-composition", composition);
  $("todoLegacy").hidden = editable;
  $("todoLegacyText").textContent = editable ? "" : (folder.order?.extra_blocks || folder.extra_blocks || {})["Задачи"] || "";
  $("copyTodoRows").hidden = !canCopy;
  $("copyTodoRows").disabled = editable ? !items.length : !$("todoLegacyText").textContent;
  $("todoAddForm").hidden = !editable || locked;
  $("todoEmpty").hidden = !editable || locked || Boolean(items.length);
  $("todoEmpty").textContent = composition ? "Добавь задачу или раздел " + card + "." : folder.folderNote ? "Добавьте, что нужно сделать в этой папке." : "Добавьте, что нужно сделать по заказу.";
  renderTodoCount(items);
  const handle = composition ? todoDragHandle("строку") : "";
  list.innerHTML = editable ? items.map((item, index) => '<div class="todo-row' + (item.done ? ' done' : '') + (item.pinned ? ' todo-pinned' : '') +
    '" data-todo-index="' + index + '"' + todoColorAttribute(item) + '>' + handle +
    '<input class="todo-check" type="checkbox" aria-label="Выполнено: ' + escapeHtml(item.text) + '"' + (item.done ? ' checked' : '') + (item.pinned ? ' disabled' : '') + '>' +
    '<input class="todo-text" type="text" maxlength="1000" aria-label="Текст задачи" value="' + escapeHtml(item.text) + '"' +
      (composition ? ' title="' + escapeHtml(item.text) + '"' : '') + '>' +
    (composition ? '<span class="todo-composition-actions">' +
      (canCopy ? '<button class="icon-button todo-copy" type="button" title="Скопировать строку" aria-label="Скопировать: ' +
        escapeHtml(item.text) + '">' + icon("copy") + '</button>' : '') +
      '<button class="icon-button todo-pin" type="button" aria-pressed="' + Boolean(item.pinned) +
      '" aria-label="Закрепить как раздел" title="' + (item.pinned ? 'Открепить раздел' : 'Закрепить как раздел') + '">' + icon("pin") + '</button></span>' : '') +
    renderTodoRowActions(item, "Удалить задачу: ") + '</div>').join("") : "";
  if (locked) for (const control of list.querySelectorAll(".todo-row input, .todo-pin, .todo-row-actions button")) control.disabled = true;
  if (usesTodoWeekLayout(folder)) renderDeadlineComments(folder);
  else for (const button of list.querySelectorAll(".row-drag-handle")) {
    button.disabled = items.length < 2;
    button.draggable = !button.disabled;
  }
}

// Строит общую ручку перестановки задачи или недели.
// Доступность и draggable устанавливаются по числу видимых строк.
function todoDragHandle(label) {
  return '<button class="icon-button row-drag-handle todo-drag-handle" type="button" aria-label="Переместить ' +
    label + '" aria-keyshortcuts="ArrowUp ArrowDown" title="Перетащить ' + label + '"></button>';
}

// Показывает выполненные задачи и их общее количество.
// Закреплённые разделы не входят в счётчик.
function renderTodoCount(items) {
  const tasks = items?.filter(item => !item.pinned);
  $("todoCount").textContent = tasks ? tasks.filter(item => item.done).length + " / " + tasks.length : "";
}

// Проверяет наличие вложенных задач для показа сводки.
// Использует `Boolean`.
function hasDescendantTodos(folder) {
  return Boolean(folder?.order || (folder?.folderKind === "order" && !folder.noteOnly));
}

// Показывает задачи вложенных папок с переходом к исходному месту.
// Использует `$`, `hasDescendantTodos`, `groups.some`.
function renderDescendantTodos() {
  const folder = state.folder;
  $("descendantTodos").hidden = !hasDescendantTodos(folder);
  if (!hasDescendantTodos(folder)) return;
  const summary = folder.descendantTodos;
  const groups = summary?.todo_groups || [];
  const completed = groups.some((group) => group.items?.some((item) => item.done));
  $("descendantCompletedLabel").hidden = !completed;
  $("descendantCompleted").checked = Boolean(folder.showCompletedTodos);
  const visible = groups.map((group) => ({ ...group, items: group.items?.filter((item) => folder.showCompletedTodos || !item.done) ?? null }))
    .filter((group) => group.items === null || group.items.length);
  $("descendantTodoCount").textContent = groups.reduce((total, group) => total + (group.items || []).filter((item) => !item.done).length, 0);
  const markup = visible.length ? visible.map(group => renderOrderTodoGroup(group)).join("") : '<p class="order-todo-empty">' + (summary ? "Во вложенных папках актуальных задач нет." : "Загружаю задачи вложенных папок…") + '</p>';
  if (folder.descendantTodoMarkup !== markup) {
    const list = $("descendantTodoList"), scroll = list.scrollTop;
    const path = list.contains(document.activeElement) ? document.activeElement.dataset.order : null;
    list.innerHTML = markup;
    if (path) [...list.querySelectorAll("[data-order]")].find(button => button.dataset.order === path)?.focus({ preventScroll: true });
    list.scrollTop = scroll;
    folder.descendantTodoMarkup = markup;
  }
  $("descendantTodoState").textContent = folder.descendantTodoError || (summary ? orderTodoSummary(summary).warning : "");
}

// Перечитывает SQLite-сводку вложенных задач текущего заказа.
// Использует `/api/order-todos`.
async function loadDescendantTodos(folder) {
  if (!hasDescendantTodos(folder) || folder.descendantTodoLoading) return;
  folder.descendantTodoLoading = true;
  try {
    const summary = await request(apiUrl("/api/order-todos", folder.path));
    if (state.folder !== folder || summary.path !== folder.path) return;
    folder.descendantTodos = summary;
    folder.descendantTodoError = "";
  } catch (error) {
    if (state.folder === folder) folder.descendantTodoError = "Не удалось обновить задачи: " + error.message;
  } finally {
    folder.descendantTodoLoading = false;
    if (state.folder === folder) renderDescendantTodos();
  }
}

// Планирует отложенное сохранение изменённых задач.
// Управляет отложенным обновлением через таймер или кадр браузера.
function saveTodosSoon(delay = 0) {
  clearTimeout(todoSaveTimer);
  state.dirty = true;
  renderStatus();
  const folder = state.folder;
  todoSaveTimer = setTimeout(() => { if (state.folder === folder) run(saveCurrentStatus); }, delay);
}

// Отбирает файлы по текущей группе и строке поиска.
// Использует `normalize`, `state.fileQuery.trim`, `state.folder.files.filter`.
function filteredFiles() {
  if (!state.folder) return [];
  const needle = normalize(state.fileQuery.trim());
  const files = state.folder.files.filter((file) =>
    (state.fileType === "all" || file.type === state.fileType) &&
    (!needle || normalize(file.name + " " + (file.title || "") + " " + (file.description || "") + " " + file.folder).includes(needle)));
  if (state.fileSort === "modified") files.sort((a, b) => b.modified - a.modified);
  if (state.fileSort === "name") files.sort((a, b) => a.name.localeCompare(b.name, "ru", { numeric: true }));
  return files;
}

// Строит карточку файла с превью, комментарием и доступными действиями.
// При selectable=false скрывает выбор; статус отображается у файлов из # docs.
function fileCard(file, selectable = true) {
  const url = apiUrl(file.thumbnail_key ? "/api/thumbnail" : file.preview === "cdr" ? "/api/freza-preview" : "/api/preview", file.path, file.thumbnail_key ? { v: file.thumbnail_key } : {});
  const media = file.thumbnail_key || ["image", "cdr"].includes(file.preview)
    ? '<img class="' + (file.preview === "cdr" ? "cdr-preview" : "") + '"' + (file.thumbnail_key ? ' data-thumbnail-path="' + escapeHtml(file.path) + '" data-thumbnail-key="' + escapeHtml(file.thumbnail_key) + '"' : '') + ' src="' + escapeHtml(url) + '" alt="" loading="lazy" decoding="async"><span class="thumbnail-fallback">' + icon("file") + '<small>' + escapeHtml(file.extension) + "</small></span>"
    : '<span class="file-symbol">' + icon("file") + '<span>' + escapeHtml(file.extension) + "</span></span>";
  const relevance = file.document_relevance;
  const relevanceState = relevance ? ' data-relevance-state="' + escapeHtml(relevance.value) + '"' : '';
  const relevanceControls = relevance ? '<div class="event-relevance" role="group" data-document-file="' + escapeHtml(file.path) +
    '" aria-label="' + escapeHtml("Актуальность документа " + file.name) + '">' +
    Object.entries(eventRelevanceLabels).map(([value, label]) => '<button type="button" data-document-status="' + value +
      '" aria-pressed="' + (value === relevance.value) + '" aria-disabled="' + Boolean(state.folder.documentRelevanceSaving?.has(file.path)) + '">' + label + '</button>').join("") + '</div>' : '';
  return '<article class="file-card type-' + file.type + (state.selectedFiles.has(file.path) ? ' selected' : '') + '"' + relevanceState + '>' +
    (selectable ? '<label class="file-select-label"><input type="checkbox" class="file-select" data-select-file="' + escapeHtml(file.path) + '" aria-label="Выбрать файл: ' + escapeHtml(file.name) + '"' + (state.selectedFiles.has(file.path) ? ' checked' : '') + '></label>' : '') +
    '<button class="file-main" data-file="' + escapeHtml(file.path) + '" data-comment-key="' + escapeHtml(file.comment_key || "") + '" title="' +
    escapeHtml(file.name + (file.folder ? "\n" + file.folder : "")) + '" aria-label="' + escapeHtml(file.name) + '"><div class="file-thumbnail">' + media +
    '</div><span class="file-name">' + escapeHtml(file.name) + '</span>' + (file.comment?.trim() ? '<span class="file-comment-caption">' + escapeHtml(file.comment) + '</span>' : '') + '</button>' +
    (file.extension === "CDR" || file.plotterAction === "download" ? fileDownloadButton(file) : '') + relevanceControls + '</article>';
}

// Обновляет только цвет плитки и состояние её кнопок.
// Оставляет на месте превью, комментарий, фокус и выделение файлов.
function updateDocumentRelevance(file, saving) {
  for (const group of document.querySelectorAll("[data-document-file]")) {
    if (group.dataset.documentFile !== file.path) continue;
    group.closest(".file-card").dataset.relevanceState = file.document_relevance.value;
    for (const button of group.querySelectorAll("[data-document-status]")) {
      button.setAttribute("aria-pressed", button.dataset.documentStatus === file.document_relevance.value);
      button.setAttribute("aria-disabled", saving);
    }
  }
}

// Сохраняет выбор для конкретного файла из # docs.
// При конфликте читает актуальную версию без повторной записи.
async function saveDocumentRelevance(path, value) {
  const folder = state.folder, file = folder?.files.find((item) => item.path === path);
  const relevance = file?.document_relevance;
  if (!relevance || relevance.value === value || folder.documentRelevanceSaving?.has(path)) return;
  folder.documentRelevanceSaving ||= new Set();
  folder.documentRelevanceSaving.add(path);
  updateDocumentRelevance(file, true);
  const { file_key, revision } = relevance;
  let saved;
  try {
    saved = await request("/api/document-relevance", { path, file_key, revision, value });
    if (saved.path !== path || saved.file_key !== file_key) throw new Error("Документ изменился. Обнови папку перед выбором статуса");
  } catch (error) {
    if (error.status === 409) {
      try { saved = await request(apiUrl("/api/document-relevance", path)); } catch { /* Оставляем последнее известное состояние. */ }
    }
    throw error;
  } finally {
    folder.documentRelevanceSaving.delete(path);
    const current = folder.files.find((item) => item.path === path);
    if (current?.document_relevance?.file_key === file_key) {
      if (saved?.path === path && saved.file_key === file_key && current.document_relevance.revision === revision) {
        Object.assign(current.document_relevance, { value: saved.value, revision: saved.revision });
      }
      if (state.folder === folder) updateDocumentRelevance(current, false);
    }
  }
}

// Обновляет подпись комментария у соответствующей карточки файла.
// Обращается к DOM текущего документа или переданного контейнера.
function updateFileCommentCaption(path, text, key) {
  const file = state.folder?.files.find((item) => item.path === path);
  if (!file || !key || file.comment_key !== key) return;
  file.comment = text;
  const button = [...document.querySelectorAll("#files [data-file], #orderFileFolders [data-file]")].find((item) => item.dataset.file === path);
  if (!button || button.dataset.commentKey !== key) return;
  let caption = button.querySelector(".file-comment-caption");
  if (!text.trim()) { caption?.remove(); return; }
  if (!caption) {
    caption = document.createElement("span");
    caption.className = "file-comment-caption";
    button.appendChild(caption);
  }
  caption.textContent = text;
}

// Показывает отфильтрованные файлы и состояние их загрузки.
// Обращается к DOM текущего документа или переданного контейнера.
function renderFiles() {
  const files = filteredFiles();
  const available = new Set(state.folder.files.map((file) => file.path));
  for (const path of state.selectedFiles) if (!available.has(path)) state.selectedFiles.delete(path);
  renderFileActions();
  $("fileCount").textContent = files.length;
  $("fileScopeLabel").textContent = state.folder.filesScope === "plotter" ? "PLT в выбранной папке" : "Из выбранной папки и всех подпапок";
  $("fileFilters").innerHTML = Object.entries(typeLabels)
    .filter(([type]) => type === "all" || state.folder.counts[type] > 0)
    .map(([type, label]) => '<button class="file-filter' + (state.fileType === type ? " active" : "") +
      '" data-type="' + type + '" aria-pressed="' + (state.fileType === type) + '">' + label + '<span>' +
      (type === "all" ? state.folder.fileCount : state.folder.counts[type]) + "</span></button>").join("");
  if (!files.length) {
    $("files").innerHTML = '<div class="empty-state">' + icon(state.folder.path ? "file" : "folder") +
      "<h3>" + (state.folder.fileCount ? "Ничего не найдено" : state.folder.path ? "В этой папке пока нет файлов" : "Откройте папку клиента") +
      "</h3><p>" + (state.folder.fileCount ? "Попробуйте другой запрос или тип файла" : "Выберите папку в дереве слева или выше") + "</p></div>";
    return;
  }
  const groups = new Map();
  for (const file of files.slice(0, state.limit)) {
    const key = state.fileSort === "folders" ? file.folder : "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(file);
  }
  $("files").innerHTML = [...groups.entries()].map(([folder, group]) => {
    const path = [state.folder.path, folder].filter(Boolean).join("/");
    return '<section class="file-group">' +
      (state.fileSort === "folders" ? '<button class="file-group-heading" data-path="' + escapeHtml(path) + '">' +
        icon("folder") + "<span>" + escapeHtml(folder || "В выбранной папке") + '</span><small>' + group.length + "</small></button>" : "") +
      '<div class="file-grid">' + group.map((file) => fileCard(file)).join("") + "</div></section>";
  }).join("") + (files.length > state.limit ? '<button id="loadMoreFiles" class="load-more">Показать ещё · осталось ' + (files.length - state.limit) + "</button>" : "");
  $("files").querySelectorAll("img").forEach((image) => image.addEventListener("error", () => {
    image.hidden = true;
    image.parentElement.classList.add("preview-unavailable");
  }, { once: true }));
  refreshThumbnails().catch(() => {});
}

let thumbnailsRefreshing = false;
// Обновляет доступность миниатюр для уже показанных файлов.
// Использует `/api/thumbnails`, `/api/thumbnail`.
async function refreshThumbnails() {
  if (thumbnailsRefreshing || document.hidden || state.view === "orders") return;
  const images = [...document.querySelectorAll("img[data-thumbnail-path], img[data-thumbnail-folder]")];
  if (!images.length) return;
  thumbnailsRefreshing = true;
  try {
    // Only update image elements: selections, focus, comments and scroll stay in place.
    for (let index = 0; index < images.length; index += 120) {
      const batch = images.slice(index, index + 120);
      const result = await request("/api/thumbnails", { paths: batch.map((image) => image.dataset.thumbnailPath).filter(Boolean), folders: batch.map((image) => image.dataset.thumbnailFolder).filter(Boolean) });
      const items = new Map(result.items.map((item) => [item.path, item]));
      for (const image of batch) {
        if (!image.isConnected) continue;
        const item = image.dataset.thumbnailFolder ? result.covers?.[image.dataset.thumbnailFolder] : items.get(image.dataset.thumbnailPath);
        if (!item) continue;
        const container = image.closest(".file-thumbnail, .sketch-picture, .freza-task-picture");
        if (item.state === "ready" && (image.hidden || !image.complete || image.naturalWidth === 0 || image.dataset.thumbnailKey !== item.signature)) {
          image.dataset.thumbnailKey = item.signature;
          // A hidden lazy image may never start loading after its first 202 response.
          image.loading = "eager";
          image.hidden = false;
          image.onload = () => { image.hidden = false; container?.classList.remove("preview-unavailable", "no-preview"); };
          image.onerror = () => { image.hidden = true; container?.classList.add("preview-unavailable", "no-preview"); };
          image.src = apiUrl("/api/thumbnail", item.path, { v: item.signature });
        } else if (item.state !== "ready" && (item.state !== "pending" || item.signature && image.dataset.thumbnailKey !== item.signature)) {
          image.hidden = true;
          container?.classList.add("preview-unavailable", "no-preview");
        }
      }
    }
  } finally { thumbnailsRefreshing = false; }
}
setInterval(() => refreshThumbnails().catch(() => {}), 5000);

// Обновляет действия над выбранным набором файлов.
// Использует `state.folder.files.filter`, `selected.filter`, `filteredFiles`.
function renderFileActions() {
  const selected = state.folder.files.filter((file) => state.selectedFiles.has(file.path));
  const images = selected.filter((file) => file.type === "images");
  const visible = filteredFiles();
  const visibleSelected = visible.filter((file) => state.selectedFiles.has(file.path)).length;
  $("selectAllFiles").checked = visible.length > 0 && visibleSelected === visible.length;
  $("selectAllFiles").indeterminate = visibleSelected > 0 && visibleSelected < visible.length;
  $("selectAllFiles").disabled = !visible.length;
  $("fileSelectionCount").textContent = "Выбрано: " + selected.length + (selected.length ? " · изображений: " + images.length : "");
  $("clearFileSelection").hidden = !selected.length;
  const report = state.imageReport?.folder === state.folder ? state.imageReport : null;
  $("createImageReport").disabled = !images.length || Boolean(report?.busy);
  $("deleteSelectedFiles").disabled = !selected.length || Boolean(report?.busy) || state.fileRemoving;
  $("createImageReport").textContent = report?.busy ? "Формирую PDF…" : "PDF-отчёт";
  const convert = $("convertPlotter");
  convert.hidden = !state.folder.plotterFolder || !state.folder.files.some(file => file.plotterAction === "convert");
  convert.disabled = Boolean(state.plotterJob) || selected.length !== 1 || selected[0]?.plotterAction !== "convert";
  convert.textContent = state.plotterJob?.folder === state.folder ? "Конвертирую…" : "Конвертировать PLT";
  $("fileReportState").classList.toggle("error", Boolean(report?.error));
  $("fileReportState").textContent = report?.error || (report?.result ? "Сохранён: " + report.result.name + (report.result.skippedCount ? " · пропущено файлов других типов: " + report.result.skippedCount : "") : "");
  $("openImageReport").hidden = !report?.result;
  if (report?.result && !state.folder.files.some((file) => file.path === report.result.path)) $("openImageReport").hidden = true;
}

// Конвертирует один отмеченный исходник и перечитывает список файлов.
// Повторный клик во время запроса защищён; исходник и текущая страница сохраняются.
async function convertPlotterSelection() {
  const folder = state.folder;
  const selected = folder.files.filter(file => state.selectedFiles.has(file.path));
  if (state.plotterJob || !folder.plotterFolder || selected.length !== 1 || selected[0].plotterAction !== "convert") return;
  const [source] = selected;
  state.plotterJob = { folder };
  renderFileActions();
  try {
    const saved = await request("/api/plotter-convert", { path: source.path, source_key: source.plotterSourceKey },
      { headers: { "X-Manager-Plotter": "1" } });
    notify("Сохранён: " + saved.name);
    if (state.folder === folder) {
      await refreshUploadedFiles({ path: folder.path, token: folder.upload?.token, results: [saved] })
        .catch(() => notify("Сохранён: " + saved.name + ". Обнови список файлов."));
    }
  } finally {
    state.plotterJob = null;
    if (state.view === "folder" && state.folder) renderFileActions();
  }
}

// Запрашивает предусмотренное подтверждение удаления выбранной цели.
// Использует `/api/files-trash-preview`.
async function confirmFileRemoval() {
  if (state.fileRemoving || state.imageReport?.busy) return;
  const folder = state.folder;
  const selected = folder.files.filter((file) => state.selectedFiles.has(file.path)).map((file) => file.path);
  if (!selected.length) return;
  const preview = await request("/api/files-trash-preview", { path: folder.path, files: selected });
  if (state.folder !== folder) return;
  state.fileRemoval = { ...preview, folder };
  $("deleteFilesCount").textContent = "Выбрано файлов: " + preview.files.length + ". Включая файлы, скрытые текущим фильтром.";
  $("deleteFilesList").innerHTML = preview.files.map((file) => '<li>' + escapeHtml(file.path) + '</li>').join("");
  $("confirmDeleteFiles").disabled = false;
  $("cancelDeleteFiles").disabled = false;
  $("deleteFilesDialog").showModal();
}

// Перемещает подтверждённые файлы в корзину менеджера.
// Использует `/api/files-trash`.
async function removeSelectedFiles() {
  const removal = state.fileRemoval;
  if (!removal || state.fileRemoving) return;
  state.fileRemoving = true;
  $("confirmDeleteFiles").disabled = true;
  $("cancelDeleteFiles").disabled = true;
  $("confirmDeleteFiles").textContent = "Перемещаю…";
  try {
    const result = await request("/api/files-trash", { path: removal.folder.path, files: removal.files, confirmed: true });
    $("deleteFilesDialog").close();
    if (state.folder === removal.folder) {
      for (const path of result.removed) state.selectedFiles.delete(path);
      await loadOrderFiles(removal.folder.path, state.navigation);
      $("fileTrashState").classList.toggle("error", Boolean(result.error));
      $("fileTrashState").textContent = "В корзине: " + result.removed.length + (result.error ? ". Операция остановлена: " + result.error : ". Доступно восстановление.");
    }
    notify(result.error ? "Перемещение остановлено: " + result.error : "Файлы перемещены в корзину менеджера", Boolean(result.error));
  } finally {
    state.fileRemoving = false;
    $("confirmDeleteFiles").disabled = false;
    $("cancelDeleteFiles").disabled = false;
    $("confirmDeleteFiles").textContent = "В корзину";
    if (state.folder) renderFileActions();
  }
}

// Загружает сеансы корзины файлов и событий.
// Использует `/api/event-trash-list`, `/api/files-trash-list`.
async function loadFileTrash() {
  const data = await request(state.trashEventsOnly ? "/api/event-trash-list" : "/api/files-trash-list", {});
  const events = (data.events || []).map((session) => '<section class="file-trash-session"><strong>Событие · ' +
    escapeHtml(new Date(session.created).toLocaleString("ru", { timeZone: "Europe/Moscow" })) + '</strong><p>' + escapeHtml(session.path) +
    '</p>' + (session.pending ? '<p>Операция прервана. Доступно восстановление.</p>' : '') + '<button class="secondary-button" data-restore-event="' + escapeHtml(session.session) + '">Восстановить событие</button></section>').join("");
  $("fileTrashList").innerHTML = events + data.sessions.map((session) => '<section class="file-trash-session"><strong>' +
    escapeHtml(new Date(session.created).toLocaleString("ru", { timeZone: "Europe/Moscow" })) + ' · файлов: ' + session.count + '</strong><p>' + escapeHtml(session.folder) +
    '</p><ul class="file-operation-list">' + session.files.map((path) => '<li>' + escapeHtml(path) + '</li>').join("") + '</ul><button class="secondary-button" data-restore-session="' + session.session + '">Восстановить</button></section>').join("") || (data.warning ? '<p>Список файлов сейчас недоступен.</p>' : '<p>Корзина пуста.</p>');
  $("fileTrashWarning").hidden = !data.warning;
  $("fileTrashWarning").textContent = data.warning || "";
}

// Открывает окно корзины и загружает доступное восстановление.
// Использует `$`, `loadFileTrash`, `$("fileTrashDialog").showModal`.
async function openFileTrash(eventsOnly = false) {
  state.trashEventsOnly = eventsOnly;
  $("fileTrashTitle").textContent = eventsOnly ? "Корзина событий" : "Корзина менеджера";
  $("fileTrashDialogState").textContent = "";
  await loadFileTrash();
  if (!$("fileTrashDialog").open) $("fileTrashDialog").showModal();
}

// Запрашивает предусмотренное подтверждение удаления выбранной цели.
// Использует `/api/event-trash-preview`.
async function confirmEventRemoval() {
  const folder = state.folder;
  if (!folder?.canDeleteEvent || state.eventRemoving) return;
  await saveCurrentStatus();
  const preview = await request("/api/event-trash-preview", { path: folder.path });
  if (state.folder !== folder) return;
  state.eventRemoval = { ...preview, folder };
  $("deleteEventPath").textContent = preview.path;
  $("deleteEventCount").textContent = "Вложенных файлов и папок: " + preview.count;
  $("deleteEventError").hidden = true;
  $("deleteEventDialog").showModal();
  $("cancelDeleteEvent").focus();
}

// Перемещает подтверждённую папку события в корзину.
// Использует `/api/event-trash`.
async function removeEvent() {
  const removal = state.eventRemoval;
  if (!removal || state.eventRemoving) return;
  state.eventRemoving = true;
  ["confirmDeleteEvent", "cancelDeleteEvent"].forEach((id) => { $(id).disabled = true; });
  $("deleteEventError").hidden = true;
  let result;
  try {
    result = await request("/api/event-trash", { path: removal.path, revision: removal.revision, confirmed: true });
  } catch (error) {
    $("deleteEventError").textContent = error.message;
    $("deleteEventError").hidden = false;
    return;
  } finally {
    state.eventRemoving = false;
    ["confirmDeleteEvent", "cancelDeleteEvent"].forEach((id) => { $(id).disabled = false; });
  }
  $("deleteEventDialog").close();
  state.expanded = new Set([...state.expanded].filter((path) => path !== removal.path && !path.startsWith(removal.path + "/")));
  await reloadClientTrees();
  if (state.folder === removal.folder) {
    // The saved editor belongs to the old path and must never save there again.
    state.dirty = false;
    await navigate(result.path);
  }
  await loadOrders();
  notify("Событие перемещено в корзину. Восстановление — «Корзина событий»");
}

// Запускает восстановление выбранного сеанса корзины.
// Использует `/api/event-trash-restore`.
async function restoreEventSession(session) {
  if (state.trashRestoring) return;
  state.trashRestoring = true;
  $("fileTrashList").querySelectorAll("button").forEach((button) => { button.disabled = true; });
  try {
    await request("/api/event-trash-restore", { session });
    await loadFileTrash();
    await reloadClientTrees();
    if (state.folder) {
      await loadOrderFiles(state.folder.path, state.navigation);
      await loadDescendantTodos(state.folder);
    }
    await loadOrders();
    $("fileTrashDialogState").classList.remove("error");
    $("fileTrashDialogState").textContent = "Событие, вложения и заметки восстановлены.";
  } catch (error) {
    $("fileTrashDialogState").classList.add("error");
    $("fileTrashDialogState").textContent = error.message;
  } finally {
    state.trashRestoring = false;
    $("fileTrashList").querySelectorAll("button").forEach((button) => { button.disabled = false; });
  }
}

// Запускает восстановление выбранного сеанса корзины.
// Использует `/api/files-trash-restore`.
async function restoreFileSession(session) {
  if (state.trashRestoring) return;
  state.trashRestoring = true;
  $("fileTrashList").querySelectorAll("button").forEach((button) => { button.disabled = true; });
  const folder = state.folder;
  try {
    const result = await request("/api/files-trash-restore", { session });
    await loadFileTrash();
    if (folder && state.folder === folder) await loadOrderFiles(folder.path, state.navigation);
    $("fileTrashDialogState").classList.toggle("error", Boolean(result.error));
    $("fileTrashDialogState").textContent = result.error || "Файлы и комментарии восстановлены.";
    if (folder && state.folder === folder) {
      $("fileTrashState").classList.toggle("error", Boolean(result.error));
      $("fileTrashState").textContent = result.error || "Файлы восстановлены.";
    }
  } finally {
    state.trashRestoring = false;
    $("fileTrashList").querySelectorAll("button").forEach((button) => { button.disabled = false; });
  }
}

// Запрашивает PDF-отчёт по выбранным изображениям и комментариям.
// Использует `/api/image-report`.
async function createImageReport() {
  const folder = state.folder;
  if (!folder || state.imageReport?.busy) return;
  const files = filteredFiles();
  const ordered = [...files, ...folder.files.filter((file) => !files.includes(file))].filter((file) => state.selectedFiles.has(file.path)).map((file) => file.path);
  if (!ordered.length) return;
  const report = state.imageReport = { folder, busy: true, result: null, error: "" };
  renderFileActions();
  try {
    report.result = await request("/api/image-report", { path: folder.path, files: ordered });
    if (state.folder === folder) await loadOrderFiles(folder.path, state.navigation);
    notify("PDF-отчёт сохранён: " + report.result.name);
  } catch (error) {
    report.error = error.message;
    throw error;
  } finally {
    report.busy = false;
    if (state.folder === folder) renderFileActions();
  }
}

// Выбирает поддерживаемые задания печати из открытой папки.
// Использует `normalize`, `state.printQuery.trim`.
function printFiles() {
  const needle = normalize(state.printQuery.trim());
  return state.folder.files.filter((file) => !needle || normalize(file.name + " " + (file.title || "") + " " + (file.description || "") + " " + file.folder).includes(needle))
    .sort((a, b) => b.modified - a.modified || b.name.localeCompare(a.name, "ru", { numeric: true }));
}

// Показывает список черновиков и выпущенных заданий печати.
// Использует `$`, `printFiles`.
function renderPrintList() {
  $("printTaskCount").textContent = state.folder.fileCount;
  const files = printFiles();
  $("printTaskList").innerHTML = files.map((file) => '<button class="print-task-button' +
    (state.printTask?.path === file.path ? " active" : "") + '" data-task="' + escapeHtml(file.path) +
    '" title="' + escapeHtml(file.name) + '"><span>' + icon("file") + '<strong>' +
    escapeHtml(file.title || file.name.replace(/\.(textClipping|txt|text|md|rtf)$/i, "")) + '</strong></span><small>' +
    formatDate(file.modified) + (file.folder ? " · " + escapeHtml(file.folder) : "") + '</small></button>').join("") ||
    '<p class="tree-empty">' + (state.folder.fileCount ? "Задания не найдены" : "Заданий пока нет") + "</p>";
}

// Обновляет состояние сохранения открытого задания печати.
// Использует `$`, `$("printSaveState").classList.toggle`, `Boolean`.
function renderPrintSaveState() {
  const task = state.printTask;
  if (!task) return;
  $("printTaskName").textContent = task.name;
  $("printSaveState").textContent = state.printSaving ? "Сохраняю…" : task.isNew ? "Новый черновик" : task.dirty ? "Есть несохранённые изменения" : task.storage === "database" ? "Черновик сохранён в базе" : "Все изменения сохранены";
  $("printSaveState").classList.toggle("unsaved", Boolean(task.dirty));
  $("savePrintTask").textContent = task.isNew ? "Создать задание" : "Сохранить";
  $("savePrintTask").disabled = Boolean(state.printSaving);
  $("publishPrintTask").hidden = state.folder?.storage !== "database";
  $("publishPrintTask").disabled = Boolean(state.printSaving);
  const link = $("printLink").value.trim();
  try {
    const url = new URL(link);
    const valid = ["http:", "https:"].includes(url.protocol);
    $("openPrintLink").hidden = !valid;
    if (valid) $("openPrintLink").href = url.href;
  } catch { $("openPrintLink").hidden = true; }
}

// Заполняет редактор выбранного задания печати.
// Использует `$`, `renderPrintList`, `renderPrintSaveState`.
function showPrintTask(task) {
  state.printTask = { ...task, dirty: false };
  $("printTitle").value = task.title;
  $("printLink").value = task.link;
  $("printDescription").value = task.description;
  $("printEditorForm").hidden = false;
  $("printEditorEmpty").hidden = true;
  renderPrintList();
  renderPrintSaveState();
}

// Обновляет предлагаемое имя создаваемой папки по полям формы.
// Для формы без даты выводит только название.
function renderNewOrderName() {
  const date = $("newOrderDate").value || "ГГГГ-ММ-ДД";
  const title = $("newOrderTitle").value.trim() || (state.folder?.folderKind === 'reconciliations_root' ? 'Название сверки' : state.folder?.frezaSection ? "Название задания" : state.folder?.folderKind === "moneys_section" ? "Название записи" : "Название заказа");
  $("newOrderFolderName").textContent = $("newOrderDateField").hidden ? title : date + " - " + title;
}

// Открывает общую форму создания клиента или объекта в подходящем контейнере.
// Использует `$`, `$("createObjectFolderDialog").showModal`, `$("newObjectTitle").focus`.
function openCreateObject() {
  const client = state.folder?.canCreateClientFolder;
  if (!client && !state.folder?.canCreateObjectFolder) return;
  state.creatingClientFolder = Boolean(client);
  state.newObjectParent=state.folder.path;
  $("createObjectTitle").textContent = client ? "Создать клиента" : "Создать объект";
  $("submitCreateObject").textContent = $("createObjectTitle").textContent;
  $("newObjectParentLabel").textContent = client ? "Расположение клиента" : "Клиент нового объекта";
  $("newObjectTitleLabel").textContent = client ? "Имя клиента" : "Название или адрес";
  $("newObjectParent").textContent = state.newObjectParent || "Корень документов";
  $("newObjectTitle").value="";
  $("newObjectError").hidden=true;
  $("createObjectFolderDialog").showModal();
  $("newObjectTitle").focus();
}

// Создаёт клиента или объект по подтверждённым полям общей формы.
// После успешной записи перечитывает дерево и открывает созданную папку.
async function createObject() {
  if (state.creatingObject || !$("createObjectFolderForm").reportValidity()) return;
  state.creatingObject=true;
  const controls=["newObjectTitle","submitCreateObject","cancelCreateObject"];
  controls.forEach(id=>$(id).disabled=true);
  $("newObjectError").hidden=true;
  const client = state.creatingClientFolder;
  let result;
  try {
    await saveCurrentStatus();
    result=await request(client ? "/api/client-folder-create" : "/api/object-folder-create",{path:state.newObjectParent,title:$("newObjectTitle").value});
  } catch(error) {
    $("newObjectError").textContent=error.message;
    $("newObjectError").hidden=false;
    return;
  } finally {
    state.creatingObject=false;
    controls.forEach(id=>$(id).disabled=false);
  }
  $("createObjectFolderDialog").close();
  await reloadClientTrees();
  await navigate(result.path);
  notify(client ? "Клиент создан" : "Объект создан");
}

// Открывает предварительный план группировки заказов объекта по годам.
// Использует `/api/object-years`.
async function openObjectYears() {
  if (!state.folder?.canGroupOrdersByYear) return;
  await saveCurrentStatus();
  const plan=await request(apiUrl("/api/object-years",state.folder.path));
  state.objectYears=plan;
  $("objectYearsParent").textContent=plan.path;
  $("objectYearsPlan").innerHTML=plan.mappings.map(pair=>'<div class="year-group-item"><strong>'+escapeHtml(pair.source.split('/').pop())+'</strong><span>→ '+escapeHtml(pair.year)+'/</span></div>').join('')+
    plan.created_years.map(path=>'<p>Создать папку '+escapeHtml(path.split('/').pop())+'</p>').join('') || '<p>Заказы уже распределены по годам.</p>';
  $("objectYearsSkipped").hidden=!plan.skipped.length;
  $("objectYearsSkipped").textContent="Останутся на месте — год не определён: "+plan.skipped.join(' · ');
  $("objectYearsError").hidden=!plan.conflicts.length;
  $("objectYearsError").textContent=plan.conflicts.join(' · ');
  $("submitObjectYears").disabled=Boolean(plan.conflicts.length || (!plan.mappings.length && !plan.created_years.length));
  $("submitObjectYears").textContent=plan.mappings.length ? "Сгруппировать · "+plan.mappings.length : "Создать папку года";
  $("objectYearsDialog").showModal();
}

// Выполняет подтверждённую группировку заказов по годам.
// Использует `/api/object-years`.
async function groupObjectYears() {
  if (!state.objectYears || state.groupingYears) return;
  state.groupingYears=true;
  $("submitObjectYears").disabled=true;
  $("cancelObjectYears").disabled=true;
  $("objectYearsError").hidden=true;
  let result;
  try {
    result=await request("/api/object-years",{path:state.objectYears.path,revision:state.objectYears.revision,confirmed:true});
  } catch(error) {
    $("objectYearsError").textContent=error.message;
    $("objectYearsError").hidden=false;
    return;
  } finally {
    state.groupingYears=false;
    $("submitObjectYears").disabled=false;
    $("cancelObjectYears").disabled=false;
  }
  $("objectYearsDialog").close();
  // Обновляет путь элемента интерфейса после подтверждённого переноса папок.
  // Использует `state.objectYears.mappings.find`, `path.slice`.
  const moved=path=>{ const pair=state.objectYears.mappings.find(pair=>path===pair.source || path.startsWith(pair.source+'/'));return pair ? pair.destination+path.slice(pair.source.length) : path; };
  state.expanded=new Set([...state.expanded].map(moved));
  await reloadClientTrees();
  await navigate(result.path,{history:false});
  await loadOrders();
  notify(result.moved ? "Заказы распределены по годам" : "Годовая папка создана");
}

// Открывает форму создания заказа в выбранной папке.
// В году группы годов запрашивает только название; иначе предлагает дату по Москве.
function openCreateOrderFolder() {
  if (state.folder?.canCreateOrderFolder !== true) return;
  state.newOrderParent = state.folder.path;
  const titleOnly = Boolean(state.folder.orderFolderTitleOnly);
  const supplier = ["supplier_root", "work_section"].includes(state.folder.folderKind);
  const reconciliation = state.folder.folderKind === 'reconciliations_root';
  const finance = reconciliation || state.folder.folderKind === "moneys_section";
  $("newOrderDateField").hidden = titleOnly;
  $("newOrderDate").required = !titleOnly;
  $("newOrderDateLabel").textContent = finance ? "Дата записи" : "Дата заказа";
  $("newOrderTitleLabel").textContent = finance ? "Название записи" : "Название заказа";
  $("createOrderFolderTitle").textContent = finance ? "Создать финансовую запись" : supplier ? "Создать заказ поставщику" : "Создать заказ";
  $("submitCreateOrderFolder").textContent = finance ? "Создать запись" : "Создать заказ";
  $("newOrderParentLabel").textContent = finance ? "Новая папка в финансовом разделе:" : supplier ? "Новая папка в производственном разделе:" : state.folder.folderKind === "work_root" ? "Новый заказ в корне производства:" : state.folder.folderKind === "year" ? "Новая папка в выбранном году:" : "Новая папка в объекте:";
  $("newOrderTitle").placeholder = finance ? "Например, сверка с поставщиком" : supplier ? "Например, заказ поставщику" : "Например, замена вывески";
  if (reconciliation) {
    $("newOrderDateLabel").textContent = 'Дата сверки';
    $("newOrderTitleLabel").textContent = 'Название сверки';
    $("createOrderFolderTitle").textContent = 'Создать сверку';
    $("submitCreateOrderFolder").textContent = 'Создать сверку';
  }
  if (state.folder.frezaSection) {
    $("newOrderDateLabel").textContent = "Дата задания";
    $("newOrderTitleLabel").textContent = "Название задания";
    $("createOrderFolderTitle").textContent = "Новое задание на фрезеровку";
    $("submitCreateOrderFolder").textContent = "Создать задание";
    $("newOrderParentLabel").textContent = "Новое задание в разделе:";
    $("newOrderTitle").placeholder = "Например, Лавфиш — шаблоны";
  }
  $("newOrderDate").value = "";
  if (!titleOnly) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((part) => [part.type, part.value]));
    const year = state.folder.folderKind === "year" ? state.folder.name : parts.year;
    $("newOrderDate").value = year + "-" + parts.month + "-" + parts.day;
    if (!$("newOrderDate").value) $("newOrderDate").value = year + "-01-01";
  }
  $("newOrderTitle").value = "";
  $("newOrderParent").textContent = state.newOrderParent;
  $("newOrderError").hidden = true;
  renderNewOrderName();
  $("createOrderFolderDialog").showModal();
  $("newOrderTitle").focus();
}

// Создаёт папку заказа и применяет ответ устойчивой операции.
// Отправляет дату в `/api/order-folder-create`, если в форме есть поле даты.
async function createOrderFolder() {
  if (state.creatingOrderFolder || !$("createOrderFolderForm").reportValidity()) return;
  const finance = state.folder?.folderKind === "moneys_section";
  const reconciliation = state.folder?.folderKind === 'reconciliations_root';
  const freza = Boolean(state.folder?.frezaSection);
  state.creatingOrderFolder = true;
  const controls = ["submitCreateOrderFolder", "cancelCreateOrderFolder", "newOrderDate", "newOrderTitle"];
  controls.forEach((id) => { $(id).disabled = true; });
  $("submitCreateOrderFolder").textContent = "Создаю…";
  $("newOrderError").hidden = true;
  let created;
  try {
    await saveCurrentStatus();
    const payload = { path: state.newOrderParent, title: $("newOrderTitle").value };
    if (!$("newOrderDateField").hidden) payload.date = $("newOrderDate").value;
    created = await request("/api/order-folder-create", payload);
  } catch (error) {
    $("newOrderError").textContent = error.message;
    $("newOrderError").hidden = false;
    return;
  } finally {
    state.creatingOrderFolder = false;
    controls.forEach((id) => { $(id).disabled = false; });
    $("submitCreateOrderFolder").textContent = reconciliation ? 'Создать сверку' : freza ? "Создать задание" : finance ? "Создать запись" : "Создать заказ";
  }
  $("createOrderFolderDialog").close();
  await loadTree();
  await navigate(created.path);
  await loadOrders();
  notify(reconciliation ? 'Сверка создана' : freza ? "Задание на фрезеровку создано" : finance ? "Финансовая запись создана" : isWorkOrderPath(created.path) ? "Заказ создан в производстве" : "Заказ создан и добавлен в список");
}

// Обновляет предлагаемое имя создаваемой папки по полям формы.
// Использует `$`, `$("newEventTitle").value.trim`.
function renderNewEventName() {
  $("newEventFolderName").textContent = (state.eventPlan?.next_number || "00") + " - " + ($("newEventTitle").value.trim() || "Название события");
}

// Показывает проверенное предложение имени и пути события.
// Использует `$`, `suggestions.map`.
function renderEventProposal(previous = new Map()) {
  const suggestions = state.eventPlan.suggestions;
  $("eventRenameSection").hidden = !suggestions.length;
  $("confirmEventRenames").checked = false;
  $("eventRenameList").innerHTML = suggestions.map((item) => {
    const title = previous.get(item.source) ?? item.title;
    return '<div class="event-rename-row" data-number="' + item.number + '"><p class="event-old-name">' + escapeHtml(item.source) + '</p>' +
      '<label>Название события<input data-event-source="' + escapeHtml(item.source) + '" aria-label="Название для ' + escapeHtml(item.source) + '" type="text" maxlength="240" required value="' + escapeHtml(title) + '" placeholder="Укажите название"></label>' +
      '<p class="new-order-preview">→ <strong>' + escapeHtml(item.number + ' - ' + (title || 'Название события')) + '</strong></p></div>';
  }).join("");
  renderNewEventName();
}

// Открывает форму создания или переименования события.
// Использует `/api/event-folders`.
async function openCreateEventFolder() {
  if (state.folder?.canCreateEventFolder !== true) return;
  const path = state.folder.path;
  const plan = await request(apiUrl("/api/event-folders", path));
  if (state.folder?.path !== path) return;
  state.eventPlan = plan;
  $("newEventParent").textContent = path;
  $("newEventTitle").value = "";
  $("eventFolderError").hidden = true;
  renderEventProposal();
  $("createEventFolderDialog").showModal();
  $("newEventTitle").focus();
}

// Выполняет выбранную операцию формы события по текущей версии.
// Использует `/api/event-folder-create`, `/api/event-folders-rename`, `/api/event-folders`.
async function eventAction(action) {
  if (state.eventBusy) return;
  const form = action === "create" ? $("createEventFolderForm") : $("renameEventFoldersForm");
  if (!form.reportValidity()) return;
  state.eventBusy = true;
  const controls = $("createEventFolderDialog").querySelectorAll("input, button");
  controls.forEach((control) => { control.disabled = true; });
  $("eventFolderError").hidden = true;
  let created;
  try {
    await saveCurrentStatus();
    const plan = state.eventPlan;
    if (action === "create") {
      created = await request("/api/event-folder-create", { path: plan.path, revision: plan.revision, title: $("newEventTitle").value });
    } else {
      const names = [...$("eventRenameList").querySelectorAll("input")].map((input) => ({ source: input.dataset.eventSource, title: input.value }));
      await request("/api/event-folders-rename", { path: plan.path, revision: plan.revision, names, confirmed: $("confirmEventRenames").checked });
      state.eventPlan = await request(apiUrl("/api/event-folders", plan.path));
      renderEventProposal();
      await loadTree();
      await navigate(plan.path, { history: false });
      notify("Папки событий переименованы");
    }
  } catch (error) {
    $("eventFolderError").textContent = error.message;
    $("eventFolderError").hidden = false;
  } finally {
    state.eventBusy = false;
    controls.forEach((control) => { control.disabled = false; });
  }
  if (created) {
    $("createEventFolderDialog").close();
    await loadTree();
    await navigate(created.path);
    notify("Событие создано");
  }
}

// Перепроверяет предложение события без замены пользовательского ввода.
// Использует `/api/event-folders`.
async function refreshEventProposal() {
  if (state.eventBusy) return;
  const previous = new Map([...$("eventRenameList").querySelectorAll("input")].map((input) => [input.dataset.eventSource, input.value]));
  state.eventPlan = await request(apiUrl("/api/event-folders", state.eventPlan.path));
  $("eventFolderError").hidden = true;
  renderEventProposal(previous);
}

// Открывает выбранное задание печати в общем редакторе.
// Использует `/api/print-task`.
async function openPrintTask(path) {
  await saveCurrentPrintTask();
  const version = ++printReadVersion;
  $("printEditorForm").hidden = true;
  $("printEditorEmpty").hidden = false;
  $("printEditorEmpty").textContent = "Загрузка задания…";
  try {
    const task = await request(apiUrl("/api/print-task", path));
    if (version !== printReadVersion || state.folder.view !== "print") return;
    showPrintTask(task);
    const url = new URL(location.href);
    url.searchParams.set("task", task.path);
    window.history.replaceState(null, "", url.pathname + url.search);
  } catch (error) {
    if (version === printReadVersion) {
      $("printEditorEmpty").textContent = error.message;
      if (state.printTask) $("printEditorForm").hidden = false;
    }
    throw error;
  }
}

// Создаёт новый черновик задания печати выбранного типа.
// Использует `saveCurrentPrintTask`, `showPrintTask`, `URL`.
async function newPrintTask() {
  await saveCurrentPrintTask();
  ++printReadVersion;
  showPrintTask({ path: "", name: state.folder.newFileName, title: "", link: "", description: "", isNew: true });
  const url = new URL(location.href);
  url.searchParams.delete("task");
  window.history.replaceState(null, "", url.pathname + url.search);
  $("printTitle").focus();
}

// Сохраняет или выпускает открытое задание печати.
// Использует `/api/print-create`, `/api/print-save`.
async function saveCurrentPrintTask(force = false) {
  if (state.printSaving) {
    await state.printSaving;
    if (state.printTask?.dirty) return saveCurrentPrintTask(force);
    return;
  }
  const task = state.printTask;
  if (!task || (!task.dirty && !(force && task.isNew))) return;
  if (!$("printLink").checkValidity()) {
    $("printLink").reportValidity();
    throw new Error("Проверьте ссылку на файлы");
  }
  const title = $("printTitle").value.trim(), link = $("printLink").value.trim(), description = $("printDescription").value;
  const folder = state.folder.path;
  state.printSaving = (async () => {
    const saved = await request(task.isNew ? "/api/print-create" : "/api/print-save", {
      path: task.isNew ? folder : task.path, revision: task.revision, title, link, description,
    });
    if (state.printTask === task) {
      Object.assign(task, saved, { isNew: false });
      task.dirty = $("printTitle").value.trim() !== saved.title || $("printLink").value.trim() !== saved.link || $("printDescription").value !== saved.description;
      const url = new URL(location.href);
      url.searchParams.set("task", saved.path);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    const refreshed = await request(folderUrl(folder));
    Object.assign(state.folder, refreshed, { note: state.folder.note });
    $("folderSummary").textContent = printCountLabel(state.folder.fileCount) + " · название, ссылка и описание";
    renderPrintList();
  })();
  renderPrintSaveState();
  try {
    await state.printSaving;
  } finally {
    state.printSaving = null;
    renderPrintSaveState();
  }
}

// Сохраняет открытый редактор карточки с проверкой версии.
// Использует `/api/reconciliation-save`, `/api/folder-note-save`, `/api/note`.
async function saveCurrentStatus() {
  await flushDeadlineComments();
  if (state.saving) {
    await state.saving;
    if (state.dirty) return saveCurrentStatus();
    return;
  }
  if (!state.dirty || !state.folder) return;
  const folder = state.folder;
  const values = currentOrderValues();
  const todoWeekLayout = folder.todoWeekLayout;
  const status = values.status, note = values.note;
  $("saveStatusButton").disabled = true;
  $("saveStatusButton").textContent = "Сохраняю…";
  const noteOnly = folder.service || folder.noteOnly;
  const folderNote = folder.order ? null : folder.folderNote;
  state.saving = folder.reconciliation ? request('/api/reconciliation-save', { path: folder.path, id: folder.reconciliation.id, revision: folder.reconciliation.revision, ...values }) : request(folderNote ? "/api/folder-note-save" : noteOnly ? "/api/note" : folder.order ? "/api/order-save" : "/api/status", folderNote
    ? { path: folder.path, revision: folderNote.revision, ...values }
    : noteOnly
    ? { path: folder.path, note }
    : folder.order ? { path: folder.path, id: folder.order.id, revision: folder.order.revision, ...values }
      : { path: folder.path, status, financial_status: values.financial_status, note, ...(values.todo_items ? { todo_items: values.todo_items } : {}),
        ...(values.purchase_items ? { purchase_items: values.purchase_items } : {}) });
  renderStatus();
  try {
    const saved = await state.saving;
    if (!noteOnly) { folder.status = status; folder.financial_status = values.financial_status; }
    folder.note = note;
    folder.statusSource = folder.order || folder.folderNote ? "database" : "manual";
    if (folder.order) folder.order = saved;
    if (folder.reconciliation) folder.reconciliation = saved;
    if (folderNote) { folder.folderNote = saved; if (saved.card) folder.draftCard = saved.card; }
    state.dirty = JSON.stringify(currentOrderValues()) !== JSON.stringify(values);
    if (!state.dirty && folder.todoWeekLayout === todoWeekLayout) delete folder.todoWeekLayout;
    renderExportState();
    renderOrderHeading();
    renderStatus();
  } finally {
    state.saving = null;
    $("saveStatusButton").disabled = false;
    renderStatus();
  }
}

// Форматирует денежное значение для соответствующего компонента.
// Использует `Intl.NumberFormat`.
const rubles = (value) => value == null ? "—" : new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 2 }).format(value / 100);

// Собирает значения текущего редактора заказа для сравнения или сохранения.
// Использует `$`, `state.folder.todo_items.map`, `Array.isArray`.
function currentOrderValues() {
  if (state.folder?.reconciliation) return { title: $("orderTitleInput").value, client: $("reconciliationClient").value,
    note: $("orderNote").value, todo_items: state.folder.todo_items.map(item => ({ ...item })) };
  if (state.folder?.service || state.folder?.noteOnly) return { note: $("orderNote").value,
    ...(state.folder.folderNote && Array.isArray(state.folder.todo_items) ? { todo_items: state.folder.todo_items.map((item) => ({ ...item })) } : {}) };
  return { status: $("statusSelect").value, financial_status: $("financialStatusSelect").value, note: $("orderNote").value, title: $("orderTitleInput").value,
    ...(state.folder?.order && Object.hasOwn(state.folder.order, "supplier_status") && state.folder.order.supplier_status !== null ? { supplier_status: $("supplierStatusSelect").value } : {}),
    ...(Array.isArray(state.folder?.todo_items) ? { todo_items: state.folder.todo_items.map((item) => ({ ...item })) } : {}),
    ...(usesTodoWeekLayout(state.folder) && Array.isArray(state.folder.todo_items) &&
      (state.folder.todoWeekLayout || state.folder.order.todo_week_layout?.length) ? { todo_week_layout: todoWeekRows(state.folder) } : {}),
    ...(!isWorkOrderPath(state.folder?.path) && hasDescendantTodos(state.folder) && Array.isArray(state.folder?.purchase_items) ? { purchase_items: state.folder.purchase_items.map((item) => ({ ...item, suppliers: [...(item.suppliers || [])] })) } : {}),
    amount: $("orderAmount").value, costs: $("orderCosts").value, paid: $("orderPaid").value };
}

// Пересчитывает отображаемые прибыль и остаток из полей редактора.
// Использует `read`, `$`, `rubles`.
function renderOrderCalculated() {
  // Читает текущее значение поля локального редактора.
  // Использует `$(id).value.replace(/[\s\u00a0]/g, "").replace`, `$(id).value.replace`, `$`.
  const read = (id) => {
    const text = $(id).value.replace(/[\s\u00a0]/g, "").replace(",", ".");
    return text && /^\d+(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : null;
  };
  const amount = read("orderAmount"), costs = read("orderCosts"), paid = read("orderPaid");
  $("orderProfit").textContent = rubles(amount != null && costs != null ? amount - costs : null);
  $("orderDebt").textContent = rubles(amount != null && paid != null ? amount - paid : null);
}

// Показывает состояние импорта и очереди выпущенных документов.
// Использует `$`, `renderPurchaseSaveState`.
function renderExportState() {
  const order = state.folder?.order;
  $("orderExportState").textContent = !order ? "" : order.storage === "database" ? "Сохранено в базе" : order.sync_error ? "Сохранено в базе · выгрузка в очереди: " + order.sync_error : order.sync_pending ? "Сохранено в базе · ожидает выгрузки в папку" : "Выгружено в !.txt";
  renderPurchaseSaveState();
}

// Проверяет роль и наличие текущего списка заказов.
// Результат вычисляется из переданных аргументов и текущего состояния компонента.
function isObjectOrderList() {
  return state.view === "folder" && state.folder?.folderKind === "object";
}

// Проверяет роль и наличие текущего списка заказов.
// Результат вычисляется из переданных аргументов и текущего состояния компонента.
function isWorkOrderList() {
  return state.view === "folder" && state.folder?.workOrderList === true;
}

// Проверяет роль и наличие текущего списка заказов.
// Использует `isObjectOrderList`, `isWorkOrderList`.
function isFolderOrderList() {
  return isObjectOrderList() || isWorkOrderList();
}

// Проверяет роль и наличие текущего списка заказов.
// Использует `isFolderOrderList`.
function hasOrderList() {
  return state.view === "orders" || isFolderOrderList();
}

// Возвращает строки текущего общего, объектного или производственного списка.
// Использует `(isFolderOrderList() ? state.objectOrders : state.orders).filter`, `isFolderOrderList`.
function orderListRows() {
  return (isFolderOrderList() ? state.objectOrders : state.orders).filter(order => order.supplier_status !== "archived");
}

// Находит текущую строку заказа по устойчивой идентичности.
// Использует `orderListRows().find`, `orderListRows`, `state.orders.find`.
function findListOrder(path) {
  return orderListRows().find((order) => order.path === path) || state.orders.find((order) => order.path === path) || state.calendarSupplierOrders.find((order) => order.path === path);
}

const orderGroupStoragePrefix = "zigzag.order-groups.v1:";

// Вычисляет ключ сохранённого сворачивания групп текущего списка.
// Использует `isFolderOrderList`, `isWorkOrderList`, `state.folder.path.normalize`.
function orderGroupScope() {
  return isFolderOrderList() ? (isWorkOrderList() ? "work:" : "object:") + state.folder.path.normalize("NFC") : "main";
}

// Читает сохранённое состояние сворачивания группы.
// Использует `JSON.stringify`, `state.collapsedOrderGroups.has`, `localStorage.getItem`.
function orderGroupCollapsed(scope, group) {
  const key = orderGroupStoragePrefix + JSON.stringify([scope, group]);
  if (!state.collapsedOrderGroups.has(key)) {
    let collapsed = false;
    try { collapsed = localStorage.getItem(key) === "1"; } catch (_) { /* Keep groups usable when browser storage is unavailable. */ }
    state.collapsedOrderGroups.set(key, collapsed);
  }
  return state.collapsedOrderGroups.get(key);
}

// Применяет сворачивание к строкам уже построенной группы.
// Обращается к DOM текущего документа или переданного контейнера.
function applyOrderGroupVisibility(button) {
  const collapsed = orderGroupCollapsed(button.dataset.orderGroupScope, button.dataset.orderGroupToggle);
  button.setAttribute("aria-expanded", String(!collapsed));
  $("ordersTableBody").querySelectorAll("[data-order-group-row]").forEach((row) => {
    if (row.dataset.orderGroupRow === button.dataset.orderGroupToggle) row.hidden = collapsed;
  });
}

// Меняет сворачивание группы и сохраняет выбор интерфейса.
// Сохраняет локальную настройку интерфейса через localStorage.
function toggleOrderGroup(button) {
  const scope = button.dataset.orderGroupScope, group = button.dataset.orderGroupToggle;
  const key = orderGroupStoragePrefix + JSON.stringify([scope, group]);
  const collapsed = !orderGroupCollapsed(scope, group);
  state.collapsedOrderGroups.set(key, collapsed);
  try { localStorage.setItem(key, collapsed ? "1" : "0"); }
  catch (_) { notify("Не удалось запомнить вид группы в браузере. После обновления страницы он может сброситься."); }
  applyOrderGroupVisibility(button);
}

// Возвращает фокус на заголовок выбранной группы списка.
// Обращается к DOM текущего документа или переданного контейнера.
function focusOrderGroup(group) {
  if (!hasOrderList() || !group) return;
  [...$("ordersTableBody").querySelectorAll("[data-order-group-toggle]")].find((button) => button.dataset.orderGroupToggle === group)?.focus({ preventScroll: true });
}

// Перемещает общий DOM списка в место текущего представления.
// Показывает календарь и таблицу на главной, а общую сводку денег монтирует по текущей странице.
function mountOrderList() {
  const home = state.view === "orders", object = isObjectOrderList(), workspace = $("ordersWorkspace");
  const work = isWorkOrderList(), scoped = object || work;
  const workTitle = state.folder?.folderKind === "work_root" ? "Заказы производства" : "Заказы поставщику";
  if (work && (state.orderListScope !== state.folder.path || !["title", "folder_date"].includes(state.orderSort))) { state.orderSort = "folder_date"; state.orderDirection = -1; }
  if (!work && state.orderSort === "folder_date") { state.orderSort = "updated"; state.orderDirection = -1; }
  $("orderDateSort").dataset.sort = work ? "folder_date" : "updated";
  $("orderDateSort").textContent = work ? "Дата заказа ↕" : "Обновлён ↕";
  workspace.classList.toggle("work-order-list", work);
  const deadlineHeader = workspace.querySelector("thead .order-deadline-column");
  const statusHeader = workspace.querySelector('[data-sort="status"]').closest("th");
  // Restore the shared table's column order before applying the production view.
  deadlineHeader.after(statusHeader);
  workspace.querySelectorAll("thead th").forEach(th => { th.hidden = work && (th.classList.contains("order-purchases-column") || th.classList.contains("order-client-column") || th.classList.contains("order-object-column")); });
  $("orderRelatedHeading").hidden = !(home || object);
  if (work) deadlineHeader.before(statusHeader);
  $("supplierStatusHeading").hidden = !work;
  workspace.querySelector('[data-sort="status"]').hidden = work;
  workspace.querySelector("caption").textContent = work ? workTitle : "Заказы";
  $("orderSearch").placeholder = work ? "Найти заказ, поставщика или задачу…" : "Найти заказ, задачу или закупку…";
  const pane = document.querySelector(".content-pane");
  $("orderMoneyHeading").hidden = !home;
  pane.classList.toggle("home-view", home);
  pane.classList.toggle("moneys-view", !home && state.folder?.folderKind === "moneys_root");
  const heading = pane.querySelector(".order-heading");
  heading.append($("homeToolbarSlot"));
  heading.firstElementChild.append($("homeSyncSlot"));
  $("homeToolbarSlot").hidden = !home;
  $("homeSyncSlot").hidden = !home;
  const toolbarSlot = $(home ? "homeToolbarSlot" : "listToolbarSlot");
  if ($("ordersToolbar").parentElement !== toolbarSlot) toolbarSlot.append($("ordersToolbar"));
  const syncSlot = $(home ? "homeSyncSlot" : "listSyncSlot");
  if ($("ordersSyncState").parentElement !== syncSlot) syncSlot.append($("ordersSyncState"));
  $("homeCalendar").hidden = !home;
  $("inboxPanel").hidden = !home;
  workspace.classList.toggle("with-inbox", home);
  if (home) window.ManagerInbox?.load();
  $("objectOrdersSection").hidden = !object;
  if (object) {
    if (workspace.parentElement !== $("objectOrdersSlot")) $("objectOrdersSlot").append(workspace);
  } else if (work) {
    if (workspace.parentElement !== $("workOrdersSlot")) $("workOrdersSlot").append(workspace);
  } else if (workspace.parentElement !== $("folderView").parentElement) $("folderView").before(workspace);
  workspace.hidden = !hasOrderList();
  renderMoneyOverview();
  renderWorkArchive();
  if (home) renderHomeCalendar();
  workspace.setAttribute("aria-label", work ? workTitle : object ? "Заказы объекта" : "Все заказы");
  $("syncOrdersButton").hidden = scoped;
  const scope = scoped ? state.folder.path : "main";
  if (hasOrderList() && scope !== state.orderListScope) {
    state.orderListScope = scope;
    state.orderQuery = "";
    $("orderSearch").value = "";
  }
}

// Перечитывает серверную сводку и обновляет текущие представления заказов.
// Использует `/api/orders`, `/api/work-orders`, `/api/object-orders`; пропускает запоздалые ответы для сохранённых стикеров, бюджета и кредитов.
async function loadOrders() {
  const version = ++state.ordersRequest;
  const stickerWrites = CalendarStickers.writeVersion();
  const budgetWrites = MoneyOverview.writeVersion();
  const creditWrites = MoneyCredits.writeVersion();
  const objectPath = isFolderOrderList() ? state.folder.path : null;
  const work = isWorkOrderList();
  let result;
  try { result = await request("/api/orders"); }
  catch (error) {
    if (version === state.ordersRequest) { state.calendarPlansError = error.message; renderMoneyOverview(); }
    throw error;
  }
  if (version !== state.ordersRequest) return;
  if (objectPath) {
    try {
      const object = await request(apiUrl(work ? "/api/work-orders" : "/api/object-orders", objectPath, { show_inactive: state.showInactive ? "1" : "0" }));
      if (version !== state.ordersRequest) return;
      if (isFolderOrderList() && state.folder.path === objectPath) {
        const removedPaths = object.removed_paths || [];
        const removedPathsChanged = JSON.stringify(state.objectRemovedPaths) !== JSON.stringify(removedPaths);
        state.objectOrders = object.orders;
        state.objectOrdersError = object.error || "";
        state.objectRemovedPaths = removedPaths;
        state.workOrderGroups = object.groups || [];
        state.workArchivedOrders = object.archived_orders || [];
        state.workArchivedPaths = (object.archived_paths || []).map(path => path.normalize("NFC"));
        if (removedPathsChanged) renderSubfolders();
      }
    } catch (error) {
      if (version !== state.ordersRequest) return;
      if (isFolderOrderList() && state.folder.path === objectPath) state.objectOrdersError = "Показаны последние данные: " + error.message;
    }
  }
  ClientBadge.replace(result.client_colors);
  state.orders = result.orders;
  state.calendarSupplierOrders = result.calendar_supplier_orders || [];
  state.calendarEvents = result.calendar_events || [];
  CalendarStickers.update(result.calendar_stickers, stickerWrites);
  MoneyOverview.updateBudget(result.money_budget, budgetWrites);
  MoneyCredits.update(result.money_credits, creditWrites);
  state.calendarInvoicePlans = result.calendar_invoice_plans || [];
  state.calendarPlansLoaded = true;
  state.calendarPlansError = "";
  renderMoneyOverview();
  state.deadlineWeekOptions = result.deadline_week_options || [];
  applyDeadlineHighlights(result.deadline_highlights);
  state.favoriteOrders = result.favorites || result.orders.filter((order) => order.is_favorite === true);
  state.unregistrations = result.unregistrations || [];
  state.scan = result.scan;
  state.storage = result.storage;
  renderSupplierSchedule();
  renderFavoriteOrders();
  if (hasOrderList()) renderOrders();
  else if (state.folder?.order) {
    renderCardDeadlines();
    const current = [...(result.orders || []), ...(result.favorites || [])].find(order => order.id === state.folder.order.id);
    if (current) renderOrderCardLinks(current);
  }
}

// Собирает текст или сводные данные задач строки заказа.
// Использует `(order.todo_groups || []).map`.
function orderTodoText(order) {
  return (order.todo_groups || []).map((group) => [group.label, ...(group.items || []).map((item) => item.text)].join(" ")).join(" ");
}

// Собирает текст или сводные данные задач строки заказа.
// Использует `groups.reduce`.
function orderTodoSummary(order) {
  const groups = order.todo_groups || [];
  const count = groups.reduce((total, group) => total + (group.items || []).length, 0);
  const catalog = order.todo_index;
  const warning = catalog?.error ? "Сохранённые задачи · обновление папок: " + catalog.error : !catalog?.checked ? "Задачи папок обновляются…" : "";
  return { groups, count, warning };
}

// Строит кнопку количества актуальных задач заказа.
// Использует `orderTodoSummary`, `escapeHtml`, `icon`.
function renderOrderTodoButton(order) {
  const { groups, count, warning } = orderTodoSummary(order);
  const label = "To-do: " + count + " · " + order.title;
  return '<button type="button" class="order-todo-button' + (!groups.length ? ' empty' : '') + '" data-order-todos="' + escapeHtml(order.path) + '" aria-haspopup="dialog" aria-controls="orderTodoDialog" aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(warning || "Открыть актуальные задачи") + '"><span>' + count + '</span>' + icon("chevron") + '</button>';
}

// Собирает сводку или текст закупок строки заказа.
// Использует `(order.purchase_items || []).filter`.
function orderPurchaseSummary(order) {
  const items = order.purchase_items === null ? null : (order.purchase_items || []).filter((item) => !item.done);
  return { items, count: items?.length || 0 };
}

// Собирает сводку или текст закупок строки заказа.
// Использует `(orderPurchaseSummary(order).items || []).map`, `orderPurchaseSummary`.
function orderPurchaseText(order) {
  return (orderPurchaseSummary(order).items || []).map((item) => [item.text, ...(item.suppliers || [])].join(" ")).join(" ");
}

// Строит кнопку закупок текущего заказа в списке.
// Использует `orderPurchaseSummary`, `escapeHtml`, `icon`.
function renderOrderPurchaseButton(order) {
  const { items, count } = orderPurchaseSummary(order);
  return '<button type="button" class="order-todo-button' + (items?.length === 0 ? ' empty' : '') + '" data-order-purchases="' + escapeHtml(order.path) + '" aria-haspopup="dialog" aria-controls="orderTodoDialog" aria-label="' + escapeHtml("Закупки: " + count + " · " + order.title) + '" title="Открыть актуальные закупки"><span>' + count + '</span>' + icon("chevron") + '</button>';
}

// Показывает сводку закупок в открытом окне заказа.
// Использует `orderPurchaseSummary`, `items.map`.
function renderOrderPurchases(order) {
  const { items } = orderPurchaseSummary(order);
  const contents = items === null ? '<p class="order-todo-empty">Прежние записи закупок — просмотрите в заказе.</p>' : !items.length ? '<p class="order-todo-empty">Актуальных закупок нет.</p>' :
    '<ul class="order-purchase-list">' + items.map((item) => '<li' + todoColorAttribute(item) + '><div class="order-purchase-text"><span aria-hidden="true">○</span><span class="visually-hidden">Нужно закупить: </span><span class="order-todo-text">' + escapeHtml(item.text) + '</span></div>' +
      '<div class="order-purchase-suppliers" aria-label="Выбранные поставщики">' + ((item.suppliers || []).length ? item.suppliers.map((name) => '<span>' + escapeHtml(name) + '</span>').join("") : '<span class="no-supplier">Поставщик не выбран</span>') + '</div></li>').join("") + '</ul>';
  const sync = order.sync_pending ? '<small class="order-todo-state">' + escapeHtml(order.sync_error ? "Сохранено в базе · выгрузка: " + order.sync_error : "Сохранено в базе · ожидает выгрузки") + '</small>' : "";
  return '<div class="order-todos" aria-label="Актуальные закупки заказа">' + contents + sync + '</div>';
}

// Строит группу задач с необязательной ссылкой на исходную папку.
// Без заголовка показывает сразу задачи и состояние группы.
function renderOrderTodoGroup(group, showLabel = true) {
  return '<section class="order-todo-group">' +
    (showLabel ? '<button class="order-todo-folder" data-order="' + escapeHtml(group.path) + '" title="' + escapeHtml(group.path) + '">' + escapeHtml(group.label) + '</button>' : '') +
      (group.items === null ? '<small class="order-todo-state">Прежние записи задач — просмотрите в папке</small>' :
        '<ul>' + group.items.map((item) => '<li' + (item.done ? ' class="done"' : '') + todoColorAttribute(item) + '><span aria-hidden="true">' + (item.done ? '✓' : '○') + '</span><span class="visually-hidden">' + (item.done ? 'Выполнено: ' : 'Нужно сделать: ') + '</span><span class="order-todo-text">' + escapeHtml(item.text) + '</span></li>').join("") + '</ul>') +
      (group.sync_pending ? '<small class="order-todo-state">' + escapeHtml(group.sync_error ? "Сохранено в базе · выгрузка: " + group.sync_error : "Сохранено в базе · ожидает выгрузки") + '</small>' : "") + '</section>';
}

// Отбирает собственные задачи на неделю события и задачи без недели.
// Использует исходные индексы карточки до исключения выполненных задач и разделов; вложенные группы возвращает целиком.
function calendarWeekTodoGroups(order, groups, week) {
  if (!order.todo_week_layout?.length || !Array.isArray(order.todo_items)) return groups;
  const items = [];
  let assignedWeek = null;
  for (const row of todoWeekRows({ order, todo_items: order.todo_items })) {
    if (typeof row !== "number") {
      assignedWeek = row;
      continue;
    }
    const item = order.todo_items[row];
    if ((!assignedWeek || assignedWeek === week) && !item.done && !item.pinned) items.push(item);
  }
  return groups.flatMap(group => group.path !== order.path || group.items === null ? [group] : items.length ? [{ ...group, items }] : []);
}

// Показывает собственные и вложенные задачи выбранного заказа.
// В календаре ограничивает собственные задачи неделей события и убирает их заголовок.
function renderOrderTodos(order, week) {
  const { groups, warning } = orderTodoSummary(order);
  const visible = week ? calendarWeekTodoGroups(order, groups, week) : groups;
  return '<div class="order-todos" aria-label="To-do заказа и вложенных папок">' +
    (visible.length ? visible.map(group => renderOrderTodoGroup(group, !week || group.path !== order.path)).join("") : '<p class="order-todo-empty">Актуальных задач нет.</p>') +
    (warning ? '<small class="order-todo-state">' + escapeHtml(warning) + '</small>' : '') + '</div>';
}

// Обновляет открытое окно задач с текущим состоянием заказа.
// Использует `$`, `findListOrder`, `$("orderTodoDialog").close`.
function renderOrderTodoDialog() {
  if (!$("orderTodoDialog").open) return;
  const order = findListOrder(state.orderTodoPath);
  if (!order) { $("orderTodoDialog").close(); return; }
  const purchases = state.orderTodoKind === "purchases";
  $("orderTodoKindTitle").textContent = purchases ? "Закупки" : "To-do";
  $("orderTodoHint").textContent = purchases ? "Только актуальные закупки" : "Только актуальные задачи";
  $("closeOrderTodos").setAttribute("aria-label", purchases ? "Закрыть закупки" : "Закрыть To-do");
  $("orderTodoBody").setAttribute("aria-label", purchases ? "Актуальные закупки заказа" : "Актуальные задачи заказа и вложенных папок");
  $("orderTodoDialogCount").textContent = purchases ? orderPurchaseSummary(order).count : orderTodoSummary(order).count;
  $("orderTodoOrder").textContent = order.title;
  $("orderTodoOrder").title = order.title;
  $("orderTodoPath").textContent = order.path;
  $("orderTodoPath").title = order.path;
  const markup = purchases ? renderOrderPurchases(order) : renderOrderTodos(order);
  if (state.orderTodoMarkup !== markup) {
    const scroll = $("orderTodoBody").scrollTop;
    $("orderTodoBody").innerHTML = markup;
    state.orderTodoMarkup = markup;
    $("orderTodoBody").scrollTop = scroll;
  }
}

// Открывает сводку задач или закупок выбранной строки.
// Использует `findListOrder`, `$("orderTodoBody").replaceChildren`, `$`.
function openOrderTodos(path, kind = "todos") {
  if (!findListOrder(path)) return;
  state.orderTodoPath = path;
  state.orderTodoKind = kind;
  state.orderTodoMarkup = null;
  $("orderTodoBody").replaceChildren();
  $("orderTodoDialog").showModal();
  renderOrderTodoDialog();
  $("orderTodoBody").scrollTop = 0;
}

// Проверяет наличие незавершённой записи для строки заказа.
// Использует `state.markerSaving.has`, `state.favoriteSaving.has`, `state.orderStatusSaving.has`.
function orderRowSaving(path) {
  return state.markerSaving.has(path) || state.favoriteSaving.has(path) || state.orderStatusSaving.has(path) || state.deadlineSaving.has(path) || state.calendarMoving.has(path) || (state.calendarEvent?.path === path && state.calendarEvent.saving);
}

// Вычисляет отображаемый диапазон выбранных недель заказа.
// Использует `[...weeks].sort`, `Date`, `sorted.at`.
function orderDeadlineRange(weeks) {
  if (!weeks?.length) return "";
  const sorted = [...weeks].sort();
  const end = new Date(sorted.at(-1) + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 6);
  const startLabel = sorted[0].slice(8, 10) + "." + sorted[0].slice(5, 7);
  const endLabel = String(end.getUTCDate()).padStart(2, "0") + "." + String(end.getUTCMonth() + 1).padStart(2, "0");
  return startLabel + "-" + endLabel;
}

const deadlineMonthNames = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const deadlineMonthHues = [335, 270, 15, 185, 135, 90, 55, 30, 10, 160, 280, 215];

// Обновляет общую настройку полосы из опроса или редактора.
// Устаревший ответ опроса не перекрывает сохранение из настроек.
function applyDeadlineHighlights(value, redraw = false) {
  if (!value || value.revision <= state.deadlineHighlightRevision) return;
  state.deadlineHighlightRevision = value.revision;
  state.deadlineHighlights = new Set(value.weeks);
  if (!redraw) return;
  if (hasOrderList()) renderOrders();
  else if (state.folder?.order) renderCardDeadlines();
}

// Возвращает классы жёлтой полосы для списка заказов и редактора.
// Соединяет только фактически соседние отмеченные недели.
function deadlineHighlightClass(weeks, start, next) {
  if (!weeks.has(start)) return "";
  return " deadline-highlighted" + (weeks.has(next) && next === shiftDeadlineWeek(start, 1) ? " deadline-highlight-continues" : "");
}

// Сдвигает ключ понедельника на заданное число недель.
// Использует `Date`, `date.setUTCDate`, `date.getUTCDate`.
function shiftDeadlineWeek(start, offset) {
  const date = new Date(start + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset * 7);
  const value = date.toISOString().slice(0, 10);
  const end = new Date(date);
  end.setUTCDate(end.getUTCDate() + 6);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= "0001-01-01" && end.getUTCFullYear() <= 9999 ? value : null;
}

// Готовит номер, даты и месяц выбранной недели срока.
// Использует `Date`, `thursday.setUTCDate`, `thursday.getUTCDate`.
function deadlineWeekInfo(start) {
  // Thursday identifies the month containing most days of this ISO week.
  const thursday = new Date(start + "T00:00:00Z");
  thursday.setUTCDate(thursday.getUTCDate() + 3);
  const year = thursday.getUTCFullYear();
  const first = new Date(thursday);
  first.setUTCMonth(0, 1);
  const month = thursday.getUTCMonth();
  return { start, number: Math.ceil(((thursday - first) / 86400000 + 1) / 7), year, month,
    monthYear: year + "-" + month, hue: deadlineMonthHues[month], label: deadlineWeekDates(start),
    current: start === state.deadlineWeekOptions[0]?.start };
}

// Показывает текущую московскую ISO-неделю в шапке меню.
// Использует прежний расчёт/цвет недели заказа; меняет только свои узлы при смене даты, без запросов.
function renderBrandCalendar(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now).map((part) => [part.type, part.value]));
  const key = parts.year + "-" + parts.month + "-" + parts.day, calendar = $("brandCalendar");
  if (calendar.dataset.date === key) return;
  calendar.dataset.date = key;
  const start = new Date(key + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  const week = deadlineWeekInfo(start.toISOString().slice(0, 10));
  const badge = $("brandCurrentWeek");
  badge.textContent = week.number;
  badge.style.setProperty("--deadline-month-hue", week.hue);
  badge.title = "Текущая неделя " + week.number + " · " + week.label;
  badge.setAttribute("aria-label", badge.title);
}

// Строит легенду месяцев для цветов недель срока.
// Использует `Map`, `options.map`.
function renderDeadlineMonthLegend(options) {
  const months = [...new Map(options.map((week) => { const info = deadlineWeekInfo(week.start); return [info.monthYear, info]; })).values()];
  const years = new Set(months.map((month) => month.year));
  return '<div class="deadline-month-legend" aria-label="Цвета месяцев">' + months.map((month) =>
    '<span style="--deadline-month-hue:' + month.hue + '" title="' + deadlineMonthNames[month.month] + ' ' + month.year + '">' +
    deadlineMonthNames[month.month] + (years.size > 1 ? ' ' + month.year : '') + '</span>').join("") + '</div>';
}

// Выбирает ограниченный набор недель для строки списка.
// Использует `Set`, `state.deadlineWeekOptions.map`, `starts.add`.
function orderListDeadlineOptions(orders) {
  const currentWeek = state.deadlineWeekOptions[0]?.start;
  const starts = new Set(state.deadlineWeekOptions.map((week) => week.start));
  for (const order of orders) {
    for (const start of order.deadline_weeks || []) {
      if (currentWeek && start < currentWeek) starts.add(start);
    }
  }
  return [...starts].sort().map((start) => ({ start }));
}

// Строит кнопки недель и диапазон срока в строке заказа.
// Использует `Set`, `[...selected].filter`.
function renderOrderDeadlines(order, { options = state.deadlineWeekOptions, card = false, disabled = false } = {}) {
  const unknown = order.deadline_weeks === null;
  const selected = new Set(order.deadline_weeks || []);
  const currentWeek = state.deadlineWeekOptions[0]?.start;
  const outside = [...selected].filter((week) => !options.some((option) => option.start === week));
  const comments = card ? [] : Object.entries(order.calendar_week_events || {}).filter(([, comment]) => comment.trim()).sort(([first], [second]) => first.localeCompare(second));
  const preview = comments.map(([start, comment]) => deadlineWeekInfo(start).number + '-' + comment.trim()).join(', ');
  const outsideText = unknown ? 'Неизвестный формат сроков' : outside.length ? 'Вне окна: ' + outside.length : '';
  const footer = [outsideText, preview].filter(Boolean).join(' · ');
  const footerHelp = [unknown ? outsideText : outside.length ? 'Начало выбранных недель: ' + outside.join(', ') : '',
    ...comments.map(([start, comment]) => 'Неделя ' + deadlineWeekInfo(start).number + ' · ' + deadlineWeekDates(start) + ': ' + comment)].filter(Boolean).join('\n');
  const range = orderDeadlineRange(order.deadline_weeks);
  let previous;
  return '<div class="order-deadline-line' + (card ? ' order-card-deadline-line' : '') + '"><div class="order-deadline-buttons"><div class="order-deadline-weeks" role="group" aria-label="Сроки · ' + escapeHtml(order.title) + '">' +
    '<button type="button" class="deadline-compact-toggle" data-order-calendar-compact="' + escapeHtml(order.path) + '" data-order-id="' + escapeHtml(order.id) + '" data-revision="' + order.revision +
    '" aria-pressed="' + (order.calendar_compact === true) + '" aria-label="' + escapeHtml("Мелкий заказ в календаре · " + order.title) + '" title="Мелкий заказ — без отдельной строки"' +
    (disabled || unknown || order.calendar_compact === null || order.registered === false || orderRowSaving(order.path) ? ' disabled' : '') + '><span class="deadline-compact-dot" aria-hidden="true"></span></button>' +
    options.map((option, index) => {
      const week = deadlineWeekInfo(option.start);
      const past = currentWeek && week.start < currentWeek;
      const overdue = selected.has(week.start) && past;
      const highlight = deadlineHighlightClass(state.deadlineHighlights, week.start, options[index + 1]?.start);
      const comment = order.calendar_week_events?.[week.start] || "";
      const help = (overdue ? "Просрочено · " : "") + week.label + (highlight ? "\nЖёлтая полоса" : "") + (comment ? "\n" + comment : "");
      const gap = card && previous && shiftDeadlineWeek(previous, 1) !== week.start ? '<span class="deadline-week-gap" title="Между этими неделями есть пропуск">…</span>' : '';
      previous = week.start;
      return gap + '<button type="button" class="deadline-week' + (week.current ? ' current' : '') + (past ? ' past' : '') + (overdue ? ' overdue' : '') + highlight +
      '" style="--deadline-month-hue:' + week.hue +
      '" data-order-deadline="' + escapeHtml(order.path) + '" data-deadline-week="' + week.start +
      '" data-order-id="' + escapeHtml(order.id) + '" data-revision="' + order.revision + '" aria-pressed="' + selected.has(week.start) +
      '" aria-label="' + escapeHtml("Неделя " + week.number + " · " + help) + '" title="' + escapeHtml(help) +
      '"' + (disabled || unknown || order.registered === false || orderRowSaving(order.path) ? ' disabled' : '') + '>' + week.number + '</button>';
    }).join("") + '</div>' +
    (!card && footer ? '<small class="order-deadline-summary" title="' + escapeHtml(footerHelp) + '">' + escapeHtml(footer) + '</small>' : '') + '</div>' +
    (range ? '<span class="order-deadline-range">' + escapeHtml(range) + '</span>' : '') + '</div>' +
    (card && unknown ? '<small class="order-deadline-outside">Неизвестный формат сроков</small>' : card && outside.length ?
      '<small class="order-deadline-outside" title="Начало выбранных недель: ' + outside.join(', ') + '">Вне окна: ' + outside.length + '</small>' : '');
}

// Вычисляет даты начала и конца недели по её ключу.
// Использует `Date`, `end.setUTCDate`, `end.getUTCDate`.
function deadlineWeekDates(week) {
  const end = new Date(week + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 6);
  // Форматирует сохранённую дату для показа пользователю.
  // Использует `value.slice`.
  const dateLabel = (value) => value.slice(8, 10) + "." + value.slice(5, 7) + "." + value.slice(0, 4);
  return dateLabel(week) + " — " + dateLabel(end.toISOString().slice(0, 10));
}

// Проверяет, доступен ли блок сроков у открытой карточки.
// Сохраняет прежнюю область сроков у зарегистрированных заказов и поставщиков.
function hasCardDeadlines(folder) {
  return Boolean(folder?.order && (!isWorkOrderPath(folder.path) || folder.order.work_supplier));
}

// Определяет, входят ли недельные заголовки в собственный список задач.
// У сверки, событий и папок без сроков остаётся отдельный редактор задач.
function usesTodoWeekLayout(folder) {
  return Boolean(folder?.todoComposition && hasCardDeadlines(folder));
}

// Показывает недели срока в карточке с раскрытием прошлых периодов.
// Переиспользует недельные редакторы внутри общего плана при обновлении сетки сроков.
function renderCardDeadlines() {
  const folder = state.folder, order = folder?.order, panel = $("orderCardDeadlines");
  panel.hidden = !hasCardDeadlines(folder);
  if (panel.hidden) return;
  const unknown = order.deadline_weeks === null;
  const disabled = unknown || Boolean(folder.deadlineConflict) || orderRowSaving(order.path) || Boolean(state.saving);
  const visible = folder.deadlineVisibleWeeks ||= new Set();
  for (const week of state.deadlineWeekOptions) visible.add(week.start);
  for (const week of new Set([...(order.deadline_weeks || []), ...Object.keys(order.calendar_week_events || {})])) {
    for (const offset of [-1, 0, 1]) { const start = shiftDeadlineWeek(week, offset); if (start) visible.add(start); }
  }
  const options = [...visible].sort().map((start) => ({ start }));
  const markup = renderDeadlineMonthLegend(options) + renderOrderDeadlines(order, { options, card: true, disabled });
  if ($("orderCardDeadlineList").innerHTML !== markup) {
    const focused = document.activeElement?.hasAttribute("data-order-calendar-compact");
    $("orderCardDeadlineList").innerHTML = markup;
    if (focused) $("orderCardDeadlineList").querySelector("[data-order-calendar-compact]")?.focus({ preventScroll: true });
  }
  $("orderCardDeadlineEarlier").disabled = disabled || !options.length || !shiftDeadlineWeek(options[0].start, -1);
  $("orderCardDeadlineLater").disabled = disabled || !options.length || !shiftDeadlineWeek(options.at(-1).start, 1);
  $("orderCardDeadlineState").textContent = folder.deadlineError || (unknown ? "Неизвестный формат сроков сохранён без изменений" :
    state.deadlineSaving.has(order.path) ? "Сохраняю сроки…" :
    "Нажми на номер недели, чтобы отметить или снять её. Даты — при наведении.");
  renderDeadlineComments(folder);
}

// Собирает недели с отметкой, событием или открытым черновиком.
// Заголовки без этих признаков остаются в плане, пока под ними есть задачи.
function todoWeekRows(folder, weeks = new Set([...(folder.order.deadline_weeks || []),
  ...Object.keys(folder.order.calendar_week_events || {}), ...(folder.deadlineCommentDrafts?.keys() || [])])) {
  const plan = folder.todoWeekLayout ?? folder.order.todo_week_layout;
  const tasks = Array.from((folder.todo_items || []).keys());
  if (!plan?.length) return [...[...weeks].sort(), null, ...tasks];
  const shownWeeks = new Set(weeks);
  let week = null, taskCount = 0;
  for (const row of plan) {
    if (typeof row === "number") {
      if (row < tasks.length && week) shownWeeks.add(week);
      taskCount++;
    } else week = row;
  }
  const rows = plan.filter(row => row === null || (typeof row === "number" ? row < tasks.length : shownWeeks.has(row)));
  const present = new Set(rows);
  const newWeeks = [...weeks].filter(key => !present.has(key)).sort();
  rows.splice(rows.findIndex(row => typeof row !== "number"), 0, ...newWeeks);
  return [...rows, ...tasks.slice(taskCount)];
}

// Показывает общие недельные события вперемешку с задачами или в отдельном списке сроков.
// Переиспользует редакторы недель и строки задач, сохраняя введённый текст и фокус.
function renderDeadlineComments(folder) {
  const order = folder.order, comments = order.calendar_week_events || {}, unknown = order.calendar_week_events === null;
  const drafts = folder.deadlineCommentDrafts ||= new Map();
  const mixed = usesTodoWeekLayout(folder);
  const container = mixed ? $("todoList") : $("orderDeadlineComments");
  if (!mixed && container.dataset.scope !== order.id) { container.replaceChildren(); container.dataset.scope = order.id; }
  const selected = new Set(order.deadline_weeks || []);
  for (const [week, draft] of drafts) {
    if (!selected.has(week) && !comments[week] && !draft.dirty && !draft.saving && !draft.error &&
        document.activeElement?.dataset.deadlineComment !== week) drafts.delete(week);
  }
  const weeks = new Set([...(order.deadline_weeks || []), ...Object.keys(comments), ...drafts.keys()]);
  const layout = mixed ? todoWeekRows(folder, weeks) : [...weeks].sort();
  const hasWeeks = layout.some(row => typeof row === "string");
  const rows = new Map([...container.children].map(row => [row.hasAttribute("data-todo-unplanned") ? null :
    row.dataset.weekCommentRow ?? Number(row.dataset.todoIndex), row]));
  const visible = new Set(layout.filter(row => row !== null || hasWeeks));
  for (const [key, row] of rows) if (!visible.has(key)) row.remove();
  let before = container.firstElementChild;
  let scheduled = false;
  for (const key of visible) {
    let row = rows.get(key);
    if (typeof key === "string") {
      row = deadlineCommentRow(row, key, folder, selected, mixed);
      scheduled = true;
    } else if (key === null) {
      scheduled = false;
      if (!row) {
        row = document.createElement("div");
        row.className = "todo-unplanned";
        row.dataset.todoUnplanned = "";
        row.textContent = "Без недели";
      }
    } else {
      if (!row) continue;
      row.classList.toggle("todo-planned-task", scheduled);
    }
    if (row !== before) container.insertBefore(row, before);
    before = row.nextElementSibling;
  }
  const unknownLayout = mixed && order.todo_week_layout === null;
  if (mixed) for (const button of container.querySelectorAll(".row-drag-handle")) {
    button.disabled = unknownLayout || !Array.isArray(folder.todo_items) || visible.size < 2;
    button.draggable = !button.disabled;
  }
  const values = [...drafts.values()], error = values.find((draft) => draft.error)?.error;
  const message = unknown ? "Неизвестный формат недельных событий сохранён без изменений" : error ||
    (values.some(draft => draft.saving) ? "Сохраняю события…" : values.some(draft => draft.dirty) ? "Есть несохранённые события" :
      unknownLayout ? "Неизвестный порядок недель и задач сохранён без изменений" : "");
  $("orderDeadlineCommentsState").textContent = message;
  $("deadlineCommentStatus").hidden = !message;
  $("retryDeadlineComments").hidden = !error || unknown || Boolean(folder.deadlineConflict);
  $("retryDeadlineComments").disabled = Boolean(folder.deadlineCommentFlush);
}

// Создаёт или обновляет строку конкретной недели по дате понедельника.
// Текст берётся из локального черновика и сохраняется как общее событие календаря.
function deadlineCommentRow(row, week, folder, selected, mixed) {
  const order = folder.order, saved = order.calendar_week_events?.[week] || "", info = deadlineWeekInfo(week);
  const drafts = folder.deadlineCommentDrafts;
  if (!drafts.has(week)) drafts.set(week, { value: saved, saved, dirty: false, saving: false, error: "" });
  const draft = drafts.get(week);
  if (!draft.dirty && !draft.saving) draft.value = draft.saved = saved;
  if (!row) {
    row = document.createElement("div");
    row.className = "deadline-comment-row";
    row.dataset.weekCommentRow = week;
    row.innerHTML = (mixed ? todoDragHandle("неделю " + info.number) : "") +
      '<span class="deadline-week deadline-comment-week" style="--deadline-month-hue:' + info.hue + '" title="' + info.label + '">' +
      info.number + '</span><input type="text" maxlength="1000" autocomplete="off" data-deadline-comment="' + week + '" placeholder="Комментарий к неделе">';
  }
  const unselected = Array.isArray(order.deadline_weeks) && !selected.has(week);
  row.classList.toggle("deadline-comment-unselected", unselected);
  row.title = info.label + (unselected ? " · Неделя не отмечена в сроках" : "");
  const input = row.querySelector("input");
  input.setAttribute("aria-label", "Комментарий к неделе " + info.number + " · " + row.title);
  if (input.value !== draft.value) input.value = draft.value;
  input.title = draft.value;
  input.disabled = order.calendar_week_events === null;
  input.readOnly = Boolean(folder.deadlineConflict);
  input.setAttribute("aria-invalid", draft.error ? "true" : "false");
  return row;
}

// Проверяет наличие несохранённых недельных текстов карточки.
// Использует `Boolean`, `[...(folder?.deadlineCommentDrafts?.values() || [])].some`.
function hasPendingDeadlineComments(folder = state.folder) {
  return Boolean(folder?.deadlineCommentFlush) || [...(folder?.deadlineCommentDrafts?.values() || [])].some((draft) => draft.dirty || draft.saving);
}

// Принимает ввод недельного события в локальный черновик.
// Управляет отложенным обновлением через таймер или кадр браузера.
function deadlineCommentInput(event) {
  const input = event.target.closest("[data-deadline-comment]"), folder = state.folder;
  const draft = folder?.deadlineCommentDrafts?.get(input?.dataset.deadlineComment);
  if (!input || !draft) return;
  draft.value = input.value;
  draft.dirty = draft.value !== draft.saved;
  draft.error = "";
  clearTimeout(folder.deadlineCommentTimer);
  renderDeadlineComments(folder);
  if (!event.isComposing) folder.deadlineCommentTimer = setTimeout(() => run(() => flushDeadlineComments(folder)), 700);
}

// Применяет подтверждённую запись заказа к локальным представлениям.
// Использует `orders.find`, `Object.assign`.
function applyOrderRecord(folder, saved) {
  ++state.ordersRequest;
  for (const orders of [state.orders, state.favoriteOrders, state.objectOrders, state.calendarSupplierOrders]) {
    const current = orders.find((order) => order.path === saved.path);
    if (current && current.id === saved.id && current.revision <= saved.revision) Object.assign(current, saved);
  }
  if (folder) folder.order = saved;
  if (state.calendarSupplierOrders.some(order => order.id === saved.id)) renderSupplierSchedule();
}

// Последовательно сохраняет ожидающие недельные тексты по версиям.
// Использует `/api/order-deadline-comment`.
function flushDeadlineComments(folder = state.folder) {
  if (!folder?.order) return Promise.resolve();
  clearTimeout(folder.deadlineCommentTimer);
  if (folder.deadlineCommentFlush) return folder.deadlineCommentFlush;
  if (![...(folder.deadlineCommentDrafts?.values() || [])].some((draft) => draft.dirty)) return Promise.resolve();
  const pending = (async () => {
    while (true) {
      while (state.saving) await state.saving;
      if (state.folder !== folder) throw new Error("Событие осталось в открытой карточке. Вернись к ней для сохранения.");
      const entry = [...folder.deadlineCommentDrafts].find(([, draft]) => draft.dirty);
      if (!entry) return;
      const [week, draft] = entry, value = draft.value, order = folder.order;
      if (folder.deadlineConflict) throw new Error(folder.deadlineError || "Обнови карточку перед сохранением события. Ввод остался в поле.");
      draft.saving = true;
      draft.error = "";
      state.deadlineSaving.add(order.path);
      ++state.ordersRequest;
      const saving = request("/api/order-deadline-comment", { path: order.path, id: order.id, revision: order.revision, week, comment: value }).then((saved) => {
        applyOrderRecord(folder, saved);
        draft.saved = saved.calendar_week_events?.[week] || "";
        if (draft.value === value) draft.value = draft.saved;
        draft.dirty = draft.value !== draft.saved;
      });
      state.saving = saving;
      renderOrderHeading();
      renderCardDeadlines();
      try {
        await saving;
      } catch (error) {
        folder.deadlineConflict = error.status === 409;
        draft.error = error.message + " Текст остался в поле." + (folder.deadlineConflict ? " Обнови карточку перед повтором." : "");
        if (folder.deadlineConflict) folder.deadlineError = draft.error;
        throw error;
      } finally {
        if (state.saving === saving) state.saving = null;
        state.deadlineSaving.delete(order.path);
        draft.saving = false;
        if (state.folder === folder) { renderOrderHeading(); renderStatus(); }
      }
    }
  })();
  folder.deadlineCommentFlush = pending.finally(() => {
    folder.deadlineCommentFlush = null;
    if (state.folder === folder) renderDeadlineComments(folder);
  });
  return folder.deadlineCommentFlush;
}

// Раскрывает дополнительные недели срока в карточке.
// Использует `[...folder.deadlineVisibleWeeks].sort`, `weeks.at`, `shiftDeadlineWeek`.
function expandCardDeadlineWeeks(direction) {
  const folder = state.folder;
  if (!folder?.deadlineVisibleWeeks?.size) return;
  const weeks = [...folder.deadlineVisibleWeeks].sort(), edge = direction < 0 ? weeks[0] : weeks.at(-1);
  for (let offset = 1; offset <= 10; offset++) {
    const week = shiftDeadlineWeek(edge, offset * direction);
    if (week) folder.deadlineVisibleWeeks.add(week);
  }
  renderCardDeadlines();
}

// Возвращает фокус на кнопку недели выбранного заказа.
// Обращается к DOM текущего документа или переданного контейнера.
function focusOrderDeadline(path, week) {
  if (!hasOrderList() || !path || !week) return false;
  const button = [...$("ordersTableBody").querySelectorAll("[data-order-deadline]")].find((item) =>
    item.dataset.orderDeadline === path && item.dataset.deadlineWeek === week);
  button?.focus({ preventScroll: true });
  return Boolean(button);
}

// Сохраняет изменение одной недели срока заказа.
// Использует `button.getAttribute`, `flushDeadlineComments`, `changeOrderDeadline`.
async function toggleOrderDeadline(button) {
  const path = button.dataset.orderDeadline, week = button.dataset.deadlineWeek;
  const selected = button.getAttribute("aria-pressed") !== "true";
  if (state.folder?.path === path) await flushDeadlineComments();
  return changeOrderDeadline({ path, id: button.dataset.orderId, revision: Number(button.dataset.revision), week, selected }, button);
}

// Сохраняет включение или выключение мелкого заказа календаря.
// Использует `/api/order-calendar-compact`.
async function toggleCalendarCompact(button) {
  const path = button.dataset.orderCalendarCompact, folder = state.folder?.path === path ? state.folder : null;
  if (orderRowSaving(path) || folder?.deadlineConflict) return;
  if (folder) await flushDeadlineComments(folder);
  if (folder && state.folder !== folder) return;
  const order = folder?.order || findListOrder(path);
  if (!order || order.registered === false || order.calendar_compact === null) return;
  const enabled = button.getAttribute("aria-pressed") !== "true";
  state.deadlineSaving.add(path); ++state.ordersRequest;
  let saving;
  try {
    if (state.saving) await state.saving;
    if (folder && state.folder !== folder) return;
    saving = request("/api/order-calendar-compact", { path, id: order.id, revision: folder?.order?.revision ?? Number(button.dataset.revision), calendar_compact: enabled })
      .then(saved => applyOrderRecord(folder, saved));
    if (folder) state.saving = saving;
    button.disabled = true;
    await saving;
    notify(enabled ? "Мелкий заказ показан внизу недели" : "Заказ возвращён в строки календаря");
  } catch (error) {
    if (folder) { folder.deadlineConflict = error.status === 409; folder.deadlineError = error.message; }
    try { await loadOrders(); } catch (_) { /* Keep the current editor. */ }
    throw error;
  } finally {
    if (saving && state.saving === saving) state.saving = null;
    state.deadlineSaving.delete(path);
    if (folder && state.folder === folder) { renderStatus(); renderCardDeadlines(); }
    if (hasOrderList()) renderOrders({ force: true });
    if (document.activeElement === button || document.activeElement === document.body) {
      const root = folder && state.folder === folder ? $("orderCardDeadlineList") : $("ordersTableBody");
      [...root.querySelectorAll("[data-order-calendar-compact]")].find(el => el.dataset.orderCalendarCompact === path)?.focus({ preventScroll: true });
    }
  }
}

// Сохраняет изменение одной недели срока заказа.
// Использует `/api/order-deadline-week`.
async function changeOrderDeadline({ path, id, revision, week, selected }, button) {
  const folder = state.folder?.path === path ? state.folder : null;
  if (orderRowSaving(path) || (folder?.order || findListOrder(path))?.registered === false || folder?.deadlineConflict) return;
  state.deadlineSaving.add(path);
  ++state.ordersRequest;
  if (folder) { folder.deadlineError = ""; renderOrderHeading(); renderCardDeadlines(); }
  $("ordersTableBody").querySelectorAll("[data-order-deadline], [data-order-status], [data-order-favorite], [data-order-flag], [data-order-blue-plus], [data-order-dollar], [data-order-focus]").forEach((control) => {
    if ((control.dataset.orderDeadline || control.dataset.orderStatus || control.dataset.orderFavorite || control.dataset.orderFlag || control.dataset.orderBluePlus || control.dataset.orderDollar || control.dataset.orderFocus) === path) control.disabled = true;
  });
  let saving;
  try {
    if (folder) {
      if (state.saving) await state.saving;
      if (state.folder !== folder || folder.order?.id !== id) return;
      revision = folder.order.revision;
    }
    saving = request("/api/order-deadline-week", { path, id, revision, week, selected }).then((saved) => applyOrderRecord(folder, saved));
    // Card edits wait for this partial write; editor fields and dirty state stay intact.
    if (folder) state.saving = saving;
    await saving;
    notify(selected ? "Неделя отмечена в сроках" : "Отметка недели снята");
  } catch (error) {
    if (folder) {
      folder.deadlineConflict = error.status === 409;
      folder.deadlineError = error.message + (folder.deadlineConflict ? " Обнови карточку перед следующей правкой сроков. Введённые поля остались в редакторе." : "");
    }
    try { await loadOrders(); } catch (_) { /* Keep the last loaded list while offline. */ }
    throw error;
  } finally {
    if (saving && state.saving === saving) state.saving = null;
    state.deadlineSaving.delete(path);
    if (folder && state.folder === folder) {
      renderOrderHeading();
      renderStatus();
      renderCardDeadlines();
      const focus = [...$("orderCardDeadlineList").querySelectorAll("[data-deadline-week]")].find((item) => item.dataset.deadlineWeek === week);
      if (document.activeElement === button || document.activeElement === document.body) (focus || $("orderCardDeadlineEarlier")).focus({ preventScroll: true });
    }
    if (hasOrderList()) {
      const restoreFocus = document.activeElement === button || document.activeElement === document.body;
      renderOrders({ force: true });
      if (restoreFocus && !focusOrderDeadline(path, week)) $("orderSearch").focus({ preventScroll: true });
    }
  }
}

const orderMarkers = {
  focus: { field: "is_out_of_focus", data: "orderFocus", suffix: "focus", label: "Убрать из фокуса внимания", offLabel: "Вернуть в фокус внимания", unknown: "фокуса внимания", icon: "eye", pressedIcon: "eye-off" },
  flag: { field: "is_flagged", data: "orderFlag", suffix: "flag", label: "флажок", unknown: "флажка", icon: "flag" },
  bluePlus: { field: "is_blue_plus", data: "orderBluePlus", suffix: "blue-plus", label: "синий плюс", unknown: "синего плюса", icon: "plus" },
  dollar: { field: "is_dollar", data: "orderDollar", suffix: "dollar", label: "зелёный доллар", unknown: "зелёного доллара", symbol: "$" },
};

// Строит кнопку независимой отметки заказа.
// У переключателя фокуса доступное имя постоянно, а подсказка и значок меняются по состоянию.
function renderOrderMarkerButton(order, kind) {
  const marker = orderMarkers[kind], value = order[marker.field], unknown = value === null;
  const label = (marker.offLabel ? marker.label : (value ? "Снять " : "Поставить ") + marker.label) + " · " + order.title;
  const title = unknown ? "Неизвестная отметка " + marker.unknown + " сохранена без изменений" :
    value && marker.offLabel ? marker.offLabel + " · " + order.title : label;
  return '<button type="button" class="order-' + marker.suffix + '-button" data-order-' + marker.suffix + '="' + escapeHtml(order.path) +
    '" data-order-id="' + escapeHtml(order.id) + '" data-revision="' + order.revision + '" aria-pressed="' + Boolean(value) +
    '" aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(title) +
    '"' + (unknown || order.registered === false || orderRowSaving(order.path) ? ' disabled' : '') + '>' + (marker.symbol ? '<span aria-hidden="true">' + marker.symbol + '</span>' : icon(value && marker.pressedIcon || marker.icon)) + '</button>';
}

// Возвращает фокус на выбранную отметку после обновления строки.
// Обращается к DOM текущего документа или переданного контейнера.
function focusOrderMarker(path, kind) {
  if (!hasOrderList() || !path) return;
  const marker = orderMarkers[kind];
  [...$("ordersTableBody").querySelectorAll("[data-order-" + marker.suffix + "]")].find((button) => button.dataset[marker.data] === path)?.focus({ preventScroll: true });
}

// Сохраняет изменение одной независимой отметки заказа.
// Использует `/api/order-`.
async function toggleOrderMarker(button, kind) {
  const marker = orderMarkers[kind], path = button.dataset[marker.data], order = findListOrder(path);
  if (!order || order.registered === false || order[marker.field] === null || orderRowSaving(path)) return;
  const payload = { path, id: button.dataset.orderId, revision: Number(button.dataset.revision), [marker.field]: button.getAttribute("aria-pressed") !== "true" };
  state.markerSaving.add(path);
  ++state.ordersRequest;
  button.setAttribute("aria-busy", "true");
  $("ordersTableBody").querySelectorAll("[data-order-flag], [data-order-favorite], [data-order-status], [data-order-deadline], [data-order-blue-plus], [data-order-dollar], [data-order-focus]").forEach((control) => {
    if ((control.dataset.orderFlag || control.dataset.orderFavorite || control.dataset.orderStatus || control.dataset.orderDeadline || control.dataset.orderBluePlus || control.dataset.orderDollar || control.dataset.orderFocus) === path) control.disabled = true;
  });
  try {
    applyOrderRecord(null, await request("/api/order-" + marker.suffix, payload));
    if (kind === "flag") renderFavoriteOrders();
  } catch (error) {
    try { await loadOrders(); } catch (_) { /* Keep the last loaded list while offline. */ }
    throw error;
  } finally {
    state.markerSaving.delete(path);
    if (hasOrderList()) {
      const restoreFocus = document.activeElement === button || document.activeElement === document.body;
      renderOrders();
      if (restoreFocus) focusOrderMarker(path, kind);
    }
  }
}

// Строит кнопку избранного текущего заказа.
// Использует `escapeHtml`, `Boolean`, `orderRowSaving`.
function renderOrderFavoriteButton(order) {
  const unknown = order.is_favorite === null;
  const label = (order.is_favorite ? "Убрать из избранного" : "Добавить в избранное") + " · " + order.title;
  return '<button type="button" class="order-favorite-button" data-order-favorite="' + escapeHtml(order.path) + '" aria-pressed="' + Boolean(order.is_favorite) + '" aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(unknown ? "Неизвестный раздел «Избранное» в !.txt сохранён без изменений" : label) + '"' + (unknown || order.registered === false || orderRowSaving(order.path) ? ' disabled' : '') + '><span aria-hidden="true">' + (order.is_favorite ? '★' : '☆') + '</span></button>';
}

// Строит общую для главной и объекта кнопку связи.
// Выделяет главного и блокирует кнопку при неизвестном формате, недоступной связи или сохранении строки.
function renderOrderRelatedButton(order) {
  const unknown = order.related_order_ids === null || order.primary_related_order_ids === null;
  const count = order.related_order_ids?.length || 0;
  const primary = Boolean(order.primary_related_order_ids?.length);
  const label = unknown ? "Неизвестный формат связанных заказов" : (primary ? "Главный заказ · " : "") + "Связанные заказы: " + count + " · " + order.title;
  return '<button type="button" class="order-related-button' + (count ? ' linked' : '') + (primary ? ' primary' : '') + '" data-order-related="' + escapeHtml(order.path) +
    '" aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(label) + '" aria-haspopup="dialog" aria-controls="orderLinksDialog"' +
    (unknown || order.registered === false || !order.can_link_orders || orderRowSaving(order.path) ? ' disabled' : '') + '>' + icon("link") + '</button>';
}

// Показывает компактные ссылки главного на его подчинённые заказы.
// Использует `items.map`.
function renderCompactOrderLinks(order) {
  const items = order?.primary_related_orders;
  if (!items?.length) return '';
  return '<ul class="compact-order-links" aria-label="Связанные заказы">' + items.map(item => '<li>' + icon('link') +
    (item.available ? '<a href="?path=' + encodeURIComponent(item.path) + '" data-related-card-open="' + escapeHtml(item.path) + '" data-related-card-id="' + escapeHtml(item.id) + '">' + escapeHtml(item.title) + '</a>' :
      '<span class="unavailable">' + escapeHtml(item.title) + '</span>') + '</li>').join('') + '</ul>';
}

// Показывает компактные ссылки главного на его подчинённые заказы.
// Обращается к DOM текущего документа или переданного контейнера.
function renderOrderCardLinks(order = state.folder?.order) {
  const container = $("orderCardLinks");
  if (order && order.id === state.folder?.order?.id) {
    if (order.revision < (state.folder.cardLinksRevision || 0)) return;
    state.folder.cardLinksRevision = order.revision;
  }
  const markup = order?.id === state.folder?.order?.id ? renderCompactOrderLinks(order) : '';
  container.hidden = !markup;
  if (state.cardLinksMarkup !== markup) {
    const active = container.contains(document.activeElement) ? document.activeElement.dataset.relatedCardId : null;
    container.innerHTML = markup;
    state.cardLinksMarkup = markup;
    if (active) [...container.querySelectorAll('[data-related-card-id]')].find(link => link.dataset.relatedCardId === active)?.focus({ preventScroll: true });
  }
}

// Показывает состав и доступные действия группы связанных заказов.
// Обращается к DOM текущего документа или переданного контейнера.
function renderOrderLinks() {
  const edit = state.orderLinks;
  if (!edit) return;
  $("closeOrderLinks").disabled = edit.saving;
  $("refreshOrderLinks").disabled = edit.loading || edit.saving;
  $("initializeOrderLinks").hidden = !edit.data?.needs_primary || Boolean(edit.data?.group_error);
  $("initializeOrderLinks").disabled = edit.loading || edit.saving || edit.conflict;
  const order = edit.data?.order;
  $("orderLinksOrder").innerHTML = order ? "Главный заказ: " + escapeHtml(order.title) + " · " +
    ClientBadge.markup(order.client, order.client_path) + " · " + escapeHtml(order.object) : escapeHtml(edit.title);
  const unknown = edit.data?.linked_ids === null || order?.primary_related_order_ids === null;
  $("orderLinksState").textContent = edit.error || edit.data?.group_error || (edit.loading ? "Загружаю заказы…" : edit.saving ? "Сохраняю связь…" :
    unknown ? "Неизвестный формат связей сохранён без изменений" : edit.data?.needs_primary ? "У прежней группы ещё не подтверждён главный заказ" : "Один главный заказ и его подчинённые в этом объекте");
  if (edit.loading && !edit.data) { $("orderLinksOptions").innerHTML = ''; return; }
  const query = normalize($("orderLinksSearch").value.trim());
  const active = document.activeElement?.dataset.relatedTarget ||
    ([document.body, $("orderLinksDialog")].includes(document.activeElement) ? edit.focusTarget : null);
  const scroll = $("orderLinksOptions").scrollTop;
  // Строит отображаемую секцию доступных связанных заказов.
  // Использует `(items || []).filter`, `visible.map`.
  const section = (items, linked) => {
    const visible = (items || []).filter(item => !query || normalize(item.title + " " + (item.path || "")).includes(query));
    if (!visible.length) return '';
    return '<h3>' + (linked ? 'Подчинённые заказы' : 'Свободные заказы объекта') + '</h3>' + visible.map(item =>
      '<div class="order-link-option"><div>' + (item.available ? '<a href="?path=' + encodeURIComponent(item.path) + '" data-related-open="' + escapeHtml(item.path) + '">' + escapeHtml(item.title) + '</a>' : '<span>' + escapeHtml(item.title) + '</span>') +
      '<small>' + escapeHtml(item.available ? item.path : item.registered ? 'Заказ больше не находится в этом объекте' : 'Заказ недоступен или убран из списка') +
      '</small></div><div class="order-link-actions">' +
      '<button type="button" class="secondary-button" data-related-target="' + escapeHtml(item.id) + '" aria-label="' + escapeHtml((linked ? 'Убрать связь: ' : 'Связать: ') + item.title) + '"' +
      (edit.saving || edit.loading || edit.conflict || unknown || edit.data?.group_error || edit.data?.needs_primary || !item.editable ? ' disabled' : '') + '>' + (linked ? 'Убрать связь' : 'Связать') + '</button></div></div>').join('');
  };
  const markup = section(edit.data?.items, true) + section(edit.data?.candidates, false);
  $("orderLinksOptions").innerHTML = markup || '<p class="todo-empty">' + (query ? 'Заказы не найдены.' : 'Других зарегистрированных заказов в этом объекте пока нет.') + '</p>';
  $("orderLinksOptions").scrollTop = scroll;
  if (active) [...$("orderLinksOptions").querySelectorAll('[data-related-target]')].find(button => button.dataset.relatedTarget === active)?.focus({ preventScroll: true });
}

// Перечитывает подтверждённую группу связей из базы.
// Использует `/api/order-links`.
async function refreshOrderLinks() {
  const edit = state.orderLinks;
  if (!edit || edit.loading || edit.saving) return;
  edit.loading = true;
  edit.error = '';
  renderOrderLinks();
  try {
    const data = await request(apiUrl('/api/order-links', edit.path));
    if (state.orderLinks !== edit) return;
    edit.data = data;
    edit.conflict = false;
    applyOrderRecord(null, data.order);
    if (hasOrderList()) renderOrders({ force: true });
  } catch (error) {
    edit.error = error.message;
    edit.conflict = true;
  } finally {
    edit.loading = false;
    if (state.orderLinks === edit) renderOrderLinks();
  }
}

// Открывает одно окно связей из таблицы главной или объекта.
// Проверяет доступность связей у выбранного зарегистрированного заказа.
async function openOrderLinks(path) {
  if (state.view !== "orders" && !isObjectOrderList()) return;
  const order = findListOrder(path);
  if (!order || order.registered === false || !order.can_link_orders || order.related_order_ids === null || order.primary_related_order_ids === null || orderRowSaving(path)) return;
  state.orderLinks = { path, title: order.title, data: null, loading: false, saving: false, conflict: false, error: '' };
  $("orderLinksSearch").value = '';
  $("orderLinksOptions").scrollTop = 0;
  $("orderLinksDialog").showModal();
  $("orderLinksSearch").focus({ preventScroll: true });
  await refreshOrderLinks();
}

// Закрывает окно связей и возвращает фокус инициатору.
// Обращается к DOM текущего документа или переданного контейнера.
function closeOrderLinks() {
  const edit = state.orderLinks;
  if (!edit || edit.saving) return;
  $("orderLinksDialog").close();
  state.orderLinks = null;
  [...$("ordersTableBody").querySelectorAll('[data-order-related]')].find(button => button.dataset.orderRelated === edit.path)?.focus({ preventScroll: true });
}

// Добавляет или снимает выбранную связь в общей группе.
// Использует `[...edit.data.items, ...edit.data.candidates].find`, `saveOrderLinksChange`, `edit.data.linked_ids.includes`.
async function toggleOrderLink(identity) {
  const edit = state.orderLinks;
  if (!edit?.data || edit.loading || edit.saving || edit.conflict || edit.data.linked_ids === null) return;
  const target = [...edit.data.items, ...edit.data.candidates].find(item => item.id === identity);
  if (!target?.editable) return;
  edit.focusTarget = identity;
  const order = edit.data.order;
  await saveOrderLinksChange({ path: order.path, id: order.id, revision: order.revision,
    target_id: identity, target_revision: target.revision, linked: !edit.data.linked_ids.includes(identity) });
}

// Выбирает главного для прежней ненаправленной группы.
// Использует `saveOrderLinksChange`.
async function initializeOrderLinks() {
  const edit = state.orderLinks, order = edit?.data?.order;
  if (!order || !edit.data.needs_primary || edit.loading || edit.saving || edit.conflict || edit.data.group_error) return;
  await saveOrderLinksChange({ path: order.path, id: order.id, revision: order.revision, initialize: true, versions: edit.data.versions });
}

// Сохраняет изменение группы связей с проверкой UUID и версии.
// Использует `/api/order-links`.
async function saveOrderLinksChange(payload) {
  const edit = state.orderLinks;
  if (!edit || edit.loading || edit.saving || edit.conflict || edit.data?.group_error) return;
  edit.saving = true;
  edit.error = '';
  renderOrderLinks();
  try {
    const data = await request('/api/order-links', payload);
    for (const saved of data.records) applyOrderRecord(null, saved);
    edit.data = data;
    if (hasOrderList()) renderOrders({ force: true });
  } catch (error) {
    edit.error = error.message;
    // Even an uncertain network result must be read before another change.
    edit.conflict = true;
  } finally {
    edit.saving = false;
    if (state.orderLinks === edit) renderOrderLinks();
  }
}

// Возвращает фокус на звезду избранного заказа.
// Обращается к DOM текущего документа или переданного контейнера.
function focusOrderFavorite(path) {
  if (!hasOrderList() || !path) return;
  $("ordersTableBody").querySelectorAll("[data-order-favorite]").forEach((button) => {
    if (button.dataset.orderFavorite === path) button.focus({ preventScroll: true });
  });
}

// Сохраняет изменение избранного заказа по текущей версии.
// Использует `/api/order-favorite`.
async function toggleOrderFavorite(path) {
  const folder = state.folder?.path === path ? state.folder : null;
  if (folder) await flushDeadlineComments(folder);
  let order = folder?.order || findListOrder(path);
  if (!order || order.registered === false || order.is_favorite === null || orderRowSaving(path)) return;
  state.favoriteSaving.add(path);
  ++state.ordersRequest;
  if (hasOrderList()) renderOrders();
  else renderOrderHeading();
  if (folder) renderCardDeadlines();
  let saving;
  try {
    if (folder) {
      if (state.saving) await state.saving;
      if (state.folder !== folder || !folder.order) return;
      order = folder.order;
    }
    saving = request("/api/order-favorite", { path, revision: order.revision, is_favorite: !order.is_favorite }).then((saved) => {
      ++state.ordersRequest;
      for (const records of [state.orders, state.objectOrders]) {
        const current = records.find((item) => item.path === path);
        if (current && current.id === saved.id && current.revision <= saved.revision) Object.assign(current, saved);
      }
      state.favoriteOrders = state.favoriteOrders.filter((item) => item.path !== path);
      if (saved.is_favorite === true) state.favoriteOrders.push({ ...findListOrder(path), ...saved });
      if (folder) folder.order = saved;
    });
    // Serialize card saves with the star while leaving unsaved editor values intact.
    if (folder) state.saving = saving;
    await saving;
  } catch (error) {
    await loadOrders();
    throw error;
  } finally {
    if (saving && state.saving === saving) state.saving = null;
    state.favoriteSaving.delete(path);
    renderFavoriteOrders();
    if (hasOrderList()) renderOrders();
    else {
      renderOrderHeading();
      renderExportState();
      renderStatus();
    }
    focusOrderFavorite(path);
  }
}

// Определяет, относится ли заказ к отдельной группе скрытых строк объекта.
// Включает снятые с регистрации, отменённые и готовые оплаченные заказы.
function orderInHiddenGroup(order) {
  return order.registered === false || ["cancelled", "done"].includes(order.status);
}

// Возвращает согласованные группы производственных статусов.
// Использует `orderStatusGroups.map`.
function productionStatusGroups() {
  return orderStatusGroups.map((group) => {
    const statuses = group.statuses.length ? group.statuses : Object.keys(statusLabels).filter((status) => !orderStatusGroups.some((group) => group.statuses.includes(status)));
    return { ...group, statuses, label: group.key === "other" ? "Остальные" : statuses.map((status) => statusLabels[status]).join(" · ") };
  });
}

// Распределяет строки текущего списка по группам статусов.
// Использует `isObjectOrderList`, `productionStatusGroups().map`, `productionStatusGroups`.
function orderListGroups() {
  const object = isObjectOrderList();
  const groups = productionStatusGroups().map((group) => object ? { ...group, statuses: group.statuses.filter((status) => !orderInHiddenGroup({ status })) } : group);
  if (object) {
    const statuses = Object.keys(statusLabels).filter((status) => orderInHiddenGroup({ status }));
    groups.push({ key: "hidden", statuses, label: [...statuses.map((status) => statusLabels[status]), "Не добавлены"].join(" · ") });
  }
  return groups;
}

// Строит варианты производственного статуса для редактора.
// Использует `productionStatusGroups().map`, `productionStatusGroups`.
function renderProductionStatusOptions(selected) {
  return productionStatusGroups().map((group, index) => {
    return '<optgroup label="— ' + (index + 1) + '-я группа —">' + group.statuses.map((status) =>
      '<option value="' + status + '"' + (selected === status ? ' selected' : '') + '>' +
      statusLabels[status] + '</option>').join("") + '</optgroup>';
  }).join("");
}

// Строит переключатель производственного статуса строки.
// Использует `escapeHtml`, `Object.hasOwn`, `orderRowSaving`.
function renderOrderProductionStatus(order) {
  if (order.registered === false) return '<span class="status-badge" data-status="' + escapeHtml(order.status) + '">' + escapeHtml(statusLabels[order.status] || order.status || "—") + '</span>';
  const known = Object.hasOwn(statusLabels, order.status);
  return '<select class="status-badge order-status-select" data-status="' + escapeHtml(order.status) +
    '" data-order-status="' + escapeHtml(order.path) + '" data-revision="' + order.revision +
    '" aria-label="Производственный статус · ' + escapeHtml(order.title) + '"' +
    (orderRowSaving(order.path) || !known ? ' disabled' : '') + '>' +
    (!known ? '<option selected>' + escapeHtml(order.status) + '</option>' : '') +
    renderProductionStatusOptions(order.status) + '</select>';
}

// Строит самостоятельный статус заказа поставщика.
// Использует `Object.hasOwn`, `escapeHtml`, `orderRowSaving`.
function renderSupplierOrderStatus(order) {
  if (!Object.hasOwn(order, "supplier_status")) return "—";
  const status = order.supplier_status, known = Object.hasOwn(supplierStatusLabels, status);
  if (order.registered === false) return '<span class="status-badge">' + escapeHtml(supplierStatusLabels[status] || "Неизвестный статус") + '</span>';
  return '<select class="status-badge order-status-select" data-status="supplier-' + escapeHtml(status || "unknown") +
    '" data-order-status="' + escapeHtml(order.path) + '" data-supplier-status="true" data-order-id="' + escapeHtml(order.id) + '" data-revision="' + order.revision +
    '" aria-label="' + (order.can_group_supplier_orders ? 'Статус заказа производства' : 'Статус заказа поставщику') + ' · ' + escapeHtml(order.title) + '"' + (orderRowSaving(order.path) || !known ? ' disabled' : '') + '>' +
    (!known ? '<option selected>Неизвестный статус</option>' : '') + Object.entries(supplierStatusLabels).map(([key, label]) =>
      '<option value="' + key + '"' + (status === key ? ' selected' : '') + '>' + label + '</option>').join("") + '</select>';
}

// Сохраняет изменение производственного статуса одной строки.
// Использует `/api/order-supplier-status`, `/api/order-status`.
async function changeOrderProductionStatus(select) {
  const path = select.dataset.orderStatus, status = select.value, revision = Number(select.dataset.revision);
  const supplier = select.dataset.supplierStatus === "true";
  if (orderRowSaving(path) || findListOrder(path)?.registered === false) return;
  state.orderStatusSaving.add(path);
  ++state.ordersRequest;
  select.disabled = true;
  select.setAttribute("aria-busy", "true");
  $("ordersTableBody").querySelectorAll("[data-order-favorite], [data-order-deadline], [data-order-flag], [data-order-blue-plus], [data-order-dollar], [data-order-focus]").forEach((button) => {
    if ((button.dataset.orderFavorite || button.dataset.orderDeadline || button.dataset.orderFlag || button.dataset.orderBluePlus || button.dataset.orderDollar || button.dataset.orderFocus) === path) button.disabled = true;
  });
  try {
    const saved = await request(supplier ? "/api/order-supplier-status" : "/api/order-status", supplier ? { path, id: select.dataset.orderId, revision, supplier_status: status } : { path, revision, status });
    ++state.ordersRequest;
    for (const orders of [state.orders, state.favoriteOrders, state.objectOrders]) {
      const current = orders.find((order) => order.path === path);
      if (current && current.revision <= saved.revision) Object.assign(current, saved);
    }
    if (supplier && saved.supplier_status === "archived" && isWorkOrderList()) {
      const source = state.objectOrders.find(order => order.id === saved.id);
      state.workArchivedOrders = [{ ...source, ...saved }, ...state.workArchivedOrders.filter(order => order.id !== saved.id)];
      state.workArchivedPaths.push(saved.path.normalize("NFC"));
    }
    renderFavoriteOrders();
    notify("Статус: " + (supplier ? supplierStatusLabels[saved.supplier_status] : statusLabels[saved.status]));
  } catch (error) {
    try { await loadOrders(); } catch (_) { /* Keep the last loaded list if the server is unavailable. */ }
    throw error;
  } finally {
    state.orderStatusSaving.delete(path);
    if (hasOrderList()) {
      const restoreFocus = document.activeElement === select || document.activeElement === document.body;
      renderOrders({ force: true });
      if (restoreFocus) {
        const next = [...$("ordersTableBody").querySelectorAll("[data-order-status]")].find((item) => item.dataset.orderStatus === path);
        (next || $("orderSearch")).focus({ preventScroll: true });
      }
    }
  }
}

// Показывает первую строку комментария заказа в таблице.
// Использует `String(order.note || "").split(/\r\n?|\n/, 1)[0].trim`, `String(order.note || "").split`, `String`.
function renderOrderComment(order) {
  const firstLine = String(order.note || "").split(/\r\n?|\n/, 1)[0].trim();
  return '<span class="order-row-comment' + (!firstLine ? ' empty' : '') + '" title="' + escapeHtml(firstLine) + '">' + escapeHtml(firstLine || "—") + '</span>';
}

// Строит переход к клиенту или объекту заказа.
// Цветная подпись применяется только к клиенту, ссылка сохраняет точный путь.
function renderOrderLocationLink(label, path, isClient = false) {
  const name = isClient ? ClientBadge.markup(label || "—", path) : escapeHtml(label || "—");
  return path ? '<a class="order-location-link" data-order-location="' + escapeHtml(path) + '" href="?path=' +
    encodeURIComponent(path) + '">' + name + '</a>' : name;
}

const compareOrderText = OrderSorting.text;
// Сравнивает значения заказов по выбранному порядку сортировки.
// Использует `OrderSorting.compare`.
function compareOrders(a, b, key = state.orderSort, direction = state.orderDirection) {
  return OrderSorting.compare(a, b, key, direction, { status: statusLabels, financial_status: financialStatusLabels });
}

// Обновляет помесячную сводку из текущих планов платежей.
// Показывает `MoneyOverview` над календарём главной или в начале корневой страницы `# moneys`.
function renderMoneyOverview() {
  const home = state.view === "orders";
  const anchor = home ? $("homeCalendar") : state.folder?.folderKind === "moneys_root" && $("orderOverview");
  MoneyOverview.show(state.calendarInvoicePlans, {
    anchor, collapsible: home,
    loaded: state.calendarPlansLoaded, error: state.calendarPlansError,
  });
}

// Обновляет календарь из текущей SQLite-сводки главной.
// Передаёт обычные заказы; расписание поставщиков обновляется в левой колонке.
function renderHomeCalendar() {
  HomeCalendar.show([...state.orders].sort((a, b) => compareOrders(a, b, "title", 1)), state.calendarEvents, state.calendarInvoicePlans, undefined, MoneyOverview.budgetRecords());
  renderCalendarTodoPreview();
}

const calendarTodoPreview = { anchor: null, returnFocus: null, pinned: false, markup: null, timer: null, switchTimer: null, pendingAnchor: null, suppressed: null };

// Отменяет ожидающее переключение окна задач на соседнее событие.
// Управляет отложенным обновлением через таймер или кадр браузера.
function cancelCalendarTodoPreviewSwitch() {
  clearTimeout(calendarTodoPreview.switchTimer);
  calendarTodoPreview.switchTimer = null;
  calendarTodoPreview.pendingAnchor = null;
}

// Закрывает общее окно задач или комментария и отменяет отложенные действия.
// Управляет отложенным обновлением через таймер или кадр браузера.
function closeCalendarTodoPreview(restoreFocus = false) {
  const { anchor, returnFocus } = calendarTodoPreview;
  clearTimeout(calendarTodoPreview.timer);
  cancelCalendarTodoPreviewSwitch();
  calendarTodoPreview.anchor = null;
  calendarTodoPreview.returnFocus = null;
  calendarTodoPreview.pinned = false;
  $("calendarTodoPreview").hidden = true;
  if (anchor) anchor.removeAttribute("aria-describedby");
  if (restoreFocus && returnFocus?.isConnected) {
    calendarTodoPreview.suppressed = anchor;
    returnFocus.focus({ preventScroll: true });
  }
}

// Размещает окно задач или комментария вплотную к границе события.
// Использует `$`, `anchor.getBoundingClientRect`, `preview.getBoundingClientRect`.
function positionCalendarTodoPreview() {
  const anchor = calendarTodoPreview.anchor;
  if (!anchor) return;
  const preview = $("calendarTodoPreview"), box = anchor.getBoundingClientRect(), bounds = preview.getBoundingClientRect();
  preview.style.left = Math.max(8, Math.min(box.left, innerWidth - bounds.width - 8)) + "px";
  const below = box.bottom;
  preview.style.top = Math.max(8, Math.min(below + bounds.height <= innerHeight - 8 ? below : box.top - bounds.height, innerHeight - bounds.height - 8)) + "px";
}

// Показывает задачи для недели календаря, сводку избранного либо комментарий свободного события.
// Видимый заголовок есть только в избранном, прокрутка и фокус сохраняются при опросе.
function renderCalendarTodoPreview() {
  const anchor = calendarTodoPreview.anchor;
  if (!anchor) return;
  const commentId = anchor.dataset.calendarComment, path = anchor.dataset.calendarTodos;
  const sidebar = anchor.closest("#sidebar"), favorites = anchor.closest("#favoriteOrders");
  const record = commentId ? state.calendarEvents.find((event) => event.id === commentId) : favorites ?
    state.favoriteOrders.find(order => order.path === path) : sidebar ?
      state.calendarSupplierOrders.find(order => order.path === path) : findListOrder(path);
  if (!anchor.isConnected || anchor.disabled || !record || (commentId ? record.deleted || typeof record.comment !== "string" || !record.comment.trim() : !anchor.dataset.calendarTodos) ||
      (sidebar ? sidebar.inert : state.view !== "orders")) { closeCalendarTodoPreview(); return; }
  const box = anchor.getBoundingClientRect(), viewport = (favorites || $(sidebar ? "supplierSchedule" : "calendarViewport")).getBoundingClientRect();
  const viewportTop = sidebar ? viewport.top : $("calendarWeekdays").getBoundingClientRect().bottom;
  if (box.bottom <= Math.max(0, viewportTop) || box.top >= Math.min(innerHeight, viewport.bottom) ||
      box.right <= Math.max(0, viewport.left) || box.left >= Math.min(innerWidth, viewport.right)) { closeCalendarTodoPreview(); return; }
  const preview = $("calendarTodoPreview"), host = sidebar || document.body;
  if (preview.parentElement !== host) host.append(preview);
  const forWeek = !commentId && !favorites;
  const week = forWeek ? anchor.closest(".calendar-week")?.dataset.week || anchor.dataset.calendarDate : undefined;
  const showLabels = Boolean(favorites) && !commentId;
  $("calendarTodoPreviewLabels").hidden = !showLabels;
  preview.classList.toggle("calendar-todo-preview-compact", !showLabels);
  $("calendarTodoPreviewTitle").textContent = commentId ? "Комментарий события" : record.title;
  const loading = favorites && !record.todo_groups;
  $("calendarTodoPreviewCount").textContent = showLabels && !loading ? orderTodoSummary(record).count : "";
  $("calendarTodoPreviewFooter").hidden = Boolean(commentId);
  $("closeCalendarTodoPreview").setAttribute("aria-label", commentId ? "Закрыть комментарий" : "Закрыть To-do");
  const markup = commentId ? record.comment : loading ? '<p class="order-todo-empty">Задачи загружаются…</p>' : renderOrderTodos(record, week);
  const body = $("calendarTodoPreviewBody");
  const signature = (commentId ? "comment:" : "todos:") + markup;
  body.classList.toggle("calendar-comment-preview-body", Boolean(commentId));
  body.setAttribute("aria-label", commentId ? "Комментарий события" : "Актуальные задачи заказа и вложенных папок");
  if (calendarTodoPreview.markup !== signature) {
    const top = body.scrollTop, focused = body.contains(document.activeElement), path = document.activeElement?.dataset.order;
    if (commentId) body.textContent = markup;
    else body.innerHTML = markup;
    calendarTodoPreview.markup = signature;
    if (focused) ([...body.querySelectorAll('[data-order]')].find((link) => link.dataset.order === path) || body).focus({ preventScroll: true });
    body.scrollTop = top;
  }
  positionCalendarTodoPreview();
}

// Открывает или закрепляет общее окно задач либо комментария события.
// Закреплённое окно возвращает фокус на кнопку, из которой открыто; наведение сохраняет задержки.
function openCalendarTodoPreview(anchor, pinned = false, returnFocus = anchor) {
  if (!(anchor?.dataset.calendarTodos || anchor?.dataset.calendarComment) || state.calendarMenu || (!pinned && calendarTodoPreview.suppressed === anchor)) return;
  if (calendarTodoPreview.pinned && !pinned) return;
  cancelCalendarTodoPreviewSwitch();
  clearTimeout(calendarTodoPreview.timer);
  if (calendarTodoPreview.anchor !== anchor) {
    closeCalendarTodoPreview();
    calendarTodoPreview.anchor = anchor;
    calendarTodoPreview.markup = null;
    $("calendarTodoPreviewBody").scrollTop = 0;
  }
  calendarTodoPreview.returnFocus = returnFocus;
  calendarTodoPreview.pinned = pinned || calendarTodoPreview.pinned;
  $("calendarTodoPreview").hidden = false;
  anchor.setAttribute("aria-describedby", "calendarTodoPreviewBody");
  renderCalendarTodoPreview();
}

// Планирует открытие или смену окна после устойчивого наведения.
// Управляет отложенным обновлением через таймер или кадр браузера.
function hoverCalendarTodoPreview(anchor) {
  if (!anchor || calendarTodoPreview.pinned || $("calendarTodoPreview").contains(document.activeElement)) return;
  clearTimeout(calendarTodoPreview.timer);
  if (calendarTodoPreview.anchor === anchor) { openCalendarTodoPreview(anchor); return; }
  if (calendarTodoPreview.pendingAnchor === anchor) return;
  cancelCalendarTodoPreviewSwitch();
  calendarTodoPreview.pendingAnchor = anchor;
  calendarTodoPreview.switchTimer = setTimeout(() => openCalendarTodoPreview(anchor), calendarTodoPreview.anchor ? 350 : 500);
}

// Планирует закрытие общего окна задач или комментария после ухода мыши.
// Управляет отложенным обновлением через таймер или кадр браузера.
function scheduleCalendarTodoPreviewClose() {
  clearTimeout(calendarTodoPreview.timer);
  if (!calendarTodoPreview.pinned) calendarTodoPreview.timer = setTimeout(() => {
    if (!$("calendarTodoPreview").contains(document.activeElement)) closeCalendarTodoPreview();
  }, 500);
}

// Обновляет доступные действия редактора и поле комментария свободного события.
// Блокирует ввод при сохранении; удаление доступно свободным обоих периодов и дневным событиям заказа.
function renderCalendarEventControls() {
  const edit = state.calendarEvent;
  if (!edit) return;
  $("calendarEventText").disabled = Boolean(edit.saving);
  $("calendarEventCommentField").hidden = !edit.free;
  $("calendarEventComment").disabled = Boolean(edit.saving || !edit.free);
  $("saveCalendarEvent").disabled = Boolean(edit.saving || edit.conflict);
  $("cancelCalendarEvent").disabled = Boolean(edit.saving);
  $("refreshCalendarEvent").hidden = !edit.conflict;
  $("refreshCalendarEvent").disabled = Boolean(edit.saving);
  $("deleteCalendarEvent").hidden = (!edit.free && edit.period !== 'day') || !edit.previous;
  $("deleteCalendarEvent").disabled = Boolean(edit.saving || edit.conflict);
}

// Закрывает контекстное меню события и очищает его состояние.
// Использует `$`, `(menu.slot.isConnected ? menu.slot : $("calendarViewport")).focus`.
function closeCalendarEventMenu(restoreFocus = true) {
  const menu = state.calendarMenu;
  state.calendarMenu = null;
  $("calendarEventMenu").hidden = true;
  if (menu?.favorite) menu.trigger.setAttribute("aria-expanded", "false");
  if (restoreFocus && menu) (menu.trigger.isConnected ? menu.trigger :
    menu.sidebar ? $("homeButton") : menu.overview ? $("moneyScroll") : $("calendarViewport")).focus({ preventScroll: true });
}

// Размещает открытое контекстное меню внутри окна.
// Учитывает фактическую ширину и высоту после показа.
function positionContextMenu(menu, x, y) {
  const bounds = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - bounds.width - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - bounds.height - 8)) + "px";
}

// Показывает меню календаря и ставит фокус на доступное действие.
// Позиционирует меню после снятия hidden.
function showCalendarEventMenu(menu, x, y) {
  menu.hidden = false;
  positionContextMenu(menu, x, y);
  ([...menu.querySelectorAll("button:not(:disabled)")].find(button => button.getClientRects().length) || menu).focus({ preventScroll: true });
}

// Перемещает фокус между доступными пунктами контекстного меню.
// Стрелки, Home и End меняют фокус до отдельного подтверждения выбора.
function moveContextMenuFocus(event) {
  if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const buttons = [...event.currentTarget.querySelectorAll("button:not(:disabled)")].filter(item => item.getClientRects().length);
  if (!buttons.length) return;
  const current = buttons.indexOf(document.activeElement);
  const index = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (current + (["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1) + buttons.length) % buttons.length;
  buttons[index].focus({ preventScroll: true });
}

// Открывает меню избранного заказа из кнопки под флажком.
// В меню доступен просмотр задач этого заказа.
function openFavoriteOrderMenu(trigger) {
  if (state.calendarMenu?.trigger === trigger) { closeCalendarEventMenu(); return; }
  const slot = trigger.closest(".favorite-order-entry").firstElementChild, sidebar = $("sidebar");
  const menu = $("calendarEventMenu"), bounds = trigger.getBoundingClientRect();
  closeCalendarTodoPreview();
  closeCalendarEventMenu(false);
  state.calendarMenu = { favorite: true, slot, trigger, sidebar };
  menu.classList.add("favorite-order-context");
  menu.setAttribute("aria-label", "Действия с избранным заказом");
  $("calendarEventMenuName").textContent = slot.querySelector(".favorite-order-title").textContent;
  trigger.setAttribute("aria-expanded", "true");
  if (menu.parentElement !== sidebar) sidebar.append(menu);
  showCalendarEventMenu(menu, bounds.left, bounds.bottom);
}

// Находит заказ события в том же источнике, из которого построена его кнопка.
// Для панели поставщиков использует сводку с задачами и подтверждённой версией.
function calendarSlotOrder(slot) {
  const path = slot.dataset.calendarEvent;
  return slot.closest("#sidebar") ? state.calendarSupplierOrders.find(order => order.path === path) : findListOrder(path);
}

// Выбирает дневные или недельные записи текущего заказа.
// Результат вычисляется из переданных аргументов и текущего состояния компонента.
function calendarEventEntries(order, period) {
  return period === "week" ? order.calendar_week_events : order.calendar_events;
}

// Применяет частичную правку календаря и к открытой карточке той же версии.
// При несовпадении версий оставляет карточке прежнюю версию для обычной проверки конфликта.
function applyCalendarOrderEvent(saved, revision) {
  const folder = state.folder?.order?.id === saved.id && state.folder.order.revision === revision ? state.folder : null;
  applyOrderRecord(folder, saved);
  if (folder) renderCardDeadlines();
}

// Применяет подтверждённое свободное событие к локальной сводке.
// Использует `state.calendarEvents.find`, `state.calendarEvents.filter`, `state.calendarEvents.push`.
function applyFreeCalendarEvent(saved) {
  ++state.ordersRequest;
  const current = state.calendarEvents.find((event) => event.id === saved.id);
  if (current && current.revision > saved.revision) return;
  state.calendarEvents = state.calendarEvents.filter((event) => event.id !== saved.id);
  if (!saved.deleted) state.calendarEvents.push(saved);
  state.calendarEvents.sort((a, b) => a.created - b.created || a.id.localeCompare(b.id));
}

// Применяет подтверждённый план платежа к локальной сводке.
// Использует `state.calendarInvoicePlans.find`, `Object.assign`.
function applyCalendarInvoicePlan(saved) {
  ++state.ordersRequest;
  const current = state.calendarInvoicePlans.find((plan) => plan.id === saved.id);
  if (current && current.revision <= saved.revision) Object.assign(current, {
    revision: saved.revision, date: saved.data.date, period: saved.data.period || 'day',
    is_inactive: saved.data._calendar_inactive || false,
    is_completed: saved.data._calendar_completed ?? false,
    is_trip: saved.data._calendar_trip ?? false,
    is_important: saved.data._calendar_important === undefined ? false : saved.data._calendar_important,
    is_watch_todos: saved.data._calendar_watch_todos ?? false,
    is_carryover: saved.data._calendar_carryover ?? false,
    is_notified: saved.data._calendar_notified === undefined ? false : saved.data._calendar_notified,
  });
}

// Генерирует UUID для свободных записей календаря, стикеров, бюджета и плана.
// Использует `crypto.getRandomValues`, `Uint8Array`, `[...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join`.
function freeCalendarIdentity() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join("-");
}

// Читает текущее состояние конкретного показа регулярного платежа.
// Сверяет исходную и показанную даты, в том числе после переноса.
function calendarRegularPayment(id, occurrenceDate, date) {
  const row = MoneyOverview.budgetRecords().find(record => record.id === id);
  if (!row) return null;
  return HomeCalendar.regularPlans([row], [date.slice(0, 7)])
    .find(payment => payment.budget_date === occurrenceDate && payment.date === date);
}

// Открывает контекстное меню с действиями для точного вида события.
// Поставщикам в левой колонке показывает только «Смотри ту-ду», сетке — действия для её вида записи.
function openCalendarEventMenu(slot, x, y, trigger = slot) {
  closeCalendarTodoPreview();
  const { calendarBudget: budget, calendarBudgetDate: occurrenceDate, calendarFree: free, calendarDate: date } = slot.dataset;
  const plan = !budget && slot.dataset.invoicePlan;
  const financial = Boolean(plan || budget);
  const sidebar = slot.closest("#sidebar");
  const order = budget ? calendarRegularPayment(budget, occurrenceDate, date) :
    plan ? state.calendarInvoicePlans.find((event) => event.id === plan) :
    free ? state.calendarEvents.find((event) => event.id === free) : calendarSlotOrder(slot);
  const period = slot.dataset.calendarPeriod || "day";
  const text = financial ? slot.getAttribute("aria-label") : free ? order?.text : order && calendarEventEntries(order, period)?.[date];
  if (!order || !text || (free || financial ? state.calendarMoving.has(budget || order.id) :
    order.registered === false || orderRowSaving(order.path))) return;
  if (sidebar && state.folder?.path === order.path && (state.saving || hasPendingDeadlineComments())) {
    notify("Сначала сохрани комментарии к срокам в карточке заказа", true);
    return;
  }
  if (!sidebar) {
    if (financial ? typeof order.is_inactive !== "boolean" : free ? ![0, 1].includes(order.is_inactive) : order.calendar_inactive === null) {
      notify("Неизвестный формат актуальности события сохранён без изменений", true); return;
    }
    if (financial ? typeof (order.is_completed ?? false) !== "boolean" : free ? ![0, 1].includes(order.is_completed ?? 0) : order.calendar_completed === null) {
      notify("Неизвестный формат выполнения события сохранён без изменений", true); return;
    }
    if (financial ? typeof (order.is_trip ?? false) !== "boolean" : free ? ![0, 1].includes(order.is_trip ?? 0) : order.calendar_trip === null) {
      notify("Неизвестный формат отметки «Выезд» сохранён без изменений", true); return;
    }
  }
  closeCalendarEventMenu(false);
  const inactive = financial ? order.is_inactive : free ? Boolean(order.is_inactive) : Boolean(order.calendar_inactive?.[period]?.includes(date));
  const completed = financial ? order.is_completed === true : free ? order.is_completed === 1 : Boolean(order.calendar_completed?.[period]?.includes(date));
  const trip = financial ? order.is_trip === true : free ? order.is_trip === 1 : Boolean(order.calendar_trip?.[period]?.includes(date));
  const important = financial ? order.is_important === true : free ? order.is_important === 1 : Boolean(order.calendar_important?.[period]?.includes(date));
  const watch_todos = financial ? order.is_watch_todos === true : !free && Boolean(order.calendar_watch_todos?.[period]?.includes(date));
  const canColor = !financial && (Boolean(free) || !order.work_supplier && order.calendar_colors !== null);
  const color = free ? order.color : order.calendar_colors?.[period]?.[date];
  const carryover = financial && order.is_carryover === true;
  const notified = financial && order.is_notified === true;
  const overview = Boolean(slot.closest("#moneyOverview"));
  state.calendarMenu = { free: Boolean(free), plan: Boolean(plan), budget: Boolean(budget), path: order.path, id: budget || order.id,
    revision: order.revision, date, occurrenceDate, period, operation: order.operation, inactive, completed, trip, important, watch_todos,
    carryover, notified, color, canColor, slot, trigger, sidebar, overview };
  const menu = $("calendarEventMenu");
  menu.classList.remove("favorite-order-context");
  menu.setAttribute("aria-label", financial ? "Действия с платежом" : "Действия с событием");
  const host = sidebar || document.body;
  if (menu.parentElement !== host) host.append(menu);
  $("calendarEventMenuName").textContent = text;
  $("calendarEventDayMoves").hidden = period === "week";
  $("calendarEventToWeek").hidden = !free || period !== "day";
  const start = new Date(date + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  const end = new Date(start); end.setUTCDate(end.getUTCDate() + 6);
  const weekLabel = "Закрепить на неделю: " + start.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) + " — " + end.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  $("calendarEventToWeek").title = weekLabel;
  $("calendarEventToWeek").setAttribute("aria-label", weekLabel);
  const weekToDay = Boolean(free) && period === "week";
  $("calendarEventNextDays").hidden = period === "week" && !free;
  $("calendarEventNextDays").setAttribute("aria-label", weekToDay ? "Перенести на день этой недели" : "Перенести на один из следующих семи дней");
  $("calendarEventNextDays").querySelectorAll("[data-calendar-move]").forEach((button, index) => {
    button.dataset.calendarMove = String(weekToDay ? index : index + 1);
    if (weekToDay) button.dataset.calendarTargetPeriod = "day";
    else delete button.dataset.calendarTargetPeriod;
    const target = new Date(date + "T00:00:00Z");
    target.setUTCDate(target.getUTCDate() + Number(button.dataset.calendarMove));
    const weekday = target.getUTCDay();
    button.textContent = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"][weekday];
    button.classList.toggle("calendar-sunday", weekday === 0);
    const label = "Перенести на " + target.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    button.title = label;
    button.setAttribute("aria-label", label);
  });
  $("calendarEventMoveDivider").hidden = Boolean(sidebar);
  $("calendarEventMoves").hidden = Boolean(sidebar);
  $("calendarEventImportant").hidden = Boolean(sidebar);
  $("calendarEventImportant").disabled = financial ? order.is_important !== undefined && typeof order.is_important !== "boolean" :
    free ? ![0, 1].includes(order.is_important ?? 0) : order.calendar_important === null;
  $("calendarEventImportant").setAttribute("aria-checked", String(important));
  $("calendarEventCompleted").hidden = Boolean(sidebar);
  $("calendarEventTrip").hidden = Boolean(sidebar);
  $("calendarEventInactive").hidden = Boolean(sidebar);
  $("calendarEventInactive").setAttribute("aria-checked", String(inactive));
  $("calendarEventCompleted").setAttribute("aria-checked", String(completed));
  $("calendarEventTrip").setAttribute("aria-checked", String(trip));
  $("calendarEventWatchTodos").hidden = Boolean(free) || !order.path;
  $("calendarEventWatchTodos").disabled = financial ? typeof (order.is_watch_todos ?? false) !== "boolean" : order.calendar_watch_todos === null;
  $("calendarEventWatchTodos").setAttribute("aria-checked", String(watch_todos));
  $("calendarEventCarryover").hidden = !financial || !["incoming", "outgoing"].includes(order.operation);
  $("calendarEventCarryover").disabled = typeof (order.is_carryover ?? false) !== "boolean";
  $("calendarEventCarryover").setAttribute("aria-checked", String(carryover));
  $("calendarEventNotified").hidden = !financial || !["incoming", "outgoing"].includes(order.operation);
  $("calendarEventNotified").disabled = order.is_notified !== undefined && typeof order.is_notified !== "boolean";
  $("calendarEventNotified").setAttribute("aria-checked", String(notified));
  $("calendarEventDelete").hidden = financial ? Boolean(order.path) : !free && period !== 'day';
  $("calendarEventColors").hidden = !canColor;
  menu.querySelectorAll("[data-calendar-color]").forEach((button) => button.setAttribute("aria-checked", String(button.dataset.calendarColor === (color || "green"))));
  showCalendarEventMenu(menu, x, y);
}

// Записывает изменение конкретного показа регулярного платежа через общий бюджет.
// UUID серии и исходная дата не меняются, даже когда платёж перенесли на другой день.
function writeRegularCalendarOccurrence(entry, change, revision = entry.revision) {
  return MoneyOverview.writeBudget({ id: entry.id, revision, occurrence_date: entry.occurrenceDate,
    date: entry.date, period: entry.period, ...change }, "/api/money-budget-calendar-occurrence");
}

// Обновляет открытое представление после действия из календарного меню.
// На корневой странице «Деньги» обновляет сводку и без общей таблицы заказов.
function renderCalendarMenuChange(entry) {
  if (hasOrderList()) renderOrders({ force: true });
  else if (entry.overview) renderMoneyOverview();
}

// Сохраняет перенос события, включая смену привязки свободного события день/неделя.
// targetPeriod передаёт только свободной записи; остальные виды используют прежние сдвиги.
async function moveCalendarEvent(days, targetPeriod = null) {
  const menu = state.calendarMenu;
  if (!menu || menu.sidebar || (targetPeriod && !menu.free)) return;
  const standalone = menu.free || menu.plan || menu.budget;
  const key = standalone ? menu.id : menu.path;
  if (state.calendarMoving.has(key) || (!standalone && orderRowSaving(menu.path))) return;
  closeCalendarEventMenu();
  state.calendarMoving.add(key);
  ++state.ordersRequest;
  try {
    let saved;
    if (menu.budget) await writeRegularCalendarOccurrence(menu, { days });
    else {
      const route = menu.plan ? "/api/invoice-plan-calendar-move" : menu.free ? "/api/calendar-move" : "/api/order-calendar-move";
      saved = await request(route, { path: menu.path, id: menu.id, revision: menu.revision, date: menu.date, days, period: menu.period, ...(targetPeriod ? { target_period: targetPeriod } : {}) });
      if (menu.plan) applyCalendarInvoicePlan(saved);
      else if (menu.free) applyFreeCalendarEvent(saved);
      else applyCalendarOrderEvent(saved, menu.revision);
    }
    const target = new Date((menu.free ? saved.date : menu.date) + "T00:00:00Z");
    if (!menu.free) target.setUTCDate(target.getUTCDate() + days);
    const label = ["incoming", "outgoing"].includes(menu.operation) ? "Платёж перенесён" : menu.plan ? "План перенесён" : "Событие перенесено";
    notify(label + ((menu.free ? saved.period : menu.period) === "week" ? " на неделю с " : " на ") + target.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }));
  } catch (error) {
    notify(error.message, true);
    if (error.status === 409) { try { await loadOrders(); } catch (_) { /* Retain the last loaded calendar. */ } }
  } finally {
    state.calendarMoving.delete(key);
    const focused = standalone && (document.activeElement === menu.slot || !menu.slot.isConnected && document.activeElement === document.body);
    renderCalendarMenuChange(menu);
    if (focused) {
      const area = $(menu.overview ? "moneyScroll" : "calendarWeeks");
      const selector = menu.free ? 'data-calendar-free' : 'data-invoice-plan';
      const identity = menu.budget ? menu.id + "@" + menu.occurrenceDate : menu.id;
      (area.querySelector('[' + selector + '="' + CSS.escape(identity) + '"]') ||
        $(menu.overview ? "moneyScroll" : "calendarViewport")).focus({ preventScroll: true });
    }
  }
}

// Сохраняет одну независимую отметку выбранного события.
// Регулярный платёж сохраняет отметки через UUID серии и дату конкретного показа.
async function toggleCalendarEventFlag(flag) {
  const menu = state.calendarMenu;
  if (!menu || (menu.sidebar && flag !== "watch_todos")) return;
  const standalone = menu.free || menu.plan || menu.budget;
  const key = standalone ? menu.id : menu.path;
  if (state.calendarMoving.has(key) || (!standalone && orderRowSaving(menu.path))) return;
  closeCalendarEventMenu();
  state.calendarMoving.add(key);
  ++state.ordersRequest;
  try {
    const payload = { path: menu.path, id: menu.id, revision: menu.revision, date: menu.date, period: menu.period, ['is_' + flag]: !menu[flag] };
    if (menu.budget) await writeRegularCalendarOccurrence(menu, { ['is_' + flag]: !menu[flag] });
    else {
      const route = (menu.plan ? "/api/invoice-plan-calendar-" : menu.free ? "/api/calendar-" : "/api/order-calendar-") + flag.replaceAll('_', '-');
      const saved = await request(route, payload);
      if (menu.plan) applyCalendarInvoicePlan(saved);
      else if (menu.free) applyFreeCalendarEvent(saved);
      else applyCalendarOrderEvent(saved, menu.revision);
    }
    if (flag === 'completed') notify(menu.completed ? 'Отметка «Выполнено» снята' : 'Отмечено «Выполнено»');
    if (flag === 'trip') notify(menu.trip ? 'Отметка «Выезд» снята' : 'Отмечено «Выезд»');
    if (flag === 'important') notify(menu.important ? 'Отметка «Важно !» снята' : 'Отмечено «Важно !»');
    if (flag === 'watch_todos') notify(menu.watch_todos ? 'Отметка «Смотри ту-ду» снята' : 'Отмечено «Смотри ту-ду»');
    if (flag === 'carryover') notify(menu.carryover ? 'Платёж возвращён к своей дате' : 'Платёж помещён в перенос слева');
    if (flag === 'notified') notify(menu.notified ? 'Отметка «Сообщил» снята' : 'Отмечено «Сообщил»');
  } catch (error) {
    notify(error.message, true);
    if (error.status === 409) { try { await loadOrders(); } catch (_) { /* Keep the last calendar. */ } }
  } finally {
    state.calendarMoving.delete(key);
    renderCalendarMenuChange(menu);
    if (!menu.slot.isConnected && document.activeElement === document.body) {
      $(menu.sidebar ? "homeButton" : menu.overview ? "moneyScroll" : "calendarViewport").focus({ preventScroll: true });
    }
  }
}

// Применяет подтверждённое удаление к локальному состоянию календаря.
// Использует `state.calendarInvoicePlans.filter`, `state.calendarInvoicePlans.push`, `applyFreeCalendarEvent`.
function applyCalendarDeletion(entry, saved, deleted, revision = entry.revision) {
  if (entry.plan) {
    ++state.ordersRequest;
    state.calendarInvoicePlans = state.calendarInvoicePlans.filter((plan) => plan.id !== saved.id);
    if (!deleted) state.calendarInvoicePlans.push({ ...entry.originalPlan, revision: saved.revision,
      date: saved.data.date, period: saved.data.period || 'day', operation: saved.data.operation,
      amount: saved.data.amount, text: saved.data.text || '', is_inactive: saved.data._calendar_inactive || false, is_completed: saved.data._calendar_completed ?? false, is_trip: saved.data._calendar_trip ?? false, is_important: saved.data._calendar_important === undefined ? false : saved.data._calendar_important, is_watch_todos: saved.data._calendar_watch_todos ?? false, is_carryover: saved.data._calendar_carryover ?? false, is_notified: saved.data._calendar_notified === undefined ? false : saved.data._calendar_notified });
  } else if (entry.free) applyFreeCalendarEvent(saved);
  else applyCalendarOrderEvent(saved, revision);
}

// Запрашивает восстановление удалённой записи со всеми отметками.
// Восстанавливает одну запись, а для регулярного платежа один показ с его переносом и отметками.
async function restoreCalendarDeletion(entry, revision) {
  const key = entry.plan || entry.free || entry.budget ? entry.id : entry.path;
  if (state.calendarMoving.has(key)) throw new Error('Дождись сохранения события');
  state.calendarMoving.add(key);
  ++state.ordersRequest;
  try {
    if (entry.budget) await writeRegularCalendarOccurrence(entry, { deleted: false }, revision);
    else {
      const route = entry.plan ? '/api/calendar-payment-restore' : entry.free ? '/api/calendar-event-restore' : '/api/order-calendar-event-restore';
      const saved = await request(route, { path: entry.path || '', id: entry.id, revision, date: entry.date, period: entry.period, text: entry.previous, is_inactive: entry.inactive, is_completed: entry.completed, is_trip: entry.trip, is_important: entry.important, is_watch_todos: entry.watch_todos, color: entry.color });
      applyCalendarDeletion(entry, saved, false, revision);
    }
    notify('Удаление отменено');
  } finally {
    state.calendarMoving.delete(key);
    renderCalendarMenuChange(entry);
  }
}

// Удаляет выбранную запись через API её конкретного вида.
// Для регулярных удаляет только выбранный показ, для остальных использует прежние правила и отмену.
async function removeCalendarRecord(entry) {
  if (entry.plan) {
    const plan = state.calendarInvoicePlans.find((record) => record.id === entry.id);
    if (!plan || plan.path || !['incoming', 'outgoing'].includes(plan.operation)) throw new Error('В календаре можно удалять только поступления и затраты без заказа');
    entry = { ...entry, originalPlan: { ...plan }, path: '' };
  } else if (!entry.budget && !entry.free && entry.period !== 'day') throw new Error('Событие заказа можно удалить только на день');
  const key = entry.plan || entry.free || entry.budget ? entry.id : entry.path;
  if (state.calendarMoving.has(key)) throw new Error('Дождись сохранения события');
  state.calendarMoving.add(key);
  ++state.ordersRequest;
  try {
    let saved;
    if (entry.budget) saved = await writeRegularCalendarOccurrence(entry, { deleted: true });
    else {
      const route = entry.plan ? '/api/calendar-payment-remove' : entry.free ? '/api/calendar-event-remove' : '/api/order-calendar-event-remove';
      saved = await request(route, { path: entry.path || '', id: entry.id, revision: entry.revision, date: entry.date, period: entry.period, confirmed: true });
      applyCalendarDeletion(entry, saved, true);
    }
    notify(entry.plan || entry.budget ? 'Финансовая запись удалена' : 'Событие удалено', false,
      { label: 'Отменить', /* Выполняет сохранённое действие отмены или подтверждённую операцию компонента.
       * Использует `restoreCalendarDeletion`. */ run: () => restoreCalendarDeletion(entry, saved.revision) });
    return saved;
  } finally {
    state.calendarMoving.delete(key);
    renderCalendarMenuChange(entry);
  }
}

// Удаляет точное событие из открытого меню или редактора.
// Использует `findListOrder`, `state.calendarEvents.find`, `calendarEventEntries`.
async function deleteCalendarEventFromMenu() {
  const menu = state.calendarMenu;
  if (!menu) return;
  const order = !menu.plan && !menu.free && !menu.budget && calendarSlotOrder(menu.slot);
  const entry = { ...menu, previous: menu.free ? state.calendarEvents.find((event) => event.id === menu.id)?.text : order && calendarEventEntries(order, menu.period)?.[menu.date] };
  closeCalendarEventMenu();
  try { await removeCalendarRecord(entry); }
  catch (error) {
    notify(error.message, true);
    if (error.status === 409) { try { await loadOrders(); } catch (_) { /* Retain the last calendar. */ } }
  }
}

// Удаляет сохранённое свободное событие любого периода либо дневное событие заказа из формы.
// При конфликте или ошибке оставляет ввод; после успеха закрывает форму и сохраняет действие отмены.
async function deleteCalendarEventFromDialog() {
  const edit = state.calendarEvent;
  if (!edit || edit.saving || edit.conflict || (!edit.free && edit.period !== 'day') || !edit.previous) return;
  edit.saving = true;
  renderCalendarEventControls();
  try {
    await removeCalendarRecord(edit);
    edit.saving = false;
    closeCalendarEvent();
  } catch (error) {
    edit.conflict = error.status === 409;
    $("calendarEventState").textContent = error.message + ' Твой текст остался в поле.';
  } finally {
    edit.saving = false;
    renderCalendarEventControls();
  }
}

// Сохраняет индивидуальный цвет выбранного события.
// Использует `/api/calendar-color`, `/api/order-calendar-color`.
async function colorCalendarEvent(color) {
  const menu = state.calendarMenu;
  if (!menu?.canColor) return;
  const key = menu.free ? menu.id : menu.path;
  if (state.calendarMoving.has(key) || (!menu.free && orderRowSaving(menu.path))) return;
  closeCalendarEventMenu();
  state.calendarMoving.add(key);
  ++state.ordersRequest;
  try {
    const saved = await request(menu.free ? "/api/calendar-color" : "/api/order-calendar-color", { path: menu.path, id: menu.id, revision: menu.revision, date: menu.date, period: menu.period, color });
    if (menu.free) applyFreeCalendarEvent(saved);
    else applyOrderRecord(null, saved);
  } catch (error) {
    notify(error.message, true);
    if (error.status === 409) { try { await loadOrders(); } catch (_) { /* Keep the last calendar. */ } }
  } finally {
    state.calendarMoving.delete(key);
    renderOrders({ force: true });
  }
}

// Открывает редактор названия события и необязательного комментария без заказа.
// Запоминает оба исходных поля для защиты черновика; комментарий заказа не редактирует.
function openCalendarEvent(slot) {
  closeCalendarEventMenu(false);
  const free = slot.dataset.calendarFree, date = slot.dataset.calendarDate;
  const period = slot.dataset.calendarPeriod || "day";
  const order = free ? state.calendarEvents.find((event) => event.id === free) : calendarSlotOrder(slot);
  if (free && free !== "new" && (!order || state.calendarMoving.has(free))) return;
  if (!free && (!order || order.registered === false || orderRowSaving(order.path))) return;
  if (!free && state.folder?.path === order.path && (state.saving || hasPendingDeadlineComments())) {
    notify("Сначала сохрани комментарии к срокам в карточке заказа", true);
    return;
  }
  const entries = !free && calendarEventEntries(order, period);
  if (entries === null) { notify("События этого заказа имеют неизвестный формат и сохранены без изменений", true); return; }
  const previous = free ? order?.text || "" : entries?.[date] || "";
  const previousComment = free ? order?.comment ?? "" : "";
  const inactive = free ? Boolean(order?.is_inactive) : Boolean(order.calendar_inactive?.[period]?.includes(date));
  const completed = free ? order?.is_completed === 1 : Boolean(order.calendar_completed?.[period]?.includes(date));
  const trip = free ? order?.is_trip === 1 : Boolean(order.calendar_trip?.[period]?.includes(date));
  const important = free ? order?.is_important === 1 : Boolean(order.calendar_important?.[period]?.includes(date));
  const watch_todos = !free && Boolean(order.calendar_watch_todos?.[period]?.includes(date));
  const color = free ? order?.color : order.calendar_colors?.[period]?.[date];
  state.calendarEvent = { free: Boolean(free), path: order?.path, id: order?.id || freeCalendarIdentity(), revision: order?.revision || 0, date, period, previous, previousComment, inactive, completed, trip, important, watch_todos, color, saving: false, conflict: false };
  $("calendarEventTitle").textContent = period === "week" ? "Событие на неделю" : "Событие календаря";
  $("calendarEventOrder").innerHTML = free ? "Без привязки к заказу" : (order.work_supplier ?
    [escapeHtml(order.title), escapeHtml(order.work_supplier)] :
    [escapeHtml(order.title), ClientBadge.markup(order.client, order.client_path), order.object && escapeHtml(order.object)]).filter(Boolean).join(" · ");
  const start = new Date(date + "T00:00:00Z");
  const format = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const end = new Date(start); end.setUTCDate(end.getUTCDate() + 6);
  $("calendarEventDate").textContent = period === "week" ? "На неделю: " + format.format(start) + " — " + format.format(end) : format.format(start);
  $("calendarEventText").value = previous;
  $("calendarEventComment").value = previousComment;
  $("calendarEventState").textContent = "";
  renderCalendarEventControls();
  $("calendarEventDialog").showModal();
  $("calendarEventText").focus();
}

// Закрывает редактор календаря и очищает связанное состояние.
// Использует `$("calendarEventDialog").close`, `$`.
function closeCalendarEvent() {
  if (state.calendarEvent?.saving) return;
  state.calendarEvent = null;
  $("calendarEventDialog").close();
}

// Сохраняет название и необязательный комментарий свободного события с UUID/revision.
// Комментарий отправляет только свободному событию; оба поля сохраняет при ошибке.
async function saveCalendarEvent() {
  const edit = state.calendarEvent;
  if (!edit || edit.saving || edit.conflict) return;
  const text = $("calendarEventText").value;
  if (!text.trim()) { $("calendarEventState").textContent = "Введи название события"; return; }
  edit.saving = true;
  ++state.ordersRequest;
  $("calendarEventState").textContent = "Сохраняю…";
  renderCalendarEventControls();
  try {
    const saved = await request(edit.free ? "/api/calendar-event" : "/api/order-calendar-event", { path: edit.path, id: edit.id, revision: edit.revision, date: edit.date, text, period: edit.period, ...(edit.free ? { comment: $("calendarEventComment").value } : {}) });
    if (edit.free) applyFreeCalendarEvent(saved);
    else applyCalendarOrderEvent(saved, edit.revision);
    edit.saving = false;
    closeCalendarEvent();
    if (hasOrderList()) renderOrders({ force: true });
    notify("Событие сохранено");
  } catch (error) {
    edit.conflict = error.status === 409;
    $("calendarEventState").textContent = error.message + (edit.conflict ? " Нажми «Проверить изменения» перед повторным сохранением. Твой ввод сохранён в форме." : " Твой ввод сохранён в форме.");
  } finally {
    edit.saving = false;
    renderCalendarEventControls();
  }
}

// Перечитывает источник события при конфликте, сохраняя черновик формы.
// Использует `/api/calendar-event`, `/api/order`.
async function refreshCalendarEvent() {
  const edit = state.calendarEvent;
  if (!edit || edit.saving) return;
  edit.saving = true;
  renderCalendarEventControls();
  try {
    if (edit.free) {
      const current = await request("/api/calendar-event?id=" + encodeURIComponent(edit.id));
      if (current.deleted) throw new Error("Событие удалено в другом окне. Твой текст оставлен в поле; закрой форму, чтобы создать новое событие.");
      if (current.version !== 1 || (current.comment !== undefined && typeof current.comment !== "string")) throw new Error("Формат события изменился. Твой ввод сохранён в форме.");
      if (current.date !== edit.date || current.period !== edit.period) throw new Error("Событие перенесено в другое окно календаря. Твой текст оставлен в поле; закрой форму и открой событие на новой дате.");
      edit.revision = current.revision;
      edit.previous = current.text;
      edit.previousComment = current.comment ?? "";
      edit.inactive = Boolean(current.is_inactive);
      edit.completed = current.is_completed === 1;
      edit.trip = current.is_trip === 1;
      edit.color = current.color;
      edit.conflict = false;
      applyFreeCalendarEvent(current);
    } else {
      const order = await request(apiUrl("/api/order", edit.path));
      if (order.id !== edit.id || calendarEventEntries(order, edit.period) === null) throw new Error("Заказ или формат событий изменён. Ввод сохранён; открой заказ заново.");
      edit.revision = order.revision;
      edit.previous = calendarEventEntries(order, edit.period)?.[edit.date] || "";
      edit.inactive = Boolean(order.calendar_inactive?.[edit.period]?.includes(edit.date));
      edit.completed = Boolean(order.calendar_completed?.[edit.period]?.includes(edit.date));
      edit.trip = Boolean(order.calendar_trip?.[edit.period]?.includes(edit.date));
      edit.important = Boolean(order.calendar_important?.[edit.period]?.includes(edit.date));
      edit.watch_todos = Boolean(order.calendar_watch_todos?.[edit.period]?.includes(edit.date));
      edit.color = order.calendar_colors?.[edit.period]?.[edit.date];
      edit.conflict = false;
      applyOrderRecord(null, order);
    }
    $("calendarEventState").textContent = "В базе сейчас: " + (edit.previous || "события нет") + (edit.free ? ". Комментарий: " + (edit.previousComment || "нет") : "") + ". Твой ввод сохранён в форме; проверь его перед сохранением.";
  } catch (error) {
    $("calendarEventState").textContent = error.message;
  } finally {
    edit.saving = false;
    renderCalendarEventControls();
    if (hasOrderList()) renderOrders({ force: true });
  }
}

// Обновляет сводку производственных заказов текущего раздела.
// Использует `orderGroupScope`, `state.workOrderGroups.map`.
function renderWorkOrders(orders, options) {
  const scope = orderGroupScope();
  return state.workOrderGroups.map((group) => {
    const rows = orders.filter((order) => order.path.normalize("NFC").split("/").slice(0, -1).join("/") === group.key);
    if (!rows.length) return "";
    const collapsed = orderGroupCollapsed(scope, group.key);
    const style = group.color ? ' style="--supplier-hue:' + Number(group.color.hue) + '"' : '';
    return '<tr class="order-group-divider"' + style + '><th colspan="8"><button type="button" class="order-group-toggle" data-order-group-toggle="' + escapeHtml(group.key) +
      '" data-order-group-scope="' + escapeHtml(scope) + '" aria-expanded="' + !collapsed + '"><span class="order-group-chevron" aria-hidden="true">▸</span><span>' + escapeHtml(group.label) +
      '</span><span class="count-badge">' + rows.length + '</span></button></th><td></td><td class="order-deadline-column">' + renderDeadlineMonthLegend(options) + '</td><td></td></tr>' +
      rows.map((order) => '<tr data-order-group-row="' + escapeHtml(group.key) + '"' + style + (group.color?.neutral ? ' class="supplier-neutral"' : '') + (collapsed ? ' hidden' : '') +
        (order.is_out_of_focus === true && order.registered !== false ? ' data-order-out-of-focus' : '') + '>' +
        '<td class="order-focus-column">' + renderOrderMarkerButton(order, "focus") + '</td><td class="order-blue-plus-column">' + renderOrderMarkerButton(order, "bluePlus") + '</td><td class="order-dollar-column">' + renderOrderMarkerButton(order, "dollar") + '</td><td class="order-flag-column">' + renderOrderMarkerButton(order, "flag") + '</td>' +
        '<td class="order-favorite-column">' + renderOrderFavoriteButton(order) + '</td><td class="order-todo-column">' + renderOrderTodoButton(order) + '</td>' +
        '<td><button class="order-row-link" data-order="' + escapeHtml(order.path) + '">' + escapeHtml(order.title) + '</button>' + (order.registered === false ? '<span class="order-unregistered-label">Не добавлен в производство</span>' : '') +
        '<span class="order-row-path">' + escapeHtml(order.path) + '</span></td><td class="order-comment-column">' + renderOrderComment(order) + '</td><td>' + renderSupplierOrderStatus(order) + '</td>' +
        '<td class="order-deadline-column">' + renderOrderDeadlines(order, { options }) + '</td><td class="order-updated">' + (order.folder_date ? escapeHtml(order.folder_date.split("-").reverse().join(".")) : '—') + '</td></tr>').join("");
  }).join("");
}

// Показывает архивные заказы поставщиков с возможностью возврата.
// Обращается к DOM текущего документа или переданного контейнера.
function renderWorkArchive() {
  const section = $("workArchiveSection");
  section.hidden = !isWorkOrderList();
  if (section.hidden) return;
  const focused = document.activeElement?.dataset.workArchiveRestore;
  const rows = state.workArchivedOrders.filter(order => order.supplier_status === "archived")
    .sort((a, b) => (b.archived_at || 0) - (a.archived_at || 0) || (b.archive_sequence || 0) - (a.archive_sequence || 0) || compareOrderText(a.path, b.path)).slice(0, 10);
  $("workArchiveCount").textContent = rows.length || "";
  $("workArchiveList").innerHTML = rows.map(order => '<div class="work-archive-row"><div><a class="order-row-link" data-work-archive-order="' + escapeHtml(order.path) +
    '" href="?path=' + encodeURIComponent(order.path) + '">' + escapeHtml(order.title) + '</a><small>' + escapeHtml([order.work_supplier, order.path].filter(Boolean).join(" · ")) +
    '</small></div><span class="work-archive-date">' + (order.archived_at ? escapeHtml(formatDate(order.archived_at)) : '') + '</span><button type="button" class="secondary-button" data-work-archive-restore="' + escapeHtml(order.path) +
    '"' + (orderRowSaving(order.path) || order.registered === false || order.supplier_status === null ? ' disabled' : '') + '>Вернуть в работу</button></div>').join("") || '<p class="todo-empty">В архиве пока нет заказов.</p>';
  if (focused) ([...section.querySelectorAll("[data-work-archive-restore]")].find(button => button.dataset.workArchiveRestore === focused) || $("workArchiveHeading")).focus({ preventScroll: true });
}

// Снимает архивирование выбранного заказа поставщика.
// Использует `/api/order-supplier-status`.
async function restoreWorkArchive(button) {
  const path = button.dataset.workArchiveRestore;
  const order = state.workArchivedOrders.find(row => row.path === path);
  const folder = state.folder;
  if (!order || orderRowSaving(path) || order.registered === false) return;
  state.orderStatusSaving.add(path);
  ++state.ordersRequest;
  renderWorkArchive();
  try {
    const saved = await request("/api/order-supplier-status", { path, id: order.id, revision: order.revision, supplier_status: "work" });
    if (state.folder === folder && isWorkOrderList()) {
      state.workArchivedOrders = state.workArchivedOrders.filter(row => row.id !== saved.id);
      state.workArchivedPaths = state.workArchivedPaths.filter(item => item !== path.normalize("NFC"));
      if (!state.objectOrders.some(row => row.id === saved.id)) state.objectOrders.push({ ...order, ...saved });
    }
    applyOrderRecord(null, saved);
    notify("Заказ возвращён в работу");
  } catch (error) {
    try { await loadOrders(); } catch (_) { /* Keep the saved archive visible when refresh fails. */ }
    throw error;
  } finally {
    state.orderStatusSaving.delete(path);
    if (hasOrderList()) renderOrders({ force: true });
    else renderWorkArchive();
  }
  try { await loadOrders(); } catch (_) { /* The confirmed restore is already visible locally. */ }
}

const orderListMoneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

// Форматирует сумму из SQLite для колонки «Деньги».
// Переводит копейки в целые рубли, для пустого поля возвращает дефис.
function formatOrderListMoney(value) {
  return value == null ? "-" : orderListMoneyFormat.format(value / 100);
}

// Показывает сумму за вычетом оплаты и остаток на отдельной строке.
// При пустой оплате остаток равен сумме заказа, выделяется только ненулевое число.
function renderOrderListMoney({ amount, paid, debt }) {
  if (amount == null && paid == null) return "";
  const balance = paid == null ? amount : debt;
  const balanceText = formatOrderListMoney(balance);
  const balanceValue = balance ? '<strong class="order-money-balance-value">' + balanceText + '</strong>' : balanceText;
  return '<span class="order-money-calculation">' + formatOrderListMoney(amount) + ' − ' + formatOrderListMoney(paid ?? 0) + '</span>' +
    '<span class="order-money-balance">Остаток = ' + balanceValue + '</span>';
}

// Перестраивает строки текущего списка из локальных данных.
// На главной показывает связи под главным заказом и исключает отдельные строки со статусом «Связанный».
function renderOrders({ force = false } = {}) {
  // Replacing a focused native select would close its menu during background polling.
  if (!force && (state.orderStatusSaving.size || state.deadlineSaving.size || state.markerSaving.size || state.calendarMoving.size || state.calendarEvent?.saving || document.activeElement?.dataset.orderStatus)) return;
  const focusedEye = document.activeElement?.dataset.orderFocus;
  const focusedRowPath = document.activeElement?.closest("#ordersTableBody tr")?.querySelector("[data-order-focus]")?.dataset.orderFocus;
  const focusedFlag = document.activeElement?.dataset.orderFlag;
  const focusedBluePlus = document.activeElement?.dataset.orderBluePlus;
  const focusedDollar = document.activeElement?.dataset.orderDollar;
  const focusedGroup = document.activeElement?.dataset.orderGroupToggle;
  const focusedFavorite = document.activeElement?.dataset.orderFavorite;
  const focusedRelated = document.activeElement?.dataset.orderRelated;
  const relatedLink = document.activeElement?.closest('#ordersTableBody [data-related-card-id]');
  const focusedRelatedLink = relatedLink ? { id: relatedLink.dataset.relatedCardId, path: relatedLink.closest('tr').querySelector('[data-order]')?.dataset.order } : null;
  const focusedOrder = document.activeElement?.dataset.order;
  const focusedTodos = document.activeElement?.dataset.orderTodos;
  const focusedLocation = document.activeElement?.closest("#ordersTableBody [data-order-location]");
  const focusedLocationRow = focusedLocation?.closest("tr").querySelector("[data-order]")?.dataset.order;
  const focusedLocationColumn = focusedLocation?.closest("td").cellIndex;
  const listScroll = $("ordersWorkspace").querySelector(".orders-table-scroll"), scrollLeft = listScroll.scrollLeft;
  const pane = document.querySelector(".content-pane"), scrollTop = pane.scrollTop;
  const focusedDeadline = document.activeElement?.dataset.orderDeadline, focusedWeek = document.activeElement?.dataset.deadlineWeek;
  const focusedCompact = document.activeElement?.dataset.orderCalendarCompact;
  const home = state.view === "orders";
  const orders = orderListRows().filter((order) => !home || (!orderInHiddenGroup(order) && order.status !== "related"));
  const object = isObjectOrderList(), work = isWorkOrderList();
  const showLinks = home || object;
  const groupTitleColumns = 11 + Number(showLinks) + Number(home);
  const deadlineOptions = orderListDeadlineOptions(orders);
  renderWorkArchive();
  if (home) renderHomeCalendar();
  const needle = normalize(state.orderQuery.trim());
  const filtered = orders.filter((order) => !needle || normalize([order.client, order.object, order.title, order.path, order.note, orderTodoText(order), work ? order.work_supplier : orderPurchaseText(order)].join(" ")).includes(needle));
  const { orderSort: key, orderDirection: direction } = state;
  filtered.sort((a, b) => compareOrders(a, b, key, direction));
  $(work ? "workOrderDirectoryCount" : object ? "objectOrdersSummary" : "folderSummary").textContent = filtered.length + " из " + orders.length + " заказов · данные из локальной базы";
  const groupScope = orderGroupScope();
  const groups = orderListGroups().map((group) => ({ ...group, collapsed: orderGroupCollapsed(groupScope, group.key), orders: [] }));
  filtered.forEach((order) => {
    const hidden = object && orderInHiddenGroup(order);
    const group = hidden ? groups.find((group) => group.key === "hidden") : groups.find((group) => group.statuses.includes(order.status)) || groups.find((group) => group.key === "other");
    group.orders.push(order);
  });
  $("ordersTableBody").innerHTML = work ? renderWorkOrders(filtered, deadlineOptions) : groups.filter((group) => group.orders.length).map((group) =>
    '<tr class="order-group-divider"><th colspan="' + groupTitleColumns + '"><button type="button" class="order-group-toggle" data-order-group-toggle="' + group.key +
    '" data-order-group-scope="' + escapeHtml(groupScope) + '" aria-expanded="' + !group.collapsed +
    '"><span class="order-group-chevron" aria-hidden="true">▸</span><span>' + escapeHtml(group.label) +
    '</span><span class="count-badge">' + group.orders.length + '</span></button></th><td class="order-deadline-column">' + renderDeadlineMonthLegend(deadlineOptions) + '</td><td colspan="2"></td></tr>' +
    group.orders.map((order) => '<tr data-order-group-row="' + group.key + '"' + (group.collapsed ? ' hidden' : '') +
    (order.is_out_of_focus === true && order.registered !== false ? ' data-order-out-of-focus' : '') + '><td class="order-focus-column">' + renderOrderMarkerButton(order, "focus") + '</td>' +
    '<td class="order-blue-plus-column">' + renderOrderMarkerButton(order, "bluePlus") + '</td><td class="order-dollar-column">' + renderOrderMarkerButton(order, "dollar") + '</td><td class="order-flag-column">' + renderOrderMarkerButton(order, "flag") + '</td><td class="order-favorite-column">' + renderOrderFavoriteButton(order) + '</td>' +
    (showLinks ? '<td class="order-related-column">' + renderOrderRelatedButton(order) + '</td>' : '') +
    '<td class="order-todo-column">' + renderOrderTodoButton(order) + '</td><td class="order-todo-column">' + renderOrderPurchaseButton(order) + '</td><td class="order-client-column">' + renderOrderLocationLink(order.client, order.client_path, true) + '</td><td class="order-object-column">' + renderOrderLocationLink(order.object, order.object_path) + '</td>' +
    '<td><button class="order-row-link" data-order="' + escapeHtml(order.path) + '">' + escapeHtml(order.title) + '</button>' + (order.registered === false ? '<span class="order-unregistered-label">Не добавлен</span>' : '') + '<span class="order-row-path">' + escapeHtml(order.path) + '</span>' + (showLinks ? renderCompactOrderLinks(order) : '') + '</td>' +
    '<td class="order-comment-column">' + renderOrderComment(order) + '</td>' +
    (home ? '<td class="order-money">' + renderOrderListMoney(order) + '</td>' : '') +
    '<td class="order-deadline-column">' + renderOrderDeadlines(order, { options: deadlineOptions }) + '</td><td>' + renderOrderProductionStatus(order) + '</td>' +
    '<td class="order-updated">' + (order.updated ? formatDate(order.updated) : '—') + (order.sync_pending ? '<span class="sync-pending" title="' + escapeHtml(order.sync_error || "Ожидает выгрузки в папку") + '">' + (order.sync_error ? "В очереди · автоповтор" : "Ожидает выгрузки") + '</span>' : '<span class="sync-complete">' + (order.storage === 'database' ? 'В базе' : 'Выгружено') + '</span>') + '</td></tr>').join("")).join("");
  for (const row of $("ordersTableBody").querySelectorAll("[data-order-out-of-focus]")) {
    for (const cell of row.querySelectorAll("td:not(.order-focus-column)")) cell.inert = true;
    const eye = row.querySelector("[data-order-focus]");
    if (eye.dataset.orderFocus === focusedRowPath) eye.focus({ preventScroll: true });
  }
  $("ordersEmpty").hidden = Boolean(filtered.length);
  $("ordersEmptyTitle").textContent = orders.length ? "Нет заказов по этому запросу" : "Заказов пока нет";
  $("ordersEmptyHint").textContent = orders.length ? "Измени поисковый запрос." : work ? state.folder.folderKind === "work_root" ? "Создай заказ в разделе поставщика первой группы или прямо в # work. Для новых папок нажми «Обновить»." : "Создай заказ у этого поставщика или обнови его папки." : object ? "Создай заказ в этом объекте или обнови его папки." : "Открой папку заказа в дереве слева и нажми «Добавить в список заказов».";
  const pending = orders.filter((order) => order.sync_pending), errors = pending.filter((order) => order.sync_error);
  const scan = state.scan;
  $("ordersSyncState").textContent = scan?.running ? "Поиск карточек в фоне · просмотрено папок: " + scan.folders + " · добавлено: " + scan.added :
    [scan?.folders ? "Поиск завершён: добавлено " + scan.added + (scan.errors.length ? ", ошибок: " + scan.errors.length : "") : "", errors.length ? "Сохранено в базе · в очереди выгрузки: " + pending.length + " · ошибок: " + errors.length + " · повторим автоматически" : pending.length ? "Ожидает выгрузки: " + pending.length : "Изменения выгружены в папки"].filter(Boolean).join(" · ");
  if (state.storage?.database_only) {
    const storage = state.storage;
    $("ordersSyncState").textContent = "Изменения сохранены в базе" + (storage.running ? " · переношу прежние данные…" : "") +
      (storage.errors.length ? " · перенос ожидает повтора: " + storage.errors.length + " · " + storage.errors.slice(0, 2).map(item => item.path + ": " + item.error).join(" · ") : "") +
      (storage.pending_documents ? " · документов в очереди: " + storage.pending_documents : "") +
      (storage.document_errors.length ? " · " + storage.document_errors[0].error : "");
    const backup = storage.recovery_backup;
    if (backup?.error) $("ordersSyncState").textContent += " · Резервная копия ожидает повтора: " + backup.error;
    else if (backup?.created_at) $("ordersSyncState").textContent += " · Копия в папке iCloud: " + formatDate(Date.parse(backup.created_at) / 1000);
  }
  if (scan?.errors.length) $("ordersSyncState").textContent += " · " + scan.errors.slice(0, 3).join(" · ");
  if (state.unregistrations.length) $("ordersSyncState").textContent += " · Сохранение снятой регистрации: " + state.unregistrations.length + (state.unregistrations.some((item) => item.sync_error) ? " · есть ошибки, повторим выгрузку" : "");
  if ((object || work) && state.objectOrdersError) $("ordersSyncState").textContent += " · Список папок неполный: " + state.objectOrdersError;
  $("ordersWorkspace").querySelectorAll("th").forEach((th) => {
    const button = th.querySelector("button[data-sort]");
    if (!button) return;
    const selected = button.dataset.sort === key;
    th.setAttribute("aria-sort", selected ? direction === 1 ? "ascending" : "descending" : "none");
    button.textContent = button.textContent.replace(/ [↕↑↓]$/, "") + (selected ? direction === 1 ? " ↑" : " ↓" : " ↕");
  });
  renderOrderTodoDialog();
  focusOrderMarker(focusedEye, "focus");
  focusOrderMarker(focusedFlag, "flag");
  focusOrderMarker(focusedBluePlus, "bluePlus");
  focusOrderMarker(focusedDollar, "dollar");
  focusOrderFavorite(focusedFavorite);
  if (focusedRelated) [...$("ordersTableBody").querySelectorAll("[data-order-related]")].find(button => button.dataset.orderRelated === focusedRelated)?.focus({ preventScroll: true });
  if (focusedRelatedLink) {
    const row = [...$("ordersTableBody").querySelectorAll('[data-order]')].find(button => button.dataset.order === focusedRelatedLink.path)?.closest('tr');
    [...(row?.querySelectorAll('[data-related-card-id]') || [])].find(link => link.dataset.relatedCardId === focusedRelatedLink.id)?.focus({ preventScroll: true });
  }
  focusOrderDeadline(focusedDeadline, focusedWeek);
  if (focusedCompact) [...$("ordersTableBody").querySelectorAll("[data-order-calendar-compact]")].find(el => el.dataset.orderCalendarCompact === focusedCompact)?.focus({ preventScroll: true });
  focusOrderGroup(focusedGroup);
  if (focusedLocationRow) {
    const row = [...$("ordersTableBody").querySelectorAll("[data-order]")].find(button => button.dataset.order === focusedLocationRow)?.closest("tr");
    row?.cells[focusedLocationColumn]?.querySelector("[data-order-location]")?.focus({ preventScroll: true });
  }
  if (work && (focusedOrder || focusedTodos)) [...$("ordersTableBody").querySelectorAll("[data-order], [data-order-todos]")].find((button) => focusedOrder ? button.dataset.order === focusedOrder : button.dataset.orderTodos === focusedTodos)?.focus({ preventScroll: true });
  if (work || object) { listScroll.scrollLeft = scrollLeft; pane.scrollTop = scrollTop; }
}

// Открывает главную страницу и загружает её сводку.
// Обращается к DOM текущего документа или переданного контейнера.
async function showOrders({ history = true } = {}) {
  closeTodoColorMenu();
  closeCalendarTodoPreview();
  if ($("orderTodoDialog").open) $("orderTodoDialog").close();
  if ($("previewDialog").open) await closePreview();
  await saveCurrentPrintTask();
  await saveCurrentStatus();
  ++printReadVersion;
  ++state.navigation;
  state.folderRequest?.abort();
  state.view = "orders";
  state.folder = null;
  mountOrderList();
  state.selectedFiles.clear();
  state.imageReport = null;
  state.printTask = null;
  state.selected = "";
  $("folderView").hidden = true;
  $("ordersWorkspace").hidden = false;
  $("openFolderButton").hidden = true;
  $("addOrderButton").hidden = true;
  $("removeOrderButton").hidden = true;
  $("archiveOrderButton").hidden = true;
  $("createObjectFolderButton").hidden = true;
  $("groupObjectYearsButton").hidden = true;
  $("createOrderFolderButton").hidden = true;
  $("createEventFolderButton").hidden = true;
  $("renameFolderButton").hidden = true;
  $("moveObjectButton").hidden = true;
  $("deleteEventButton").hidden = true;
  $("openEventTrash").hidden = true;
  $("notice").hidden = true;
  $("loadOrderFilesButton").hidden = true;
  $("breadcrumbs").innerHTML = '<button aria-current="page">Все заказы</button>';
  $("workSupplierName").hidden = true;
  $("folderTitleText").textContent = "Все заказы";
  $("orderFolderName").hidden = true;
  $("orderPageFavorite").hidden = true;
  $("clientLabel").textContent = "ЗИГЗАГ · ОБЩИЙ СПИСОК";
  $("clientLabel").hidden = false;
  $("catalogGroupTypeForm").hidden = true;
  $("editClientColor").hidden = true;
  $("scanState").textContent = "";
  $("homeButton").setAttribute("aria-current", "page");
  document.querySelector(".content-pane").setAttribute("aria-busy", "false");
  if (history) window.history.pushState(null, "", "?view=orders");
  renderTree();
  renderOrders();
  document.dispatchEvent(new Event("manager:navigated"));
  await loadOrders();
}

// Открывает сохранённое местоположение заказа в дереве.
// Использует `URLSearchParams`, `params.has`, `navigate`.
function openLocation() {
  const params = new URLSearchParams(location.search);
  return params.has("path") ? navigate(params.get("path"), { history: false }) : showOrders({ history: false });
}

// Загружает выбранную папку и применяет соответствующий интерфейс.
// Использует `/api/order`, `/api/todos-refresh`.
async function navigate(path, { history = true } = {}) {
  closeTodoColorMenu();
  closeCalendarTodoPreview();
  if ($("orderTodoDialog").open) $("orderTodoDialog").close();
  if ($("previewDialog").open) await closePreview();
  await saveCurrentPrintTask();
  await saveCurrentStatus();
  ++printReadVersion;
  const navigation = ++state.navigation;
  state.folderRequest?.abort();
  state.folderRequest = new AbortController();
  $("scanState").textContent = "Загрузка…";
  document.querySelector(".content-pane").setAttribute("aria-busy", "true");
  try {
    let order = null;
    if (path) {
      try { order = await request(apiUrl("/api/order", path)); }
      catch (error) { if (error.status !== 404) throw error; }
    }
    let data;
    if (order) {
      const parts = path.split("/");
      data = { path, name: parts.at(-1), client: order.client, client_path: order.client_path, status: order.status, financial_status: order.financial_status, note: order.note, todo_items: order.todo_items, purchase_items: order.purchase_items, todoComposition: order.todoComposition, order,
        purchaseSupplierPath: order.purchaseSupplierPath,
        breadcrumbs: [{ name: $("rootLabel").textContent, path: "" }, ...parts.map((name, index) => ({ name, path: parts.slice(0, index + 1).join("/") }))],
        directories: [], files: [], counts: {}, warnings: [], fileCount: 0, folderCount: 0, totalSize: 0, view: "files", filesScope: "events", filesLoading: true };
    } else {
      const response = await fetch(folderUrl(path), { signal: state.folderRequest.signal });
      data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось открыть папку");
    }
    if (navigation !== state.navigation) return;
    data.service = Boolean(data.service);
    if (data.service) {
      delete data.order;
      delete data.status;
    }
    state.view = "folder";
    $("folderView").hidden = false;
    $("ordersWorkspace").hidden = true;
    $("openFolderButton").hidden = false;
    $("homeButton").removeAttribute("aria-current");
    state.folder = data;
    if (data.folderKind === "object" || data.workOrderList) {
      state.objectOrders = data.objectOrders?.orders || [];
      state.objectOrdersError = data.objectOrders?.error || "";
      state.objectRemovedPaths = data.objectOrders?.removed_paths || [];
      state.workOrderGroups = data.objectOrders?.groups || [];
      state.workArchivedOrders = data.objectOrders?.archived_orders || [];
      state.workArchivedPaths = (data.objectOrders?.archived_paths || []).map(path => path.normalize("NFC"));
      if (data.objectOrders?.deadline_week_options) state.deadlineWeekOptions = data.objectOrders.deadline_week_options;
    }
    $("fileTrashState").textContent = "";
    state.selectedFiles.clear();
    state.imageReport = null;
    state.printTask = null;
    $("frezaTaskSearch").value = "";
    $("frezaLegacyFolders").open = false;
    state.selected = data.path;
    state.fileType = "all";
    state.fileQuery = "";
    state.limit = 120;
    state.dirty = false;
    if (history) window.history.pushState(null, "", data.path ? "?path=" + encodeURIComponent(data.path) : window.location.pathname);
    renderTree();
    renderFolder();
    document.dispatchEvent(new Event("manager:navigated"));
    if (data.folderKind === "moneys_root" && state.calendarPlansLoaded) run(loadOrders);
    run(async () => {
      if (hasDescendantTodos(data) && !data.order) await request("/api/todos-refresh", { path: data.path });
      await loadDescendantTodos(data);
    });
    document.querySelector(".content-pane").scrollTop = 0;
    $("scanState").textContent = "";
    revealPath(data.path, navigation).catch((error) => notify(error.message, true));
    if (order) run(() => loadOrderFiles(data.path, navigation));
  } catch (error) {
    if (error.name !== "AbortError" && navigation === state.navigation) {
      $("scanState").textContent = "Ошибка загрузки";
      $("notice").textContent = error.message;
      $("notice").hidden = false;
      notify(error.message, true);
    }
  } finally {
    if (navigation === state.navigation) document.querySelector(".content-pane").setAttribute("aria-busy", "false");
  }
}

// Запрашивает доступный перечень вложений выбранного заказа.
// Дожидается серверного ответа; ошибку передаёт вызывающему обработчику.
async function loadOrderFiles(path, navigation) {
  $("loadOrderFilesButton").hidden = true;
  $("scanState").textContent = "Загрузка файлов…";
  try {
    const response = await fetch(folderUrl(path), { signal: state.folderRequest.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Не удалось открыть папку");
    if (navigation !== state.navigation) return;
    const { order, status, financial_status, note, todo_items, purchase_items, noteOnly, registrationPending, registrationError } = state.folder;
    Object.assign(state.folder, data, { order, status, financial_status, note, todo_items, purchase_items, noteOnly, registrationPending, registrationError, filesLoading: false, filesUnavailable: false });
    renderFolder(true);
  } catch (error) {
    if (error.name === "AbortError" || navigation !== state.navigation) return;
    state.folder.filesLoading = false;
    state.folder.filesUnavailable = true;
    state.folder.warnings = ["Карточка доступна из базы. Не удалось загрузить файлы: " + error.message];
    renderFolder(true);
  } finally {
    if (navigation === state.navigation) $("scanState").textContent = "";
  }
}

// Просит сервер открыть проверенную папку или документ на Mac.
// Использует `/api/open`.
async function openNative(path, reveal = false) {
  await request("/api/open", { path, reveal });
}

// Показывает предварительный результат формы переименования.
// Использует `folderParent`, `$`, `$("renameFolderName").value.trim().normalize`.
function renderFolderRename() {
  const parent = folderParent(state.folderRename.path);
  $("renameFolderDestination").textContent = (parent ? parent + "/" : "") + $("renameFolderName").value.trim().normalize("NFC");
}

// Открывает форму переименования выбранной папки.
// Использует `/api/folder-rename`.
async function openFolderRename() {
  if (!state.folder?.canRenameFolder) return;
  await saveCurrentPrintTask();
  await saveCurrentStatus();
  state.folderRename = await request(apiUrl("/api/folder-rename", state.folder.path));
  $("renameFolderSource").textContent = state.folderRename.path;
  $("renameFolderName").value = state.folderRename.name;
  $("renameFolderError").hidden = true;
  renderFolderRename();
  $("renameFolderDialog").showModal();
  $("renameFolderName").focus();
  $("renameFolderName").select();
}

// Выполняет подтверждённое переименование и применяет новые пути.
// Использует `/api/folder-rename`.
async function submitFolderRename() {
  if (!state.folderRename || state.folderRenaming) return;
  state.folderRenaming = true;
  const controls = ["renameFolderName", "submitRenameFolder", "cancelRenameFolder"];
  controls.forEach((id) => { $(id).disabled = true; });
  $("renameFolderError").hidden = true;
  let result;
  try {
    await saveCurrentStatus();
    result = await request("/api/folder-rename", { path: state.folderRename.path, revision: state.folderRename.revision, name: $("renameFolderName").value });
  } catch (error) {
    $("renameFolderError").textContent = error.message;
    $("renameFolderError").hidden = false;
    return;
  } finally {
    state.folderRenaming = false;
    controls.forEach((id) => { $(id).disabled = false; });
  }
  $("renameFolderDialog").close();
  await openRelocatedFolder(result);
  notify("Папка переименована");
}

// Обновляет дерево, адрес страницы и общую сводку после перемещения папки.
// Сохраняет раскрытые ветки и открывает результат по новому пути.
async function openRelocatedFolder(result) {
  // Обновляет путь элемента интерфейса после подтверждённого переноса папок.
  // Использует `path.startsWith`, `path.slice`.
  const moved = (path) => path === result.source || path.startsWith(result.source + "/") ? result.path + path.slice(result.source.length) : path;
  state.expanded = new Set([...state.expanded].map(moved));
  await navigate(result.path, { history: false });
  if (state.folder?.path !== result.path) throw new Error("Папка перемещена. Не удалось открыть её по новому пути");
  window.history.replaceState(null, "", "?path=" + encodeURIComponent(result.path));
  await reloadClientTrees();
  await loadOrders();
}

// Открывает подходящий просмотрщик выбранного файла.
// Использует `/api/file`, `/api/freza-preview`, `/api/preview`.
async function showPreview(path) {
  await saveFileComment();
  const file = state.folder.files.find((item) => item.path === path);
  if (!file) return;
  SpreadsheetPreview.close();
  const version = ++previewVersion;
  state.preview = file;
  $("previewNative").hidden = false;
  $("fileCommentLabel").textContent = "Комментарий к файлу";
  $("fileCommentText").maxLength = 100000;
  $("previewTitle").textContent = file.name;
  $("previewPath").textContent = file.folder || state.folder.name;
  $("previewMeta").textContent = file.extension + " · " + formatSize(file.size) + " · " + formatDate(file.modified);
  $("previewDownload").href = apiUrl("/api/file", path, { download: "1" });
  $("previewFolderNotePath").textContent = state.folder.path || state.folder.name;
  $("previewFolderNote").value = $("orderNote").value;
  const files = filteredFiles();
  const index = files.findIndex((item) => item.path === path);
  $("previewPrevious").disabled = index <= 0;
  $("previewNext").disabled = index < 0 || index === files.length - 1;
  $("previewBody").replaceChildren();
  if (!$("previewDialog").open) $("previewDialog").showModal();
  run(() => loadFileComment(path, version));
  const source = apiUrl("/api/file", path);
  let media;
  if (["image", "cdr"].includes(file.preview)) {
    media = document.createElement("img");
    media.src = apiUrl(file.preview === "cdr" ? "/api/freza-preview" : "/api/preview", path);
    media.alt = file.name;
    media.addEventListener("error", () => {
      if (version === previewVersion) previewUnavailable("Не удалось показать изображение. Откройте оригинал на Mac.");
    }, { once: true });
  } else if (file.preview === "spreadsheet") {
    SpreadsheetPreview.open($("previewBody"), apiUrl("/api/spreadsheet", path), (message) => {
      if (version === previewVersion) previewUnavailable(message);
    });
    return;
  } else if (file.preview === "pdf") {
    $("previewBody").textContent = "Загрузка PDF…";
    try {
      const info = await request(apiUrl("/api/pdf", path));
      if (version !== previewVersion) return;
      if (!info.pages) throw new Error("В PDF нет страниц");
      showPdfPages(file, info.pages, version);
    } catch (error) {
      if (version === previewVersion) previewUnavailable(error.message);
    }
    return;
  } else if (file.preview === "video" || file.preview === "audio") {
    media = document.createElement(file.preview);
    media.controls = true;
    media.preload = "metadata";
    media.src = source;
    media.addEventListener("error", () => {
      if (version === previewVersion) previewUnavailable("Браузер не поддерживает этот формат. Откройте файл на Mac.");
    }, { once: true });
  } else if (file.preview === "text") {
    $("previewBody").textContent = "Загрузка…";
    try {
      const result = await request(apiUrl("/api/text", path));
      if (version !== previewVersion) return;
      media = document.createElement("pre");
      media.textContent = result.text + (result.truncated ? "\n\n… Показаны первые 128 КБ. Скачайте файл целиком." : "");
      $("previewBody").replaceChildren();
    } catch (error) {
      if (version === previewVersion) previewUnavailable(error.message);
      return;
    }
  } else {
    previewUnavailable("Откройте этот файл в установленной программе на Mac.");
    return;
  }
  if (version === previewVersion) $("previewBody").appendChild(media);
}

// Открывает общий PDF-просмотр для сохранённого счёта или вложения.
// Использует `/api/invoice-pdf`, `/api/invoice-pdf-info`.
async function showInvoicePreview(record) {
  await saveFileComment();
  SpreadsheetPreview.close();
  const version = ++previewVersion;
  const file = { path: record.path, invoice: record.id, name: record.data.original_name, extension: ".pdf" };
  state.preview = file;
  $("previewTitle").textContent = file.name;
  $("previewPath").textContent = record.path;
  $("previewMeta").textContent = "Внешний счёт · " + record.data.date.split("-").reverse().join(".");
  $("previewDownload").href = apiUrl("/api/invoice-pdf", record.path, { id: record.id, download: "1" });
  $("previewFolderNotePath").textContent = state.folder?.path || record.path;
  $("previewFolderNote").value = $("orderNote").value;
  $("previewPrevious").disabled = $("previewNext").disabled = true;
  $("previewNative").hidden = true;
  $("fileCommentLabel").textContent = "Комментарий к счёту";
  $("fileCommentText").maxLength = 5000;
  $("previewBody").textContent = "Загрузка PDF…";
  if (!$("previewDialog").open) $("previewDialog").showModal();
  run(() => loadFileComment(record.path, version));
  try {
    const info = await request(apiUrl("/api/invoice-pdf-info", record.path, { id: record.id }));
    if (version !== previewVersion) return;
    if (!info.pages) throw new Error("В PDF нет страниц");
    showPdfPages(file, info.pages, version);
  } catch (error) {
    if (version === previewVersion) previewUnavailable(error.message);
  }
}

// Заполняет редактор комментария точного файла.
// Использует `Boolean`, `$`, `$("fileCommentState").classList.toggle`.
function renderFileComment() {
  const comment = state.fileComment;
  const saving = Boolean(state.fileCommentSaving);
  $("fileCommentText").disabled = !comment?.loaded || comment.loading;
  $("saveFileComment").disabled = !comment?.loaded || !comment.dirty || saving;
  $("saveFileComment").textContent = saving ? "Сохраняю…" : "Сохранить";
  $("cancelFileComment").hidden = !comment?.dirty;
  $("cancelFileComment").disabled = saving;
  $("reloadFileComment").hidden = !comment?.error || comment.dirty;
  $("fileCommentState").classList.toggle("error", Boolean(comment?.error));
  $("fileCommentState").textContent = comment?.error || (comment?.loading ? "Загрузка комментария…" : saving ? "Сохраняю…" : comment?.dirty ? "Есть несохранённые изменения" : comment?.comment ? "Комментарий сохранён" : "Комментария пока нет");
}

// Читает комментарий файла и сохраняет его проверочную версию.
// Использует `/api/invoice`, `/api/file-comment`.
async function loadFileComment(path, version) {
  const invoice = state.preview?.invoice;
  const file = state.folder?.files.find((item) => item.path === path);
  const comment = state.fileComment = { path, invoice, comment_key: file?.comment_key, comment: "", draft: "", loaded: false, loading: true, dirty: false, error: "" };
  $("fileCommentText").value = "";
  renderFileComment();
  try {
    const result = await request(apiUrl(invoice ? "/api/invoice" : "/api/file-comment", path, invoice ? { id: invoice } : {}));
    if (version !== previewVersion || state.fileComment !== comment) return;
    if (state.preview?.path !== path || result.path !== path || (invoice ? result.id !== invoice || result.state !== "external" : !comment.comment_key || result.comment_key !== comment.comment_key)) {
      throw new Error("Комментарий не соответствует файлу и папке. Обновите список файлов");
    }
    const text = invoice ? result.data.comment : result.comment;
    Object.assign(comment, { comment: text, revision: result.revision, loaded: true, loading: false, draft: text });
    if (!invoice) updateFileCommentCaption(path, text, comment.comment_key);
    $("fileCommentText").value = text;
  } catch (error) {
    if (version !== previewVersion || state.fileComment !== comment) return;
    comment.loading = false;
    comment.error = "Не удалось прочитать комментарий: " + error.message;
  }
  if (state.fileComment === comment) renderFileComment();
}

// Сохраняет текст комментария по привязке файла и версии.
// Использует `/api/invoice-comment`, `/api/file-comment`.
async function saveFileComment() {
  if (state.fileCommentSaving) {
    await state.fileCommentSaving;
    if (state.fileComment?.dirty) return saveFileComment();
    return;
  }
  const comment = state.fileComment;
  if (!comment?.loaded || !comment.dirty) return;
  const draft = comment.draft;
  if (state.preview?.path !== comment.path || (comment.invoice ? state.preview.invoice !== comment.invoice : !comment.comment_key)) throw new Error("Откройте нужный файл перед сохранением комментария");
  state.fileCommentSaving = comment.invoice
    ? request("/api/invoice-comment", { path: comment.path, id: comment.invoice, comment: draft, revision: comment.revision })
    : request("/api/file-comment", { path: comment.path, comment_key: comment.comment_key, comment: draft, revision: comment.revision });
  comment.error = "";
  renderFileComment();
  try {
    const saved = await state.fileCommentSaving;
    if (saved.path !== comment.path || (comment.invoice ? saved.id !== comment.invoice : saved.comment_key !== comment.comment_key)) throw new Error("Ответ сохранения относится к другому файлу; ваш текст остался в поле");
    const text = comment.invoice ? saved.data.comment : saved.comment;
    Object.assign(comment, { comment: text, revision: saved.revision, dirty: comment.draft !== text });
    if (comment.invoice) document.dispatchEvent(new Event("manager-invoice-updated"));
    else updateFileCommentCaption(comment.path, text, comment.comment_key);
  } catch (error) {
    comment.error = error.message;
    throw error;
  } finally {
    state.fileCommentSaving = null;
    if (state.fileComment === comment) renderFileComment();
  }
  if (comment.dirty) return saveFileComment();
}

// Закрывает просмотрщик и освобождает его локальные ресурсы.
// Использует `saveFileComment`, `$("previewDialog").close`, `$`.
async function closePreview() {
  await saveFileComment();
  $("previewDialog").close();
}

// Загружает сведения о PDF и показывает выбранные страницы.
// Использует `/api/invoice-pdf-page`, `/api/pdf-page`.
function showPdfPages(file, pages, version) {
  const viewer = document.createElement("div");
  viewer.className = "pdf-viewer";
  const toolbar = document.createElement("div");
  toolbar.className = "pdf-toolbar";
  const previous = document.createElement("button"), next = document.createElement("button");
  previous.textContent = "←";
  next.textContent = "→";
  previous.setAttribute("aria-label", "Предыдущая страница");
  next.setAttribute("aria-label", "Следующая страница");
  const label = document.createElement("label");
  label.textContent = "Страница ";
  const input = document.createElement("input");
  input.type = "number";
  input.min = "1";
  input.max = String(pages);
  input.setAttribute("aria-label", "Номер страницы");
  label.append(input, document.createTextNode(" из " + pages));
  toolbar.append(previous, label, next);
  const canvas = document.createElement("div");
  canvas.className = "pdf-page";
  const image = document.createElement("img");
  canvas.append(image);
  viewer.append(toolbar, canvas);
  let current = 0;
  // Переключает отображаемую страницу текущего документа.
  // Использует `/api/invoice-pdf-page`, `/api/pdf-page`.
  function changePage(page) {
    current = Math.min(pages - 1, Math.max(0, page));
    input.value = String(current + 1);
    previous.disabled = current === 0;
    next.disabled = current === pages - 1;
    image.alt = "Страница " + (current + 1) + " · " + file.name;
    image.src = apiUrl(file.invoice ? "/api/invoice-pdf-page" : "/api/pdf-page", file.path, { page: current, ...(file.invoice ? { id: file.invoice } : {}) });
    canvas.scrollTop = 0;
  }
  image.addEventListener("error", () => {
    if (version === previewVersion) previewUnavailable(file.invoice ? "Не удалось показать страницу PDF. Повтори открытие или скачай оригинал." : "Не удалось показать страницу PDF. Откройте оригинал на Mac.");
  });
  previous.addEventListener("click", () => changePage(current - 1));
  next.addEventListener("click", () => changePage(current + 1));
  input.addEventListener("change", () => changePage((Number(input.value) || 1) - 1));
  $("previewBody").replaceChildren(viewer);
  changePage(0);
}

// Показывает ошибку или недоступность превью без замены исходника.
// Подключает обработчики событий к существующим элементам компонента.
function previewUnavailable(message) {
  const wrapper = document.createElement("div");
  wrapper.className = "preview-empty";
  const label = document.createElement("strong");
  label.textContent = state.preview.extension;
  const text = document.createElement("p");
  text.textContent = message;
  const invoice = state.preview.invoice;
  const button = document.createElement(invoice ? "a" : "button");
  button.className = "primary-button";
  button.textContent = invoice ? "Скачать PDF" : "Открыть на Mac";
  if (invoice) button.href = $("previewDownload").href;
  else button.addEventListener("click", () => run(() => openNative(state.preview.path)));
  wrapper.append(label, text, button);
  $("previewBody").replaceChildren(wrapper);
}

// Переключает полнооконный просмотр с сохранением редактора комментария.
// Использует `$("previewDialog").classList.toggle`, `$`, `$("previewExpand").setAttribute`.
function setPreviewExpanded(expanded) {
  $("previewDialog").classList.toggle("preview-expanded", expanded);
  $("previewExpand").textContent = expanded ? "Свернуть" : "Развернуть";
  $("previewExpand").setAttribute("aria-pressed", String(expanded));
  $("previewExpand").title = expanded ? "Вернуть комментарии" : "Документ на всё окно";
}

// Переходит к предыдущему или следующему файлу текущего набора.
// Использует `filteredFiles`, `files.findIndex`, `run`.
function stepPreview(direction) {
  if (!state.preview || state.preview.invoice) return;
  const files = filteredFiles();
  const index = files.findIndex((item) => item.path === state.preview.path);
  if (files[index + direction]) run(() => showPreview(files[index + direction].path));
}

// Выполняет сохранённое действие отмены или подтверждённую операцию компонента.
// Использует `Promise.resolve().then(action).catch`, `Promise.resolve().then`, `Promise.resolve`.
function run(action) {
  Promise.resolve().then(action).catch((error) => notify(error.message || "Не удалось выполнить действие", true));
}

$("folderTree").addEventListener("click", (event) => {
  const group = event.target.closest("[data-catalog-group]");
  if (group) { run(() => navigate(group.dataset.catalogGroup)); return; }
  const row = event.target.closest(".tree-row");
  if (!row) return;
  const path = row.dataset.path;
  if (event.target.closest(".tree-toggle")) run(() => toggleFolder(path));
  else run(async () => {
    await navigate(path);
    if (!state.treeQuery && state.nodes.get(path)?.hasChildren && !state.expanded.has(path)) await toggleFolder(path, true);
  });
});
$("catalogGroupTypeForm").addEventListener("submit", (event) => {
  event.preventDefault();
  run(saveCatalogGroup);
});
$("folderTree").addEventListener("keydown", (event) => {
  const row = event.target.closest(".tree-row");
  if (!row) return;
  const path = row.dataset.path;
  const rows = [...row.closest('[role="tree"]').querySelectorAll(".tree-row")], index = rows.indexOf(row);
  if (!["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End", "Enter", " "].includes(event.key)) return;
  event.preventDefault();
  if (event.key === "ArrowDown") focusTree(rows[Math.min(index + 1, rows.length - 1)].dataset.path);
  if (event.key === "ArrowUp") focusTree(rows[Math.max(index - 1, 0)].dataset.path);
  if (event.key === "Home") focusTree(rows[0].dataset.path);
  if (event.key === "End") focusTree(rows[rows.length - 1].dataset.path);
  if (event.key === "Enter" || event.key === " ") run(() => navigate(path));
  if (event.key === "ArrowRight" && row.hasAttribute("aria-expanded")) {
    if (row.getAttribute("aria-expanded") === "true") {
      if (rows[index + 1]) focusTree(rows[index + 1].dataset.path);
    } else run(() => toggleFolder(path, true));
  }
  if (event.key === "ArrowLeft") {
    if (row.getAttribute("aria-expanded") === "true" && !state.treeQuery) run(() => toggleFolder(path));
    else focusTree(folderParent(path));
  }
});
for (const id of ["auxiliaryButtons", "favoriteOrders", "breadcrumbs", "subfolders", "workOrderFolders", "printLegacyFolderList", "frezaLegacyList", "orderBillFolders", "orderSketchFolders"]) {
  $(id).addEventListener("click", (event) => {
    const button = event.target.closest("[data-path]");
    if (button) run(() => navigate(button.dataset.path));
  });
}
$("subfolders").addEventListener("click", (event) => {
  const star = event.target.closest("[data-supplier-favorite]");
  if (star) { run(() => toggleSupplierFavorite(star.dataset.supplierFavorite)); return; }
  const button = event.target.closest("[data-relevance]");
  if (button) run(() => saveEventRelevance(button.dataset.eventPath, button.dataset.relevance));
});
$("frezaTaskSearch").addEventListener("input", renderSubfolders);
$("subfolders").addEventListener("error", (event) => {
  if (event.target instanceof HTMLImageElement) {
    event.target.hidden = true;
    event.target.closest(".freza-task-picture")?.classList.add("preview-unavailable");
  }
}, true);
$("sketchTiles").addEventListener("click", (event) => {
  const status = event.target.closest("[data-sketch-status]");
  const file = event.target.closest("[data-sketch-open]");
  if (status) run(() => saveSketchRelevance(status.dataset.sketchFile, status.dataset.sketchStatus));
  else if (file) run(() => openSketch(file.dataset.sketchOpen, file.dataset.sketchKey));
});
$("sketchTiles").addEventListener("error", (event) => {
  if (event.target instanceof HTMLImageElement) event.target.closest(".sketch-picture")?.classList.add("no-preview");
}, true);
$("treeSearch").addEventListener("input", (event) => {
  state.treeQuery = event.target.value;
  const version = ++treeSearchVersion;
  clearTimeout(searchTimer);
  if (!state.treeQuery.trim()) {
    state.searchTree = null;
    renderTree();
    run(() => revealPath(state.selected, state.navigation));
    return;
  }
  searchTimer = setTimeout(() => run(async () => {
    const result = await request(treeUrl("", { q: state.treeQuery }));
    if (version !== treeSearchVersion) return;
    state.searchTree = { children: result.children, groups: result.groups || [] };
    registerNodes([...state.searchTree.children, ...state.searchTree.groups]);
    renderTree();
  }), 250);
});
$("showInactiveClients").addEventListener("click", () => run(async () => {
  const button = $("showInactiveClients");
  button.disabled = true;
  state.showInactive = !state.showInactive;
  button.setAttribute("aria-pressed", String(state.showInactive));
  button.setAttribute("aria-label", state.showInactive ? "Скрыть неактивных клиентов и объекты" : "Показать неактивных клиентов и объекты");
  try {
    await reloadClientTrees();
    if (state.folder && ["root", "catalog_group"].includes(state.folder.folderKind)) await navigate(state.folder.path, { history: false });
  } finally { button.disabled = false; }
}));
$("clientInactive").addEventListener("change", (event) => run(() => saveClientActivity(event.target.checked)));
$("clientActivityAcceptFile").addEventListener("click", () => run(() => saveClientActivity(false, true)));
$("editClientColor").addEventListener("click", openClientColor);
$("clientColorPicker").addEventListener("input", event => fillClientColor(event.target.value));
for (const input of clientColorInputs) input.addEventListener("input", () => {
  const color = chosenClientColor();
  if (color) $("clientColorPicker").value = color;
});
$("clientColorForm").addEventListener("submit", event => {
  event.preventDefault();
  const color = chosenClientColor();
  if (color) saveClientColor(color);
});
$("clearClientColor").addEventListener("click", () => saveClientColor(null));
$("refreshClientColor").addEventListener("click", () => {
  if (state.clientColor?.check && !state.clientColor.busy) readClientColor(state.clientColor);
});
$("cancelClientColor").addEventListener("click", () => $("clientColorDialog").close());
$("clientColorDialog").addEventListener("cancel", event => { if (state.clientColor?.busy) event.preventDefault(); });
$("clientColorDialog").addEventListener("close", () => { state.clientColor = null; });
$("files").addEventListener("click", (event) => {
  const native = event.target.closest("[data-native]");
  const file = event.target.closest("[data-file]");
  const folder = event.target.closest("[data-path]");
  const status = event.target.closest("[data-document-status]");
  if (native) run(() => openNative(native.dataset.native));
  else if (file) run(() => showPreview(file.dataset.file));
  else if (folder) run(() => navigate(folder.dataset.path));
  else if (status) run(() => saveDocumentRelevance(status.closest("[data-document-file]").dataset.documentFile, status.dataset.documentStatus));
  else if (event.target.closest("#loadMoreFiles")) { state.limit += 120; renderFiles(); }
});
$("orderFileFolders").addEventListener("click", (event) => {
  const file = event.target.closest("[data-file]"), folder = event.target.closest("[data-path]");
  const status = event.target.closest("[data-document-status]");
  if (file) run(() => showPreview(file.dataset.file));
  else if (folder) run(() => navigate(folder.dataset.path));
  else if (status) run(() => saveDocumentRelevance(status.closest("[data-document-file]").dataset.documentFile, status.dataset.documentStatus));
});
$("orderFileFolders").addEventListener("error", (event) => {
  if (event.target instanceof HTMLImageElement) {
    event.target.hidden = true;
    event.target.closest(".file-thumbnail")?.classList.add("preview-unavailable");
  }
}, true);
$("files").addEventListener("change", (event) => {
  const input = event.target.closest("[data-select-file]");
  if (!input) return;
  if (input.checked) state.selectedFiles.add(input.dataset.selectFile);
  else state.selectedFiles.delete(input.dataset.selectFile);
  input.closest(".file-card").classList.toggle("selected", input.checked);
  renderFileActions();
});
$("selectAllFiles").addEventListener("change", (event) => {
  for (const file of filteredFiles()) {
    if (event.target.checked) state.selectedFiles.add(file.path);
    else state.selectedFiles.delete(file.path);
  }
  renderFiles();
});
$("clearFileSelection").addEventListener("click", () => { state.selectedFiles.clear(); renderFiles(); });
$("createImageReport").addEventListener("click", () => run(createImageReport));
$("convertPlotter").addEventListener("click", () => run(convertPlotterSelection));
$("deleteSelectedFiles").addEventListener("click", () => run(confirmFileRemoval));
$("deleteFilesForm").addEventListener("submit", (event) => { event.preventDefault(); run(removeSelectedFiles); });
$("cancelDeleteFiles").addEventListener("click", () => $("deleteFilesDialog").close());
$("deleteFilesDialog").addEventListener("cancel", (event) => { if (state.fileRemoving) event.preventDefault(); });
$("openFileTrash").addEventListener("click", () => run(openFileTrash));
$("openEventTrash").addEventListener("click", () => run(() => openFileTrash(true)));
$("deleteEventButton").addEventListener("click", () => run(confirmEventRemoval));
$("deleteEventForm").addEventListener("submit", (event) => { event.preventDefault(); run(removeEvent); });
$("cancelDeleteEvent").addEventListener("click", () => $("deleteEventDialog").close());
$("deleteEventDialog").addEventListener("cancel", (event) => { if (state.eventRemoving) event.preventDefault(); });
$("deleteEventDialog").addEventListener("close", () => { state.eventRemoval = null; });
$("closeFileTrash").addEventListener("click", () => $("fileTrashDialog").close());
$("fileTrashList").addEventListener("click", (event) => {
  const eventButton = event.target.closest("[data-restore-event]");
  if (eventButton) { run(() => restoreEventSession(eventButton.dataset.restoreEvent)); return; }
  const button = event.target.closest("[data-restore-session]");
  if (button) run(() => restoreFileSession(button.dataset.restoreSession));
});
$("openImageReport").addEventListener("click", () => run(() => showPreview(state.imageReport.result.path)));
$("fileFilters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-type]");
  if (button) { state.fileType = button.dataset.type; state.limit = 120; renderFiles(); }
});
$("fileSearch").addEventListener("input", (event) => { state.fileQuery = event.target.value; state.limit = 120; renderFiles(); });
$("fileSort").addEventListener("change", (event) => { state.fileSort = event.target.value; state.limit = 120; renderFiles(); });
$("orderSearch").addEventListener("input", (event) => { state.orderQuery = event.target.value; renderOrders(); });
$("favoriteOrders").addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-favorite-menu]");
  if (trigger) openFavoriteOrderMenu(trigger);
});
for (const surface of [$("calendarWeeks"), $("supplierSchedule")]) {
  surface.addEventListener("click", (event) => {
    const todoIcon = event.target.closest('.calendar-todo-icon, .calendar-comment-icon');
    if (todoIcon) {
      event.preventDefault();
      const anchor = todoIcon.closest('[data-calendar-todos], [data-calendar-comment]');
      openCalendarTodoPreview(anchor, true);
      $("calendarTodoPreviewBody").focus({ preventScroll: true });
      return;
    }
    closeCalendarTodoPreview();
    const trigger = event.target.closest(".supplier-schedule-menu");
    if (trigger) {
      const bounds = trigger.getBoundingClientRect();
      openCalendarEventMenu(trigger.previousElementSibling, bounds.left, bounds.bottom, trigger);
      return;
    }
    const payment = event.target.closest('[data-calendar-payment-add]');
    if (payment && !payment.disabled) {
      document.dispatchEvent(new CustomEvent('manager-plan-payment', { detail: { date: payment.dataset.calendarDate, period: payment.dataset.calendarPeriod, operation: payment.dataset.calendarPaymentAdd } }));
      return;
    }
    const plan = event.target.closest('[data-calendar-plan-edit]');
    if (plan) {
      document.dispatchEvent(new CustomEvent('manager-plan-payment', { detail: { id: plan.dataset.calendarPlanEdit } }));
      return;
    }
    const budget = event.target.closest('[data-calendar-budget]');
    if (budget) {
      document.dispatchEvent(new CustomEvent('manager-plan-payment', { detail: { budgetId: budget.dataset.calendarBudget } }));
      return;
    }
    const slot = event.target.closest("[data-calendar-event]");
    if (slot && !slot.disabled) { openCalendarEvent(slot); return; }
    const link = event.target.closest("[data-calendar-order]");
    if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
      event.preventDefault();
      run(() => navigate(link.dataset.calendarOrder));
    }
  });
}
const calendarMenuSlot = ".calendar-event-slot.has-event, .supplier-schedule-event.has-event, .calendar-invoice-plan, [data-money-payment-menu]";
for (const surface of [$("calendarWeeks"), $("supplierSchedule"), $("moneyOverview")]) {
  surface.addEventListener("contextmenu", (event) => {
    const trigger = event.target.closest(".supplier-schedule-menu");
    const slot = trigger?.previousElementSibling || event.target.closest(calendarMenuSlot);
    if (!slot || slot.disabled) return;
    event.preventDefault();
    openCalendarEventMenu(slot, event.clientX, event.clientY, trigger || slot);
  });
  surface.addEventListener("keydown", (event) => {
    const todoAnchor = event.target.closest('[data-calendar-todos], [data-calendar-comment]');
    if (todoAnchor && event.altKey && event.key === 'ArrowDown') {
      event.preventDefault(); event.stopPropagation();
      openCalendarTodoPreview(todoAnchor, true);
      $("calendarTodoPreviewBody").focus({ preventScroll: true });
      return;
    }
    const trigger = event.target.closest(".supplier-schedule-menu");
    const slot = trigger?.previousElementSibling || event.target.closest(calendarMenuSlot);
    if (!slot || slot.disabled || !(event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) return;
    event.preventDefault();
    const bounds = (trigger || slot).getBoundingClientRect();
    openCalendarEventMenu(slot, bounds.left, bounds.bottom, trigger || slot);
  });
  surface.addEventListener('pointerover', (event) => {
    const anchor = event.target.closest('[data-calendar-todos], [data-calendar-comment]');
    if (anchor) hoverCalendarTodoPreview(anchor);
  });
  surface.addEventListener('pointerout', (event) => {
    const anchor = event.target.closest('[data-calendar-todos], [data-calendar-comment]');
    if (!anchor || anchor.contains(event.relatedTarget)) return;
    if (calendarTodoPreview.pendingAnchor === anchor) cancelCalendarTodoPreviewSwitch();
    calendarTodoPreview.suppressed = null;
    if (!$("calendarTodoPreview").contains(event.relatedTarget)) scheduleCalendarTodoPreviewClose();
  });
  surface.addEventListener('focusin', (event) => {
    const anchor = event.target.closest('[data-calendar-todos], [data-calendar-comment]');
    if (anchor) openCalendarTodoPreview(anchor);
  });
  surface.addEventListener('focusout', (event) => {
    if (event.target !== event.relatedTarget) calendarTodoPreview.suppressed = null;
    if (!$("calendarTodoPreview").contains(event.relatedTarget)) scheduleCalendarTodoPreviewClose();
  });
}
$("calendarEventForm").addEventListener("submit", (event) => { event.preventDefault(); run(() => saveCalendarEvent()); });
$("calendarEventMenu").addEventListener("click", (event) => {
  if (state.calendarMenu?.favorite) {
    if (!event.target.closest("#favoriteOrderWatchTodos")) return;
    const { slot, trigger } = state.calendarMenu;
    closeCalendarEventMenu(false);
    openCalendarTodoPreview(slot, true, trigger);
    if (!$("calendarTodoPreview").hidden) $("calendarTodoPreviewBody").focus({ preventScroll: true });
    return;
  }
  if (event.target.closest('#calendarEventToWeek')) { run(() => moveCalendarEvent(0, 'week')); return; }
  if (event.target.closest('#calendarEventDelete')) { run(deleteCalendarEventFromMenu); return; }
  if (event.target.closest("#calendarEventInactive")) { run(() => toggleCalendarEventFlag('inactive')); return; }
  if (event.target.closest("#calendarEventCompleted")) { run(() => toggleCalendarEventFlag('completed')); return; }
  if (event.target.closest("#calendarEventImportant:not(:disabled)")) { run(() => toggleCalendarEventFlag('important')); return; }
  if (event.target.closest("#calendarEventTrip")) { run(() => toggleCalendarEventFlag('trip')); return; }
  if (event.target.closest("#calendarEventWatchTodos:not(:disabled)")) { run(() => toggleCalendarEventFlag('watch_todos')); return; }
  if (event.target.closest("#calendarEventCarryover:not(:disabled)")) { run(() => toggleCalendarEventFlag('carryover')); return; }
  if (event.target.closest("#calendarEventNotified:not(:disabled)")) { run(() => toggleCalendarEventFlag('notified')); return; }
  const color = event.target.closest("[data-calendar-color]");
  if (color) { run(() => colorCalendarEvent(color.dataset.calendarColor)); return; }
  const button = event.target.closest("[data-calendar-move]");
  if (button) run(() => moveCalendarEvent(Number(button.dataset.calendarMove), button.dataset.calendarTargetPeriod));
});
$("calendarEventMenu").addEventListener("keydown", (event) => {
  if (event.key === "Escape") { event.preventDefault(); closeCalendarEventMenu(); return; }
  if (event.key === "Tab") { closeCalendarEventMenu(); return; }
  moveContextMenuFocus(event);
});
document.addEventListener("pointerdown", (event) => {
  if (state.calendarMenu && !$("calendarEventMenu").contains(event.target) &&
      !(state.calendarMenu.favorite && state.calendarMenu.trigger.contains(event.target))) closeCalendarEventMenu(false);
});
window.addEventListener("resize", () => closeCalendarEventMenu(false));
window.addEventListener("scroll", () => { if (state.calendarMenu) closeCalendarEventMenu(false); }, true);
window.addEventListener("blur", () => closeCalendarEventMenu(false));
$("calendarTodoPreview").addEventListener('pointerenter', () => {
  clearTimeout(calendarTodoPreview.timer);
  cancelCalendarTodoPreviewSwitch();
});
$("calendarTodoPreview").addEventListener('focusin', () => {
  clearTimeout(calendarTodoPreview.timer);
  cancelCalendarTodoPreviewSwitch();
});
$("calendarTodoPreview").addEventListener('pointerleave', scheduleCalendarTodoPreviewClose);
$("calendarTodoPreview").addEventListener('focusout', (event) => {
  if (!$("calendarTodoPreview").contains(event.relatedTarget)) scheduleCalendarTodoPreviewClose();
});
$("closeCalendarTodoPreview").addEventListener('click', () => closeCalendarTodoPreview(true));
$("openCalendarTodoOrder").addEventListener('click', () => {
  const path = calendarTodoPreview.anchor?.dataset.calendarTodos;
  closeCalendarTodoPreview();
  if (path) run(() => navigate(path));
});
$("calendarTodoPreviewBody").addEventListener('click', (event) => {
  const button = event.target.closest('[data-order]');
  if (!button) return;
  closeCalendarTodoPreview();
  run(() => navigate(button.dataset.order));
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && calendarTodoPreview.anchor) {
    event.preventDefault();
    closeCalendarTodoPreview(true);
  }
});
document.addEventListener('pointerdown', (event) => {
  if (calendarTodoPreview.anchor && !calendarTodoPreview.anchor.contains(event.target) && !$("calendarTodoPreview").contains(event.target)) closeCalendarTodoPreview();
});
window.addEventListener('resize', renderCalendarTodoPreview);
window.addEventListener('scroll', (event) => {
  if (event.target === $("calendarViewport") || event.target === $("supplierSchedule") || event.target === $("favoriteOrders") || event.target === $("sidebar")) { renderCalendarTodoPreview(); return; }
  if (calendarTodoPreview.anchor && !$("calendarTodoPreview").contains(event.target)) closeCalendarTodoPreview();
}, true);
window.addEventListener('blur', () => closeCalendarTodoPreview());
document.addEventListener("manager:sidebar-closed", () => {
  if (state.calendarMenu?.sidebar) closeCalendarEventMenu(false);
  if (calendarTodoPreview.anchor?.closest("#sidebar")) closeCalendarTodoPreview();
});
$("refreshCalendarEvent").addEventListener("click", () => run(refreshCalendarEvent));
$("cancelCalendarEvent").addEventListener("click", closeCalendarEvent);
$("deleteCalendarEvent").addEventListener('click', () => run(deleteCalendarEventFromDialog));
$("calendarEventDialog").addEventListener("cancel", (event) => { event.preventDefault(); closeCalendarEvent(); });
$("ordersTableBody").addEventListener("change", (event) => {
  const select = event.target.closest("[data-order-status]");
  if (select) run(() => changeOrderProductionStatus(select));
});
$("ordersTableBody").addEventListener("click", (event) => {
  const compact = event.target.closest("[data-order-calendar-compact]");
  if (compact) { run(() => toggleCalendarCompact(compact)); return; }
  const relatedButton = event.target.closest("[data-order-related]");
  if (relatedButton) { run(() => openOrderLinks(relatedButton.dataset.orderRelated)); return; }
  const groupButton = event.target.closest("[data-order-group-toggle]");
  if (groupButton) { toggleOrderGroup(groupButton); return; }
  const locationLink = event.target.closest("[data-order-location]");
  if (locationLink) {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
      event.preventDefault();
      run(() => navigate(locationLink.dataset.orderLocation));
    }
    return;
  }
  const deadlineButton = event.target.closest("[data-order-deadline]");
  if (deadlineButton) { run(() => toggleOrderDeadline(deadlineButton)); return; }
  const focusButton = event.target.closest("[data-order-focus]");
  if (focusButton) { run(() => toggleOrderMarker(focusButton, "focus")); return; }
  const plusButton = event.target.closest("[data-order-blue-plus]");
  if (plusButton) { run(() => toggleOrderMarker(plusButton, "bluePlus")); return; }
  const dollarButton = event.target.closest("[data-order-dollar]");
  if (dollarButton) { run(() => toggleOrderMarker(dollarButton, "dollar")); return; }
  const flagButton = event.target.closest("[data-order-flag]");
  if (flagButton) { run(() => toggleOrderMarker(flagButton, "flag")); return; }
  const favoriteButton = event.target.closest("[data-order-favorite]");
  if (favoriteButton) { run(() => toggleOrderFavorite(favoriteButton.dataset.orderFavorite)); return; }
  const purchaseButton = event.target.closest("[data-order-purchases]");
  if (purchaseButton) { openOrderTodos(purchaseButton.dataset.orderPurchases, "purchases"); return; }
  const todoButton = event.target.closest("[data-order-todos]");
  if (todoButton) { openOrderTodos(todoButton.dataset.orderTodos); return; }
  const button = event.target.closest("[data-order]");
  if (button) run(() => navigate(button.dataset.order));
});
$("orderLinksSearch").addEventListener("input", renderOrderLinks);
$("refreshOrderLinks").addEventListener("click", () => run(refreshOrderLinks));
$("initializeOrderLinks").addEventListener("click", () => run(initializeOrderLinks));
$("closeOrderLinks").addEventListener("click", closeOrderLinks);
$("orderLinksDialog").addEventListener("cancel", event => { event.preventDefault(); closeOrderLinks(); });
$("orderLinksOptions").addEventListener("click", event => {
  const button = event.target.closest('[data-related-target]');
  if (button) { run(() => toggleOrderLink(button.dataset.relatedTarget)); return; }
  const link = event.target.closest('[data-related-open]');
  if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
    event.preventDefault();
    if (state.orderLinks?.saving) return;
    closeOrderLinks();
    run(() => navigate(link.dataset.relatedOpen));
  }
});
for (const container of [$("orderCardLinks"), $("ordersTableBody")]) container.addEventListener("click", event => {
  const link = event.target.closest('[data-related-card-open]');
  if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
    event.preventDefault();
    run(() => navigate(link.dataset.relatedCardOpen));
  }
});
$("closeOrderTodos").addEventListener("click", () => $("orderTodoDialog").close());
$("orderTodoDialog").addEventListener("close", () => {
  const path = state.orderTodoPath;
  const kind = state.orderTodoKind;
  state.orderTodoPath = null;
  state.orderTodoMarkup = null;
  state.orderTodoKind = "todos";
  $("ordersTableBody").querySelectorAll(kind === "purchases" ? "[data-order-purchases]" : "[data-order-todos]").forEach((button) => {
    if (hasOrderList() && (button.dataset.orderPurchases || button.dataset.orderTodos) === path) button.focus({ preventScroll: true });
  });
});
$("orderTodoDialog").addEventListener("click", (event) => {
  if (event.target !== $("orderTodoDialog")) return;
  const rect = $("orderTodoDialog").getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $("orderTodoDialog").close();
});
$("orderTodoBody").addEventListener("click", (event) => {
  const button = event.target.closest("[data-order]");
  if (!button) return;
  $("orderTodoDialog").close();
  run(() => navigate(button.dataset.order));
});
$("openTodoOrder").addEventListener("click", () => {
  const path = state.orderTodoPath;
  $("orderTodoDialog").close();
  if (path) run(() => navigate(path));
});
$("ordersWorkspace").querySelector("thead").addEventListener("click", (event) => {
  const button = event.target.closest("[data-sort]");
  if (!button) return;
  state.orderDirection = state.orderSort === button.dataset.sort ? -state.orderDirection : 1;
  state.orderSort = button.dataset.sort;
  renderOrders();
});
$("syncOrdersButton").addEventListener("click", () => run(async () => {
  await request("/api/orders-sync", {});
  notify("Выгрузка в папки запущена");
  await loadOrders();
}));
$("refreshTodosButton").addEventListener("click", () => run(async () => {
  await request("/api/todos-refresh", {});
  notify("Обновление задач папок запущено");
  await loadOrders();
}));
$("loadOrderFilesButton").addEventListener("click", () => run(() => loadOrderFiles(state.selected, state.navigation)));
$("addOrderButton").addEventListener("click", () => run(async () => {
  $("addOrderButton").disabled = true;
  try {
    await saveCurrentStatus();
    state.folder.order = await request("/api/order-add", { path: state.folder.path });
    delete state.folder.folderNote;
    delete state.folder.draftCard;
    state.folder.note = state.folder.order.note;
    state.folder.status = state.folder.order.status;
    state.folder.financial_status = state.folder.order.financial_status;
    state.folder.todo_items = state.folder.order.todo_items;
    state.folder.noteOnly = false;
    state.folder.registrationPending = false;
    renderFolder();
    notify(isWorkOrderPath(state.folder.path) ? "Заказ добавлен в производство" : "Заказ добавлен в общий список");
    await loadOrders();
  } finally { $("addOrderButton").disabled = false; }
}));
// Открывает предусмотренное подтверждение снятия регистрации заказа.
// Использует `state.orders.find`, `notify`, `$`.
function askRemoveOrder(path) {
  const order = state.folder?.path === path ? state.folder.order : state.orders.find((item) => item.path === path);
  if (!order) { notify("Обновите список заказов перед снятием регистрации", true); return; }
  state.removeOrder = { ...order };
  $("removeOrderName").textContent = order.title;
  $("removeOrderPath").textContent = order.path;
  $("removeOrderTitle").textContent = isWorkOrderPath(order.path) ? "Убрать заказ из производства?" : "Убрать из списка заказов?";
  $("confirmRemoveOrder").textContent = isWorkOrderPath(order.path) ? "Убрать из производства" : "Убрать из списка";
  $("removeOrderDescription").textContent = isWorkOrderPath(order.path) ? "Папка, вложения и данные карточки сохранятся. Связанные заказы поставщиков останутся в производстве. Добавить этот заказ обратно можно вручную." : "Папка, вложения и данные карточки сохранятся. Вложенные заказы останутся в списке. Добавить эту папку обратно можно вручную.";
  $("removeOrderDialog").showModal();
  $("cancelRemoveOrder").focus();
}
$("removeOrderButton").addEventListener("click", () => askRemoveOrder(state.folder.path));
$("cancelRemoveOrder").addEventListener("click", () => $("removeOrderDialog").close());
$("removeOrderDialog").addEventListener("cancel", (event) => { if (state.removingOrder) event.preventDefault(); });
$("removeOrderDialog").addEventListener("close", () => { state.removeOrder = null; });
$("removeOrderForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (state.removingOrder || !state.removeOrder) return;
  run(async () => {
    state.removingOrder = true;
    $("confirmRemoveOrder").disabled = true;
    $("cancelRemoveOrder").disabled = true;
    try {
      let order = state.removeOrder;
      if (state.folder?.path === order.path) { await saveCurrentStatus(); order = state.folder.order; }
      const removed = await request("/api/order-remove", { path: order.path, revision: order.revision, confirmed: true });
      if (state.folder?.path === order.path) {
        delete state.folder.order;
        Object.assign(state.folder, { note: removed.note, noteOnly: true, orderWasRegistered: removed.storage === "database", registrationPending: removed.sync_pending, registrationError: removed.sync_error });
        if (removed.folderNote) Object.assign(state.folder,{folderNote:removed.folderNote,draftCard:removed.folderNote.card});
        state.dirty = false;
        renderFolder();
      }
      state.orders = state.orders.filter((item) => item.path !== order.path);
      state.favoriteOrders = state.favoriteOrders.filter((item) => item.path !== order.path);
      renderFavoriteOrders();
      if (state.view === "orders") renderOrders();
      $("removeOrderDialog").close();
      notify(isWorkOrderPath(order.path) ? "Заказ убран из производства" : "Папка убрана из списка заказов");
      await loadOrders();
    } finally {
      state.removingOrder = false;
      $("confirmRemoveOrder").disabled = false;
      $("cancelRemoveOrder").disabled = false;
    }
  });
});
for (const id of ["orderTitleInput", "reconciliationClient", "orderAmount", "orderCosts", "orderPaid"]) {
  $(id).addEventListener("input", () => { state.dirty = true; renderStatus(); renderOrderCalculated(); });
}
setInterval(() => {
  if (document.hidden) return;
  renderBrandCalendar();
  if (folderActivity(state.folder) && !state.clientActivitySaving) {
    const folder = state.folder;
    request(apiUrl(activityRoute(folder), folder.path)).then((activity) => {
      if (state.folder !== folder || state.clientActivitySaving) return;
      const changed = activity.inactive !== folderActivity(folder).inactive;
      updateFolderActivity(folder, activity);
      renderClientActivity();
      if (changed) run(async () => { await reloadClientTrees(); await loadOrders(); });
    }).catch(() => {});
  }
  if (state.view !== "orders" && state.folder?.canCreateEventFolder) refreshEventRelevance(state.folder).catch(() => {});
  if (state.view === "folder") {
    refreshServiceFolderControls(state.folder);
    updateNasArchive(state.folder);
  }
  if (state.view !== "orders" && state.folder?.sketches?.length) refreshSketchRelevance(state.folder).catch(() => {});
  if (state.view !== "orders" && state.folder?.folderKind === "work_root") refreshSupplierFavorites(state.folder).catch(() => {});
  if (state.view !== "orders") refreshPurchaseSuppliers().catch(() => {});
  if (state.view !== "orders") loadDescendantTodos(state.folder);
  loadOrders().catch(() => { if (hasOrderList()) $("ordersSyncState").textContent = "Нет связи с сервером · показаны последние загруженные данные"; });
  if (state.view !== "orders" && !state.folder?.order && state.folder?.folderNote && !state.dirty && !state.saving) {
    const folder = state.folder;
    request(apiUrl("/api/folder-note", folder.path)).then((record) => {
      if (state.folder === folder && !state.dirty && !state.saving && record.revision === folder.folderNote.revision) {
        folder.folderNote = record;
        renderStatus();
      }
    }).catch(() => {});
  } else if (state.folder?.order) {
    const folder = state.folder;
    request(apiUrl("/api/order", folder.path)).then((order) => {
      if (applyRemotePurchaseUpdate(folder, order)) return;
      if (state.folder === folder && !state.dirty && !state.saving && order.revision === folder.order.revision) {
        folder.order = order;
        renderExportState();
      }
      if (state.folder === folder) renderOrderCardLinks(order);
    }).catch(() => {});
  }
}, 5000);
$("homeButton").addEventListener("click", () => run(() => showOrders()));
$("moneyOverview").addEventListener("click", (event) => {
  const link = event.target.closest("[data-money-path]");
  if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
    event.preventDefault();
    run(() => navigate(link.dataset.moneyPath));
  }
});
$("openFolderButton").addEventListener("click", () => run(() => openNative(state.selected)));
$("orderPageFavorite").addEventListener("click", () => run(() => toggleOrderFavorite(state.folder?.path)));
$("orderCardDeadlineList").addEventListener("click", (event) => {
  const compact = event.target.closest("[data-order-calendar-compact]");
  if (compact) { run(() => toggleCalendarCompact(compact)); return; }
  const button = event.target.closest("[data-order-deadline]");
  if (button) run(() => toggleOrderDeadline(button));
});
$("orderCardDeadlineEarlier").addEventListener("click", () => expandCardDeadlineWeeks(-1));
$("orderCardDeadlineLater").addEventListener("click", () => expandCardDeadlineWeeks(1));
for (const id of ["orderDeadlineComments", "todoList"]) {
  const editor = $(id);
  editor.addEventListener("input", deadlineCommentInput);
  editor.addEventListener("compositionend", deadlineCommentInput);
  editor.addEventListener("focusout", (event) => {
    if (event.target.matches("[data-deadline-comment]")) run(() => flushDeadlineComments());
  });
  editor.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing && event.target.matches("[data-deadline-comment]")) {
      event.preventDefault();
      run(() => flushDeadlineComments());
    }
  });
}
$("retryDeadlineComments").addEventListener("click", () => run(() => flushDeadlineComments()));
$("createOrderFolderButton").addEventListener("click", openCreateOrderFolder);
$("createObjectFolderButton").addEventListener("click",openCreateObject);
$("createObjectFolderForm").addEventListener("submit",event=>{event.preventDefault();run(createObject);});
$("cancelCreateObject").addEventListener("click",()=>$("createObjectFolderDialog").close());
$("createObjectFolderDialog").addEventListener("cancel",event=>{if(state.creatingObject)event.preventDefault();});
$("groupObjectYearsButton").addEventListener("click",()=>run(openObjectYears));
$("submitObjectYears").addEventListener("click",()=>run(groupObjectYears));
$("cancelObjectYears").addEventListener("click",()=>$("objectYearsDialog").close());
$("objectYearsDialog").addEventListener("cancel",event=>{if(state.groupingYears)event.preventDefault();});
$("createEventFolderButton").addEventListener("click", () => run(openCreateEventFolder));
$("serviceFolderControls").addEventListener("click", (event) => {
  const button = event.target.closest("[data-service-kind]");
  if (button) run(() => saveServiceFolder(button.dataset.serviceKind));
});
$("nasArchiveToggle").addEventListener("click", () => {
  const folder = state.folder, item = folder?.nasArchive;
  if (item?.revision && !item.reason) run(() => updateNasArchive(folder, { enabled: !item.enabled, revision: item.revision }));
});
$("openNasArchive").addEventListener("click", () => {
  const folder = state.folder;
  if (folder?.nasArchive?.enabled) run(() => request("/api/order-nas-open", { path: folder.path }, { headers: { "X-Manager-Nas": "1" } }));
});
$("copyNasArchivePath").addEventListener("click", () => {
  const path = state.folder?.nasArchive?.finder_path;
  if (path) run(async () => { await copyText(path); notify("Путь для Finder скопирован"); });
});
document.addEventListener("manager-nas-settings-saved", () => updateNasArchive(state.folder));
$("renameFolderButton").addEventListener("click", () => run(openFolderRename));
$("renameFolderName").addEventListener("input", renderFolderRename);
$("renameFolderForm").addEventListener("submit", (event) => { event.preventDefault(); run(submitFolderRename); });
$("cancelRenameFolder").addEventListener("click", () => { if (!state.folderRenaming) $("renameFolderDialog").close(); });
$("renameFolderDialog").addEventListener("cancel", (event) => { if (state.folderRenaming) event.preventDefault(); });
$("newEventTitle").addEventListener("input", renderNewEventName);
$("createEventFolderForm").addEventListener("submit", (event) => { event.preventDefault(); run(() => eventAction("create")); });
$("renameEventFoldersForm").addEventListener("submit", (event) => { event.preventDefault(); run(() => eventAction("rename")); });
$("refreshEventProposal").addEventListener("click", () => run(refreshEventProposal));
$("closeCreateEventFolder").addEventListener("click", () => $("createEventFolderDialog").close());
$("createEventFolderDialog").addEventListener("cancel", (event) => { if (state.eventBusy) event.preventDefault(); });
$("eventRenameList").addEventListener("input", (event) => {
  const row = event.target.closest(".event-rename-row");
  if (row) row.querySelector("strong").textContent = row.dataset.number + " - " + (event.target.value.trim() || "Название события");
  $("confirmEventRenames").checked = false;
});
$("createOrderFolderForm").addEventListener("submit", (event) => { event.preventDefault(); run(createOrderFolder); });
$("cancelCreateOrderFolder").addEventListener("click", () => $("createOrderFolderDialog").close());
$("createOrderFolderDialog").addEventListener("cancel", (event) => { if (state.creatingOrderFolder) event.preventDefault(); });
for (const id of ["newOrderDate", "newOrderTitle"]) $(id).addEventListener("input", renderNewOrderName);
$("statusSelect").addEventListener("change", () => { state.dirty = true; renderStatus(); });
for (const type of ["click", "keydown"]) $("orderStatusFields").addEventListener(type, (event) => event.stopPropagation());
$("supplierStatusSelect").addEventListener("change", () => { state.dirty = true; renderStatus(); });
$("workArchiveList").addEventListener("click", event => {
  const restore = event.target.closest("[data-work-archive-restore]");
  if (restore) { run(() => restoreWorkArchive(restore)); return; }
  const link = event.target.closest("[data-work-archive-order]");
  if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
    event.preventDefault(); run(() => navigate(link.dataset.workArchiveOrder));
  }
});
$("financialStatusSelect").addEventListener("change", () => { state.dirty = true; renderStatus(); });
$("orderNote").addEventListener("input", () => { state.dirty = true; resizeOrderNote(); renderStatus(); });
$("orderDetails").addEventListener("toggle", resizeOrderNote);
window.addEventListener("resize", resizeOrderNote);
$("descendantTodoList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-order]");
  if (button) run(() => navigate(button.dataset.order));
});
$("descendantCompleted").addEventListener("change", () => {
  state.folder.showCompletedTodos = $("descendantCompleted").checked;
  renderDescendantTodos();
});
$("refreshDescendantTodos").addEventListener("click", () => run(async () => {
  const folder = state.folder;
  $("refreshDescendantTodos").disabled = true;
  try {
    await request("/api/todos-refresh", { path: folder.path });
    await loadDescendantTodos(folder);
    if (state.folder === folder) $("descendantTodoState").textContent = "Обновление карточек папок запущено…";
  } finally { $("refreshDescendantTodos").disabled = false; }
}));
bindTodoColorMenu($("todoList"), "todo_items", "todoIndex");
bindTodoColorMenu($("purchaseList"), "purchase_items", "purchaseIndex");
$("todoColorMenu").addEventListener("click", (event) => {
  const option = event.target.closest("[data-todo-swatch]"), current = state.todoColorMenu;
  if (!option || !current) return;
  const value = option.dataset.todoSwatch;
  closeTodoColorMenu(true);
  if (value !== current.color) current.choose(value);
});
$("todoColorMenu").addEventListener("keydown", (event) => {
  if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeTodoColorMenu(true); return; }
  if (event.key === "Tab") { closeTodoColorMenu(true); return; }
  moveContextMenuFocus(event);
});
for (const type of ["pointerdown", "focusin"]) {
  document.addEventListener(type, (event) => {
    const trigger = state.todoColorMenu?.trigger;
    if (trigger && !$("todoColorMenu").contains(event.target) && !trigger.contains(event.target)) closeTodoColorMenu();
  });
}
window.addEventListener("resize", () => closeTodoColorMenu(true));
window.addEventListener("scroll", () => closeTodoColorMenu(true), true);
window.addEventListener("blur", () => closeTodoColorMenu());
const clearTodoDrag = bindRowReorder($("todoList"), "[data-todo-index], [data-week-comment-row], [data-todo-unplanned]", "application/x-manager-todo-row", () => {
  closeTodoColorMenu();
  const folder = state.folder, items = [];
  const layout = [...$("todoList").children].map(row => {
    if (row.dataset.weekCommentRow) return row.dataset.weekCommentRow;
    if (row.hasAttribute("data-todo-unplanned")) return null;
    items.push(folder.todo_items[Number(row.dataset.todoIndex)]);
    const index = items.length - 1;
    row.dataset.todoIndex = index;
    return index;
  });
  folder.todo_items = items;
  if (layout.includes(null)) folder.todoWeekLayout = layout;
  saveTodosSoon();
});
$("copyTodoRows").addEventListener("click", () => {
  const text = state.folder.todo_items?.map(item => item.text).join("\n") ?? $("todoLegacyText").textContent;
  copyText(text).then(() => notify("Строки скопированы"), error => notify(error.message, true));
});
$("todoAddForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("todoNewText").value.trim();
  const folder = state.folder, items = folder?.todo_items;
  if (!text || !Array.isArray(items)) return;
  let index = items.length;
  if (usesTodoWeekLayout(folder) && (folder.todoWeekLayout || folder.order.todo_week_layout?.length)) {
    const layout = todoWeekRows(folder);
    let insert = layout.indexOf(null) + 1;
    while (Number.isInteger(layout[insert])) insert++;
    index = layout.slice(insert).find(Number.isInteger) ?? items.length;
    layout.splice(insert, 0, index);
    let nextIndex = 0;
    folder.todoWeekLayout = layout.map(row => Number.isInteger(row) ? nextIndex++ : row);
  }
  items.splice(index, 0, { text, done: false });
  $("todoNewText").value = "";
  renderTodos(); saveTodosSoon(); $("todoNewText").focus();
});
$("todoList").addEventListener("input", (event) => {
  if (!event.target.matches(".todo-text")) return;
  const row = event.target.closest("[data-todo-index]");
  const item = state.folder.todo_items[Number(row.dataset.todoIndex)];
  item.text = event.target.value;
  if (state.folder.todoComposition) event.target.title = item.text;
  row.querySelector(".todo-copy")?.setAttribute("aria-label", "Скопировать: " + item.text);
  row.querySelector(".todo-check").setAttribute("aria-label", "Выполнено: " + item.text);
  row.querySelector(".todo-color-trigger").setAttribute("aria-label", "Цвет строки: " + item.text);
  row.querySelector(".todo-delete").setAttribute("aria-label", "Удалить задачу: " + item.text);
  saveTodosSoon(700);
});
$("todoList").addEventListener("change", (event) => {
  const row = event.target.closest("[data-todo-index]");
  if (!row) return;
  const items = state.folder.todo_items, item = items[Number(row.dataset.todoIndex)];
  if (event.target.matches(".todo-check") && !item.pinned) {
    item.done = event.target.checked;
    row.classList.toggle("done", item.done);
    renderTodoCount(items);
    saveTodosSoon();
  }
});
$("todoList").addEventListener("click", (event) => {
  const row = event.target.closest("[data-todo-index]");
  if (!row) return;
  const items = state.folder.todo_items, index = Number(row.dataset.todoIndex), item = items[index];
  if (event.target.closest(".todo-copy")) {
    copyText(item.text).then(() => notify("Строка скопирована"), error => notify(error.message, true));
    return;
  }
  const pin = event.target.closest(".todo-pin");
  if (pin && state.folder.todoComposition) {
    if (item.pinned) delete item.pinned;
    else item.pinned = true;
    item.done = false;
    const pinned = Boolean(item.pinned), check = row.querySelector(".todo-check");
    check.checked = false;
    check.disabled = pinned;
    pin.setAttribute("aria-pressed", pinned);
    pin.title = pinned ? "Открепить раздел" : "Закрепить как раздел";
    row.classList.remove("done");
    row.classList.toggle("todo-pinned", pinned);
    renderTodoCount(items);
    saveTodosSoon();
  } else if (event.target.closest(".todo-delete")) {
    const folder = state.folder;
    if (usesTodoWeekLayout(folder) && (folder.todoWeekLayout || folder.order.todo_week_layout?.length)) {
      folder.todoWeekLayout = todoWeekRows(folder).filter(row => row !== index).map(row =>
        Number.isInteger(row) && row > index ? row - 1 : row);
    }
    items.splice(index, 1);
    renderTodos(); saveTodosSoon();
  }
});
$("todoList").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.matches(".todo-text")) { event.preventDefault(); event.target.blur(); saveTodosSoon(); }
});
$("purchaseAddForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("purchaseNewText").value.trim();
  if (!text || !Array.isArray(state.folder?.purchase_items)) return;
  state.folder.purchase_items.push({ text, done: false, suppliers: [] });
  $("purchaseNewText").value = "";
  renderPurchases(); saveTodosSoon(); $("purchaseNewText").focus();
});
$("purchaseList").addEventListener("input", (event) => {
  if (!event.target.matches(".todo-text")) return;
  const row = event.target.closest("[data-purchase-index]");
  const item = state.folder.purchase_items[Number(row.dataset.purchaseIndex)];
  item.text = event.target.value;
  event.target.size = Math.max(4, Array.from(item.text).length + 1);
  row.querySelector(".todo-check").setAttribute("aria-label", "Закупка выполнена: " + item.text);
  row.querySelector(".todo-color-trigger").setAttribute("aria-label", "Цвет строки: " + item.text);
  row.querySelector(".todo-delete").setAttribute("aria-label", "Удалить закупку: " + item.text);
  row.querySelector(".purchase-suppliers").setAttribute("aria-label", "Поставщики для закупки: " + item.text);
  saveTodosSoon(700);
});
$("purchaseList").addEventListener("change", (event) => {
  const row = event.target.closest("[data-purchase-index]");
  if (!row) return;
  const item = state.folder.purchase_items[Number(row.dataset.purchaseIndex)];
  if (!event.target.matches(".todo-check")) return;
  item.done = event.target.checked;
  row.classList.toggle("done", event.target.checked);
  $("purchaseCount").textContent = state.folder.purchase_items.filter((item) => item.done).length + " / " + state.folder.purchase_items.length;
  saveTodosSoon();
});
$("purchaseList").addEventListener("click", (event) => {
  const supplier = event.target.closest("[data-purchase-supplier]");
  if (supplier) {
    const item = state.folder.purchase_items[Number(supplier.closest("[data-purchase-index]").dataset.purchaseIndex)];
    const selected = new Set(item.suppliers || []), name = supplier.dataset.purchaseSupplier;
    if (selected.has(name)) selected.delete(name);
    else if (state.purchaseSuppliers?.some(row => row.name === name)) selected.add(name);
    else return;
    item.suppliers = [...selected];
    updatePurchaseSupplierButtons();
    saveTodosSoon();
    return;
  }
  if (!event.target.closest(".todo-delete")) return;
  state.folder.purchase_items.splice(Number(event.target.closest("[data-purchase-index]").dataset.purchaseIndex), 1);
  renderPurchases(); saveTodosSoon();
});
$("purchaseList").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.matches(".todo-text")) { event.preventDefault(); event.target.blur(); saveTodosSoon(); }
});
$("statusForm").addEventListener("submit", (event) => { event.preventDefault(); run(async () => { await saveCurrentStatus(); notify(state.folder?.reconciliation ? "Сверка сохранена в базе" : state.folder?.folderNote ? "Заметка и задачи сохранены в базе" : state.folder?.service || state.folder?.noteOnly ? "Заметка сохранена" : state.folder?.order ? "Карточка сохранена в базе, выгрузка в папку поставлена в очередь" : "Статус и заметка сохранены"); }); });
$("newPrintTask").addEventListener("click", () => run(newPrintTask));
$("publishPrintTask").addEventListener("click", () => run(async () => {
  await saveCurrentPrintTask(true);
  const task = state.printTask;
  if (!task || task.isNew) return;
  const result = await request("/api/print-publish", {path:task.path, revision:task.revision});
  $("printSaveState").textContent = result.pending ? "Задание выпущено · сохраняется в папку" : "Задание уже сохранено в папке";
}));
$("printTaskList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-task]");
  if (button) run(() => openPrintTask(button.dataset.task));
});
$("printTaskSearch").addEventListener("input", (event) => { state.printQuery = event.target.value; renderPrintList(); });
for (const id of ["printTitle", "printLink", "printDescription"]) {
  $(id).addEventListener("input", () => {
    if (!state.printTask) return;
    state.printTask.dirty = $("printTitle").value.trim() !== state.printTask.title || $("printLink").value.trim() !== state.printTask.link || $("printDescription").value !== state.printTask.description;
    renderPrintSaveState();
  });
}
$("printEditorForm").addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => { await saveCurrentPrintTask(true); notify("Задание сохранено"); });
});
window.addEventListener("keydown", (event) => {
  if ($("previewDialog").open && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
    event.preventDefault(); run(saveFileComment); return;
  }
  if (!$("printWorkspace").hidden && state.printTask && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    run(async () => { await saveCurrentPrintTask(true); notify("Задание сохранено"); });
  }
});
$("previewClose").addEventListener("click", () => run(closePreview));
$("previewDialog").addEventListener("cancel", (event) => { event.preventDefault(); run(closePreview); });
$("previewDialog").addEventListener("close", () => { ++previewVersion; SpreadsheetPreview.close(); setPreviewExpanded(false); $("previewBody").replaceChildren(); state.preview = null; state.fileComment = null; });
$("fileCommentText").addEventListener("input", () => {
  if (!state.fileComment?.loaded) return;
  state.fileComment.draft = $("fileCommentText").value;
  state.fileComment.dirty = state.fileComment.draft !== state.fileComment.comment;
  renderFileComment();
});
$("fileCommentForm").addEventListener("submit", (event) => { event.preventDefault(); run(saveFileComment); });
$("cancelFileComment").addEventListener("click", () => run(() => loadFileComment(state.preview.path, previewVersion)));
$("reloadFileComment").addEventListener("click", () => run(() => loadFileComment(state.preview.path, previewVersion)));
$("previewPrevious").addEventListener("click", () => stepPreview(-1));
$("previewNext").addEventListener("click", () => stepPreview(1));
$("previewNative").addEventListener("click", () => run(() => openNative(state.preview.path)));
$("previewExpand").addEventListener("click", () => setPreviewExpanded(!$("previewDialog").classList.contains("preview-expanded")));
$("previewDialog").addEventListener("keydown", (event) => {
  if (["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName) || event.target.closest(".spreadsheet-viewer")) return;
  if (event.key === "ArrowLeft") { event.preventDefault(); stepPreview(-1); }
  if (event.key === "ArrowRight") { event.preventDefault(); stepPreview(1); }
});
window.addEventListener("popstate", () => run(() => openLocation()));
window.addEventListener("beforeunload", (event) => { if (hasPendingDeadlineComments() || state.dirty || state.printTask?.dirty || state.printSaving || state.fileComment?.dirty || state.fileCommentSaving || state.upload?.busy || (state.calendarEvent && (state.calendarEvent.saving || $("calendarEventText").value !== state.calendarEvent.previous || (state.calendarEvent.free && $("calendarEventComment").value !== state.calendarEvent.previousComment)))) { event.preventDefault(); event.returnValue = ""; } });

$("chooseUploadFiles").addEventListener("click", () => $("uploadFileInput").click());
$("uploadFileInput").addEventListener("change", (event) => {
  const files = Array.from(event.target.files || []);
  event.target.value="";
  run(() => uploadFiles(files));
});
$("closeUploadPanel").addEventListener("click", () => { if (!state.upload?.busy) { state.upload=null; renderUpload(); } });
$("uploadDestination").addEventListener("click", () => { if (state.upload) run(() => navigate(state.upload.path)); });
document.addEventListener("dragover", (event) => {
  if (!Array.from(event.dataTransfer?.types || []).includes("Files")) return;
  event.preventDefault();
  document.querySelector(".content-pane").classList.toggle("upload-dragging", Boolean(state.view==="folder" && state.folder?.upload && !state.upload?.busy));
});
document.addEventListener("dragleave", (event) => { if (!event.relatedTarget) document.querySelector(".content-pane").classList.remove("upload-dragging"); });
document.addEventListener("dragend", () => document.querySelector(".content-pane").classList.remove("upload-dragging"));
document.addEventListener("drop", (event) => {
  if (!Array.from(event.dataTransfer?.types || []).includes("Files")) return;
  event.preventDefault();
  document.querySelector(".content-pane").classList.remove("upload-dragging");
  if (Array.from(event.dataTransfer.items || []).some((item) => item.webkitGetAsEntry?.()?.isDirectory)) {
    notify("Перетащи отдельные файлы. Загрузка папок пока не поддерживается",true); return;
  }
  const files=Array.from(event.dataTransfer.files || []);
  run(() => uploadFiles(files));
});

renderBrandCalendar();
document.addEventListener("visibilitychange", () => { if (!document.hidden) renderBrandCalendar(); });
window.addEventListener("focus", () => renderBrandCalendar());

run(async () => {
  try {
    run(loadTree);
    await openLocation();
    if (state.view !== "orders") await loadOrders();
  } catch (error) {
    $("notice").textContent = error.message;
    $("notice").hidden = false;
    $("folderSummary").textContent = "Проверьте путь в manager.ini";
    document.querySelector(".content-pane").setAttribute("aria-busy", "false");
    throw error;
  }
});
