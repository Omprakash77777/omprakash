export function createFocusTimer({
  request,
  endpoint,
  getPreferences,
  showToast,
  setInlineStatus,
  escapeHTML,
  emptyMessage,
  $,
  windowRef = window,
  now = () => Date.now()
}) {
  const timer = {
    phase: "focus",
    remainingSeconds: 25 * 60,
    deadline: null,
    interval: null,
    startedAt: null,
    durationMinutes: 25,
    running: false
  };
  let sessions = [];
  let historyLoaded = false;

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
  }

  function render() {
    const display = $("focusTimerDisplay");
    if (!display) return;

    const preferences = getPreferences();
    if (!timer.running && !timer.startedAt && timer.phase === "focus") {
      timer.durationMinutes = preferences.focusDuration;
      timer.remainingSeconds = preferences.focusDuration * 60;
    }

    display.textContent = formatTime(timer.remainingSeconds);
    $("focusTimerPhase").textContent = timer.phase.toUpperCase();
    $("focusToggle").textContent = timer.running
      ? "Pause"
      : timer.startedAt || timer.phase === "break"
        ? "Resume"
        : "Start focus";

    if (timer.running) {
      $("focusTimerStatus").textContent = timer.phase === "focus"
        ? "Focus session running. Moving around TaskFlow will not stop it."
        : "Break timer running. Take a moment away from your tasks.";
    } else if (timer.startedAt || timer.phase === "break") {
      $("focusTimerStatus").textContent = "Timer paused. Resume when you are ready.";
    } else {
      $("focusTimerStatus").textContent = `Ready for a ${preferences.focusDuration}-minute focus session.`;
    }
  }

  function renderHistory() {
    const list = $("focusHistoryList");
    if (!list) return;
    setInlineStatus("focusHistoryStatus");
    list.innerHTML = sessions.length
      ? sessions.map(session => {
        const completedAt = new Date(session.completedAt);
        return `<article class="focus-session"><div><strong>${escapeHTML(completedAt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }))}</strong><time datetime="${escapeHTML(completedAt.toISOString())}">${escapeHTML(completedAt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}</time></div><span class="focus-session-minutes">${Number(session.durationMinutes)} min</span></article>`;
      }).join("")
      : emptyMessage("Complete a focus session to start your history.");
  }

  function notifyCompletion(message) {
    showToast(message, "success");
    if (windowRef.Notification?.permission === "granted") {
      new windowRef.Notification("TaskFlow Focus", { body: message });
    }
  }

  async function saveCompletedSession(startedAt, durationMinutes) {
    try {
      const session = await request(endpoint, {
        method: "POST",
        body: JSON.stringify({
          durationMinutes,
          startedAt: new Date(startedAt).toISOString()
        })
      });
      sessions.unshift(session);
      sessions = sessions.slice(0, 50);
      historyLoaded = true;
      renderHistory();
    } catch (error) {
      setInlineStatus("focusHistoryStatus", error.message, true);
      showToast(`Focus session finished, but history could not be saved: ${error.message}`, "error");
    }
  }

  function tick() {
    if (!timer.running) return;
    timer.remainingSeconds = Math.max(
      0,
      Math.ceil((timer.deadline - now()) / 1000)
    );

    if (timer.remainingSeconds > 0) {
      $("focusTimerDisplay").textContent = formatTime(timer.remainingSeconds);
      return;
    }

    if (timer.interval) windowRef.clearInterval(timer.interval);
    timer.interval = null;
    timer.running = false;
    timer.deadline = null;

    if (timer.phase === "focus") {
      const startedAt = timer.startedAt;
      const durationMinutes = timer.durationMinutes;
      timer.startedAt = null;
      timer.phase = "break";
      timer.remainingSeconds = getPreferences().breakDuration * 60;
      void saveCompletedSession(startedAt, durationMinutes);
      notifyCompletion(`Focus session complete. Your ${getPreferences().breakDuration}-minute break starts now.`);
      startTicker();
      return;
    }

    notifyCompletion("Break complete. Ready for another focus session?");
    timer.phase = "focus";
    timer.remainingSeconds = getPreferences().focusDuration * 60;
    timer.startedAt = null;
    render();
  }

  function startTicker() {
    if (timer.interval) windowRef.clearInterval(timer.interval);
    timer.running = true;
    timer.deadline = now() + timer.remainingSeconds * 1000;
    timer.interval = windowRef.setInterval(tick, 250);
    render();
  }

  function pause() {
    if (!timer.running) return;
    timer.remainingSeconds = Math.max(
      0,
      Math.ceil((timer.deadline - now()) / 1000)
    );
    timer.running = false;
    timer.deadline = null;
    if (timer.interval) windowRef.clearInterval(timer.interval);
    timer.interval = null;
    render();
  }

  function toggle() {
    if (timer.running) {
      pause();
      return;
    }

    if (timer.phase === "focus" && !timer.startedAt) {
      timer.durationMinutes = getPreferences().focusDuration;
      timer.remainingSeconds = timer.durationMinutes * 60;
      timer.startedAt = now();
    }
    startTicker();
  }

  function reset() {
    if (timer.interval) windowRef.clearInterval(timer.interval);
    timer.phase = "focus";
    timer.remainingSeconds = getPreferences().focusDuration * 60;
    timer.deadline = null;
    timer.interval = null;
    timer.startedAt = null;
    timer.durationMinutes = getPreferences().focusDuration;
    timer.running = false;
    render();
  }

  async function loadHistory() {
    setInlineStatus("focusHistoryStatus", "Loading session history…");
    try {
      sessions = await request(endpoint);
      historyLoaded = true;
      renderHistory();
    } catch (error) {
      historyLoaded = false;
      setInlineStatus("focusHistoryStatus", `${error.message} Use Retry to try again.`, true);
    }
  }

  function resetForAccount() {
    sessions = [];
    historyLoaded = false;
    reset();
    renderHistory();
    setInlineStatus("focusHistoryStatus");
  }

  return {
    render,
    renderHistory,
    loadHistory,
    reset,
    resetForAccount,
    toggle,
    historyLoaded: () => historyLoaded,
    getState: () => ({ ...timer })
  };
}
