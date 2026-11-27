import assert from "node:assert/strict";
import { test } from "node:test";
import { createHabitTracker } from "./modules/habits.mjs";
import { dateKey, escapeHTML } from "./modules/utils.mjs";

test("habit form creates, completes, and deletes a habit through its API", async () => {
  const saved = [];
  const calls = [];
  const elements = {
    habitsStatus: { textContent: "", classList: { toggle() {} } },
    habitList: { innerHTML: "" },
    habitFormPanel: { classList: { remove() {}, add() {} } },
    habitForm: { reset() {} },
    habitFormTitle: { textContent: "" },
    editHabitId: { value: "" },
    habitName: { value: "", focus() {} },
    habitDescription: { value: "" },
    saveHabit: { textContent: "", disabled: false }
  };
  const tracker = createHabitTracker({
    request: async (url, options) => {
      calls.push({ url, options });
      if (!options) return [...saved];
      if (options.method === "POST") {
        const habit = {
          id: "habit-1",
          ...JSON.parse(options.body),
          completions: []
        };
        saved.unshift(habit);
        return habit;
      }
      if (options.method === "PATCH" && url.endsWith("/completion")) {
        const habit = saved[0];
        const body = JSON.parse(options.body);
        habit.completions = body.completed
          ? [{ date: body.date, completedAt: new Date().toISOString() }]
          : [];
        return habit;
      }
      if (options.method === "DELETE") {
        saved.splice(0, 1);
        return { message: "Habit deleted." };
      }
      throw new Error("Unexpected request");
    },
    endpoint: "/api/habits",
    $: id => elements[id],
    dateKey,
    escapeHTML,
    emptyMessage: message => `<p>${message}</p>`,
    showToast: (message, type) => calls.push({ message, type }),
    requestConfirmation: async () => true,
    setInlineStatus: () => {}
  });

  await tracker.load();
  assert.equal(tracker.loaded(), true);
  assert.match(elements.habitList.innerHTML, /No habits yet/);

  tracker.openForm();
  elements.habitName.value = "<Study>";
  elements.habitDescription.value = "Read 20 pages";
  await tracker.save({ preventDefault() {} });
  assert.equal(saved[0].name, "<Study>");
  assert.match(elements.habitList.innerHTML, /&lt;Study&gt;/);
  assert.equal(
    calls.find(call => call.url === "/api/habits" && call.options?.method === "POST").options.method,
    "POST"
  );

  const completeButton = {
    dataset: { habitAction: "toggle", habitId: "habit-1" },
    disabled: false
  };
  await tracker.handleAction({
    target: { closest: () => completeButton }
  });
  assert.equal(saved[0].completions[0].date, dateKey(new Date()));
  assert.match(elements.habitList.innerHTML, /Completed today/);

  const deleteButton = {
    dataset: { habitAction: "delete", habitId: "habit-1" },
    disabled: false
  };
  await tracker.handleAction({
    target: { closest: () => deleteButton }
  });
  assert.equal(saved.length, 0, JSON.stringify(calls.map(call => call.options?.method || "GET")));
  assert.match(elements.habitList.innerHTML, /No habits yet/);
});
