import assert from "node:assert/strict";
import { test } from "node:test";
import { createCalendar } from "./modules/calendar.mjs";
import { dateKey } from "./modules/utils.mjs";

test("calendar month navigation and selected-day task rendering work", () => {
  const elements = {
    calendarMonth: { textContent: "" },
    calendarGrid: { innerHTML: "" },
    selectedDateTitle: { textContent: "" },
    selectedDateTasks: { innerHTML: "" }
  };
  const today = new Date();
  const todayKey = dateKey(today);
  const calendar = createCalendar({
    getTasks: () => [{
      id: "task-1",
      title: "Today task",
      date: todayKey,
      priority: "High",
      completed: false,
      archived: false
    }],
    dateKey,
    taskHTML: task => `<article>${task.title}</article>`,
    emptyMessage: message => `<p>${message}</p>`,
    $: id => elements[id]
  });

  calendar.render();
  assert.match(elements.calendarMonth.textContent, new RegExp(String(today.getFullYear())));
  assert.match(elements.calendarGrid.innerHTML, new RegExp(`data-date="${todayKey}"`));
  assert.match(elements.selectedDateTasks.innerHTML, /Today task/);

  const selectedKey = dateKey(new Date(today.getFullYear(), today.getMonth(), 1));
  calendar.selectDate({
    target: { closest: () => ({ dataset: { date: selectedKey } }) }
  });
  assert.equal(elements.selectedDateTitle.textContent.length > 0, true);

  calendar.previousMonth();
  assert.notEqual(elements.calendarMonth.textContent, "");
  calendar.nextMonth();
  assert.match(elements.calendarMonth.textContent, new RegExp(String(today.getFullYear())));
});
