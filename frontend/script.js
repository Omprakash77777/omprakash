import {
  API,
  AUTH_API,
  EXPORT_API,
  FOCUS_SESSIONS_API,
  HABITS_API,
  authenticatedFetch,
  authRequest,
  request,
  setAuthToken
} from "./modules/api.mjs";
import {
  emptyMessage,
  dateKey,
  escapeHTML,
  formatDate,
  isValidEmail,
  isOverdue,
  priorityRank
} from "./modules/utils.mjs";
import { createAnalytics } from "./modules/analytics.mjs";
import { createCalendar } from "./modules/calendar.mjs";
import { createNotifications } from "./modules/notifications.mjs";
import { createThemeManager } from "./modules/theme.mjs";
import { createFocusTimer } from "./modules/focus.mjs";
import { createHabitTracker } from "./modules/habits.mjs";
import { createExportManager } from "./modules/exports.mjs";
import { createAuthController } from "./modules/auth.mjs";
import { createTaskManager } from "./modules/task-management.mjs";
import { createDashboard } from "./modules/dashboard.mjs";
import { createSettingsManager } from "./modules/settings.mjs";

let taskManager;
let settingsManager;
let currentPage = "dashboard";

let authToken = localStorage.getItem("taskflow-token") || "";
setAuthToken(authToken);
let currentUser = null;
let lastInfoTrigger = null;
let lastAuthTrigger = null;
let confirmationResolver = null;

const $ = id => document.getElementById(id);
const analytics = createAnalytics({ getTasks: () => taskManager.getTasks(), dateKey, $ });
const calendar = createCalendar({
  getTasks: () => taskManager.getTasks(),
  dateKey,
  taskHTML: (...args) => taskManager.taskHTML(...args),
  emptyMessage,
  $
});
const focus = createFocusTimer({
  request,
  endpoint: FOCUS_SESSIONS_API,
  getPreferences: () => settingsManager.getPreferences(),
  showToast,
  setInlineStatus,
  escapeHTML,
  emptyMessage,
  $,
  windowRef: window
});
const habitTracker = createHabitTracker({
  request,
  endpoint: HABITS_API,
  $,
  dateKey,
  escapeHTML,
  emptyMessage,
  showToast,
  requestConfirmation,
  setInlineStatus
});
const dataExports = createExportManager({
  request,
  authenticatedFetch,
  endpoint: EXPORT_API,
  dateKey,
  showToast,
  $,
  documentRef: document,
  windowRef: window,
  BlobRef: Blob,
  URLRef: URL
});
const notifications = createNotifications({
  getTasks: () => taskManager.getTasks(),
  getCurrentUser: () => currentUser,
  dateKey,
  formatDate,
  escapeHTML,
  emptyMessage,
  $,
  documentRef: document,
  storage: localStorage,
  showToast
});
const themeManager = createThemeManager({
  getCurrentPage: () => currentPage,
  getCurrentUser: () => currentUser,
  savePreferences: updates => settingsManager.saveUserPreferences(updates),
  renderAnalytics: () => analytics.render(),
  showToast,
  documentRef: document,
  windowRef: window,
  storage: localStorage
});
const setTheme = themeManager.setTheme;
settingsManager = createSettingsManager({
  request,
  endpoint: AUTH_API,
  getUser: () => currentUser,
  setUser: user => { currentUser = user; },
  setSession,
  setTheme,
  renderFocusTimer: focus.render,
  showToast,
  isValidEmail,
  $
});
const dashboard = createDashboard({
  getTasks: () => taskManager.getTasks(),
  getCurrentUser: () => currentUser,
  dateKey,
  isOverdue,
  taskHTML: (...args) => taskManager.taskHTML(...args),
  emptyMessage,
  weeklyCounts: () => analytics.weeklyCounts(),
  $
});
taskManager = createTaskManager({
  request,
  endpoint: API,
  getToken: () => authToken,
  dateKey,
  escapeHTML,
  formatDate,
  isOverdue,
  priorityRank,
  renderDashboard: () => {
    dashboard.render();
  },
  renderRelatedViews: () => {
    calendar.render();
    notifications.render();
    analytics.render();
    notifications.updateCount();
  },
  showToast,
  requestConfirmation,
  $,
  documentRef: document
});
const auth = createAuthController({
  authRequest,
  endpoint: AUTH_API,
  getToken: () => authToken,
  setSession,
  loadTasks: () => taskManager.load(),
  showToast,
  showAuthError,
  clearAuthError,
  closeAuth,
  requestConfirmation,
  clearTasks: taskManager.clear,
  renderAll: taskManager.renderAll,
  documentRef: document
});

const infoPanelTitles = {
  introduction: "Everything You Need to Stay Organized",
  features: "Tools for a More Organized Day",
  about: "About TaskFlow",
  help: "Help & Support",
  contact: "Contact"
};

function updateModalScrollLock() {
  const authOpen = !$("authOverlay").classList.contains("hidden");
  const infoOpen = $("infoOverlay").classList.contains("is-open");
  const confirmOpen = !$("confirmOverlay").classList.contains("hidden");
  document.body.classList.toggle("modal-open", authOpen || infoOpen || confirmOpen);
}

function openInfoPanel(name, trigger) {
  const template = $(`infoContent-${name}`);
  const title = infoPanelTitles[name];

  if (!template || !title) {
    console.error(`Missing informational panel content for "${name}".`);
    return;
  }

  closeAuth(false);
  lastInfoTrigger = trigger || document.activeElement;
  $("infoPanelTitle").textContent = title;
  $("infoPanelContent").replaceChildren(template.content.cloneNode(true));
  $("infoOverlay").classList.add("is-open");
  $("infoOverlay").setAttribute("aria-hidden", "false");
  updateModalScrollLock();
  $("closeInfoPanel").focus();
}

function closeInfoPanel(restoreFocus = true) {
  const overlay = $("infoOverlay");
  if (!overlay.classList.contains("is-open")) return;

  overlay.classList.remove("is-open");
  overlay.setAttribute("aria-hidden", "true");
  updateModalScrollLock();

  if (restoreFocus && lastInfoTrigger && lastInfoTrigger.isConnected) {
    lastInfoTrigger.focus();
  }

  lastInfoTrigger = null;
}

function requestConfirmation(title, message, confirmLabel) {
  if (confirmationResolver) resolveConfirmation(false);

  $("confirmTitle").textContent = title;
  $("confirmMessage").textContent = message;
  $("acceptConfirm").textContent = confirmLabel;
  $("confirmOverlay").classList.remove("hidden");
  updateModalScrollLock();
  $("acceptConfirm").focus();

  return new Promise(resolve => {
    confirmationResolver = resolve;
  });
}

function resolveConfirmation(confirmed) {
  if (!confirmationResolver) return;

  const resolve = confirmationResolver;
  confirmationResolver = null;
  $("confirmOverlay").classList.add("hidden");
  updateModalScrollLock();
  resolve(confirmed);
}

function setupLandingAnimations() {
  const sections = document.querySelectorAll(".reveal");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduceMotion || !("IntersectionObserver" in window)) {
    sections.forEach(section => section.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12 });

  sections.forEach(section => observer.observe(section));
}

function showToast(message, type = "success") {
  const toast = $("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.remove("error", "success");
  toast.classList.add(type);
  toast.classList.add("show");

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.classList.remove("show", "error", "success");
  }, 2600);
}

function showPage(page) {
  currentPage = page;

  document.querySelectorAll(".page").forEach(section => {
    section.classList.remove("active");
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.remove("active");
  });

  $(`page-${page}`)?.classList.add("active");
  setProfileMenuOpen(false);

  const activeNav = document.querySelector(`.nav-item[data-page="${page}"]`);
  activeNav?.classList.add("active");
  document.querySelectorAll(".nav-item").forEach(button => {
    if (button === activeNav) {
      button.setAttribute("aria-current", "page");
    } else {
      button.removeAttribute("aria-current");
    }
  });

  const names = {
    dashboard: "Dashboard",
    tasks: "My Tasks",
    calendar: "Calendar",
    notifications: "Notifications",
    analytics: "Analytics",
    archive: "Archive",
    focus: "Focus Mode",
    habits: "Habits",
    settings: "Profile & Settings"
  };

  $("pageName").textContent = names[page] || "Dashboard";

  setMobileSidebarOpen(false);

  if (page === "calendar") calendar.render();
  if (page === "notifications") notifications.render();
  if (page === "analytics") analytics.render();
  if (page === "tasks") taskManager.renderTasks();
  if (page === "archive") taskManager.renderArchive();
  if (page === "focus") {
    focus.render();
    if (!focus.historyLoaded()) focus.loadHistory();
  }
  if (page === "habits" && !habitTracker.loaded()) habitTracker.load();
  if (page === "settings") settingsManager.render();
}

function setMobileSidebarOpen(isOpen) {
  $("sidebar").classList.toggle("open", isOpen);
  document.body.classList.toggle("sidebar-open", isOpen);
  $("mobileMenu").setAttribute("aria-expanded", String(isOpen));
  $("mobileMenu").setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
}

function setProfileMenuOpen(isOpen) {
  const menu = $("profileMenu");
  const button = $("profileButton");
  if (!menu || !button) return;

  menu.classList.toggle("hidden", !isOpen);
  button.setAttribute("aria-expanded", String(isOpen));
}

function setupSortControl() {
  const control = $("sortControl");
  const sortState = $("sortTasks");
  const trigger = $("sortTasksTrigger");
  const label = $("sortTasksLabel");
  const menu = $("sortTasksMenu");
  const options = menu
    ? [...menu.querySelectorAll('[role="option"]')]
    : [];

  if (!control || !sortState || !trigger || !label || !menu || !options.length) {
    return;
  }

  const syncSelectedOption = () => {
    const selected = options.find(
      option => option.dataset.sortValue === sortState.value
    );
    if (!selected) return;

    const selectedLabel = selected.textContent.trim();
    label.textContent = selectedLabel;
    trigger.setAttribute("aria-label", `Sort tasks by ${selectedLabel}`);
    options.forEach(option => {
      option.setAttribute(
        "aria-selected",
        String(option === selected)
      );
    });
  };

  const closeMenu = (restoreFocus = false) => {
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus();
  };

  const openMenu = () => {
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    const selected = options.find(
      option => option.dataset.sortValue === sortState.value
    ) || options[0];
    selected.focus();
  };

  const chooseOption = option => {
    const value = option.dataset.sortValue;
    if (!value || sortState.value === value) {
      closeMenu(true);
      return;
    }

    sortState.value = value;
    syncSelectedOption();
    closeMenu(true);
    sortState.dispatchEvent(new Event("change", { bubbles: true }));
  };

  syncSelectedOption();

  trigger.addEventListener("click", () => {
    if (menu.hidden) {
      openMenu();
    } else {
      closeMenu();
    }
  });

  trigger.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    openMenu();
  });

  menu.addEventListener("click", event => {
    const option = event.target.closest('[role="option"]');
    if (option && menu.contains(option)) chooseOption(option);
  });

  control.addEventListener("keydown", event => {
    if (menu.hidden) return;

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }

    const currentIndex = options.indexOf(document.activeElement);
    let nextIndex = currentIndex;

    if (event.key === "ArrowDown") {
      nextIndex = Math.min(options.length - 1, currentIndex + 1);
    } else if (event.key === "ArrowUp") {
      nextIndex = Math.max(0, currentIndex - 1);
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    } else if (event.key === "Enter" || event.key === " ") {
      const activeOption = options[currentIndex];
      if (activeOption) {
        event.preventDefault();
        chooseOption(activeOption);
      }
      return;
    } else {
      return;
    }

    event.preventDefault();
    options[nextIndex]?.focus();
  });

  control.addEventListener("focusout", () => {
    window.requestAnimationFrame(() => {
      if (!control.contains(document.activeElement)) closeMenu();
    });
  });

  document.addEventListener("click", event => {
    if (!control.contains(event.target)) closeMenu();
  });
}

function setInlineStatus(id, message = "", isError = false) {
  const status = $(id);
  if (!status) return;
  status.textContent = message;
  status.classList.toggle("hidden", !message);
  status.classList.toggle("error", Boolean(message) && isError);
}

function setSession(token, user) {
  const nextUserId = user?.id || null;
  const userChanged = (currentUser?.id || null) !== nextUserId;
  authToken = token || "";
  setAuthToken(authToken);
  currentUser = user || null;
  document.body.classList.toggle("authenticated", Boolean(currentUser));

  if (userChanged) {
    habitTracker.reset();
    focus.resetForAccount();
    setInlineStatus("habitsStatus");
  }

  if (authToken) {
    localStorage.setItem("taskflow-token", authToken);
  } else {
    localStorage.removeItem("taskflow-token");
  }

  if (currentUser?.preferences?.theme) {
    setTheme(currentUser.preferences.theme, false);
  }

  updateProfile();
}

function updateProfile() {
  if (!$("profileName")) return;

  $("profileName").textContent =
    currentUser?.name || "My Workspace";

  $("profileEmail").textContent =
    currentUser?.email || "Personal account";

  $("profileAvatar").textContent = currentUser?.name
    ? currentUser.name.slice(0, 2).toUpperCase()
    : "TF";
  const profileMenuAvatar = $("profileMenuAvatar");
  if (profileMenuAvatar) profileMenuAvatar.textContent = currentUser?.name
    ? currentUser.name.slice(0, 2).toUpperCase()
    : "TF";
  $("topProfileButton").textContent = currentUser?.name
    ? currentUser.name.slice(0, 2).toUpperCase()
    : "TF";

  $("logoutButton").classList.toggle("hidden", !currentUser);
  $("profileMenuLogout")?.classList.toggle("hidden", !currentUser);
}

function openAuth(mode = "login") {
  closeInfoPanel(false);
  clearAuthError();
  lastAuthTrigger = document.activeElement;
  $("authOverlay").classList.remove("hidden");
  updateModalScrollLock();
  switchAuthTab(mode);
  const firstField = mode === "register" ? $("registerName") : $("loginEmail");
  firstField?.focus();
}

function closeAuth(restoreFocus = true) {
  clearAuthError();
  $("authOverlay").classList.add("hidden");
  updateModalScrollLock();

  if (restoreFocus && lastAuthTrigger && lastAuthTrigger.isConnected) {
    lastAuthTrigger.focus();
  }

  lastAuthTrigger = null;
}

function switchAuthTab(mode) {
  clearAuthError();

  document.querySelectorAll(".auth-tab").forEach(tab => {
    tab.classList.toggle(
      "active",
      tab.dataset.authTab === mode
    );
  });

  $("loginForm").classList.toggle("hidden", mode !== "login");
  $("registerForm").classList.toggle("hidden", mode !== "register");

  $("logoutButton").classList.toggle("hidden", !currentUser);
}

/*
  Accept valid email addresses from any domain.
  Examples:
  name@gmail.com
  name@outlook.com
  name@yahoo.com
  name@college.edu
*/
function setupEvents() {
  taskManager.bindInteractions();
  setupSortControl();
  $("profileButton")?.addEventListener("click", () => {
    if (currentUser) {
      const menu = $("profileMenu");
      if (menu) setProfileMenuOpen(menu.classList.contains("hidden"));
      else showPage("settings");
    } else {
      openAuth("login");
    }
  });
  $("profileMenuProfile")?.addEventListener("click", () => {
    showPage("settings");
    $("settingsName")?.focus();
  });
  $("profileMenuSettings")?.addEventListener("click", () => {
    showPage("settings");
  });
  $("profileMenuLogout")?.addEventListener("click", auth.logout);
  $("topProfileButton")?.addEventListener("click", () => {
    if (currentUser) showPage("settings");
  });
  $("settingsLogout")?.addEventListener("click", auth.logout);
  $("exportJsonButton")?.addEventListener("click", dataExports.downloadJsonBackup);
  $("exportCsvButton")?.addEventListener("click", dataExports.exportTasksCsv);

  $("closeAuth")?.addEventListener("click", closeAuth);
  $("closeInfoPanel")?.addEventListener("click", () => closeInfoPanel());
  $("infoOverlay")?.addEventListener("click", event => {
    if (event.target === $("infoOverlay")) closeInfoPanel();
  });
  $("closeConfirm")?.addEventListener("click", () => resolveConfirmation(false));
  $("cancelConfirm")?.addEventListener("click", () => resolveConfirmation(false));
  $("acceptConfirm")?.addEventListener("click", () => resolveConfirmation(true));
  $("confirmOverlay")?.addEventListener("click", event => {
    if (event.target === $("confirmOverlay")) resolveConfirmation(false);
  });

  $("authOverlay")?.addEventListener("click", event => {
    if (event.target === $("authOverlay")) {
      closeAuth();
    }
  });

  document.querySelectorAll("[data-open-auth]").forEach(button => {
    button.addEventListener("click", () => {
      openAuth(button.dataset.openAuth);
    });
  });

  document.querySelectorAll("[data-info-panel]").forEach(button => {
    button.addEventListener("click", () => {
      openInfoPanel(button.dataset.infoPanel, button);
    });
  });

  document.querySelectorAll("[data-toggle-password]").forEach(button => {
    button.addEventListener("click", () => {
      const input = button.closest(".password-input-wrap")?.querySelector("input");
      if (!input) return;

      const isVisible = input.type === "password";
      input.type = isVisible ? "text" : "password";
      button.setAttribute("aria-pressed", String(isVisible));
      button.setAttribute("aria-label", isVisible ? "Hide password" : "Show password");
    });
  });

  document.querySelectorAll(".auth-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      switchAuthTab(tab.dataset.authTab);
    });
  });

  $("loginForm")?.addEventListener("submit", auth.submitLogin);
  $("registerForm")?.addEventListener("submit", auth.submitRegister);
  $("profileSettingsForm")?.addEventListener("submit", settingsManager.saveProfile);
  $("passwordSettingsForm")?.addEventListener("submit", settingsManager.changePassword);
  $("preferencesForm")?.addEventListener("submit", settingsManager.savePreferences);
  $("logoutButton")?.addEventListener("click", auth.logout);

  document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });

  document.querySelectorAll("[data-goto]").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.goto);
    });
  });

  $("taskCategoryFilter")?.addEventListener("change", event => {
    taskManager.setCategory(event.target.value);
    taskManager.renderTasks();
  });

  $("showTaskForm")?.addEventListener("click", () => {
    taskManager.openForm();
  });

  $("retryTaskLoad")?.addEventListener("click", taskManager.load);
  $("retryFocusHistory")?.addEventListener("click", focus.loadHistory);

  $("showHabitForm")?.addEventListener("click", () => habitTracker.openForm());
  $("closeHabitForm")?.addEventListener("click", habitTracker.closeForm);
  $("cancelHabit")?.addEventListener("click", habitTracker.closeForm);
  $("habitForm")?.addEventListener("submit", habitTracker.save);
  $("habitList")?.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("#retryHabits")) {
      habitTracker.load();
      return;
    }
    habitTracker.handleAction(event);
  });

  $("focusToggle")?.addEventListener("click", focus.toggle);
  $("focusReset")?.addEventListener("click", focus.reset);

  $("closeTaskForm")?.addEventListener("click", taskManager.closeForm);
  $("cancelTask")?.addEventListener("click", taskManager.closeForm);
  $("taskForm")?.addEventListener("submit", taskManager.save);

  $("taskDaily")?.addEventListener("change", event => {
    $("taskDate").disabled = event.target.checked;

    if (event.target.checked) {
      $("taskDate").value = "";
    }
  });

  $("taskForm")?.addEventListener("reset", () => {
    $("taskDate").disabled = false;
  });

  $("globalSearch")?.addEventListener("input", () => {
    if (currentPage !== "tasks") {
      showPage("tasks");
    }

    taskManager.renderTasks();
  });

  $("sortTasks")?.addEventListener("change", taskManager.renderTasks);

  document.querySelectorAll(".filter-tab").forEach(button => {
    button.addEventListener("click", () => {
      taskManager.setFilter(button.dataset.filter);
      taskManager.renderTasks();
    });
  });

  $("prevMonth").addEventListener("click", calendar.previousMonth);
  $("nextMonth").addEventListener("click", calendar.nextMonth);
  $("calendarGrid").addEventListener("click", calendar.selectDate);

  $("themeToggle").addEventListener("click", () => {
    setTheme(
      document.body.classList.contains("light")
        ? "dark"
        : "light"
    );
  });

  $("topNotifications").addEventListener("click", () => {
    showPage("notifications");
  });

  $("clearNotifications").addEventListener("click", () => {
    notifications.markAllRead();
    notifications.render();
    showToast("All deadline alerts marked as read.");
  });

  $("mobileMenu").addEventListener("click", () => {
    setMobileSidebarOpen(!$("sidebar").classList.contains("open"));
  });

  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    const profileMenu = $("profileMenu");
    if (
      profileMenu &&
      !profileMenu.classList.contains("hidden") &&
      !target?.closest(".profile-menu-wrap")
    ) {
      setProfileMenuOpen(false);
    }

    if (
      $("sidebar").classList.contains("open") &&
      !target?.closest("#sidebar") &&
      !target?.closest("#mobileMenu")
    ) {
      setMobileSidebarOpen(false);
    }
  });

  document.addEventListener("keydown", event => {
    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      $("globalSearch").focus();
    }

    if (event.key === "Escape") {
      const profileMenu = $("profileMenu");
      if (profileMenu && !profileMenu.classList.contains("hidden")) {
        setProfileMenuOpen(false);
        $("profileButton").focus();
        return;
      }

      if (!$("confirmOverlay").classList.contains("hidden")) {
        resolveConfirmation(false);
        return;
      }

      if ($("infoOverlay").classList.contains("is-open")) {
        closeInfoPanel();
        return;
      }

      if (!$("authOverlay").classList.contains("hidden")) {
        closeAuth();
        return;
      }

      taskManager.closeForm();
      setMobileSidebarOpen(false);
    }

    if (event.key === "Tab") {
      const activeDialog = $("infoOverlay").classList.contains("is-open")
        ? $("infoOverlay").querySelector(".info-panel")
        : !$("confirmOverlay").classList.contains("hidden")
          ? $("confirmOverlay").querySelector(".confirm-modal")
          : !$("authOverlay").classList.contains("hidden")
            ? $("authOverlay").querySelector(".auth-modal")
            : null;

      if (!activeDialog) return;

      const focusable = [...activeDialog.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )].filter(element => element.getClientRects().length);

      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener("resize", () => {
    if (currentPage === "analytics") {
      analytics.render();
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  setTheme(localStorage.getItem("taskflow-theme") || "dark");

  setupEvents();
  showPage("dashboard");
  setupLandingAnimations();

  const loggedIn = await auth.checkSession();

  if (loggedIn) {
    await taskManager.load();
  }
});

function showAuthError(message) {
  const authError = $("authError");
  if (!authError) return;

  authError.textContent = message;
  authError.classList.remove("hidden");

  showToast(message, "error");
}

function clearAuthError() {
  const authError = $("authError");
  if (!authError) return;

  authError.textContent = "";
  authError.classList.add("hidden");
}