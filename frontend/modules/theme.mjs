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

    documentRef.getElementById("themeText").textContent = isLight ? "Dark mode" : "Light mode";
    documentRef.getElementById("themeIcon").textContent = isLight ? "☀" : "☾";
    documentRef.getElementById("themeToggle").setAttribute("aria-checked", String(isLight));
    documentRef.getElementById("themeToggle").setAttribute(
      "aria-label",
      isLight ? "Switch to dark theme" : "Switch to light theme"
    );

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
