"use strict";

(() => {
  const STORAGE_KEY = "spendwise.v1";
  const CATEGORY_COLORS = ["#6caa7d", "#e69270", "#7c9fca", "#c49b58", "#9d86bd", "#54a8a0", "#d27d99", "#86977d"];
  const DEFAULT_CATEGORIES = [
    { id: "food", name: "Food & dining", color: CATEGORY_COLORS[0] },
    { id: "transport", name: "Transport", color: CATEGORY_COLORS[1] },
    { id: "home", name: "Home & bills", color: CATEGORY_COLORS[2] },
    { id: "shopping", name: "Shopping", color: CATEGORY_COLORS[3] },
    { id: "health", name: "Health", color: CATEGORY_COLORS[4] },
    { id: "other", name: "Other", color: CATEGORY_COLORS[5] }
  ];

  const $ = (selector) => document.querySelector(selector);
  const elements = {
    amount: $("#amount"),
    amountError: $("#amount-error"),
    average: $("#daily-average"),
    averageCaption: $("#average-caption"),
    breakdown: $("#category-breakdown"),
    categoryDialog: $("#category-dialog"),
    categoryError: $("#category-error"),
    categoryForm: $("#category-form"),
    categoryList: $("#managed-category-list"),
    categorySelect: $("#expense-category"),
    dateError: $("#date-error"),
    dateFrom: $("#date-from"),
    dateTo: $("#date-to"),
    expenseDate: $("#expense-date"),
    expenseForm: $("#expense-form"),
    expenseNote: $("#expense-note"),
    newCategory: $("#new-category"),
    newCategoryError: $("#new-category-error"),
    resultCount: $("#result-count"),
    storageStatus: $("#storage-status"),
    total: $("#total-spent"),
    totalCaption: $("#total-caption"),
    transactionCount: $("#transaction-count"),
    transactionList: $("#transactions-list"),
    transactionPeriod: $("#transaction-period"),
    toast: $("#toast")
  };

  const today = toISODate(new Date());
  let state = loadState();
  let selectedPreset = "month";
  let toastTimer;

  function toISODate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return { categories: structuredClone(DEFAULT_CATEGORIES), expenses: [] };
      const parsed = JSON.parse(saved);
      if (!parsed || !Array.isArray(parsed.categories) || !Array.isArray(parsed.expenses)) {
        throw new Error("Saved spending data has an unexpected format.");
      }
      const categories = parsed.categories.filter((category) =>
        category && typeof category.id === "string" && typeof category.name === "string" && typeof category.color === "string"
      );
      const expenses = parsed.expenses.filter((expense) =>
        expense && typeof expense.id === "string" && Number.isSafeInteger(expense.amountCents) &&
        expense.amountCents > 0 && typeof expense.date === "string" &&
        (typeof expense.categoryId === "string" || expense.categoryId === null) &&
        typeof expense.note === "string"
      );
      return { categories, expenses };
    } catch (error) {
      showStorageError(`Saved data couldn't be loaded: ${error.message}`);
      return { categories: structuredClone(DEFAULT_CATEGORIES), expenses: [] };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      elements.storageStatus.textContent = "";
      return true;
    } catch (error) {
      showStorageError(`Changes couldn't be saved on this device: ${error.message}`);
      return false;
    }
  }

  function showStorageError(message) {
    elements.storageStatus.textContent = message;
  }

  function formatMoney(cents) {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(cents / 100);
  }

  function formatDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })
      .format(new Date(year, month - 1, day));
  }

  function shortDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
  }

  function getDateRange() {
    return { from: elements.dateFrom.value, to: elements.dateTo.value };
  }

  function filteredExpenses() {
    const { from, to } = getDateRange();
    return state.expenses.filter((expense) => expense.date >= from && expense.date <= to);
  }

  function categoryFor(expense) {
    return state.categories.find((category) => category.id === expense.categoryId) ||
      { id: null, name: "Uncategorized", color: "#a7afa9" };
  }

  function render() {
    if (selectedPreset === "all") {
      elements.dateFrom.value = state.expenses.reduce((earliest, expense) =>
        expense.date < earliest ? expense.date : earliest, today
      );
    }
    renderCategorySelect();
    renderCategoryList();
    renderSummary();
    renderBreakdown();
    renderTransactions();
    renderPeriodLabel();
  }

  function renderCategorySelect() {
    const selected = elements.categorySelect.value;
    elements.categorySelect.replaceChildren(new Option("Choose a category", ""));
    state.categories.forEach((category) => {
      elements.categorySelect.add(new Option(category.name, category.id));
    });
    if (state.categories.some((category) => category.id === selected)) elements.categorySelect.value = selected;
    $("#save-expense").disabled = state.categories.length === 0;
    $("#save-expense").title = state.categories.length ? "" : "Create a category first";
    elements.categorySelect.disabled = state.categories.length === 0;
    if (!state.categories.length) elements.categorySelect.options[0].textContent = "Create a category first";
  }

  function renderCategoryList() {
    elements.categoryList.replaceChildren();
    if (!state.categories.length) {
      const empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent = "No categories yet. Add one above to get started.";
      elements.categoryList.append(empty);
      return;
    }
    state.categories.forEach((category) => {
      const item = document.createElement("li");
      item.className = "managed-category";
      const name = document.createElement("span");
      name.className = "managed-category-name";
      const dot = document.createElement("span");
      dot.className = "category-dot";
      dot.style.backgroundColor = category.color;
      name.append(dot, document.createTextNode(category.name));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "category-delete";
      remove.setAttribute("aria-label", `Delete ${category.name} category`);
      remove.title = `Delete ${category.name}`;
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 13h11l1-13M9 7V4h6v3" /></svg>';
      remove.addEventListener("click", () => deleteCategory(category));
      item.append(name, remove);
      elements.categoryList.append(item);
    });
  }

  function renderSummary() {
    const expenses = filteredExpenses();
    const total = expenses.reduce((sum, expense) => sum + expense.amountCents, 0);
    const { from, to } = getDateRange();
    const days = Math.max(1, Math.round((new Date(`${to}T12:00:00`) - new Date(`${from}T12:00:00`)) / 86400000) + 1);
    elements.total.textContent = formatMoney(total);
    elements.transactionCount.textContent = String(expenses.length);
    elements.average.textContent = formatMoney(Math.round(total / days));
    elements.totalCaption.textContent = expenses.length ? `Across ${new Set(expenses.map((expense) => expense.categoryId)).size} ${new Set(expenses.map((expense) => expense.categoryId)).size === 1 ? "category" : "categories"}` : "Across all categories";
    elements.averageCaption.textContent = `Per day over ${days} ${days === 1 ? "day" : "days"}`;
  }

  function renderBreakdown() {
    const expenses = filteredExpenses();
    const totals = new Map();
    expenses.forEach((expense) => {
      const category = categoryFor(expense);
      const current = totals.get(category.id) || { category, amount: 0 };
      current.amount += expense.amountCents;
      totals.set(category.id, current);
    });
    const sorted = [...totals.values()].sort((a, b) => b.amount - a.amount);
    elements.breakdown.replaceChildren();
    if (!sorted.length) {
      elements.breakdown.innerHTML = '<div class="empty-state"><strong>Nothing to break down yet</strong>Add a spending or choose a different date range to see your category totals.</div>';
      return;
    }
    const total = sorted.reduce((sum, item) => sum + item.amount, 0);
    sorted.forEach(({ category, amount }) => {
      const row = document.createElement("div");
      row.className = "category-row";
      const top = document.createElement("div");
      top.className = "category-row-top";
      const nameWrap = document.createElement("div");
      nameWrap.className = "category-name-wrap";
      const dot = document.createElement("span");
      dot.className = "category-dot";
      dot.style.backgroundColor = category.color;
      const name = document.createElement("span");
      name.className = "category-name";
      name.textContent = category.name;
      nameWrap.append(dot, name);
      const amountWrap = document.createElement("div");
      amountWrap.className = "category-amount-wrap";
      const value = document.createElement("span");
      value.className = "category-amount";
      value.textContent = formatMoney(amount);
      const percent = document.createElement("span");
      percent.className = "category-percent";
      percent.textContent = `${Math.round((amount / total) * 100)}%`;
      amountWrap.append(value, percent);
      top.append(nameWrap, amountWrap);
      const track = document.createElement("div");
      track.className = "bar-track";
      track.setAttribute("aria-label", `${category.name}: ${Math.round((amount / total) * 100)}%`);
      const bar = document.createElement("div");
      bar.className = "category-bar";
      bar.style.width = `${(amount / total) * 100}%`;
      bar.style.backgroundColor = category.color;
      track.append(bar);
      row.append(top, track);
      elements.breakdown.append(row);
    });
  }

  function renderTransactions() {
    const expenses = filteredExpenses().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    elements.resultCount.textContent = String(expenses.length);
    elements.transactionList.replaceChildren();
    if (!expenses.length) {
      const empty = document.createElement("div");
      empty.className = "transactions-empty";
      empty.textContent = "No spendings in this date range. Add one above to get started.";
      elements.transactionList.append(empty);
      return;
    }
    expenses.forEach((expense) => {
      const category = categoryFor(expense);
      const row = document.createElement("div");
      row.className = "transaction-row";
      const main = document.createElement("div");
      main.className = "transaction-main";
      const mark = document.createElement("span");
      mark.className = "transaction-mark";
      mark.style.backgroundColor = `${category.color}20`;
      mark.style.color = category.color;
      mark.textContent = category.name === "Uncategorized" ? "•" : category.name.slice(0, 1).toUpperCase();
      const titleWrap = document.createElement("div");
      titleWrap.className = "transaction-title-wrap";
      const title = document.createElement("p");
      title.className = "transaction-title";
      title.textContent = expense.note || category.name;
      const subtitle = document.createElement("p");
      subtitle.className = "transaction-subtitle";
      subtitle.textContent = expense.note ? category.name : "Spending";
      titleWrap.append(title, subtitle);
      main.append(mark, titleWrap);
      const date = document.createElement("span");
      date.className = "transaction-date";
      date.textContent = shortDate(expense.date);
      const categoryLabel = document.createElement("span");
      categoryLabel.className = "transaction-category";
      const dot = document.createElement("span");
      dot.className = "category-dot";
      dot.style.backgroundColor = category.color;
      categoryLabel.append(dot, document.createTextNode(category.name));
      const amount = document.createElement("span");
      amount.className = "transaction-amount";
      amount.textContent = `−${formatMoney(expense.amountCents)}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete-expense";
      remove.title = "Delete spending";
      remove.setAttribute("aria-label", `Delete spending ${formatMoney(expense.amountCents)} on ${formatDate(expense.date)}`);
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 13h11l1-13M9 7V4h6v3" /></svg>';
      remove.addEventListener("click", () => deleteExpense(expense));
      row.append(main, date, categoryLabel, amount, remove);
      elements.transactionList.append(row);
    });
  }

  function renderPeriodLabel() {
    const active = document.querySelector(".preset-button.is-active");
    elements.transactionPeriod.textContent = active ? active.textContent : "Custom range";
  }

  function setRange(preset) {
    selectedPreset = preset;
    const end = new Date();
    let start;
    let startDate;
    if (preset === "7" || preset === "30") {
      start = new Date(end);
      start.setDate(start.getDate() - (Number(preset) - 1));
    } else if (preset === "all") {
      startDate = state.expenses.reduce((earliest, expense) =>
        expense.date < earliest ? expense.date : earliest, today
      );
    } else {
      start = new Date(end.getFullYear(), end.getMonth(), 1);
      selectedPreset = "month";
    }
    elements.dateFrom.value = startDate || toISODate(start);
    elements.dateTo.value = toISODate(end);
    document.querySelectorAll(".preset-button").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.range === selectedPreset);
    });
    elements.dateError.hidden = true;
    render();
  }

  function setCustomRange() {
    document.querySelectorAll(".preset-button").forEach((button) => button.classList.remove("is-active"));
    selectedPreset = "custom";
    if (!elements.dateFrom.value || !elements.dateTo.value || elements.dateFrom.value > elements.dateTo.value) {
      elements.dateError.textContent = "Choose a start date that is on or before the end date.";
      elements.dateError.hidden = false;
      return;
    }
    elements.dateError.hidden = true;
    render();
  }

  function addExpense(event) {
    event.preventDefault();
    const amount = Number(elements.amount.value);
    const cents = Math.round(amount * 100);
    const categoryId = elements.categorySelect.value;
    const date = elements.expenseDate.value;
    let valid = true;
    elements.amountError.hidden = true;
    elements.categoryError.hidden = true;
    if (!Number.isFinite(amount) || !Number.isSafeInteger(cents) || cents < 1) {
      elements.amountError.textContent = "Enter an amount greater than $0.00.";
      elements.amountError.hidden = false;
      valid = false;
    }
    if (!state.categories.some((category) => category.id === categoryId)) {
      elements.categoryError.textContent = "Choose a category before saving.";
      elements.categoryError.hidden = false;
      valid = false;
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) valid = false;
    if (!valid) return;
    state.expenses.push({
      id: createId(),
      amountCents: cents,
      categoryId,
      date,
      note: elements.expenseNote.value.trim(),
      createdAt: Date.now()
    });
    saveState();
    elements.expenseForm.reset();
    elements.expenseDate.value = today;
    render();
    showToast("Spending added");
  }

  function addCategory(event) {
    event.preventDefault();
    const name = elements.newCategory.value.trim();
    elements.newCategoryError.hidden = true;
    if (!name) {
      elements.newCategoryError.textContent = "Enter a category name.";
      elements.newCategoryError.hidden = false;
      return;
    }
    if (state.categories.some((category) => category.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      elements.newCategoryError.textContent = "That category already exists.";
      elements.newCategoryError.hidden = false;
      return;
    }
    const color = CATEGORY_COLORS[state.categories.length % CATEGORY_COLORS.length];
    state.categories.push({ id: createId(), name, color });
    saveState();
    elements.categoryForm.reset();
    render();
    showToast(`${name} category added`);
  }

  function deleteCategory(category) {
    const assigned = state.expenses.filter((expense) => expense.categoryId === category.id).length;
    const consequence = assigned
      ? ` ${assigned} ${assigned === 1 ? "spending will" : "spendings will"} remain in your history as “Uncategorized.”`
      : "";
    if (!window.confirm(`Delete “${category.name}”?${consequence}`)) return;
    state.categories = state.categories.filter((item) => item.id !== category.id);
    state.expenses = state.expenses.map((expense) =>
      expense.categoryId === category.id ? { ...expense, categoryId: null } : expense
    );
    saveState();
    render();
    showToast(`${category.name} category deleted`);
  }

  function deleteExpense(expense) {
    if (!window.confirm(`Delete this ${formatMoney(expense.amountCents)} spending?`)) return;
    state.expenses = state.expenses.filter((item) => item.id !== expense.id);
    saveState();
    render();
    showToast("Spending deleted");
  }

  function createId() {
    return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elements.toast.classList.remove("is-visible"), 2400);
  }

  $("#today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase();
  elements.expenseDate.value = today;
  setRange("month");
  elements.expenseForm.addEventListener("submit", addExpense);
  elements.categoryForm.addEventListener("submit", addCategory);
  elements.dateFrom.addEventListener("change", setCustomRange);
  elements.dateTo.addEventListener("change", setCustomRange);
  document.querySelectorAll(".preset-button").forEach((button) =>
    button.addEventListener("click", () => setRange(button.dataset.range))
  );
  $("#manage-categories").addEventListener("click", () => elements.categoryDialog.showModal());
  $("#add-category-shortcut").addEventListener("click", () => {
    elements.categoryDialog.showModal();
    elements.newCategory.focus();
  });
  document.querySelector(".dialog-close").addEventListener("click", () => elements.categoryDialog.close());
  elements.categoryDialog.addEventListener("click", (event) => {
    if (event.target === elements.categoryDialog) elements.categoryDialog.close();
  });
})();
