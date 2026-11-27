import assert from "node:assert/strict";
import { test } from "node:test";
import { createDashboard } from "./modules/dashboard.mjs";
import { dateKey, emptyMessage, isOverdue } from "./modules/utils.mjs";

test("dashboard summary uses the supplied task data and user profile", () => {
  const tasks = [
    { id: "1", title: "Complete", completed: true, archived: false, priority: "High", createdAt: "2026-03-01" },
    { id: "2", title: "Overdue", completed: false, archived: false, date: "2000-01-01", daily: false },
    { id: "3", title: "Archived", completed: false, archived: true }
  ];
  const elements = new Map();
  const getElement = id => {
    if (!elements.has(id)) {
      elements.set(id, { textContent: "", innerHTML: "", style: {} });
    }
    return elements.get(id);
  };
  const dashboard = createDashboard({
    getTasks: () => tasks,
    getCurrentUser: () => ({ name: "Alex Doe" }),
    dateKey,
    isOverdue,
    taskHTML: task => `<article>${task.title}</article>`,
    emptyMessage,
    weeklyCounts: () => [{ label: "Mon", count: 2 }],
    $: getElement
  });

  dashboard.render();
  assert.equal(getElement("totalTasks").textContent, 2);
  assert.equal(getElement("completedTasks").textContent, 1);
  assert.equal(getElement("pendingTasks").textContent, 1);
  assert.equal(getElement("overdueTasks").textContent, 1);
  assert.equal(getElement("welcomeName").textContent, "Good to see you, Alex");
  assert.match(getElement("recentTasks").innerHTML, /Complete/);
  assert.match(getElement("dashboardWeeklyChart").innerHTML, /2 completed/);
});
