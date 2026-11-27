import assert from "node:assert/strict";
import { test } from "node:test";
import { createAuthController } from "./modules/auth.mjs";

function authFixture({ response, sessionError, confirmation = true } = {}) {
  const elements = {
    loginEmail: { value: "user@example.com", focus() { this.focused = true; } },
    loginPassword: { value: "password123", focus() { this.focused = true; } },
    registerName: { value: "User", focus() { this.focused = true; } },
    registerEmail: { value: "user@example.com", focus() { this.focused = true; } },
    registerPassword: { value: "password123", focus() { this.focused = true; } }
  };
  const calls = [];
  const messages = [];
  const sessions = [];
  let token = "existing-token";
  const controller = createAuthController({
    authRequest: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/me") && sessionError) throw sessionError;
      return response || { token: "new-token", user: { id: "user-1" } };
    },
    endpoint: "/api/auth",
    getToken: () => token,
    setSession: (nextToken, user) => {
      token = nextToken;
      sessions.push({ token: nextToken, user });
    },
    loadTasks: async () => calls.push({ type: "loadTasks" }),
    showToast: (message, type) => messages.push({ message, type }),
    showAuthError: message => messages.push({ message, type: "auth-error" }),
    clearAuthError: () => {},
    closeAuth: () => calls.push({ type: "closeAuth" }),
    requestConfirmation: async () => confirmation,
    clearTasks: () => calls.push({ type: "clearTasks" }),
    renderAll: () => calls.push({ type: "renderAll" }),
    documentRef: { getElementById: id => elements[id] }
  });
  return { controller, elements, calls, messages, sessions, getToken: () => token };
}

test("login and registration validate fields before making requests", async () => {
  const fixture = authFixture();
  fixture.elements.loginEmail.value = "bad";
  await fixture.controller.submitLogin({ preventDefault() {} });
  assert.equal(fixture.calls.length, 0);
  assert.equal(fixture.messages[0].type, "auth-error");
  assert.equal(fixture.elements.loginEmail.focused, true);

  fixture.elements.registerPassword.value = "short";
  await fixture.controller.submitRegister({ preventDefault() {} });
  assert.equal(fixture.calls.length, 0);
  assert.match(fixture.messages[1].message, /8 characters/);
});

test("successful login stores session, loads user tasks, and closes the modal", async () => {
  const fixture = authFixture();
  await fixture.controller.submitLogin({ preventDefault() {} });
  assert.equal(fixture.getToken(), "new-token");
  assert.equal(fixture.sessions[0].user.id, "user-1");
  assert.equal(fixture.calls.some(call => call.type === "loadTasks"), true);
  assert.equal(fixture.calls.some(call => call.type === "closeAuth"), true);
});

test("transient session verification errors preserve tokens; invalid tokens clear them", async () => {
  const networkError = new Error("offline");
  const offline = authFixture({ sessionError: networkError });
  assert.equal(await offline.controller.checkSession(), false);
  assert.equal(offline.getToken(), "existing-token");
  assert.equal(offline.sessions.length, 0);
  assert.match(offline.messages[0].message, /Check your connection/);

  const unauthorized = new Error("expired");
  unauthorized.status = 401;
  const expired = authFixture({ sessionError: unauthorized });
  assert.equal(await expired.controller.checkSession(), false);
  assert.equal(expired.getToken(), "");
  assert.equal(expired.sessions[0].user, null);
});

test("logout honors cancellation and clears the local session only after confirmation", async () => {
  const cancelled = authFixture({ confirmation: false });
  await cancelled.controller.logout();
  assert.equal(cancelled.getToken(), "existing-token");

  const confirmed = authFixture();
  await confirmed.controller.logout();
  assert.equal(confirmed.getToken(), "");
  assert.equal(confirmed.calls.some(call => call.type === "clearTasks"), true);
  assert.equal(confirmed.calls.some(call => call.type === "renderAll"), true);
});
