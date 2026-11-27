import assert from "node:assert/strict";
import { test } from "node:test";
import { createExportManager } from "./modules/exports.mjs";
import { dateKey } from "./modules/utils.mjs";

function validBackup() {
  return {
    format: "taskflow-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    user: { name: "Test User", email: "test@example.com" },
    preferences: { theme: "dark", focusDuration: 25, breakDuration: 5 },
    categories: [],
    tasks: [],
    habits: [],
    focusSessions: []
  };
}

function exportFixture({ backup = validBackup(), csvResponse } = {}) {
  const downloads = [];
  const messages = [];
  const timeouts = [];
  const buttons = {
    exportJsonButton: { disabled: false, textContent: "" },
    exportCsvButton: { disabled: false, textContent: "" }
  };
  const manager = createExportManager({
    request: async () => backup,
    authenticatedFetch: async () => csvResponse || new Response("\uFEFFid,title\r\n", {
      status: 200,
      headers: { "Content-Type": "text/csv; charset=utf-8" }
    }),
    endpoint: "/api/export",
    dateKey,
    showToast: (message, type) => messages.push({ message, type }),
    $: id => buttons[id],
    documentRef: {
      body: { append() {} },
      createElement: () => ({
        click() { downloads.push({ filename: this.download, href: this.href }); },
        remove() {}
      })
    },
    windowRef: { setTimeout(callback, delay) { timeouts.push({ callback, delay }); } },
    BlobRef: Blob,
    URLRef: {
      createObjectURL: () => "blob:test",
      revokeObjectURL: () => {}
    }
  });
  return { manager, downloads, messages, buttons, timeouts };
}

test("backup validation rejects sensitive fields and malformed collections", () => {
  const { manager } = exportFixture();
  assert.equal(manager.isValidBackupPayload(validBackup()), true);
  assert.equal(manager.isValidBackupPayload({
    ...validBackup(),
    tasks: [{
      id: "task-1",
      title: "x",
      priority: "Low",
      category: "Other",
      tags: [],
      subtasks: [],
      password: "unsafe"
    }]
  }), false);
  assert.equal(manager.isValidBackupPayload({
    ...validBackup(),
    habits: [{ id: "habit-1", completions: [{ date: "2026-02-31", completedAt: "now" }] }]
  }), false);
});

test("JSON and CSV exports download with clear status and filenames", async () => {
  const fixture = exportFixture();
  await fixture.manager.downloadJsonBackup();
  await fixture.manager.exportTasksCsv();

  assert.equal(fixture.downloads.length, 2);
  assert.match(fixture.downloads[0].filename, /^taskflow-backup-\d{4}-\d{2}-\d{2}\.json$/);
  assert.match(fixture.downloads[1].filename, /^taskflow-tasks-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.deepEqual(fixture.messages.map(item => item.type), ["success", "success"]);
  assert.equal(fixture.buttons.exportJsonButton.disabled, false);
  assert.equal(fixture.buttons.exportCsvButton.disabled, false);
  assert.deepEqual(fixture.timeouts.map(item => item.delay), [1000, 1000]);
});

test("invalid backups and CSV responses fail visibly without downloading", async () => {
  const badBackup = exportFixture({ backup: { ...validBackup(), token: "secret" } });
  await badBackup.manager.downloadJsonBackup();
  assert.equal(badBackup.downloads.length, 0);
  assert.equal(badBackup.messages[0].type, "error");
  assert.match(badBackup.messages[0].message, /validation/);

  const badCsv = exportFixture({
    csvResponse: new Response("wrong format", {
      status: 200,
      headers: { "Content-Type": "text/plain" }
    })
  });
  await badCsv.manager.exportTasksCsv();
  assert.equal(badCsv.downloads.length, 0);
  assert.equal(badCsv.messages[0].type, "error");
});
