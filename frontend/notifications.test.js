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
    { id: "overdue", title: "<img src=x>", date: dateKey(yesterday), completed: false, archived: false },
    { id: "soon", title: "Due soon", date: dateKey(inTwoDays), completed: false, archived: false },
    { title: "Far away", date: "2099-12-31", completed: false, archived: false },
    { title: "Done", date: dateKey(today), completed: true, archived: false }
  ];
  const attributes = {};
  const badge = () => ({
    textContent: "",
    classList: {
      hidden: true,
      toggle(name, hidden) { this[name] = hidden; }
    }
  });
  const elements = {
    notificationList: { innerHTML: "" },
    notificationCount: badge(),
    topNotificationCount: badge(),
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
  assert.equal(elements.notificationCount.textContent, "2");
  assert.equal(elements.notificationCount.classList.hidden, false);
  assert.equal(elements.topNotificationCount.textContent, "2");
  assert.match(elements.notificationList.innerHTML, /&lt;img src=x&gt;/);
  assert.equal(attributes["aria-label"], "Notifications, 2 unread alerts");
  assert.equal(attributes["nav-aria-label"], "Notifications, 2 unread alerts");
});

test("notification badges hide when read and cap large unread counts", () => {
  const today = dateKey(new Date());
  const tasks = [];
  const attributes = {};
  const badge = () => ({
    textContent: "",
    classList: {
      hidden: true,
      toggle(name, hidden) { this[name] = hidden; }
    }
  });
  const elements = {
    notificationList: { innerHTML: "" },
    notificationCount: badge(),
    topNotificationCount: badge(),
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

  notifications.updateCount();
  assert.equal(elements.notificationCount.textContent, "");
  assert.equal(elements.notificationCount.classList.hidden, true);
  assert.equal(elements.topNotificationCount.classList.hidden, true);

  tasks.push(...Array.from({ length: 101 }, (_, index) => ({
    id: `task-${index}`,
    title: `Task ${index}`,
    date: today,
    completed: false,
    archived: false
  })));
  notifications.updateCount();
  assert.equal(elements.notificationCount.textContent, "99+");
  assert.equal(elements.topNotificationCount.textContent, "99+");
  assert.equal(elements.topNotificationCount.classList.hidden, false);

  notifications.markAllRead();
  assert.equal(elements.notificationCount.textContent, "");
  assert.equal(elements.notificationCount.classList.hidden, true);
  assert.equal(elements.topNotificationCount.classList.hidden, true);
});

test("notification read state persists separately for each account", () => {
  const task = {
    id: "due-today",
    title: "Today's task",
    date: dateKey(new Date()),
    completed: false,
    archived: false
  };
  const tasks = [task];
  const accountState = { id: "account-a" };
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value)
  };
  const elements = {
    notificationList: { innerHTML: "" },
    notificationCount: {
      textContent: "",
      classList: { hidden: true, toggle(name, hidden) { this[name] = hidden; } }
    },
    topNotificationCount: {
      textContent: "",
      classList: { hidden: true, toggle(name, hidden) { this[name] = hidden; } }
    },
    topNotifications: { setAttribute() {} }
  };
  const notifications = createNotifications({
    getTasks: () => tasks,
    getCurrentUser: () => accountState,
    dateKey,
    formatDate,
    escapeHTML,
    emptyMessage: message => `<p>${message}</p>`,
    $: id => elements[id],
    storage,
    documentRef: { querySelector: () => ({ setAttribute() {} }) }
  });

  notifications.updateCount();
  assert.equal(elements.topNotificationCount.textContent, "1");
  notifications.markAllRead();
  assert.equal(values.has("taskflow-read-alerts:account-a"), true);

  accountState.id = "account-b";
  notifications.updateCount();
  assert.equal(elements.topNotificationCount.textContent, "1");
  assert.equal(elements.topNotificationCount.classList.hidden, false);
});
