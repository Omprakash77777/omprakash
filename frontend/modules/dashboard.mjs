export function createDashboard({
  getTasks,
  getCurrentUser,
  dateKey,
  isOverdue,
  taskHTML,
  emptyMessage,
  weeklyCounts,
  $
}) {
  function renderWeekly() {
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

  function render() {
    const tasks = getTasks();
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
    $("topbarDate").textContent = now.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric"
    });
    $("topbarDate").dateTime = dateKey(now);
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

    const user = getCurrentUser();
    $("welcomeName").textContent = user?.name
      ? `Good to see you, ${user.name.trim().split(/\s+/)[0]}`
      : "Good to see you";

    const recent = [...active]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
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
    renderWeekly();
  }

  return { render, renderWeekly };
}
