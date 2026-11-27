export function createThemeManager({
  getCurrentPage,
  getCurrentUser,
  savePreferences,
  renderAnalytics,
  showToast,
  documentRef = document,
  windowRef = window,
  storage = localStorage
}) {
  function setTheme(theme, persist = true) {
    const selectedTheme = theme === "light" ? "light" : "dark";
    const isLight = selectedTheme === "light";
    documentRef.body.classList.add("theme-changing");
    documentRef.body.classList.toggle("light", isLight);

    const nextThemeAction = isLight ? "Switch to dark theme" : "Switch to light theme";
    documentRef.getElementById("themeText").textContent = isLight ? "Dark mode" : "Light mode";
    documentRef.getElementById("themeIcon").textContent = isLight ? "☀" : "☾";
    const themeToggle = documentRef.getElementById("themeToggle");
    themeToggle.setAttribute("aria-checked", String(isLight));
    themeToggle.setAttribute("aria-label", nextThemeAction);
    themeToggle.setAttribute("data-tooltip", nextThemeAction);

    storage.setItem("taskflow-theme", selectedTheme);
    if (persist && getCurrentUser()) {
      savePreferences({ theme: selectedTheme }).catch(error => {
        showToast(
          `Theme changed on this device, but could not be saved to your account: ${error.message}`,
          "error"
        );
      });
    }

    if (getCurrentPage() === "analytics") renderAnalytics();
    windowRef.setTimeout(() => {
      documentRef.body.classList.remove("theme-changing");
    }, 240);
  }

  return { setTheme };
}
