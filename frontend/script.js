const API = "https://omprakash-1.onrender.com/api/tasks";
const AUTH_API = "https://omprakash-1.onrender.com/api/auth";

let tasks = [];
let currentFilter = "all";
let currentCategory = "";
let currentPage = "dashboard";
let calendarDate = new Date();
let selectedDate = dateKey(new Date());
let draggedTaskId = null;

let authToken = localStorage.getItem("taskflow-token") || "";
let currentUser = null;

const $ = id => document.getElementById(id);

async function request(url = API, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || "Request failed");
  }

  if (response.status === 204) return null;
  return response.json();
}

async function authRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Authentication failed.");
  }

  return data;
}

function dateKey(date) {
  const d = new Date(date);

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showToast(message, type = "success") {
  const toast = $("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.remove("error", "success");
  toast.classList.add(type);
  toast.classList.add("show");

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.classList.remove("show", "error", "success");
  }, 2600);
}

function formatDate(value) {
  if (!value) return "No deadline";

  return new Date(value + "T00:00:00").toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function isOverdue(task) {
  return task.date && !task.completed && task.date < dateKey(new Date());
}

function priorityRank(priority) {
  return ({ High: 3, Medium: 2, Low: 1 })[priority] || 0;
}

async function loadTasks() {
  if (!authToken) {
    tasks = [];
    renderAll();
    return;
  }

  try {
    tasks = await request();
    renderAll();
  } catch (error) {
    showToast(
      error.message || "Cannot connect to server. Check the backend terminal.",
      "error"
    );
    console.error(error);
  }
}

function showPage(page) {
  currentPage = page;

  document.querySelectorAll(".page").forEach(section => {
    section.classList.remove("active");
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.remove("active");
  });

  $(`page-${page}`)?.classList.add("active");

  document.querySelector(`.nav-item[data-page="${page}"]`)
    ?.classList.add("active");

  const names = {
    dashboard: "Dashboard",
    tasks: "My Tasks",
    calendar: "Calendar",
    notifications: "Notifications",
    analytics: "Analytics",
    archive: "Archive"
  };

  $("pageName").textContent = names[page] || "Dashboard";

  $("sidebar").classList.remove("open");

  if (page === "calendar") renderCalendar();
  if (page === "notifications") renderNotifications();
  if (page === "analytics") renderAnalytics();
  if (page === "tasks") renderTasks();
  if (page === "archive") renderArchive();
}

function renderAll() {
  renderDashboard();
  renderTasks();
  renderCalendar();
  renderNotifications();
  renderAnalytics();
  renderArchive();
  updateNotificationCount();
}

function renderDashboard() {
  const active = tasks.filter(task => !task.archived);
  const completed = active.filter(task => task.completed);
  const pending = active.filter(task => !task.completed);
  const overdue = pending.filter(isOverdue);

  $("totalTasks").textContent = active.length;
  $("completedTasks").textContent = completed.length;
  $("pendingTasks").textContent = pending.length;
  $("overdueTasks").textContent = overdue.length;

  const percent = active.length
    ? Math.round(completed.length / active.length * 100)
    : 0;

  $("progressPercent").textContent = `${percent}%`;

  $("progressRing").style.background =
    `conic-gradient(var(--gold) ${percent * 3.6}deg, var(--surface-3) 0deg)`;

  $("ringCompleted").textContent = completed.length;
  $("ringRemaining").textContent = pending.length;

  const now = new Date();

  $("todayDate").textContent = now.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });

  $("todayPill").textContent = now.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });

  const recent = [...active]
    .sort((a, b) =>
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    )
    .slice(0, 5);

  $("recentTasks").innerHTML = recent.length
    ? recent.map(task => taskHTML(task, false)).join("")
    : emptyMessage("No tasks yet. Create your first task in My Tasks.");

  const today = dateKey(new Date());

  const focus = active.filter(task =>
    !task.completed && (task.date === today || task.daily)
  );

  $("todayFocus").innerHTML = focus.length
    ? focus.map(task => taskHTML(task, false)).join("")
    : emptyMessage("No tasks scheduled for today.");

  renderDashboardWeekly();
}

function renderDashboardWeekly() {
  const counts = weeklyCounts();
  const max = Math.max(1, ...counts.map(item => item.count));

  $("dashboardWeeklyChart").innerHTML = counts.map(item => `
    <div class="mini-bar-wrap">
      <div class="mini-bar"
           style="height:${Math.max(3, item.count / max * 105)}px"
           title="${item.count} completed"></div>
      <small>${item.label}</small>
    </div>
  `).join("");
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
             aria-label="Complete task">

      <div class="task-main">
        <div class="task-title">${escapeHTML(task.title)}</div>

        <div class="task-meta">
          <span class="priority ${escapeHTML(task.priority)}">
            ${escapeHTML(task.priority)}
          </span>

          <span>${escapeHTML(task.category || "Other")}</span>

          <span>
            ${task.daily ? "↻ Daily" : "◷ " + formatDate(task.date)}
          </span>

          ${tags}

          ${subtasks.length
            ? `<span>☷ ${completedSubtasks}/${subtasks.length} subtasks</span>`
            : ""}

          ${isOverdue(task)
            ? `<span style="color:var(--red)">Overdue</span>`
            : ""}
        </div>

        ${showSubtasks && subtasks.length ? `
          <div class="subtask-list">
            ${subtasks.map((sub, index) => `
              <label class="subtask-item">
                <input type="checkbox"
                       data-action="subtask"
                       data-id="${escapeHTML(task.id)}"
                       data-index="${index}"
                       ${sub.completed ? "checked" : ""}>
                <span>${escapeHTML(sub.title)}</span>
              </label>
            `).join("")}
          </div>
        ` : ""}
      </div>

      <div class="task-actions">
        ${task.archived
          ? `
            <button class="small-action"
                    data-action="restore"
                    data-id="${escapeHTML(task.id)}"
                    title="Restore">↶</button>
          `
          : `
            <button class="small-action"
                    data-action="edit"
                    data-id="${escapeHTML(task.id)}"
                    title="Edit">✎</button>

            <button class="small-action"
                    data-action="archive"
                    data-id="${escapeHTML(task.id)}"
                    title="Archive">▤</button>
          `
        }

        <button class="small-action"
                data-action="delete"
                data-id="${escapeHTML(task.id)}"
                title="Delete">×</button>
      </div>
    </div>
  `;
}

function emptyMessage(message) {
  return `<div class="empty-state">${escapeHTML(message)}</div>`;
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
      (task.tags || []).some(tag =>
        tag.toLowerCase().includes(search)
      ) ||
      (task.category || "").toLowerCase().includes(search)
    );
  }

  if (currentFilter === "pending") {
    list = list.filter(task => !task.completed);
  }

  if (currentFilter === "completed") {
    list = list.filter(task => task.completed);
  }

  const sort = $("sortTasks").value;

  if (sort === "deadline") {
    list.sort((a, b) =>
      (a.date || "9999").localeCompare(b.date || "9999")
    );
  } else if (sort === "priority") {
    list.sort((a, b) =>
      priorityRank(b.priority) - priorityRank(a.priority)
    );
  } else {
    list.sort((a, b) =>
      (a.order ?? 0) - (b.order ?? 0) ||
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
  }

  $("allTasks").innerHTML = list.length
    ? list.map(task => taskHTML(task)).join("")
    : emptyMessage("No tasks found. Create a task to get started.");

  document.querySelectorAll(".filter-tab").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.filter === currentFilter
    );
  });
}

function renderArchive() {
  const archived = tasks.filter(task => task.archived);

  $("archivedTasks").innerHTML = archived.length
    ? archived.map(task => taskHTML(task)).join("")
    : emptyMessage("Your archive is empty.");
}

function openTaskForm(task = null) {
  $("taskFormPanel").classList.remove("hidden");

  $("formTitle").textContent = task
    ? "Edit task"
    : "Create a new task";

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

  $("taskFormPanel").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function closeTaskForm() {
  $("taskFormPanel").classList.add("hidden");
  $("taskForm").reset();
  $("editTaskId").value = "";
}

async function saveTask(event) {
  event.preventDefault();

  const title = $("taskTitle").value.trim();
  const daily = $("taskDaily").checked;
  const date = $("taskDate").value;

  if (!title) {
    return showToast("Please enter a task title.", "error");
  }

  if (!daily && !date) {
    return showToast(
      "Choose a deadline or mark it as daily.",
      "error"
    );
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
    tags: $("taskTags").value
      .split(",")
      .map(tag => tag.trim())
      .filter(Boolean),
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

      await request(`${API}/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });

      showToast("Task updated successfully.");
    } else {
      await request(API, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      showToast("Task created successfully.");
    }

    closeTaskForm();
    await loadTasks();

  } catch (error) {
    showToast(error.message, "error");
  }
}

async function updateTask(id, updates, message = "Task updated.") {
  const task = tasks.find(item => item.id === id);
  if (!task) return;

  try {
    await request(`${API}/${id}`, {
      method: "PUT",
      body: JSON.stringify({ ...task, ...updates })
    });

    await loadTasks();

    if (message) showToast(message);

  } catch (error) {
    showToast(error.message, "error");
  }
}

async function deleteTask(id) {
  if (!confirm("Delete this task permanently?")) return;

  try {
    await request(`${API}/${id}`, {
      method: "DELETE"
    });

    await loadTasks();
    showToast("Task deleted.");

  } catch (error) {
    showToast(error.message, "error");
  }
}

async function handleTaskAction(event) {
  const target = event.target;
  const action = target.dataset.action;
  const id = target.dataset.id;

  if (!action || !id) return;

  const task = tasks.find(item => item.id === id);
  if (!task) return;

  if (action === "complete") {
    const completed = target.checked;

    await updateTask(id, {
      completed,
      completedOn: completed ? new Date().toISOString() : null
    }, completed
      ? "Task completed!"
      : "Task marked as pending."
    );
  }

  if (action === "edit") {
    openTaskForm(task);
  }

  if (action === "archive") {
    await updateTask(id, {
      archived: true
    }, "Task archived.");
  }

  if (action === "restore") {
    await updateTask(id, {
      archived: false
    }, "Task restored.");
  }

  if (action === "delete") {
    await deleteTask(id);
  }

  if (action === "subtask") {
    const subtasks = [...(task.subtasks || [])];
    const index = Number(target.dataset.index);

    subtasks[index] = {
      ...subtasks[index],
      completed: target.checked
    };

    await updateTask(id, {
      subtasks
    }, "Subtask updated.");
  }
}

function setSession(token, user) {
  authToken = token || "";
  currentUser = user || null;

  if (authToken) {
    localStorage.setItem("taskflow-token", authToken);
  } else {
    localStorage.removeItem("taskflow-token");
  }

  updateProfile();
}

function updateProfile() {
  if (!$("profileName")) return;

  $("profileName").textContent =
    currentUser?.name || "My Workspace";

  $("profileEmail").textContent =
    currentUser?.email || "Personal account";

  $("profileAvatar").textContent = currentUser?.name
    ? currentUser.name.slice(0, 2).toUpperCase()
    : "TF";

  $("logoutButton").classList.toggle("hidden", !currentUser);
  $("sidebarLogout")?.classList.toggle("hidden", !currentUser);
}

function openAuth(mode = "login") {
  clearAuthError();
  $("authOverlay").classList.remove("hidden");
  switchAuthTab(mode);
}

function closeAuth() {
  clearAuthError();
  $("authOverlay").classList.add("hidden");
}

function switchAuthTab(mode) {
  clearAuthError();

  document.querySelectorAll(".auth-tab").forEach(tab => {
    tab.classList.toggle(
      "active",
      tab.dataset.authTab === mode
    );
  });

  $("loginForm").classList.toggle("hidden", mode !== "login");
  $("registerForm").classList.toggle("hidden", mode !== "register");

  $("logoutButton").classList.toggle("hidden", !currentUser);
  $("sidebarLogout")?.classList.toggle("hidden", !currentUser);
}

/*
  Accept valid email addresses from any domain.
  Examples:
  name@gmail.com
  name@outlook.com
  name@yahoo.com
  name@college.edu
*/
function isValidEmail(email) {
  const cleanEmail = String(email || "").trim();

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
}

async function submitLogin(event) {
  event.preventDefault();

  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  if (!isValidEmail(email)) {
    showAuthError("Please enter a valid email address.");
    $("loginEmail").focus();
    return;
  }

  if (!password) {
    showAuthError("Please enter your password.");
    $("loginPassword").focus();
    return;
  }

  clearAuthError();

  try {
    const data = await authRequest(`${AUTH_API}/login`, {
      method: "POST",
      body: JSON.stringify({
        email,
        password
      })
    });

    setSession(data.token, data.user);

    closeAuth();
    await loadTasks();

    showToast("Login successful.", "success");

  } catch (error) {
    showAuthError(error.message);
  }
}

async function submitRegister(event) {
  event.preventDefault();

  const name = $("registerName").value.trim();
  const email = $("registerEmail").value.trim();
  const password = $("registerPassword").value;

  if (!name) {
    showAuthError("Please enter your name.");
    $("registerName").focus();
    return;
  }

  if (!isValidEmail(email)) {
    showAuthError("Please enter a valid email address.");
    $("registerEmail").focus();
    return;
  }

  if (password.length < 8) {
    showAuthError("Password must contain at least 8 characters.");
    $("registerPassword").focus();
    return;
  }

  clearAuthError();

  try {
    const data = await authRequest(`${AUTH_API}/register`, {
      method: "POST",
      body: JSON.stringify({
        name,
        email,
        password
      })
    });

    setSession(data.token, data.user);

    closeAuth();
    await loadTasks();

    showToast("Account created successfully.", "success");

  } catch (error) {
    showAuthError(error.message);
  }
}

function logout() {
  if (!confirm("Log out of your TaskFlow account?")) return;

  setSession("", null);
  tasks = [];

  renderAll();
  openAuth("login");

  showToast("Logged out successfully.", "success");
}

async function checkSession() {
  if (!authToken) {
    currentUser = null;
    updateProfile();
    openAuth("login");
    return false;
  }

  try {
    const data = await authRequest(`${AUTH_API}/me`, {
      headers: {
        Authorization: `Bearer ${authToken}`
      }
    });

    setSession(authToken, data.user);
    return true;

  } catch (error) {
    setSession("", null);
    openAuth("login");
    return false;
  }
}

function weeklyCounts() {
  const result = [];
  const today = new Date();

  for (let i = 6; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);

    const key = dateKey(date);

    const count = tasks.filter(task =>
      !task.archived &&
      task.completed &&
      task.completedOn &&
      dateKey(task.completedOn) === key
    ).length;

    result.push({
      key,
      label: date.toLocaleDateString(undefined, {
        weekday: "short"
      }),
      count
    });
  }

  return result;
}

function monthlyCounts() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const days = new Date(year, month + 1, 0).getDate();

  const result = [];

  for (let day = 1; day <= days; day++) {
    const key = dateKey(new Date(year, month, day));

    const count = tasks.filter(task =>
      !task.archived &&
      task.completed &&
      task.completedOn &&
      dateKey(task.completedOn) === key
    ).length;

    result.push({
      day,
      count
    });
  }

  return result;
}

function drawBarChart(canvas, labels, values) {
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;

  canvas.width = width * ratio;
  canvas.height = height * ratio;

  ctx.scale(ratio, ratio);
  ctx.clearRect(0, 0, width, height);

  const style = getComputedStyle(document.body);

  const muted = style.getPropertyValue("--muted").trim();
  const border = style.getPropertyValue("--border").trim();
  const gold = style.getPropertyValue("--gold").trim();

  const max = Math.max(1, ...values);

  const left = 28;
  const right = 12;
  const top = 15;
  const bottom = 30;

  const chartH = height - top - bottom;
  const chartW = width - left - right;

  ctx.font = "11px Inter";
  ctx.textAlign = "right";
  ctx.fillStyle = muted;

  for (let i = 0; i <= 4; i++) {
    const y = top + chartH * i / 4;

    ctx.strokeStyle = border;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(width - right, y);
    ctx.stroke();

    ctx.fillText(
      String(Math.round(max * (4 - i) / 4)),
      left - 7,
      y + 3
    );
  }

  const slot = chartW / labels.length;
  const barW = Math.min(24, slot * .48);

  labels.forEach((label, i) => {
    const barH = values[i] / max * chartH;
    const x = left + slot * i + (slot - barW) / 2;
    const y = top + chartH - barH;

    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.roundRect(x, y, barW, Math.max(2, barH), 4);
    ctx.fill();

    ctx.textAlign = "center";
    ctx.fillStyle = muted;
    ctx.fillText(label, x + barW / 2, height - 9);
  });
}

function drawLineChart(canvas, labels, values) {
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;

  canvas.width = width * ratio;
  canvas.height = height * ratio;

  ctx.scale(ratio, ratio);
  ctx.clearRect(0, 0, width, height);

  const style = getComputedStyle(document.body);

  const muted = style.getPropertyValue("--muted").trim();
  const border = style.getPropertyValue("--border").trim();
  const gold = style.getPropertyValue("--gold").trim();

  const max = Math.max(1, ...values);

  const left = 28;
  const right = 12;
  const top = 18;
  const bottom = 30;

  const chartH = height - top - bottom;
  const chartW = width - left - right;

  ctx.font = "11px Inter";
  ctx.textAlign = "right";
  ctx.fillStyle = muted;

  for (let i = 0; i <= 4; i++) {
    const y = top + chartH * i / 4;

    ctx.strokeStyle = border;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(width - right, y);
    ctx.stroke();

    ctx.fillText(
      String(Math.round(max * (4 - i) / 4)),
      left - 7,
      y + 3
    );
  }

  const points = values.map((value, i) => ({
    x: left + (
      values.length <= 1
        ? 0
        : i / (values.length - 1) * chartW
    ),
    y: top + chartH - value / max * chartH
  }));

  if (points.length) {
    const gradient = ctx.createLinearGradient(
      0,
      top,
      0,
      height - bottom
    );

    gradient.addColorStop(0, "rgba(214,183,122,.22)");
    gradient.addColorStop(1, "rgba(214,183,122,0)");

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);

    points.forEach(point => {
      ctx.lineTo(point.x, point.y);
    });

    ctx.lineTo(points[points.length - 1].x, height - bottom);
    ctx.lineTo(points[0].x, height - bottom);
    ctx.closePath();

    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();

    points.forEach((point, index) => {
      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    });

    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    points.forEach(point => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = gold;
      ctx.fill();
    });
  }

  const step = Math.max(1, Math.ceil(labels.length / 8));

  ctx.textAlign = "center";
  ctx.fillStyle = muted;

  labels.forEach((label, i) => {
    if (i % step === 0 || i === labels.length - 1) {
      ctx.fillText(label, points[i].x, height - 9);
    }
  });
}

function drawDonutChart(canvas, values) {
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const size = 170;
  const ratio = window.devicePixelRatio || 1;

  canvas.width = size * ratio;
  canvas.height = size * ratio;

  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;

  ctx.scale(ratio, ratio);
  ctx.clearRect(0, 0, size, size);

  const colors = [
    "#d6b77a",
    "#e8a45d",
    "#79bd91"
  ];

  const total = values.reduce((sum, value) => sum + value, 0);
  const safeTotal = total || 1;

  let angle = -Math.PI / 2;

  values.forEach((value, index) => {
    const slice = value / safeTotal * Math.PI * 2;

    ctx.beginPath();
    ctx.arc(85, 85, 68, angle, angle + slice);
    ctx.arc(85, 85, 43, angle + slice, angle, true);
    ctx.closePath();

    ctx.fillStyle = colors[index];
    ctx.fill();

    angle += slice;
  });

  ctx.fillStyle = getComputedStyle(document.body)
    .getPropertyValue("--text")
    .trim();

  ctx.textAlign = "center";
  ctx.font = "bold 20px Inter";
  ctx.fillText(String(total), 85, 83);

  ctx.font = "11px Inter";

  ctx.fillStyle = getComputedStyle(document.body)
    .getPropertyValue("--muted")
    .trim();

  ctx.fillText("ACTIVE", 85, 99);
}

function renderAnalytics() {
  const active = tasks.filter(task => !task.archived);
  const completed = active.filter(task => task.completed);

  const week = weeklyCounts();
  const month = monthlyCounts();

  const rate = active.length
    ? Math.round(completed.length / active.length * 100)
    : 0;

  $("analyticsRate").textContent = `${rate}%`;

  $("analyticsWeek").textContent =
    week.reduce((sum, item) => sum + item.count, 0);

  $("analyticsMonth").textContent =
    month.reduce((sum, item) => sum + item.count, 0);

  drawBarChart(
    $("weeklyChart"),
    week.map(item => item.label),
    week.map(item => item.count)
  );

  drawLineChart(
    $("monthlyChart"),
    month.map(item => String(item.day)),
    month.map(item => item.count)
  );

  const priorities = [
    active.filter(task => task.priority === "High").length,
    active.filter(task => task.priority === "Medium").length,
    active.filter(task => task.priority === "Low").length
  ];

  drawDonutChart($("priorityChart"), priorities);

  const labels = [
    ["High", "#d6b77a"],
    ["Medium", "#e8a45d"],
    ["Low", "#79bd91"]
  ];

  $("priorityLegend").innerHTML = labels.map((item, index) => `
    <span>
      <i class="legend-dot" style="background:${item[1]}"></i>
      ${item[0]}
      <b>${priorities[index]}</b>
    </span>
  `).join("");
}

function renderCalendar() {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  $("calendarMonth").textContent =
    calendarDate.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric"
    });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = dateKey(new Date());

  let html = [
    "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"
  ].map(day => `
    <div class="calendar-cell day-name">${day}</div>
  `).join("");

  for (let i = 0; i < firstDay; i++) {
    html += `<div class="calendar-cell muted-day"></div>`;
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const key = dateKey(new Date(year, month, day));

    const dayTasks = tasks.filter(task =>
      !task.archived &&
      (task.date === key || task.daily)
    );

    const dots = dayTasks.slice(0, 4).map(task =>
      `<i class="${task.priority.toLowerCase()}"></i>`
    ).join("");

    html += `
      <button class="calendar-cell
                     ${key === today ? "today" : ""}
                     ${key === selectedDate ? "selected" : ""}"
              data-date="${key}">
        <span class="day-number">${day}</span>
        <div class="calendar-dots">${dots}</div>
      </button>
    `;
  }

  $("calendarGrid").innerHTML = html;

  renderSelectedDate();
}

function renderSelectedDate() {
  $("selectedDateTitle").textContent =
    new Date(selectedDate + "T00:00:00")
      .toLocaleDateString(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long"
      });

  const dayTasks = tasks.filter(task =>
    !task.archived &&
    (task.date === selectedDate || task.daily)
  );

  $("selectedDateTasks").innerHTML = dayTasks.length
    ? dayTasks.map(task => taskHTML(task)).join("")
    : emptyMessage("No tasks scheduled for this date.");
}

function notificationData() {
  const today = dateKey(new Date());
  const notifications = [];

  tasks
    .filter(task => !task.archived && !task.completed && task.date)
    .forEach(task => {
      const days = Math.round(
        (
          new Date(task.date + "T00:00:00") -
          new Date(today + "T00:00:00")
        ) / 86400000
      );

      if (days < 0) {
        notifications.push({
          task,
          type: "overdue",
          title: "Overdue task",
          message: `${task.title} was due ${formatDate(task.date)}.`
        });
      } else if (days <= 3) {
        notifications.push({
          task,
          type: "upcoming",
          title: days === 0
            ? "Due today"
            : `Due in ${days} day${days === 1 ? "" : "s"}`,
          message: `${task.title} is due ${formatDate(task.date)}.`
        });
      }
    });

  return notifications;
}

function renderNotifications() {
  const notifications = notificationData();

  $("notificationList").innerHTML = notifications.length
    ? notifications.map(item => `
      <div class="notification-item ${item.type}">
        <div class="notification-symbol">
          ${item.type === "overdue" ? "!" : "◷"}
        </div>

        <div>
          <strong>${escapeHTML(item.title)}</strong>
          <p>${escapeHTML(item.message)}</p>
        </div>
      </div>
    `).join("")
    : emptyMessage(
      "You're all caught up. No upcoming deadline alerts."
    );

  updateNotificationCount();
}

function updateNotificationCount() {
  const count = notificationData().length;
  $("notificationCount").textContent = count || "";
}

function setTheme(theme) {
  const isLight = theme === "light";
  document.body.classList.add("theme-changing");
  document.body.classList.toggle("light", isLight);

  $("themeText").textContent = isLight ? "Dark mode" : "Light mode";
  $("themeIcon").textContent = isLight ? "☀" : "☾";
  $("themeToggle").setAttribute("aria-checked", String(isLight));
  $("themeToggle").setAttribute(
    "aria-label",
    isLight ? "Switch to dark theme" : "Switch to light theme"
  );

  localStorage.setItem("taskflow-theme", theme);

  if (currentPage === "analytics") {
    renderAnalytics();
  }

  window.setTimeout(() => {
    document.body.classList.remove("theme-changing");
  }, 240);
}

function setupEvents() {
  $("profileButton")?.addEventListener("click", () => {
    openAuth("login");
  });

  $("profileButton")?.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      openAuth("login");
    }
  });

  $("sidebarLogout")?.addEventListener("click", logout);

  $("closeAuth")?.addEventListener("click", closeAuth);

  $("authOverlay")?.addEventListener("click", event => {
    if (event.target === $("authOverlay") && currentUser) {
      closeAuth();
    }
  });

  document.querySelectorAll(".auth-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      switchAuthTab(tab.dataset.authTab);
    });
  });

  $("loginForm")?.addEventListener("submit", submitLogin);
  $("registerForm")?.addEventListener("submit", submitRegister);
  $("logoutButton")?.addEventListener("click", logout);

  document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });

  document.querySelectorAll("[data-goto]").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.goto);
    });
  });

  document.querySelectorAll(".category-item").forEach(button => {
    button.addEventListener("click", () => {
      currentCategory = button.dataset.category;
      currentFilter = "all";

      showPage("tasks");
      renderTasks();
    });
  });

  $("showTaskForm")?.addEventListener("click", () => {
    openTaskForm();
  });

  $("closeTaskForm")?.addEventListener("click", closeTaskForm);
  $("cancelTask")?.addEventListener("click", closeTaskForm);
  $("taskForm")?.addEventListener("submit", saveTask);

  $("taskDaily")?.addEventListener("change", event => {
    $("taskDate").disabled = event.target.checked;

    if (event.target.checked) {
      $("taskDate").value = "";
    }
  });

  $("taskForm")?.addEventListener("reset", () => {
    $("taskDate").disabled = false;
  });

  $("globalSearch")?.addEventListener("input", () => {
    if (currentPage !== "tasks") {
      showPage("tasks");
    }

    renderTasks();
  });

  $("sortTasks")?.addEventListener("change", renderTasks);

  document.querySelectorAll(".filter-tab").forEach(button => {
    button.addEventListener("click", () => {
      currentFilter = button.dataset.filter;
      renderTasks();
    });
  });

  [
    "allTasks",
    "recentTasks",
    "todayFocus",
    "selectedDateTasks",
    "archivedTasks"
  ].forEach(id => {
    $(id).addEventListener("change", handleTaskAction);
    $(id).addEventListener("click", handleTaskAction);
  });

  $("prevMonth").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
  });

  $("nextMonth").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
  });

  $("calendarGrid").addEventListener("click", event => {
    const button = event.target.closest("[data-date]");
    if (!button) return;

    selectedDate = button.dataset.date;
    renderCalendar();
  });

  $("themeToggle").addEventListener("click", () => {
    setTheme(
      document.body.classList.contains("light")
        ? "dark"
        : "light"
    );
  });

  $("topNotifications").addEventListener("click", () => {
    showPage("notifications");
  });

  $("clearNotifications").addEventListener("click", () => {
    showToast(
      "Notifications are based on your current deadlines."
    );
  });

  $("mobileMenu").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
  });

  document.addEventListener("keydown", event => {
    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      $("globalSearch").focus();
    }

    if (event.key === "Escape") {
      closeTaskForm();
    }
  });

  document.querySelectorAll(".task-list").forEach(list => {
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

      if (
        !row ||
        !draggedTaskId ||
        row.dataset.taskId === draggedTaskId
      ) {
        return;
      }

      event.preventDefault();
      row.classList.add("drag-over");
    });

    list.addEventListener("dragleave", event => {
      event.target
        .closest(".task-row")
        ?.classList.remove("drag-over");
    });

    list.addEventListener("drop", async event => {
      const targetRow = event.target.closest(".task-row");

      if (!targetRow || !draggedTaskId) return;

      event.preventDefault();

      const targetId = targetRow.dataset.taskId;

      if (targetId === draggedTaskId) return;

      const visible = [
        ...list.querySelectorAll(".task-row")
      ].map(row => row.dataset.taskId);

      const from = visible.indexOf(draggedTaskId);
      const to = visible.indexOf(targetId);

      if (from < 0 || to < 0) return;

      visible.splice(to, 0, visible.splice(from, 1)[0]);

      try {
        await Promise.all(visible.map((id, index) => {
          const task = tasks.find(item => item.id === id);

          return request(`${API}/${id}`, {
            method: "PUT",
            body: JSON.stringify({
              ...task,
              order: index
            })
          });
        }));

        await loadTasks();
        showToast("Task order updated.");

      } catch (error) {
        showToast("Could not reorder tasks.", "error");
      }
    });

    list.addEventListener("dragend", () => {
      draggedTaskId = null;

      list.querySelectorAll(".task-row").forEach(row => {
        row.classList.remove("dragging", "drag-over");
      });
    });
  });

  window.addEventListener("resize", () => {
    if (currentPage === "analytics") {
      renderAnalytics();
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  setTheme(localStorage.getItem("taskflow-theme") || "dark");

  setupEvents();
  showPage("dashboard");

  const loggedIn = await checkSession();

  if (loggedIn) {
    await loadTasks();
  }
});

function showAuthError(message) {
  const authError = $("authError");
  if (!authError) return;

  authError.textContent = message;
  authError.classList.remove("hidden");

  showToast(message, "error");
}

function clearAuthError() {
  const authError = $("authError");
  if (!authError) return;

  authError.textContent = "";
  authError.classList.add("hidden");
}