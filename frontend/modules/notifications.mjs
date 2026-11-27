export function createNotifications({
  getTasks,
  dateKey,
  formatDate,
  escapeHTML,
  emptyMessage,
  $,
  documentRef = document
}) {
  function notificationData() {
    const today = dateKey(new Date());
    const notifications = [];

    getTasks()
      .filter(task => !task.archived && !task.completed && task.date)
      .forEach(task => {
        const days = Math.round(
          (new Date(task.date + "T00:00:00") - new Date(today + "T00:00:00")) /
          86400000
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

  function updateCount() {
    const count = notificationData().length;
    $("notificationCount").textContent = count || "";

    const topCount = $("topNotificationCount");
    if (topCount) {
      topCount.textContent = count > 99 ? "99+" : String(count || "");
      topCount.classList.toggle("hidden", count === 0);
    }

    $("topNotifications")?.setAttribute(
      "aria-label",
      count
        ? `Notifications, ${count} deadline alert${count === 1 ? "" : "s"}`
        : "Notifications, no deadline alerts"
    );

    const notificationNav = documentRef.querySelector(
      '.nav-item[data-page="notifications"]'
    );
    notificationNav?.setAttribute(
      "aria-label",
      count
        ? `Notifications, ${count} deadline alert${count === 1 ? "" : "s"}`
        : "Notifications"
    );
  }

  function render() {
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
      : emptyMessage("You're all caught up. No upcoming deadline alerts.");

    updateCount();
  }

  return { render, updateCount, notificationData };
}
