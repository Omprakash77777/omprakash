export function createHabitTracker({
  request,
  endpoint,
  $,
  dateKey,
  escapeHTML,
  emptyMessage,
  showToast,
  requestConfirmation,
  setInlineStatus
}) {
  let habits = [];
  let loaded = false;

  async function load() {
    setInlineStatus("habitsStatus", "Loading your habits…");
    try {
      habits = await request(endpoint);
      loaded = true;
      setInlineStatus("habitsStatus");
      render();
    } catch (error) {
      setInlineStatus("habitsStatus", `${error.message} Use Retry to try again.`, true);
      $("habitList").innerHTML = `<button class="secondary-button" id="retryHabits" type="button">Retry</button>`;
    }
  }

  function completionDates(habit) {
    return new Set((habit.completions || []).map(completion => completion.date));
  }

  function getStats(dates) {
    const today = new Date();
    const todayDate = dateKey(today);
    const weekdayFromMonday = (today.getDay() + 6) % 7;
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - weekdayFromMonday);
    const weekDates = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(weekStart);
      date.setDate(weekStart.getDate() + index);
      return dateKey(date);
    });
    const monthPrefix = todayDate.slice(0, 7);
    const completedThisMonth = [...dates]
      .filter(date => date.startsWith(monthPrefix)).length;

    let streak = 0;
    const cursor = new Date(today);
    if (!dates.has(todayDate)) cursor.setDate(cursor.getDate() - 1);
    while (dates.has(dateKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      todayDate,
      weekCount: weekDates.filter(date => dates.has(date)).length,
      completedThisMonth,
      streak
    };
  }

  function habitHTML(habit) {
    const dates = completionDates(habit);
    const stats = getStats(dates);
    const history = Array.from({ length: 14 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (13 - index));
      const key = dateKey(date);
      const complete = dates.has(key);
      const weekday = date.toLocaleDateString(undefined, { weekday: "narrow" });
      const classes = [
        "habit-history-day",
        complete ? "is-complete" : "",
        key === stats.todayDate ? "is-today" : ""
      ].filter(Boolean).join(" ");
      const label = escapeHTML(date.toLocaleDateString());
      return `<span class="${classes}" title="${label}" aria-label="${label}${complete ? ", completed" : ", not completed"}"><i aria-hidden="true">${complete ? "✓" : "•"}</i>${escapeHTML(weekday)}</span>`;
    }).join("");
    const completedToday = dates.has(stats.todayDate);
    const safeId = escapeHTML(habit.id);
    const safeName = escapeHTML(habit.name);

    return `
      <article class="habit-card" data-habit-id="${safeId}">
        <div class="habit-card-heading">
          <div><h3>${safeName}</h3>${habit.description ? `<p>${escapeHTML(habit.description)}</p>` : ""}</div>
          <div class="habit-actions">
            <button class="habit-action" type="button" data-habit-action="edit" data-habit-id="${safeId}" aria-label="Edit ${safeName}" title="Edit habit">✎</button>
            <button class="habit-action" type="button" data-habit-action="delete" data-habit-id="${safeId}" aria-label="Delete ${safeName}" title="Delete habit">×</button>
          </div>
        </div>
        <div class="habit-today">
          <span>${completedToday ? "Completed today" : "Mark today's habit complete"}</span>
          <button type="button" data-habit-action="toggle" data-habit-id="${safeId}" aria-pressed="${completedToday}">${completedToday ? "Undo" : "Complete"}</button>
        </div>
        <div class="habit-stats">
          <div class="habit-stat"><strong>${stats.streak}</strong><span>Day streak</span></div>
          <div class="habit-stat"><strong>${stats.weekCount}/7</strong><span>This week</span></div>
          <div class="habit-stat"><strong>${stats.completedThisMonth}</strong><span>This month</span></div>
        </div>
        <p class="habit-history-title">Daily history · last 14 days</p>
        <div class="habit-history">${history}</div>
      </article>
    `;
  }

  function render() {
    const list = $("habitList");
    if (!list) return;
    list.innerHTML = habits.length
      ? habits.map(habitHTML).join("")
      : emptyMessage("No habits yet. Add one small routine to get started.");
  }

  function openForm(habit = null) {
    $("habitFormPanel").classList.remove("hidden");
    $("habitFormTitle").textContent = habit ? "Edit habit" : "Create a habit";
    $("editHabitId").value = habit?.id || "";
    $("habitName").value = habit?.name || "";
    $("habitDescription").value = habit?.description || "";
    $("saveHabit").textContent = habit ? "Save changes" : "Save habit";
    $("habitName").focus();
  }

  function closeForm() {
    $("habitFormPanel").classList.add("hidden");
    $("habitForm").reset();
    $("editHabitId").value = "";
    $("saveHabit").textContent = "Save habit";
  }

  async function save(event) {
    event.preventDefault();
    const name = $("habitName").value.trim();
    const description = $("habitDescription").value.trim();
    const id = $("editHabitId").value;
    const button = $("saveHabit");

    if (!name || name.length > 80) {
      showToast("Habit name must be between 1 and 80 characters.", "error");
      $("habitName").focus();
      return;
    }
    if (description.length > 240) {
      showToast("Habit description must be 240 characters or fewer.", "error");
      $("habitDescription").focus();
      return;
    }

    button.disabled = true;
    button.textContent = "Saving…";
    try {
      const habit = await request(id ? `${endpoint}/${id}` : endpoint, {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify({ name, description })
      });
      if (id) habits = habits.map(existing => existing.id === id ? habit : existing);
      else habits.unshift(habit);
      loaded = true;
      closeForm();
      render();
      showToast(id ? "Habit updated." : "Habit created.", "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = id ? "Save changes" : "Save habit";
    }
  }

  async function handleAction(event) {
    const button = event.target.closest("button[data-habit-action]");
    if (!button) return;
    const habit = habits.find(item => item.id === button.dataset.habitId);
    if (!habit) return;

    if (button.dataset.habitAction === "edit") {
      openForm(habit);
      return;
    }

    if (button.dataset.habitAction === "delete") {
      const confirmed = await requestConfirmation(
        "Delete this habit?",
        `“${habit.name}” and its completion history will be permanently deleted.`,
        "Delete habit"
      );
      if (!confirmed) return;
      try {
        await request(`${endpoint}/${habit.id}`, { method: "DELETE" });
        habits = habits.filter(item => item.id !== habit.id);
        render();
        showToast("Habit deleted.", "success");
      } catch (error) {
        showToast(error.message, "error");
      }
      return;
    }

    if (button.dataset.habitAction === "toggle") {
      const today = dateKey(new Date());
      const completed = !completionDates(habit).has(today);
      button.disabled = true;
      try {
        const updated = await request(`${endpoint}/${habit.id}/completion`, {
          method: "PATCH",
          body: JSON.stringify({ date: today, completed })
        });
        habits = habits.map(item => item.id === habit.id ? updated : item);
        render();
        showToast(completed ? "Habit marked complete." : "Completion removed.", "success");
      } catch (error) {
        button.disabled = false;
        showToast(error.message, "error");
      }
    }
  }

  function reset() {
    habits = [];
    loaded = false;
    render();
  }

  return {
    load,
    render,
    openForm,
    closeForm,
    save,
    handleAction,
    reset,
    loaded: () => loaded
  };
}
