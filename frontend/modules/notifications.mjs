export function createNotifications({
  getTasks,
  dateKey,
  formatDate,
  escapeHTML,
  emptyMessage,
  $,
  getCurrentUser = () => null,
  storage = null,
  showToast = () => {},
  documentRef = document
}) {
  const readIdsByAccount = new Map();

  function accountId() {
    const user = getCurrentUser();
    return String(user?.id || user?._id || user?.email || "anonymous");
  }

  function readIds() {
    const id = accountId();
    if (!readIdsByAccount.has(id)) {
      let savedIds = [];
      let savedState = null;
      try {
        savedState = storage?.getItem(`taskflow-read-alerts:${id}`);
      } catch (error) {
        console.error("Could not access saved notification state.", error);
        showToast("Could not load saved notification read status.", "error");
      }
      if (savedState) {
        try {
          const parsed = JSON.parse(savedState);
          if (Array.isArray(parsed)) {
            savedIds = parsed.filter(value => typeof value === "string");
          } else {
            console.error("Saved notification read state must be an array.");
            showToast("Saved notification read status is invalid.", "error");
          }
        } catch (error) {
          console.error("Could not read saved notification state.", error);
          showToast("Could not load saved notification read status.", "error");
        }
      }
      readIdsByAccount.set(id, new Set(savedIds));
    }
    return readIdsByAccount.get(id);
  }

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
            id: `${task.id || task._id || task.title}:${task.date}:overdue`,
            task,
            type: "overdue",
            title: "Overdue task",
            message: `${task.title} was due ${formatDate(task.date)}.`
          });
        } else if (days <= 3) {
          notifications.push({
            id: `${task.id || task._id || task.title}:${task.date}:upcoming`,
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
    const read = readIds();
    const count = notificationData().filter(item => !read.has(item.id)).length;
    const sidebarCount = $("notificationCount");
    if (sidebarCount) {
      sidebarCount.textContent = count > 99 ? "99+" : String(count || "");
      sidebarCount.classList.toggle("hidden", count === 0);
    }

    const topCount = $("topNotificationCount");
    if (topCount) {
      topCount.textContent = count > 99 ? "99+" : String(count || "");
      topCount.classList.toggle("hidden", count === 0);
    }

    $("topNotifications")?.setAttribute(
      "aria-label",
      count
        ? `Notifications, ${count} unread alert${count === 1 ? "" : "s"}`
        : "Notifications, no unread alerts"
    );

    const notificationNav = documentRef.querySelector(
      '.nav-item[data-page="notifications"]'
    );
    notificationNav?.setAttribute(
      "aria-label",
      count
        ? `Notifications, ${count} unread alert${count === 1 ? "" : "s"}`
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

  function markAllRead() {
    const read = readIds();
    notificationData().forEach(item => read.add(item.id));
    if (storage) {
      try {
        storage.setItem(
          `taskflow-read-alerts:${accountId()}`,
          JSON.stringify([...read])
        );
      } catch (error) {
        console.error("Could not save notification read state.", error);
        showToast(
          "Alerts were marked read for this session but could not be saved.",
          "error"
        );
      }
    }
    updateCount();
  }

  return { render, updateCount, notificationData, markAllRead };
}
