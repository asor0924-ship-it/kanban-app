(() => {
  "use strict";

  const STORAGE_KEY = "minimal_todo_tasks_v1";
  const STATUSES = ["todo", "process", "done"];
  const CATEGORY_LABELS = {
    work: "工作",
    life: "生活",
  };
  const PRIORITIES = ["high", "medium", "low"];
  const PRIORITY_LABELS = {
    high: "High",
    medium: "Medium",
    low: "Low",
  };
  const PRIORITY_ORDER = {
    high: 0,
    medium: 1,
    low: 2,
  };

  /** @type {Array<{id: string, text: string, assignee: string, category: "work" | "life", priority: "high" | "medium" | "low", status: "todo" | "process" | "done", createdAt: number}>} */
  let tasks = [];
  /** @type {"all" | "work" | "life"} */
  let currentFilter = "all";
  /** @type {string | null} */
  let draggedTaskId = null;

  // DOM 參照
  const todayDateEl = document.getElementById("today-date");
  const totalBadgeEl = document.getElementById("total-badge");
  const taskFormEl = document.getElementById("task-form");
  const taskInputEl = document.getElementById("task-input");
  const taskAssigneeEl = document.getElementById("task-assignee");
  const taskPriorityEl = document.getElementById("task-priority");
  const pendingCountEl = document.getElementById("pending-count");
  const clearCompletedBtn = document.getElementById("clear-completed-btn");
  const filterTabEls = Array.from(document.querySelectorAll(".filter-tab"));
  const columnEls = Array.from(document.querySelectorAll(".board-column"));

  const listEls = {};
  const countEls = {};
  for (const status of STATUSES) {
    listEls[status] = document.querySelector(`[data-list-for="${status}"]`);
    countEls[status] = document.querySelector(`[data-count-for="${status}"]`);
  }

  function formatToday() {
    const now = new Date();
    try {
      return new Intl.DateTimeFormat("zh-Hant", {
        year: "numeric",
        month: "long",
        day: "numeric",
        weekday: "short",
      }).format(now);
    } catch {
      return now.toLocaleDateString();
    }
  }

  function generateId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function normalizeStatus(item) {
    if (item && STATUSES.includes(item.status)) {
      return item.status;
    }
    // 舊版資料自動遷移：completed boolean -> status
    if (item && item.completed === true) {
      return "done";
    }
    return "todo";
  }

  function normalizePriority(value) {
    if (typeof value === "string" && PRIORITIES.includes(value)) {
      return value;
    }
    return "medium";
  }

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.text === "string" &&
            (item.category === "work" || item.category === "life")
        )
        .map((item) => ({
          id: item.id,
          text: item.text,
          assignee: typeof item.assignee === "string" ? item.assignee : "",
          category: item.category,
          priority: normalizePriority(item.priority),
          status: normalizeStatus(item),
          createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
        }));
    } catch {
      return [];
    }
  }

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // 無痕模式或儲存空間已滿時靜默略過，避免中斷操作
    }
  }

  function addTask(text, category, assignee, priority) {
    const trimmedText = text.trim();
    if (!trimmedText) {
      taskInputEl.focus();
      return false;
    }

    const validCategory = category === "life" ? "life" : "work";
    const validPriority = normalizePriority(priority);
    const trimmedAssignee = (assignee || "").trim();

    tasks.unshift({
      id: generateId(),
      text: trimmedText,
      assignee: trimmedAssignee,
      category: validCategory,
      priority: validPriority,
      status: "todo",
      createdAt: Date.now(),
    });

    saveTasks();
    render();
    return true;
  }

  function moveTask(id, nextStatus) {
    if (!STATUSES.includes(nextStatus)) return;
    const index = tasks.findIndex((task) => task.id === id);
    if (index === -1) return;

    const target = tasks[index];
    if (target.status === nextStatus) return;

    target.status = nextStatus;
    // 移動後置於新欄位頂部
    tasks.splice(index, 1);
    tasks.unshift(target);

    saveTasks();
    render();
  }

  function deleteTask(id) {
    const next = tasks.filter((task) => task.id !== id);
    if (next.length === tasks.length) return;
    tasks = next;
    saveTasks();
    render();
  }

  function clearDone() {
    const hasDone = tasks.some((task) => task.status === "done");
    if (!hasDone) return;
    tasks = tasks.filter((task) => task.status !== "done");
    saveTasks();
    render();
  }

  function setFilter(filter) {
    if (filter !== "all" && filter !== "work" && filter !== "life") return;
    currentFilter = filter;
    render();
  }

  function getFilteredTasks() {
    if (currentFilter === "all") return tasks;
    return tasks.filter((task) => task.category === currentFilter);
  }

  function clearDragHighlights() {
    for (const column of columnEls) {
      column.classList.remove("is-drag-over");
    }
  }

  function createTaskCard(task) {
    const card = document.createElement("article");
    card.className = task.status === "done" ? "task-card is-done" : "task-card";
    card.dataset.id = task.id;
    card.draggable = true;

    card.addEventListener("dragstart", (event) => {
      draggedTaskId = task.id;
      card.classList.add("is-dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task.id);
      }
    });

    card.addEventListener("dragend", () => {
      draggedTaskId = null;
      card.classList.remove("is-dragging");
      clearDragHighlights();
    });

    const content = document.createElement("div");
    content.className = "task-content";

    const textEl = document.createElement("span");
    textEl.className = "task-text";
    textEl.textContent = task.text;
    content.appendChild(textEl);

    const meta = document.createElement("div");
    meta.className = "task-meta";

    const badge = document.createElement("span");
    badge.className = `category-badge ${task.category}`;
    badge.textContent = CATEGORY_LABELS[task.category];
    meta.appendChild(badge);

    const priorityBadge = document.createElement("span");
    priorityBadge.className = `priority-badge ${task.priority}`;
    priorityBadge.textContent = PRIORITY_LABELS[task.priority];
    meta.appendChild(priorityBadge);

    if (task.assignee) {
      const assigneeEl = document.createElement("span");
      assigneeEl.className = "assignee-tag";
      assigneeEl.textContent = `負責人：${task.assignee}`;
      meta.appendChild(assigneeEl);
    }

    content.appendChild(meta);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete-btn";
    deleteBtn.setAttribute("aria-label", `刪除「${task.text}」`);
    deleteBtn.title = "刪除";
    deleteBtn.textContent = "×";
    deleteBtn.addEventListener("click", () => deleteTask(task.id));

    card.appendChild(content);
    card.appendChild(deleteBtn);

    return card;
  }

  function render() {
    // 更新篩選頁籤樣式
    for (const tab of filterTabEls) {
      const isActive = tab.dataset.filter === currentFilter;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
    }

    const visibleTasks = getFilteredTasks();
    const totalPending = tasks.filter((task) => task.status !== "done").length;
    const visiblePending = visibleTasks.filter((task) => task.status !== "done").length;
    const doneCount = tasks.length - totalPending;

    totalBadgeEl.textContent = `${totalPending} 項待辦`;
    pendingCountEl.textContent = `剩餘 ${visiblePending} 項未完成`;
    clearCompletedBtn.disabled = doneCount === 0;
    clearCompletedBtn.textContent =
      doneCount > 0 ? `清除已完成（${doneCount}）` : "清除已完成";

    // 分欄渲染任務卡片
    for (const status of STATUSES) {
      const listEl = listEls[status];
      const countEl = countEls[status];
      if (!listEl || !countEl) continue;

      const columnTasks = visibleTasks
        .filter((task) => task.status === status)
        .sort((a, b) => {
          const priorityDiff =
            (PRIORITY_ORDER[a.priority] ?? PRIORITY_ORDER.medium) -
            (PRIORITY_ORDER[b.priority] ?? PRIORITY_ORDER.medium);
          if (priorityDiff !== 0) return priorityDiff;
          return b.createdAt - a.createdAt;
        });
      countEl.textContent = String(columnTasks.length);
      listEl.textContent = "";

      if (columnTasks.length === 0) {
        const emptyEl = document.createElement("p");
        emptyEl.className = "column-empty";
        emptyEl.textContent = "拖曳卡片到此處";
        listEl.appendChild(emptyEl);
      } else {
        const fragment = document.createDocumentFragment();
        for (const task of columnTasks) {
          fragment.appendChild(createTaskCard(task));
        }
        listEl.appendChild(fragment);
      }
    }
  }

  // 綁定欄位拖曳放置事件
  for (const column of columnEls) {
    column.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }
      column.classList.add("is-drag-over");
    });

    column.addEventListener("dragleave", (event) => {
      if (!column.contains(event.relatedTarget)) {
        column.classList.remove("is-drag-over");
      }
    });

    column.addEventListener("drop", (event) => {
      event.preventDefault();
      column.classList.remove("is-drag-over");
      const targetStatus = column.dataset.status;
      const transferId = event.dataTransfer ? event.dataTransfer.getData("text/plain") : "";
      const taskId = transferId || draggedTaskId;
      if (taskId && targetStatus) {
        moveTask(taskId, targetStatus);
      }
      draggedTaskId = null;
    });
  }

  // 表單與按鈕事件綁定
  taskFormEl.addEventListener("submit", (event) => {
    event.preventDefault();
    const selectedCategory = taskFormEl.querySelector('input[name="category"]:checked');
    const category = selectedCategory ? selectedCategory.value : "work";

    const added = addTask(
      taskInputEl.value,
      category,
      taskAssigneeEl.value,
      taskPriorityEl ? taskPriorityEl.value : "medium"
    );
    if (added) {
      taskInputEl.value = "";
      taskAssigneeEl.value = "";
      if (taskPriorityEl) taskPriorityEl.value = "medium";
      taskInputEl.focus();
    }
  });

  for (const tab of filterTabEls) {
    tab.addEventListener("click", () => {
      setFilter(tab.dataset.filter);
    });
  }

  clearCompletedBtn.addEventListener("click", clearDone);

  // 初始化
  todayDateEl.textContent = formatToday();
  tasks = loadTasks();
  render();
})();
