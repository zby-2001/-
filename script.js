const form = document.querySelector("#todo-form");
const input = document.querySelector("#todo-input");
const noteInput = document.querySelector("#todo-note");
const prioritySelect = document.querySelector("#todo-priority");
const submitButton = document.querySelector("#todo-submit");
const cancelEditButton = document.querySelector("#cancel-edit");
const list = document.querySelector("#todo-list");
const count = document.querySelector("#todo-count");
const addPriorityStatus = document.querySelector("#add-priority-status");
const todayLeftCount = document.querySelector("#today-left-count");
const weekCompletedCount = document.querySelector("#week-completed-count");
const overdueCount = document.querySelector("#overdue-count");
const statButtons = document.querySelectorAll("[data-stat-filter]");
const emptyState = document.querySelector("#empty-state");
const filterButtons = document.querySelectorAll(".filter-button");
const dateFilterButtons = document.querySelectorAll("[data-date-filter]");
const viewDateInput = document.querySelector("#view-date");
const viewDateButton = document.querySelector("#view-date-button");
const weatherAdvice = document.querySelector("#weather-advice");
const weatherButtons = document.querySelectorAll(".weather-button");
const searchInput = document.querySelector("#task-search");
const searchStatus = document.querySelector("#search-status");
const clearSearchButton = document.querySelector("#clear-search");
const clearCompletedButton = document.querySelector("#clear-completed");
const exportDataButton = document.querySelector("#export-data");
const importDataButton = document.querySelector("#import-data");
const importFileInput = document.querySelector("#import-file");
const backupPanel = document.querySelector("#backup-panel");
const backupStatus = document.querySelector("#backup-status");
const backupText = document.querySelector("#backup-text");
const downloadBackupButton = document.querySelector("#download-backup");
const copyBackupButton = document.querySelector("#copy-backup");
const closeBackupButton = document.querySelector("#close-backup");

const TODO_STORAGE_KEY = "codex-todos";
const WEATHER_STORAGE_KEY = "codex-weather";
const DEFAULT_WEATHER = "sunny";
const BACKUP_DATA_MARKER = "=== 备份数据，请不要修改下面内容 ===";
const PRIORITY_ORDER = ["normal", "important", "urgent"];
const PRIORITY_WEIGHT = {
  normal: 1,
  important: 2,
  urgent: 3,
};
const PRIORITY_LABEL = {
  normal: "普通",
  important: "重要",
  urgent: "紧急",
};

const savedState = loadTodoState();
let todos = savedState.todos;
let completedRecords = savedState.completedRecords;
let currentFilter = "all";
let currentDateFilter = "all-dates";
let currentStatFilter = "";
let selectedViewDate = getTodayValue();
let editingTodoId = null;
let weatherByDate = loadWeatherByDate();
let searchText = "";
let lastSearchSummary = {
  hasSearch: false,
  matchCount: 0,
  isFallback: false,
};
let latestBackupFileName = "";

viewDateInput.value = selectedViewDate;
renderWeather();

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = input.value.trim();
  const note = noteInput.value.trim();
  if (!text) return;

  const date = selectedViewDate || getTodayValue();
  const priority = getFormPriority();

  if (editingTodoId) {
    updateTodo(editingTodoId, () => ({ text, note, date, priority }));
    stopEditing();
  } else {
    todos.push(createTodo(text, note, date, priority));
  }

  clearTodoForm();
  saveAndRender();
});

list.addEventListener("click", (event) => {
  const item = event.target.closest(".todo-item");
  if (!item) return;

  const id = item.dataset.id;

  if (event.target.matches(".todo-checkbox")) {
    updateTodo(id, () => ({ completed: event.target.checked }));
    saveAndRender();
    return;
  }

  if (event.target.matches(".priority-button")) {
    updateTodo(id, (todo) => ({ priority: getNextPriority(todo.priority) }));
    saveAndRender();
    return;
  }

  if (event.target.matches(".edit-button")) {
    const todo = todos.find((item) => item.id === id);
    if (todo) startEditing(todo);
    return;
  }

  if (event.target.matches(".delete-button")) {
    todos = todos.filter((todo) => todo.id !== id);
    completedRecords = completedRecords.filter((todo) => todo.id !== id);
    if (editingTodoId === id) stopEditing();
    saveAndRender();
  }
});

cancelEditButton.addEventListener("click", () => {
  stopEditing();
});

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    clearStatFilter();
    currentFilter = button.dataset.filter;
    if (currentFilter === "all") {
      currentDateFilter = "all-dates";
    }

    renderTodos();
  });
});

dateFilterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    clearStatFilter();
    currentDateFilter = button.dataset.dateFilter;
    syncSelectedDateWithFilter();
    renderWeather();
    renderTodos();
  });
});

viewDateButton.addEventListener("click", () => {
  clearStatFilter();
  showSelectedDate();
});

viewDateInput.addEventListener("change", () => {
  clearStatFilter();
  showSelectedDate();
});

statButtons.forEach((button) => {
  button.addEventListener("click", () => {
    currentStatFilter = button.dataset.statFilter;
    renderTodos();
  });
});

weatherButtons.forEach((button) => {
  button.addEventListener("click", () => {
    weatherByDate[selectedViewDate] = button.dataset.weather;
    saveWeatherByDate();
    renderWeather();
  });
});

prioritySelect.addEventListener("change", () => {
  renderTodos();
});

searchInput.addEventListener("input", () => {
  searchText = searchInput.value.trim().toLowerCase();
  clearSearchButton.classList.toggle("hidden", searchText.length === 0);
  renderTodos();
});

clearSearchButton.addEventListener("click", () => {
  searchInput.value = "";
  searchText = "";
  clearSearchButton.classList.add("hidden");
  renderTodos();
  searchInput.focus();
});

clearCompletedButton.addEventListener("click", () => {
  const completedTodos = getCurrentCompletedTodos();
  completedRecords = [...completedTodos, ...completedRecords];
  todos = getActiveTodos();
  clearStatFilter();
  currentFilter = "completed";
  saveAndRender();
});

exportDataButton.addEventListener("click", () => {
  exportAppData();
});

importDataButton.addEventListener("click", () => {
  importFileInput.click();
});

importFileInput.addEventListener("change", () => {
  const [file] = importFileInput.files;
  if (!file) return;

  importBackupFile(file);
  importFileInput.value = "";
});

downloadBackupButton.addEventListener("click", () => {
  if (!backupText.value) exportAppData();
  downloadBackupFile(backupText.value, latestBackupFileName || createBackupFileName());
});

copyBackupButton.addEventListener("click", () => {
  copyBackupContent();
});

closeBackupButton.addEventListener("click", () => {
  backupPanel.classList.add("hidden");
});

function loadTodoState() {
  try {
    const savedTodos = getStoredItem(TODO_STORAGE_KEY);
    if (!savedTodos) return { todos: [], completedRecords: [] };

    const parsedTodos = JSON.parse(savedTodos);
    if (Array.isArray(parsedTodos)) {
      return { todos: parsedTodos.map(normalizeTodo), completedRecords: [] };
    }

    return {
      todos: Array.isArray(parsedTodos.todos) ? parsedTodos.todos.map(normalizeTodo) : [],
      completedRecords: Array.isArray(parsedTodos.completedRecords)
        ? parsedTodos.completedRecords.map(normalizeTodo)
        : [],
    };
  } catch {
    removeStoredItem(TODO_STORAGE_KEY);

    return { todos: [], completedRecords: [] };
  }
}

function saveAndRender() {
  setStoredItem(
    TODO_STORAGE_KEY,
    JSON.stringify({
      todos,
      completedRecords,
    })
  );

  renderTodos();
}

function loadWeatherByDate() {
  const savedWeather = getStoredItem(WEATHER_STORAGE_KEY);
  if (!savedWeather) return {};

  try {
    const parsedWeather = JSON.parse(savedWeather);
    return parsedWeather && typeof parsedWeather === "object" ? parsedWeather : {};
  } catch {
    return {
      [getTodayValue()]: savedWeather,
    };
  }
}

function saveWeatherByDate() {
  setStoredItem(WEATHER_STORAGE_KEY, JSON.stringify(weatherByDate));
}

function exportAppData() {
  const fileContent = createBackupContent();
  latestBackupFileName = createBackupFileName();

  backupText.value = fileContent;
  backupStatus.textContent = "TXT 备份已准备好。如果没有弹出下载窗口，可以复制内容或再点一次下载备份文件。";
  backupPanel.classList.remove("hidden");
  downloadBackupFile(fileContent, latestBackupFileName);
}

function createBackupContent() {
  const backupData = {
    app: "codex-todo-planner",
    version: 1,
    exportedAt: new Date().toISOString(),
    todos,
    completedRecords,
    weatherByDate,
  };

  return [
    "我的任务清单备份",
    "",
    "这个文件可以用记事本打开，也可以在这个网页里点“导入”恢复任务。",
    "请不要手动修改下面“备份数据”之后的内容，否则可能导入失败。",
    "",
    BACKUP_DATA_MARKER,
    JSON.stringify(backupData),
  ].join("\n");
}

function createBackupFileName() {
  return `任务备份-${getTodayValue()}.txt`;
}

function downloadBackupFile(fileContent, fileName) {
  if (!fileContent) return;

  const blob = new Blob([fileContent], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function copyBackupContent() {
  if (!backupText.value) return;

  try {
    await navigator.clipboard.writeText(backupText.value);
  } catch {
    backupText.select();
    document.execCommand("copy");
  }

  backupStatus.textContent = "备份内容已复制。以后导入时，请优先使用下载的 TXT 文件。";
}

function importBackupFile(file) {
  const reader = new FileReader();

  reader.addEventListener("load", () => {
    try {
      const backupData = parseBackupContent(reader.result);
      const importedData = normalizeBackupData(backupData);

      if (!window.confirm("导入会覆盖当前页面里的任务和天气，确定继续吗？")) {
        return;
      }

      todos = importedData.todos;
      completedRecords = importedData.completedRecords;
      weatherByDate = importedData.weatherByDate;
      editingTodoId = null;
      stopEditing();
      saveAndRender();
      saveWeatherByDate();
      renderWeather();
      window.alert("导入成功，任务和天气已经恢复。");
    } catch {
      window.alert("导入失败：请选择这个项目导出的 TXT 或 JSON 备份文件。");
    }
  });

  reader.readAsText(file);
}

function parseBackupContent(fileContent) {
  const textContent = String(fileContent || "");
  const markerIndex = textContent.indexOf(BACKUP_DATA_MARKER);
  const dataContent =
    markerIndex === -1
      ? textContent
      : textContent.slice(markerIndex + BACKUP_DATA_MARKER.length).trim();

  return JSON.parse(dataContent);
}

function normalizeBackupData(backupData) {
  if (!backupData) {
    throw new Error("Empty backup data");
  }

  if (Array.isArray(backupData)) {
    return {
      todos: backupData.map(normalizeTodo),
      completedRecords: [],
      weatherByDate: {},
    };
  }

  return {
    todos: Array.isArray(backupData.todos) ? backupData.todos.map(normalizeTodo) : [],
    completedRecords: Array.isArray(backupData.completedRecords)
      ? backupData.completedRecords.map(normalizeTodo)
      : [],
    weatherByDate: normalizeWeatherByDate(backupData.weatherByDate || backupData.weather || {}),
  };
}

function normalizeWeatherByDate(weatherData) {
  if (!weatherData || typeof weatherData !== "object" || Array.isArray(weatherData)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(weatherData).filter(
      ([dateValue, weather]) => parseLocalDate(dateValue) && typeof weather === "string"
    )
  );
}

function getStoredItem(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function setStoredItem(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The app still works when file:// previews block localStorage.
  }
}

function removeStoredItem(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to clean up when localStorage is blocked.
  }
}

function renderWeather() {
  const weather = getWeatherForDate(selectedViewDate);
  weatherAdvice.textContent = getWeatherAdvice(weather, selectedViewDate);

  weatherButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.weather === weather);
  });
}

function getWeatherForDate(dateValue) {
  return weatherByDate[dateValue] || DEFAULT_WEATHER;
}

function getWeatherAdvice(weather, dateValue) {
  const dateText = getWeatherDateLabel(dateValue);
  const adviceMap = {
    sunny: `${dateText}天气晴朗，适合安排出门、运动或处理外出事项。`,
    cloudy: `${dateText}偏阴，适合在家办公、整理资料或完成需要专注的任务。`,
    rainy: `${dateText}有雨，适合减少外出，把阅读、复盘、线上沟通排在前面。`,
    hot: `${dateText}天气较热，适合把外出安排在早晚，中午做室内任务更舒服。`,
    cold: `${dateText}天气较冷，适合把通勤和外出压缩一下，多安排室内事务。`,
  };

  return adviceMap[weather] || adviceMap.sunny;
}

function getWeatherDateLabel(dateValue) {
  if (dateValue === getTodayValue()) return "今天";
  if (dateValue === getTomorrowValue()) return "明天";

  return formatDateWithWeekday(dateValue);
}

function createTodo(text, note, date, priority = "normal") {
  return {
    id: createTodoId(),
    text,
    note,
    date,
    completed: false,
    priority,
  };
}

function createTodoId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function updateTodo(id, getChanges) {
  todos = todos.map((todo) => {
    if (todo.id !== id) return todo;

    return {
      ...todo,
      ...getChanges(todo),
    };
  });
}

function getVisibleTodos() {
  const baseTodos = currentStatFilter
    ? getTodosByStatFilter()
    : filterTodosByDate(getTodosByStatusFilter());
  const searchedTodos = filterTodosBySearch(baseTodos);

  if (currentFilter === "all" || currentStatFilter) {
    return sortTodosWithinDate(searchedTodos);
  }

  return searchedTodos;
}

function getTodosByStatFilter() {
  const statFilters = {
    "today-left": getTodayLeftTodos,
    "week-completed": getWeekCompletedTodos,
    overdue: getOverdueTodos,
  };

  const getStatTodos = statFilters[currentStatFilter];
  return getStatTodos ? getStatTodos() : [];
}

function getTodosByStatusFilter() {
  if (isPriorityFilter(currentFilter)) {
    return [
      ...todos.filter((todo) => isTodoPriority(todo, currentFilter)),
      ...getArchivedCompletedRecords().filter((todo) => isTodoPriority(todo, currentFilter)),
    ];
  }

  if (currentFilter === "completed") {
    return getDisplayCompletedTodos();
  }

  return getActiveTodos();
}

function renderTodos() {
  const visibleTodos = getVisibleTodos();

  list.innerHTML = getTodoGroups(visibleTodos)
    .map(
      (group) => `
        <li class="date-group-header">
          <span>${formatPlanDate(group.date)}</span>
          <strong>${group.todos.length} 项</strong>
        </li>
        ${group.todos.map(renderTodoItem).join("")}
      `
    )
    .join("");

  const activeCount = getActiveTodos().length;
  const completedCount = todos.length - activeCount;

  count.textContent = `${activeCount} 个未完成任务`;
  addPriorityStatus.textContent = `当前优先级：${getPriorityLabel(getFormPriority())}`;
  addPriorityStatus.className = `add-priority-status add-priority-status-${getFormPriority()}`;
  renderStats();
  renderSearchStatus();
  emptyState.textContent = getEmptyStateMessage();
  emptyState.classList.toggle("visible", visibleTodos.length === 0);
  clearCompletedButton.disabled = completedCount === 0;

  setActiveButtons(filterButtons, "filter", currentFilter);
  setActiveButtons(dateFilterButtons, "dateFilter", currentDateFilter);
  setActiveButtons(statButtons, "statFilter", currentStatFilter);
  viewDateButton.classList.toggle("active", currentDateFilter === "custom-date");
}

function renderStats() {
  todayLeftCount.textContent = getTodayLeftTodos().length;
  weekCompletedCount.textContent = getWeekCompletedTodos().length;
  overdueCount.textContent = getOverdueTodos().length;
}

function renderSearchStatus() {
  searchStatus.classList.toggle("hidden", !lastSearchSummary.hasSearch);

  if (!lastSearchSummary.hasSearch) {
    searchStatus.textContent = "";
    return;
  }

  if (lastSearchSummary.isFallback) {
    searchStatus.textContent = `没有找到“${searchText}”，已显示当前视图的完整任务。`;
    return;
  }

  searchStatus.textContent = `找到 ${lastSearchSummary.matchCount} 个相关任务。`;
}

function renderTodoItem(todo) {
  const priority = getTodoPriority(todo);
  const priorityLabel = getPriorityLabel(priority);
  const nextPriorityLabel = getPriorityLabel(getNextPriority(priority));
  const completionBadge = getCompletionBadge(todo);

  return `
    <li class="todo-item ${todo.completed ? "completed" : ""} ${
      `priority-${priority}`
    } ${
      isTodoOverdue(todo) ? "overdue" : ""
    } ${
      todo.archived ? "archived" : ""
    }" data-id="${todo.id}">
      <input class="todo-checkbox" type="checkbox" ${todo.completed ? "checked" : ""} ${
        todo.archived ? "disabled" : ""
      } />
      <button
        class="priority-button priority-button-${priority}"
        type="button"
        aria-label="${escapeHtml(todo.text)} 当前是${priorityLabel}任务，点击切换为${nextPriorityLabel}"
        ${todo.archived ? "disabled" : ""}
      >${priorityLabel}</button>
      <div class="todo-content">
        <span class="todo-text">${escapeHtml(todo.text)}</span>
        ${todo.note ? `<p class="todo-note">${escapeHtml(todo.note)}</p>` : ""}
        <div class="todo-meta">
          <span class="priority-badge priority-badge-${priority}">${priorityLabel}</span>
          ${completionBadge}
          ${isTodoOverdue(todo) ? '<span class="overdue-badge">已过期</span>' : ""}
        </div>
      </div>
      <button class="edit-button" type="button" ${todo.archived ? "disabled" : ""}>编辑</button>
      <button class="delete-button" type="button" aria-label="删除 ${escapeHtml(todo.text)}">×</button>
    </li>
  `;
}

function getCompletionBadge(todo) {
  if (todo.archived) {
    return '<span class="archived-badge">已归档完成</span>';
  }

  if (todo.completed) {
    return '<span class="completed-badge">已完成</span>';
  }

  return "";
}

function getTodoGroups(todoList) {
  const groupedTodos = new Map();

  todoList.forEach((todo) => {
    if (!groupedTodos.has(todo.date)) {
      groupedTodos.set(todo.date, []);
    }

    groupedTodos.get(todo.date).push(todo);
  });

  return [...groupedTodos.entries()]
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, todosForDate]) => ({
      date,
      todos: sortTodosWithinDate(todosForDate),
    }));
}

function getEmptyStateMessage() {
  const dateScope = getDateScopeText();

  if (searchText) {
    return `没有找到包含“${searchText}”的任务。`;
  }

  if (currentStatFilter === "today-left") {
    return "今天没有剩余任务，可以轻松一点。";
  }

  if (currentStatFilter === "week-completed") {
    return "本周还没有完成任务，完成后会在这里看到。";
  }

  if (currentStatFilter === "overdue") {
    return "没有过期任务，节奏保持得不错。";
  }

  if (currentFilter === "normal") {
    return `${dateScope}还没有普通任务，可以先添加一件压力不大的小事。`;
  }

  if (currentFilter === "important") {
    return `${dateScope}还没有重要任务，可以把关键事项切换成“重要”。`;
  }

  if (currentFilter === "urgent") {
    return `${dateScope}还没有紧急任务，现在节奏还算稳。`;
  }

  if (currentFilter === "completed") {
    return `${dateScope}还没有已完成任务，完成后会在这里看到记录。`;
  }

  if (currentFilter === "active") {
    return `${dateScope}没有未完成任务，状态很清爽。`;
  }

  return `${dateScope}还没有任务，先添加一个吧。`;
}

function getDateScopeText() {
  if (currentDateFilter === "today") return "今天";
  if (currentDateFilter === "this-week") return "本周";
  if (currentDateFilter === "next-week") return "下周";
  if (currentDateFilter === "custom-date") return `${formatDateWithWeekday(selectedViewDate)} `;

  return "现在";
}

function sortTodosWithinDate(todoList) {
  return [...todoList].sort((a, b) => getPriorityWeight(b) - getPriorityWeight(a));
}

function isActiveTodo(todo) {
  return !todo.completed;
}

function isCompletedTodo(todo) {
  return todo.completed;
}

function getActiveTodos() {
  return todos.filter(isActiveTodo);
}

function getCurrentCompletedTodos() {
  return todos.filter(isCompletedTodo);
}

function getArchivedCompletedRecords() {
  return completedRecords.map(markAsArchived);
}

function getDisplayCompletedTodos() {
  return [...getCurrentCompletedTodos(), ...getArchivedCompletedRecords()];
}

function getTodayLeftTodos() {
  return todos.filter((todo) => isActiveTodo(todo) && todo.date === getTodayValue());
}

function getWeekCompletedTodos() {
  return getDisplayCompletedTodos().filter((todo) => isDateInThisWeek(todo.date));
}

function getOverdueTodos() {
  return todos.filter(isTodoOverdue);
}

function isPriorityFilter(filter) {
  return PRIORITY_ORDER.includes(filter);
}

function isTodoPriority(todo, priority) {
  return getTodoPriority(todo) === priority;
}

function getTodoPriority(todo) {
  if (PRIORITY_ORDER.includes(todo.priority)) return todo.priority;
  return todo.important ? "important" : "normal";
}

function getPriorityWeight(todo) {
  return PRIORITY_WEIGHT[getTodoPriority(todo)] || PRIORITY_WEIGHT.normal;
}

function getPriorityLabel(priority) {
  return PRIORITY_LABEL[priority] || PRIORITY_LABEL.normal;
}

function getPriorityForNewTodo() {
  return isPriorityFilter(currentFilter) ? currentFilter : "normal";
}

function getFormPriority() {
  return PRIORITY_ORDER.includes(prioritySelect.value) ? prioritySelect.value : "normal";
}

function getNextPriority(priority) {
  const currentIndex = PRIORITY_ORDER.indexOf(priority);
  const nextIndex = currentIndex === -1 ? 1 : (currentIndex + 1) % PRIORITY_ORDER.length;

  return PRIORITY_ORDER[nextIndex];
}

function markAsArchived(todo) {
  return {
    ...todo,
    archived: true,
  };
}

function setActiveButtons(buttons, dataName, activeValue) {
  buttons.forEach((button) => {
    button.classList.toggle("active", button.dataset[dataName] === activeValue);
  });
}

function clearStatFilter() {
  currentStatFilter = "";
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function normalizeTodo(todo) {
  const priority = PRIORITY_ORDER.includes(todo.priority)
    ? todo.priority
    : todo.important
      ? "important"
      : "normal";

  return {
    id: todo.id || createTodoId(),
    text: todo.text || "",
    note: todo.note || "",
    date: todo.date || getTodayValue(),
    completed: Boolean(todo.completed),
    priority,
  };
}

function startEditing(todo) {
  editingTodoId = todo.id;
  input.value = todo.text;
  noteInput.value = todo.note || "";
  prioritySelect.value = getTodoPriority(todo);
  selectedViewDate = todo.date;
  viewDateInput.value = selectedViewDate;
  currentDateFilter = "custom-date";
  renderWeather();
  submitButton.textContent = "保存";
  cancelEditButton.classList.remove("hidden");
  input.focus();
}

function stopEditing() {
  editingTodoId = null;
  submitButton.textContent = "添加";
  cancelEditButton.classList.add("hidden");
  clearTodoForm();
  syncPrioritySelectWithFilter();
}

function clearTodoForm() {
  input.value = "";
  noteInput.value = "";
}

function syncPrioritySelectWithFilter() {
  prioritySelect.value = getPriorityForNewTodo();
}

function isTodoOverdue(todo) {
  return !todo.completed && !todo.archived && todo.date < getTodayValue();
}

function filterTodosByDate(todoList) {
  const dateMatchers = {
    today: (todo) => todo.date === getTodayValue(),
    "this-week": (todo) => isDateInThisWeek(todo.date),
    "next-week": (todo) => isDateInNextWeek(todo.date),
    "custom-date": (todo) => todo.date === selectedViewDate,
  };

  const matchesDate = dateMatchers[currentDateFilter];
  if (matchesDate) {
    return todoList.filter(matchesDate);
  }

  return todoList;
}

function filterTodosBySearch(todoList) {
  if (!searchText) {
    lastSearchSummary = {
      hasSearch: false,
      matchCount: todoList.length,
      isFallback: false,
    };

    return todoList;
  }

  const searchResults = todoList.filter((todo) => getSearchTextForTodo(todo).includes(searchText));
  lastSearchSummary = {
    hasSearch: true,
    matchCount: searchResults.length,
    isFallback: searchResults.length === 0,
  };

  return searchResults.length > 0 ? searchResults : todoList;
}

function getSearchTextForTodo(todo) {
  const weather = getWeatherForDate(todo.date);
  const searchParts = [
    todo.text,
    todo.note,
    todo.date,
    formatPlanDate(todo.date),
    getDateRangeSearchText(todo.date),
    getWeatherLabel(weather),
    getWeatherAdvice(weather, todo.date),
    `${getPriorityLabel(getTodoPriority(todo))}任务`,
    todo.completed ? "已完成" : "未完成",
  ];

  return searchParts.join(" ").toLowerCase();
}

function getDateRangeSearchText(dateValue) {
  const labels = [];

  if (dateValue === getTodayValue()) labels.push("今天");
  if (dateValue === getTomorrowValue()) labels.push("明天");
  if (isDateInThisWeek(dateValue)) labels.push("本周", "本周任务");
  if (isDateInNextWeek(dateValue)) labels.push("下周", "下周任务");

  return labels.join(" ");
}

function getWeatherLabel(weather) {
  const weatherLabels = {
    sunny: "晴 晴天 阳 阳光",
    cloudy: "阴 阴天 多云",
    rainy: "雨 雨天 下雨",
    hot: "热 高温",
    cold: "冷 寒冷",
  };

  return weatherLabels[weather] || "";
}

function syncSelectedDateWithFilter() {
  const nextWeekStart = getWeekRange(1).start;
  const dateValues = {
    "all-dates": selectedViewDate || getTodayValue(),
    today: getTodayValue(),
    "this-week": getTodayValue(),
    "next-week": formatDateValue(nextWeekStart),
  };

  const dateValue = dateValues[currentDateFilter];
  if (!dateValue) return;

  selectedViewDate = dateValue;
  viewDateInput.value = dateValue;
}

function showSelectedDate() {
  selectedViewDate = viewDateInput.value || getTodayValue();
  viewDateInput.value = selectedViewDate;
  currentDateFilter = "custom-date";
  renderWeather();
  renderTodos();
}

function getTodayValue() {
  return getLocalDateValue(0);
}

function getTomorrowValue() {
  return getLocalDateValue(1);
}

function getLocalDateValue(dayOffset) {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);

  return formatDateValue(date);
}

function formatDateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatPlanDate(dateValue) {
  const dateText = formatDateWithWeekday(dateValue);

  if (dateValue === getTodayValue()) return `今天 · ${dateText}`;
  if (dateValue === getTomorrowValue()) return `明天 · ${dateText}`;

  return dateText;
}

function isDateInThisWeek(dateValue) {
  return isDateInWeekOffset(dateValue, 0);
}

function isDateInNextWeek(dateValue) {
  return isDateInWeekOffset(dateValue, 1);
}

function isDateInWeekOffset(dateValue, weekOffset) {
  const targetDate = parseLocalDate(dateValue);
  if (!targetDate) return false;

  const { start, end } = getWeekRange(weekOffset);

  return targetDate >= start && targetDate <= end;
}

function getWeekRange(weekOffset) {
  const today = new Date();
  const startOfWeek = new Date(today);
  const day = today.getDay() || 7;
  startOfWeek.setDate(today.getDate() - day + 1 + weekOffset * 7);
  startOfWeek.setHours(0, 0, 0, 0);

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);

  return {
    start: startOfWeek,
    end: endOfWeek,
  };
}

function formatDateWithWeekday(dateValue) {
  const date = parseLocalDate(dateValue);
  if (!date) return dateValue;

  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return `${date.getMonth() + 1}月${date.getDate()}日 ${weekdays[date.getDay()]}`;
}

function parseLocalDate(dateValue) {
  const parts = dateValue.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;

  return new Date(parts[0], parts[1] - 1, parts[2]);
}

renderTodos();
