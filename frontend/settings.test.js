import assert from "node:assert/strict";
import { test } from "node:test";
import { createSettingsManager } from "./modules/settings.mjs";
import { isValidEmail } from "./modules/utils.mjs";

function settingsFixture() {
  let user = {
    id: "user-1",
    name: "Original",
    email: "original@example.com",
    preferences: { theme: "dark", focusDuration: 25, breakDuration: 5 }
  };
  const calls = [];
  const messages = [];
  const themes = [];
  let focusRenders = 0;
  const elements = {
    settingsName: { value: "", focus() {} },
    settingsEmail: { value: "", focus() {} },
    settingsFocusDuration: { value: "25", focus() {} },
    settingsBreakDuration: { value: "5", focus() {} },
    saveProfile: { disabled: false, textContent: "" },
    currentPassword: { value: "current123", focus() {} },
    newPassword: { value: "newpass123", focus() {} },
    confirmNewPassword: { value: "newpass123", focus() {} },
    changePassword: { disabled: false, textContent: "" },
    passwordSettingsForm: { reset() {} },
    savePreferences: { disabled: false, textContent: "" }
  };
  const manager = createSettingsManager({
    request: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/profile")) {
        return {
          token: "refreshed-token",
          user: { ...user, ...JSON.parse(options.body) },
          message: "Profile updated."
        };
      }
      if (url.endsWith("/preferences")) {
        const preferences = { ...user.preferences, ...JSON.parse(options.body) };
        user = { ...user, preferences };
        return { preferences };
      }
      return { message: "Password changed successfully." };
    },
    endpoint: "/api/auth",
    getUser: () => user,
    setUser: nextUser => { user = nextUser; },
    setSession: (_token, nextUser) => { user = nextUser; },
    setTheme: (theme, persist) => themes.push({ theme, persist }),
    renderFocusTimer: () => { focusRenders += 1; },
    showToast: (message, type) => messages.push({ message, type }),
    isValidEmail,
    $: id => elements[id]
  });
  return {
    manager,
    elements,
    calls,
    messages,
    themes,
    getUser: () => user,
    getFocusRenders: () => focusRenders
  };
}

test("settings validate and save profile and account preferences", async () => {
  const fixture = settingsFixture();
  fixture.manager.render();
  assert.equal(fixture.elements.settingsName.value, "Original");

  fixture.elements.settingsName.value = "Updated Name";
  fixture.elements.settingsEmail.value = "UPDATED@example.com";
  await fixture.manager.saveProfile({ preventDefault() {} });
  assert.equal(fixture.getUser().name, "Updated Name");
  assert.equal(fixture.getUser().email, "UPDATED@example.com");
  assert.equal(fixture.calls[0].url, "/api/auth/profile");

  fixture.elements.settingsFocusDuration.value = "40";
  fixture.elements.settingsBreakDuration.value = "10";
  await fixture.manager.savePreferences({ preventDefault() {} });
  assert.deepEqual(fixture.getUser().preferences, {
    theme: "dark",
    focusDuration: 40,
    breakDuration: 10
  });
  assert.deepEqual(JSON.parse(fixture.calls[1].options.body), {
    focusDuration: 40,
    breakDuration: 10
  });
  assert.deepEqual(fixture.themes, []);
  assert.equal(fixture.getFocusRenders(), 1);
});

test("global theme changes remain savable without a settings dropdown", async () => {
  const fixture = settingsFixture();
  await fixture.manager.saveUserPreferences({ theme: "light" });

  assert.equal(fixture.getUser().preferences.theme, "light");
  assert.deepEqual(fixture.themes, [{ theme: "light", persist: false }]);
});

test("settings reject invalid preferences and mismatched passwords", async () => {
  const fixture = settingsFixture();
  fixture.elements.settingsFocusDuration.value = "181";
  await fixture.manager.savePreferences({ preventDefault() {} });
  assert.equal(fixture.calls.length, 0);
  assert.match(fixture.messages[0].message, /1 to 180/);

  fixture.elements.newPassword.value = "newpass123";
  fixture.elements.confirmNewPassword.value = "different123";
  await fixture.manager.changePassword({ preventDefault() {} });
  assert.equal(fixture.calls.length, 0);
  assert.match(fixture.messages[1].message, /do not match/);
});

test("password changes require the current password before submitting", async () => {
  const fixture = settingsFixture();
  fixture.elements.currentPassword.value = "";

  await fixture.manager.changePassword({ preventDefault() {} });

  assert.equal(fixture.calls.length, 0);
  assert.match(fixture.messages[0].message, /current password/i);
});
