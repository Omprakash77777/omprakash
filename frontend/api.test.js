import assert from "node:assert/strict";
import { test } from "node:test";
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

test("API client retains deployed endpoints and attaches the current token", async () => {
  assert.equal(API, "https://omprakash-1.onrender.com/api/tasks");
  assert.equal(AUTH_API, "https://omprakash-1.onrender.com/api/auth");
  assert.equal(HABITS_API, "https://omprakash-1.onrender.com/api/habits");
  assert.equal(FOCUS_SESSIONS_API, "https://omprakash-1.onrender.com/api/focus-sessions");
  assert.equal(EXPORT_API, "https://omprakash-1.onrender.com/api/export");

  setAuthToken("test-token");
  let observed;
  await authenticatedFetch("/private", {}, async (url, options) => {
    observed = { url, options };
    return new Response(null, { status: 204 });
  });
  assert.equal(observed.url, "/private");
  assert.equal(observed.options.headers.Authorization, "Bearer test-token");
  setAuthToken("");
});

test("API request handles JSON, empty success, and server errors", async () => {
  const result = await request("/ok", {
    method: "POST",
    body: JSON.stringify({ title: "Test" })
  }, async (_url, options) => {
    assert.equal(options.headers["Content-Type"], "application/json");
    return new Response(JSON.stringify({ saved: true }), {
      status: 201,
      headers: { "Content-Type": "application/json" }
    });
  });
  assert.deepEqual(result, { saved: true });

  const empty = await request("/empty", {}, async () => new Response(null, { status: 204 }));
  assert.equal(empty, null);

  await assert.rejects(
    request("/failure", {}, async () => new Response(
      JSON.stringify({ message: "Denied" }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    )),
    error => error.message === "Denied" && error.status === 403
  );
});

test("authentication requests do not attach a bearer token", async () => {
  setAuthToken("must-not-be-sent");
  let observedHeaders;
  const result = await authRequest("/login", {
    method: "POST",
    body: JSON.stringify({ email: "test@example.com" })
  }, async (_url, options) => {
    observedHeaders = options.headers;
    return new Response(JSON.stringify({ token: "new-token" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  });
  assert.equal(observedHeaders.Authorization, undefined);
  assert.deepEqual(result, { token: "new-token" });

  await assert.rejects(
    authRequest("/login", {}, async () => new Response(
      JSON.stringify({ message: "Invalid credentials" }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    )),
    error => error.message === "Invalid credentials" && error.status === 401
  );
  setAuthToken("");
});
