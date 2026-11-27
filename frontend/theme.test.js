import assert from "node:assert/strict";
import { test } from "node:test";
import { createThemeManager } from "./modules/theme.mjs";

test("theme manager updates controls and persists the selected theme", () => {
  const classes = new Set();
  const attributes = {};
  const elements = {
    themeText: { textContent: "" },
    themeIcon: { textContent: "" },
    themeToggle: { setAttribute(name, value) { attributes[name] = value; } }
  };
  const values = new Map();
  const timers = [];
  const documentRef = {
    body: {
      classList: {
        add(name) { classes.add(name); },
        remove(name) { classes.delete(name); },
        toggle(name, enabled) {
          if (enabled) classes.add(name);
          else classes.delete(name);
        }
      }
    },
    getElementById: id => elements[id]
  };
  const manager = createThemeManager({
    getCurrentPage: () => "dashboard",
    getCurrentUser: () => null,
    savePreferences: async () => {},
    renderAnalytics: () => {},
    showToast: () => {},
    documentRef,
    windowRef: { setTimeout(callback, delay) { timers.push({ callback, delay }); } },
    storage: { setItem(key, value) { values.set(key, value); } }
  });

  manager.setTheme("light", false);
  assert.equal(classes.has("light"), true);
  assert.equal(elements.themeText.textContent, "Dark mode");
  assert.equal(elements.themeIcon.textContent, "☀");
  assert.equal(attributes["aria-checked"], "true");
  assert.equal(attributes["aria-label"], "Switch to dark theme");
  assert.equal(attributes["data-tooltip"], "Switch to dark theme");
  assert.equal(values.get("taskflow-theme"), "light");
  assert.equal(timers[0].delay, 240);
  timers[0].callback();
  assert.equal(classes.has("theme-changing"), false);

  manager.setTheme("unexpected", false);
  assert.equal(classes.has("light"), false);
  assert.equal(values.get("taskflow-theme"), "dark");
});
