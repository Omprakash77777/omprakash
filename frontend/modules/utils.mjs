export function dateKey(date) {
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

export function emptyMessage(message) {
  return `<div class="empty-state">${escapeHTML(message)}</div>`;
}

export function formatDate(value) {
  if (!value) return "No deadline";
  return new Date(value + "T00:00:00").toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

export function isOverdue(task) {
  return task.date && !task.completed && task.date < dateKey(new Date());
}

export function priorityRank(priority) {
  return ({ High: 3, Medium: 2, Low: 1 })[priority] || 0;
}

export function isValidEmail(email) {
  const cleanEmail = String(email || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
}
