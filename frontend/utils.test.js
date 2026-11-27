import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dateKey,
  escapeHTML,
  formatDate,
  isOverdue,
  priorityRank
} from "./modules/utils.mjs";

test("shared utilities format dates and safely escape rendered text", () => {
  assert.equal(dateKey(new Date(2026, 2, 5)), "2026-03-05");
  assert.equal(escapeHTML(`<img src="x" onerror='x'>`), "&lt;img src=&quot;x&quot; onerror=&#039;x&#039;&gt;");
  assert.equal(formatDate(""), "No deadline");
  assert.equal(typeof formatDate("2026-03-05"), "string");
});

test("task priority and overdue helpers handle common edge cases", () => {
  assert.equal(priorityRank("High"), 3);
  assert.equal(priorityRank("Medium"), 2);
  assert.equal(priorityRank("Low"), 1);
  assert.equal(priorityRank("unknown"), 0);
  assert.equal(isOverdue({ date: "2000-01-01", completed: false }), true);
  assert.equal(isOverdue({ date: "2000-01-01", completed: true }), false);
  assert.equal(isOverdue({ date: "", completed: false }), "");
});
