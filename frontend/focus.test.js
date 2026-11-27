import assert from "node:assert/strict";
import { test } from "node:test";
import { createFocusTimer } from "./modules/focus.mjs";
import { escapeHTML } from "./modules/utils.mjs";

test("focus timer pauses, resumes, completes once, and records history", async () => {
  let now = 1_000;
  let nextInterval = 0;
  const intervals = new Map();
  const requests = [];
  const messages = [];
  const statuses = {};
  const elements = {
    focusTimerDisplay: { textContent: "" },
    focusTimerPhase: { textContent: "" },
    focusToggle: { textContent: "" },
    focusTimerStatus: { textContent: "" },
    focusHistoryList: { innerHTML: "" }
  };
  const focus = createFocusTimer({
    request: async (url, options) => {
      requests.push({ url, options });
      if (!options) return [];
      return {
        id: "session-1",
        durationMinutes: 1,
        startedAt: JSON.parse(options.body).startedAt,
        completedAt: new Date(now).toISOString()
      };
    },
    endpoint: "/api/focus-sessions",
    getPreferences: () => ({ focusDuration: 1, breakDuration: 2 }),
    showToast: (message, type) => messages.push({ message, type }),
    setInlineStatus: (id, message = "", isError = false) => {
      statuses[id] = { message, isError };
    },
    escapeHTML,
    emptyMessage: message => `<p>${message}</p>`,
    $: id => elements[id],
    windowRef: {
      setInterval(callback) {
        const id = ++nextInterval;
        intervals.set(id, callback);
        return id;
      },
      clearInterval(id) {
        intervals.delete(id);
      }
    },
    now: () => now
  });

  focus.render();
  assert.equal(elements.focusTimerDisplay.textContent, "01:00");
  focus.toggle();
  assert.equal(focus.getState().running, true);
  assert.equal(intervals.size, 1);

  now += 1_500;
  focus.toggle();
  assert.equal(focus.getState().running, false);
  assert.equal(focus.getState().remainingSeconds, 59);
  assert.equal(intervals.size, 0);

  focus.toggle();
  assert.equal(intervals.size, 1);
  focus.reset();
  assert.equal(focus.getState().phase, "focus");
  assert.equal(focus.getState().remainingSeconds, 60);
  assert.equal(intervals.size, 0);

  focus.toggle();
  now += 60_000;
  [...intervals.values()][0]();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(focus.getState().phase, "break");
  assert.equal(focus.getState().running, true);
  assert.equal(intervals.size, 1);
  assert.equal(requests.length, 1);
  assert.equal(JSON.parse(requests[0].options.body).durationMinutes, 1);
  assert.equal(JSON.parse(requests[0].options.body).startedAt, new Date(now - 60_000).toISOString());
  assert.equal(messages.filter(item => item.message.startsWith("Focus session complete")).length, 1);
  assert.match(elements.focusHistoryList.innerHTML, /1 min/);

  focus.resetForAccount();
  assert.equal(focus.getState().running, false);
  assert.equal(intervals.size, 0);
  assert.match(elements.focusHistoryList.innerHTML, /Complete a focus session/);
});
