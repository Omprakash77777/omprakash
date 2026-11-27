export function createExportManager({
  request,
  authenticatedFetch,
  endpoint,
  dateKey,
  showToast,
  $,
  documentRef = document,
  windowRef = window,
  BlobRef = Blob,
  URLRef = URL
}) {
  function containsSensitiveField(value) {
    if (Array.isArray(value)) return value.some(containsSensitiveField);
    if (!value || typeof value !== "object") return false;
    return Object.entries(value).some(([key, child]) =>
      /password|token|secret|jwt/i.test(key) || containsSensitiveField(child)
    );
  }

  function isValidBackupPayload(data) {
    return data?.format === "taskflow-backup" &&
      data.version === 1 &&
      typeof data.exportedAt === "string" &&
      data.user &&
      typeof data.user.name === "string" &&
      typeof data.user.email === "string" &&
      data.preferences &&
      ["dark", "light"].includes(data.preferences.theme) &&
      Number.isInteger(data.preferences.focusDuration) &&
      data.preferences.focusDuration >= 1 &&
      data.preferences.focusDuration <= 180 &&
      Number.isInteger(data.preferences.breakDuration) &&
      data.preferences.breakDuration >= 1 &&
      data.preferences.breakDuration <= 60 &&
      Array.isArray(data.categories) &&
      data.categories.every(category => typeof category === "string") &&
      Array.isArray(data.tasks) &&
      data.tasks.every(task =>
        task &&
        typeof task.id === "string" &&
        typeof task.title === "string" &&
        typeof task.priority === "string" &&
        typeof task.category === "string" &&
        Array.isArray(task.tags) &&
        task.tags.every(tag => typeof tag === "string") &&
        Array.isArray(task.subtasks) &&
        task.subtasks.every(subtask =>
          subtask &&
          typeof subtask.title === "string" &&
          typeof subtask.completed === "boolean"
        )
      ) &&
      Array.isArray(data.habits) &&
      data.habits.every(habit =>
        habit &&
        typeof habit.id === "string" &&
        typeof habit.name === "string" &&
        typeof habit.description === "string" &&
        Array.isArray(habit.completions) &&
        habit.completions.every(completion =>
          completion &&
          /^\d{4}-\d{2}-\d{2}$/.test(completion.date) &&
          typeof completion.completedAt === "string"
        )
      ) &&
      Array.isArray(data.focusSessions) &&
      data.focusSessions.every(session =>
        session &&
        typeof session.id === "string" &&
        Number.isInteger(session.durationMinutes) &&
        session.durationMinutes >= 1 &&
        session.durationMinutes <= 180 &&
        typeof session.startedAt === "string" &&
        typeof session.completedAt === "string"
      ) &&
      !containsSensitiveField(data);
  }

  function downloadBlob(blob, filename) {
    const url = URLRef.createObjectURL(blob);
    const link = documentRef.createElement("a");
    link.href = url;
    link.download = filename;
    link.hidden = true;
    documentRef.body.append(link);
    link.click();
    link.remove();
    windowRef.setTimeout(() => URLRef.revokeObjectURL(url), 1000);
  }

  async function downloadJsonBackup() {
    const button = $("exportJsonButton");
    button.disabled = true;
    button.textContent = "Preparing backup…";
    try {
      const data = await request(endpoint);
      if (!isValidBackupPayload(data)) {
        throw new Error("The backup data did not pass validation.");
      }

      const blob = new BlobRef(
        [JSON.stringify(data, null, 2)],
        { type: "application/json;charset=utf-8" }
      );
      downloadBlob(blob, `taskflow-backup-${dateKey(new Date())}.json`);
      showToast("Your JSON backup is ready.", "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Download JSON backup";
    }
  }

  async function exportTasksCsv() {
    const button = $("exportCsvButton");
    button.disabled = true;
    button.textContent = "Preparing CSV…";
    try {
      const response = await authenticatedFetch(`${endpoint}/tasks.csv`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.message || "Unable to export your tasks as CSV.");
      }
      if (!(response.headers.get("content-type") || "").includes("text/csv")) {
        throw new Error("The server returned an invalid CSV export.");
      }

      const blob = await response.blob();
      if (!blob.size) throw new Error("The CSV export was empty.");
      downloadBlob(blob, `taskflow-tasks-${dateKey(new Date())}.csv`);
      showToast("Your task CSV is ready.", "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Export tasks as CSV";
    }
  }

  return {
    downloadJsonBackup,
    exportTasksCsv,
    isValidBackupPayload
  };
}
