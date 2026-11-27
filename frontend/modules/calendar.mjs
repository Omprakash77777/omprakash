export function createCalendar({ getTasks, dateKey, taskHTML, emptyMessage, $ }) {
  let calendarDate = new Date();
  let selectedDate = dateKey(new Date());

  function renderSelectedDate(tasks) {
    $("selectedDateTitle").textContent =
      new Date(selectedDate + "T00:00:00").toLocaleDateString(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long"
      });

    const dayTasks = tasks.filter(task =>
      !task.archived && (task.date === selectedDate || task.daily)
    );
    $("selectedDateTasks").innerHTML = dayTasks.length
      ? dayTasks.map(task => taskHTML(task)).join("")
      : emptyMessage("No tasks scheduled for this date.");
  }

  function render() {
    const tasks = getTasks();
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    $("calendarMonth").textContent = calendarDate.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric"
    });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = dateKey(new Date());
    let html = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      .map(day => `<div class="calendar-cell day-name">${day}</div>`)
      .join("");

    for (let index = 0; index < firstDay; index++) {
      html += `<div class="calendar-cell muted-day"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const key = dateKey(new Date(year, month, day));
      const dayTasks = tasks.filter(task =>
        !task.archived && (task.date === key || task.daily)
      );
      const dots = dayTasks.slice(0, 4).map(task =>
        `<i class="${task.priority.toLowerCase()}"></i>`
      ).join("");

      html += `
        <button class="calendar-cell
                       ${key === today ? "today" : ""}
                       ${key === selectedDate ? "selected" : ""}"
                data-date="${key}"
                aria-label="${new Date(key + "T00:00:00").toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  year: "numeric"
                })}${dayTasks.length ? `, ${dayTasks.length} task${dayTasks.length === 1 ? "" : "s"}` : ""}"
                aria-pressed="${key === selectedDate}"
                ${key === today ? 'aria-current="date"' : ""}>
          <span class="day-number">${day}</span>
          <div class="calendar-dots">${dots}</div>
        </button>
      `;
    }

    $("calendarGrid").innerHTML = html;
    renderSelectedDate(tasks);
  }

  function changeMonth(amount) {
    calendarDate.setMonth(calendarDate.getMonth() + amount);
    render();
  }

  function selectDate(event) {
    const button = event.target.closest("[data-date]");
    if (!button) return;
    selectedDate = button.dataset.date;
    render();
  }

  return {
    render,
    previousMonth: () => changeMonth(-1),
    nextMonth: () => changeMonth(1),
    selectDate
  };
}
