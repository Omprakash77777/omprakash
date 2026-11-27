import assert from "node:assert/strict";
import { test } from "node:test";
import { createNotifications } from "./modules/notifications.mjs";
import { dateKey, escapeHTML, formatDate } from "./modules/utils.mjs";

test("notification rendering counts nearby deadlines and escapes task text", () => {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const inTwoDays = new Date(today);
  inTwoDays.setDate(inTwoDays.getDate() + 2);
  const tasks = [
    { title: "<img src=x>", date: dateKey(yesterday), completed: false, archived: false },
    { title: "Due soon", date: dateKey(inTwoDays), completed: false, archived: false },
    { title: "Far away", date: "2099-12-31", completed: false, archived: false },
    { title: "Done", date: dateKey(today), completed: true, archived: false }
  ];
  const attributes = {};
  const elements = {
    notificationList: { innerHTML: "" },
    notificationCount: { textContent: "" },
    topNotificationCount: {
      textContent: "",
      classList: { toggle(name, enabled) { this[name] = enabled; } }
    },
    topNotifications: { setAttribute(name, value) { attributes[name] = value; } }
  };
  const nav = { setAttribute(name, value) { attributes[`nav-${name}`] = value; } };
  const notifications = createNotifications({
    getTasks: () => tasks,
    dateKey,
    formatDate,
    escapeHTML,
    emptyMessage: message => `<p>${message}</p>`,
    $: id => elements[id],
    documentRef: { querySelector: () => nav }
  });

  notifications.render();
  assert.equal(notifications.notificationData().length, 2);
  assert.equal(elements.notificationCount.textContent, 2);
  assert.match(elements.notificationList.innerHTML, /&lt;img src=x&gt;/);
  assert.equal(attributes["aria-label"], "Notifications, 2 deadline alerts");
  assert.equal(attributes["nav-aria-label"], "Notifications, 2 deadline alerts");
});
