import { emptyMessage } from "./utils.mjs";

export function createTaskManager({
  request,
  endpoint,
  getToken,
  dateKey,
  escapeHTML,
  formatDate,
  isOverdue,
  priorityRank,
  renderDashboard,
  renderRelatedViews,
  showToast,
  requestConfirmation,
  $,
  documentRef = document
}) {
  let tasks = [];
  let currentFilter = "all";
  let currentCategory = "";
  let loadError = "";
  let draggedTaskId = null;

  function updateLoadStatus(isLoading) {
    const indicator = $("appLoadingIndicator");
    const status = $("taskDataStatus");
    const content = documentRef.querySelector(".content");
    indicator?.classList.toggle("hidden", !isLoading);
    content?.setAttribute("aria-busy", String(isLoading));
    documentRef.querySelectorAll(".task-list, .mini-chart").forEach(list => {
      list.setAttribute("aria-busy", String(isLoading));
    });

    if (status) {
      status.classList.toggle("hidden", !loadError);
      const message = $("taskDataMessage");
      if (message) {
        message.textContent = loadError
          ? `Tasks could not be refreshed: ${loadError}`
          : "";
      }
    }
  }

  function taskHTML(task, showSubtasks = true) {
    const tags = (task.tags || [])
      .map(tag => `<span>#${escapeHTML(tag)}</span>`)
      .join("");
    const subtasks = task.subtasks || [];
    const completedSubtasks = subtasks.filter(item => item.completed).length;

    return `
      <div class="task-row ${task.completed ? "completed" : ""}"
           data-task-id="${escapeHTML(task.id)}"
           draggable="${!task.archived}">
        <input class="task-check"
               type="checkbox"
               ${task.completed ? "checked" : ""}
               data-action="complete"
               data-id="${escapeHTML(task.id)}"
               aria-label="${task.completed ? "Mark" : "Complete"} ${escapeHTML(task.title)}">
        <div class="task-main">
          <div class="task-title">${escapeHTML(task.title)}</div>
          <div class="task-meta">
            <span class="priority ${escapeHTML(task.priority)}">${escapeHTML(task.priority)}</span>
            <span class="task-category">${escapeHTML(task.category || "Other")}</span>
            <span class="task-deadline ${isOverdue(task) ? "is-overdue" : ""}">
              ${task.daily ? "↻ Daily" : "◷ " + formatDate(task.date)}
            </span>
            ${tags}
            ${subtasks.length
              ? `<span>☷ ${completedSubtasks}/${subtasks.length} subtasks</span>`
              : ""}
          </div>
          ${showSubtasks && subtasks.length ? `
            <div class="subtask-list">
              ${subtasks.map((subtask, index) => `
                <label class="subtask-item">
                  <input type="checkbox"
                         data-action="subtask"
                         data-id="${escapeHTML(task.id)}"
                         data-index="${index}"
                         ${subtask.completed ? "checked" : ""}>
                  <span>${escapeHTML(subtask.title)}</span>
                </label>
              `).join("")}
            </div>
          ` : ""}
        </div>
        <div class="task-actions">
          ${task.archived
            ? `<button class="small-action" data-action="restore" data-id="${escapeHTML(task.id)}" title="Restore" aria-label="Restore ${escapeHTML(task.title)}">↶</button>`
            : `
              <button class="small-action" data-action="edit" data-id="${escapeHTML(task.id)}" title="Edit" aria-label="Edit ${escapeHTML(task.title)}">✎</button>
              <button class="small-action" data-action="archive" data-id="${escapeHTML(task.id)}" title="Archive" aria-label="Archive ${escapeHTML(task.title)}">▤</button>
            `
          }
          <button class="small-action" data-action="delete" data-id="${escapeHTML(task.id)}" title="Delete" aria-label="Delete ${escapeHTML(task.title)}">×</button>
        </div>
      </div>
    `;
  }

  function renderTasks() {
    let list = tasks.filter(task => !task.archived);
    if (currentCategory) {
      list = list.filter(task => task.category === currentCategory);
    }

    const search = $("globalSearch").value.trim().toLowerCase();
    if (search) {
      list = list.filter(task =>
        task.title.toLowerCase().includes(search) ||
        (task.tags || []).some(tag => tag.toLowerCase().includes(search)) ||
        (task.category || "").toLowerCase().includes(search)
      );
    }

    if (currentFilter === "pending") list = list.filter(task => !task.completed);
    if (currentFilter === "completed") list = list.filter(task => task.completed);
    const sort = $("sortTasks").value;
    if (sort === "deadline") {
      list.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    } else if (sort === "priority") {
      list.sort((a, b) => priorityRank(b.priority) - priorityRank(a.priority));
    } else {
      list.sort((a, b) =>
        (a.order ?? 0) - (b.order ?? 0) ||
        new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      );
    }

    $("allTasks").innerHTML = list.length
      ? list.map(task => taskHTML(task)).join("")
      : emptyMessage("No tasks found. Create a task to get started.");
    documentRef.querySelectorAll(".filter-tab").forEach(button => {
      button.classList.toggle("active", button.dataset.filter === currentFilter);
    });
  }

  function renderArchive() {
    const archived = tasks.filter(task => task.archived);
    $("archivedTasks").innerHTML = archived.length
      ? archived.map(task => taskHTML(task)).join("")
      : emptyMessage("Your archive is empty.");
  }

  function renderAll() {
    renderDashboard();
    renderTasks();
    renderArchive();
    renderRelatedViews();
  }

  async function load() {
    if (!getToken()) {
      tasks = [];
      loadError = "";
      updateLoadStatus(false);
      renderAll();
      return;
    }

    updateLoadStatus(true);
    try {
      const loadedTasks = await request(endpoint);
      if (!Array.isArray(loadedTasks)) {
        throw new Error("The server returned an unexpected task response.");
      }
      tasks = loadedTasks;
      loadError = "";
      renderAll();
    } catch (error) {
      loadError = error.message || "Unable to load your tasks.";
      renderAll();
      showToast(loadError, "error");
      console.error("Task loading failed:", error);
    } finally {
      updateLoadStatus(false);
    }
  }

  function openForm(task = null) {
    $("taskFormPanel").classList.remove("hidden");
    $("formTitle").textContent = task ? "Edit task" : "Create a new task";
    $("editTaskId").value = task?.id || "";
    $("taskTitle").value = task?.title || "";
    $("taskPriority").value = task?.priority || "Medium";
    $("taskCategory").value = task?.category || "College";
    $("taskDate").value = task?.date || "";
    $("taskTags").value = (task?.tags || []).join(", ");
    $("taskDaily").checked = !!task?.daily;
    $("taskSubtasks").value = (task?.subtasks || [])
      .map(item => item.title)
      .join("\n");
    $("taskFormPanel").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closeForm() {
    $("taskFormPanel").classList.add("hidden");
    $("taskForm").reset();
    $("editTaskId").value = "";
  }

  async function save(event) {
    event.preventDefault();
    const title = $("taskTitle").value.trim();
    const daily = $("taskDaily").checked;
    const date = $("taskDate").value;
    if (!title) return showToast("Please enter a task title.", "error");
    if (!daily && !date) {
      return showToast("Choose a deadline or mark it as daily.", "error");
    }

    const subtasks = $("taskSubtasks").value
      .split("\n")
      .map(item => item.trim())
      .filter(Boolean)
      .map(title => ({ title, completed: false }));
    const payload = {
      title,
      priority: $("taskPriority").value,
      category: $("taskCategory").value,
      date: daily ? "" : date,
      daily,
      tags: $("taskTags").value.split(",").map(tag => tag.trim()).filter(Boolean),
      subtasks
    };
    const id = $("editTaskId").value;

    try {
      if (id) {
        const existing = tasks.find(task => task.id === id);
        payload.completed = existing?.completed || false;
        payload.completedOn = existing?.completedOn || null;
        payload.archived = existing?.archived || false;
        payload.order = existing?.order ?? 0;
        await request(`${endpoint}/${id}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
        showToast("Task updated successfully.");
      } else {
        await request(endpoint, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        showToast("Task created successfully.");
      }
      closeForm();
      await load();
    } catch (error) {
      showToast(error.message, "error");
    }
  }

  async function update(id, updates, message = "Task updated.") {
    const task = tasks.find(item => item.id === id);
    if (!task) return;
    try {
      await request(`${endpoint}/${id}`, {
        method: "PUT",
        body: JSON.stringify({ ...task, ...updates })
      });
      await load();
      if (message) showToast(message);
    } catch (error) {
      showToast(error.message, "error");
    }
  }

  async function remove(id) {
    const confirmed = await requestConfirmation(
      "Delete this task?",
      "This task will be permanently deleted. This action cannot be undone.",
      "Delete task"
    );
    if (!confirmed) return;

    try {
      await request(`${endpoint}/${id}`, { method: "DELETE" });
      await load();
      showToast("Task deleted.");
    } catch (error) {
      showToast(error.message, "error");
    }
  }

  async function handleAction(event) {
    const target = event.target;
    const action = target.dataset.action;
    const id = target.dataset.id;
    if (!action || !id) return;
    const task = tasks.find(item => item.id === id);
    if (!task) return;

    if (action === "complete") {
      const completed = target.checked;
      await update(id, {
        completed,
        completedOn: completed ? new Date().toISOString() : null
      }, completed ? "Task completed!" : "Task marked as pending.");
    } else if (action === "edit") {
      openForm(task);
    } else if (action === "archive") {
      await update(id, { archived: true }, "Task archived.");
    } else if (action === "restore") {
      await update(id, { archived: false }, "Task restored.");
    } else if (action === "delete") {
      await remove(id);
    } else if (action === "subtask") {
      const subtasks = [...(task.subtasks || [])];
      const index = Number(target.dataset.index);
      if (!Number.isInteger(index) || !subtasks[index]) return;
      subtasks[index] = { ...subtasks[index], completed: target.checked };
      await update(id, { subtasks }, "Subtask updated.");
    }
  }

  async function persistOrder(visibleTaskIds) {
    try {
      await Promise.all(visibleTaskIds.map((id, order) => {
        const task = tasks.find(item => item.id === id);
        return request(`${endpoint}/${id}`, {
          method: "PUT",
          body: JSON.stringify({ ...task, order })
        });
      }));
      await load();
      showToast("Task order updated.");
    } catch (error) {
      showToast("Could not reorder tasks.", "error");
    }
  }

  function bindInteractions() {
    [
      "allTasks",
      "recentTasks",
      "todayFocus",
      "selectedDateTasks",
      "archivedTasks"
    ].forEach(id => {
      $(id).addEventListener("change", event => {
        if (event.target.matches('input[type="checkbox"][data-action]')) {
          handleAction(event);
        }
      });
      $(id).addEventListener("click", event => {
        if (event.target.matches("button[data-action]")) handleAction(event);
      });
    });

    documentRef.querySelectorAll(".task-list").forEach(list => {
      list.addEventListener("dragstart", event => {
        const row = event.target.closest(".task-row");
        if (!row) return;
        draggedTaskId = row.dataset.taskId;
        row.classList.add("dragging");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", draggedTaskId);
      });

      list.addEventListener("dragover", event => {
        const row = event.target.closest(".task-row");
        if (!row || !draggedTaskId || row.dataset.taskId === draggedTaskId) return;
        event.preventDefault();
        row.classList.add("drag-over");
      });

      list.addEventListener("dragleave", event => {
        event.target.closest(".task-row")?.classList.remove("drag-over");
      });

      list.addEventListener("drop", async event => {
        const targetRow = event.target.closest(".task-row");
        if (!targetRow || !draggedTaskId) return;
        event.preventDefault();
        const targetId = targetRow.dataset.taskId;
        if (targetId === draggedTaskId) return;
        const visible = [...list.querySelectorAll(".task-row")]
          .map(row => row.dataset.taskId);
        const from = visible.indexOf(draggedTaskId);
        const to = visible.indexOf(targetId);
        if (from < 0 || to < 0) return;
        visible.splice(to, 0, visible.splice(from, 1)[0]);
        await persistOrder(visible);
      });

      list.addEventListener("dragend", () => {
        draggedTaskId = null;
        list.querySelectorAll(".task-row").forEach(row => {
          row.classList.remove("dragging", "drag-over");
        });
      });
    });
  }

  function clear() {
    tasks = [];
    loadError = "";
    updateLoadStatus(false);
  }

  return {
    getTasks: () => tasks,
    getTask: id => tasks.find(task => task.id === id),
    clear,
    load,
    renderAll,
    renderTasks,
    renderArchive,
    taskHTML,
    emptyMessage,
    openForm,
    closeForm,
    save,
    update,
    delete: remove,
    handleAction,
    bindInteractions,
    persistOrder,
    setFilter: filter => { currentFilter = filter; },
    setCategory: category => {
      currentCategory = category;
      const categoryFilter = $("taskCategoryFilter");
      if (categoryFilter) categoryFilter.value = category;
    },
    updateLoadStatus
  };
}
