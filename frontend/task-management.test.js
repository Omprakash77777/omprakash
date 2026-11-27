import assert from "node:assert/strict";
import { test } from "node:test";
import { createTaskManager } from "./modules/task-management.mjs";
import { dateKey, escapeHTML, emptyMessage, formatDate, isOverdue, priorityRank } from "./modules/utils.mjs";

test("task manager creates, completes, archives, restores, and deletes tasks", async () => {
  const serverTasks = [];
  const messages = [];
  let nextId = 0;
  const elements = new Map();
  const getElement = id => {
    if (!elements.has(id)) {
      elements.set(id, {
        value: "",
        textContent: "",
        innerHTML: "",
        checked: false,
        disabled: false,
        style: {},
        classList: {
          toggle() {},
          add() {},
          remove() {}
        },
        scrollIntoView() {},
        reset() {}
      });
    }
    return elements.get(id);
  };
  getElement("sortTasks").value = "manual";
  getElement("globalSearch").value = "";
  const manager = createTaskManager({
    request: async (url, options) => {
      if (!options) return serverTasks.map(task => structuredClone(task));
      const body = options.body ? JSON.parse(options.body) : null;
      if (options.method === "POST") {
        const task = {
          id: `task-${++nextId}`,
          ...body,
          completed: false,
          completedOn: null,
          archived: false,
          order: 0,
          createdAt: new Date().toISOString(),
          subtasks: body.subtasks.map(subtask => ({ id: `sub-${nextId}`, ...subtask }))
        };
        serverTasks.push(task);
        return task;
      }
      const id = url.split("/").pop();
      if (options.method === "PUT") {
        const task = serverTasks.find(item => item.id === id);
        Object.assign(task, body);
        return task;
      }
      if (options.method === "DELETE") {
        const index = serverTasks.findIndex(item => item.id === id);
        serverTasks.splice(index, 1);
        return { message: "deleted" };
      }
      throw new Error("Unexpected request");
    },
    endpoint: "/api/tasks",
    getToken: () => "test-token",
    getCurrentUser: () => ({ name: "Alex Doe" }),
    dateKey,
    escapeHTML,
    formatDate,
    isOverdue,
    priorityRank,
    renderDashboard: () => {},
    renderRelatedViews: () => {},
    showToast: (message, type) => messages.push({ message, type }),
    requestConfirmation: async () => true,
    $: getElement,
    documentRef: {
      querySelector: () => null,
      querySelectorAll: () => []
    }
  });

  getElement("taskTitle").value = "<Plan>";
  getElement("taskPriority").value = "High";
  getElement("taskCategory").value = "Work";
  getElement("taskDaily").checked = true;
  getElement("taskTags").value = "daily, personal";
  getElement("taskSubtasks").value = "Outline\nReview";
  getElement("editTaskId").value = "";
  await manager.save({ preventDefault() {} });

  assert.equal(manager.getTasks().length, 1);
  assert.equal(manager.getTasks()[0].title, "<Plan>");
  assert.match(getElement("allTasks").innerHTML, /&lt;Plan&gt;/);
  assert.equal(manager.getTasks()[0].subtasks.length, 2);

  const id = manager.getTasks()[0].id;
  await manager.handleAction({
    target: { dataset: { action: "complete", id }, checked: true }
  });
  assert.equal(manager.getTask(id).completed, true);

  await manager.handleAction({
    target: { dataset: { action: "archive", id } }
  });
  assert.equal(manager.getTask(id).archived, true);
  assert.match(getElement("archivedTasks").innerHTML, /&lt;Plan&gt;/);

  await manager.handleAction({
    target: { dataset: { action: "restore", id } }
  });
  assert.equal(manager.getTask(id).archived, false);

  await manager.handleAction({
    target: { dataset: { action: "delete", id } }
  });
  assert.equal(manager.getTasks().length, 0);
  assert.match(getElement("allTasks").innerHTML, /No tasks found/);
  assert.equal(messages.some(item => item.message === "Task archived."), true);
  assert.equal(messages.some(item => item.message === "Task restored."), true);
});
