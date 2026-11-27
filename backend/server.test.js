const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { once } = require("node:events");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const originalJwtSecret = process.env.JWT_SECRET;
const testJwtSecret = "taskflow-test-only-signing-key";
process.env.JWT_SECRET = testJwtSecret;

let app;
let User;
let Task;
let Habit;
let FocusSession;
let server;
let origin;
let tokenA;
let userAId;
let tokenB;
let userBId;
let nextId = 0;

const users = new Map();
const tasks = new Map();
const habits = new Map();
const focusSessions = new Map();
const originalMethods = {};

function makeQuery(value) {
  return {
    select() {
      return this;
    },
    sort() {
      return this;
    },
    limit() {
      return this;
    },
    lean() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    }
  };
}

function newId(prefix) {
  nextId += 1;
  return `${prefix}-${nextId}`;
}

function makeUser(data) {
  const user = {
    _id: data._id || newId("user"),
    name: data.name,
    email: data.email,
    password: data.password,
    avatarData: data.avatarData || null,
    avatarContentType: data.avatarContentType || null,
    preferences: data.preferences || {
      theme: "dark",
      focusDuration: 25,
      breakDuration: 5
    },
    save: async function () {
      users.set(this._id, this);
      return this;
    }
  };
  return user;
}

function makeTask(data) {
  return {
    _id: data._id || newId("task"),
    userId: data.userId,
    title: data.title,
    priority: data.priority || "Medium",
    category: data.category || "Other",
    tags: data.tags || [],
    date: data.date || "",
    daily: Boolean(data.daily),
    completed: Boolean(data.completed),
    completedOn: data.completedOn || null,
    archived: Boolean(data.archived),
    subtasks: (data.subtasks || []).map(subtask => ({
      _id: subtask._id || newId("subtask"),
      title: subtask.title,
      completed: Boolean(subtask.completed)
    })),
    order: data.order || 0,
    createdAt: data.createdAt || new Date()
  };
}

function makeHabit(data) {
  return {
    _id: data._id || newId("habit"),
    userId: data.userId,
    name: data.name,
    description: data.description || "",
    completions: data.completions || [],
    createdAt: data.createdAt || new Date(),
    save: async function () {
      habits.set(this._id, this);
      return this;
    }
  };
}

function makeFocusSession(data) {
  return {
    _id: data._id || newId("focus"),
    userId: data.userId,
    durationMinutes: data.durationMinutes,
    startedAt: data.startedAt,
    completedAt: data.completedAt || new Date()
  };
}

function matchesOwner(record, filter) {
  return record && record.userId === filter.userId;
}

async function callApi(path, { method = "GET", token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${origin}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();
  return { response, data };
}

async function callBinaryApi(path, {
  method = "PUT",
  token,
  contentType,
  body
} = {}) {
  const headers = {};
  if (contentType) headers["Content-Type"] = contentType;
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${origin}${path}`, { method, headers, body });
  const responseType = response.headers.get("content-type") || "";
  const data = responseType.startsWith("image/")
    ? Buffer.from(await response.arrayBuffer())
    : await response.json();
  return { response, data };
}

before(async () => {
  ({ app, User, Task, Habit, FocusSession } = require("./server"));

  for (const [model, methods] of [
    [User, ["findOne", "findById", "countDocuments", "create"]],
    [Task, ["find", "create", "findOneAndUpdate", "findOneAndDelete", "updateMany"]],
    [Habit, ["find", "create", "findOneAndUpdate", "findOne", "findOneAndDelete"]],
    [FocusSession, ["find", "create"]]
  ]) {
    originalMethods[model.modelName] = {};
    for (const method of methods) {
      originalMethods[model.modelName][method] = model[method];
    }
  }

  User.findOne = filter => makeQuery(
    [...users.values()].find(user => user.email === filter.email) || null
  );
  User.findById = id => makeQuery(users.get(String(id)) || null);
  User.countDocuments = async () => users.size;
  User.create = async data => {
    const user = makeUser(data);
    users.set(user._id, user);
    return user;
  };

  Task.find = filter => makeQuery(
    [...tasks.values()].filter(task => matchesOwner(task, filter))
  );
  Task.create = async data => {
    const task = makeTask(data);
    tasks.set(task._id, task);
    return task;
  };
  Task.findOneAndUpdate = async (filter, update) => {
    const task = tasks.get(String(filter._id));
    if (!matchesOwner(task, filter)) return null;
    Object.assign(task, update.$set);
    return task;
  };
  Task.findOneAndDelete = async filter => {
    const task = tasks.get(String(filter._id));
    if (!matchesOwner(task, filter)) return null;
    tasks.delete(task._id);
    return task;
  };
  Task.updateMany = async () => ({ modifiedCount: 0 });

  Habit.find = filter => makeQuery(
    [...habits.values()].filter(habit => matchesOwner(habit, filter))
  );
  Habit.create = async data => {
    const habit = makeHabit(data);
    habits.set(habit._id, habit);
    return habit;
  };
  Habit.findOneAndUpdate = async (filter, update) => {
    const habit = habits.get(String(filter._id));
    if (!matchesOwner(habit, filter)) return null;
    Object.assign(habit, update.$set);
    return habit;
  };
  Habit.findOne = filter => makeQuery(
    [...habits.values()].find(habit =>
      habit._id === String(filter._id) && matchesOwner(habit, filter)
    ) || null
  );
  Habit.findOneAndDelete = async filter => {
    const habit = habits.get(String(filter._id));
    if (!matchesOwner(habit, filter)) return null;
    habits.delete(habit._id);
    return habit;
  };

  FocusSession.find = filter => makeQuery(
    [...focusSessions.values()].filter(session => matchesOwner(session, filter))
  );
  FocusSession.create = async data => {
    const session = makeFocusSession(data);
    focusSessions.set(session._id, session);
    return session;
  };

  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }

  for (const [model, name] of [
    [User, "User"],
    [Task, "Task"],
    [Habit, "Habit"],
    [FocusSession, "FocusSession"]
  ]) {
    if (!model) continue;
    for (const [method, original] of Object.entries(originalMethods[name] || {})) {
      model[method] = original;
    }
  }

  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

test("authenticated TaskFlow API flows preserve user data isolation", async t => {
  await t.test("registration, login, and auth failures", async () => {
    const invalid = await callApi("/api/auth/register", {
      method: "POST",
      body: { name: "Test", email: "not-an-email", password: "password123" }
    });
    assert.equal(invalid.response.status, 400);

    const registered = await callApi("/api/auth/register", {
      method: "POST",
      body: { name: " Alice ", email: "ALICE@example.com", password: "password123" }
    });
    assert.equal(registered.response.status, 201);
    assert.equal(registered.data.user.name, "Alice");
    assert.equal(registered.data.user.email, "alice@example.com");
    assert.equal("password" in registered.data.user, false);
    tokenA = registered.data.token;
    userAId = registered.data.user.id;

    const duplicate = await callApi("/api/auth/register", {
      method: "POST",
      body: { name: "Alice", email: "alice@example.com", password: "password123" }
    });
    assert.equal(duplicate.response.status, 409);

    const login = await callApi("/api/auth/login", {
      method: "POST",
      body: { email: "ALICE@example.com", password: "password123" }
    });
    assert.equal(login.response.status, 200);
    assert.equal(login.data.user.id, userAId);

    const wrongPassword = await callApi("/api/auth/login", {
      method: "POST",
      body: { email: "alice@example.com", password: "incorrect-password" }
    });
    assert.equal(wrongPassword.response.status, 401);

    const missingAuth = await callApi("/api/habits");
    assert.equal(missingAuth.response.status, 401);

    const invalidToken = jwt.sign({ id: "unknown-user" }, "another-test-key");
    const expiredSession = await callApi("/api/habits", { token: invalidToken });
    assert.equal(expiredSession.response.status, 403);

    const accountB = await callApi("/api/auth/register", {
      method: "POST",
      body: { name: "Bob", email: "bob@example.com", password: "password456" }
    });
    assert.equal(accountB.response.status, 201);
    tokenB = accountB.data.token;
    userBId = accountB.data.user.id;
  });

  await t.test("profile, password, and preferences validation", async () => {
    const updatedProfile = await callApi("/api/auth/profile", {
      method: "PATCH",
      token: tokenA,
      body: { name: "Alice Updated", email: "alice@example.com" }
    });
    assert.equal(updatedProfile.response.status, 200);
    assert.equal(updatedProfile.data.user.name, "Alice Updated");
    assert.equal("password" in updatedProfile.data.user, false);
    tokenA = updatedProfile.data.token;

    const invalidPreferences = await callApi("/api/auth/preferences", {
      method: "PATCH",
      token: tokenA,
      body: { focusDuration: 181 }
    });
    assert.equal(invalidPreferences.response.status, 400);

    const preferences = await callApi("/api/auth/preferences", {
      method: "PATCH",
      token: tokenA,
      body: { theme: "light", focusDuration: 40, breakDuration: 10 }
    });
    assert.equal(preferences.response.status, 200);
    assert.deepEqual(preferences.data.preferences, {
      theme: "light",
      focusDuration: 40,
      breakDuration: 10
    });

    const badPassword = await callApi("/api/auth/password", {
      method: "PUT",
      token: tokenA,
      body: { currentPassword: "wrong-password", newPassword: "another123" }
    });
    assert.equal(badPassword.response.status, 400);

    const changedPassword = await callApi("/api/auth/password", {
      method: "PUT",
      token: tokenA,
      body: { currentPassword: "password123", newPassword: "another123" }
    });
    assert.equal(changedPassword.response.status, 200);
    assert.equal(changedPassword.data.message, "Password changed successfully.");
    assert.equal(await bcrypt.compare("another123", users.get(userAId).password), true);
  });

  await t.test("profile images are validated, private, and persisted per account", async () => {
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
    const unauthenticated = await callApi("/api/auth/avatar");
    assert.equal(unauthenticated.response.status, 401);

    const upload = await callBinaryApi("/api/auth/avatar", {
      token: tokenA,
      contentType: "image/png",
      body: png
    });
    assert.equal(upload.response.status, 200);
    assert.equal(upload.data.message, "Profile icon updated.");
    assert.deepEqual(users.get(userAId).avatarData, png);
    assert.equal(users.get(userAId).avatarContentType, "image/png");

    const session = await callApi("/api/auth/me", { token: tokenA });
    assert.equal("avatarData" in session.data.user, false);
    assert.equal("avatarContentType" in session.data.user, false);

    const image = await callBinaryApi("/api/auth/avatar", {
      method: "GET",
      token: tokenA
    });
    assert.equal(image.response.status, 200);
    assert.equal(image.response.headers.get("cache-control"), "private, no-store");
    assert.equal(image.response.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(image.data, png);

    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    const webp = Buffer.from("RIFF\x04\x00\x00\x00WEBP");
    for (const [contentType, body] of [
      ["image/jpeg", jpeg],
      ["image/webp", webp]
    ]) {
      const supportedImage = await callBinaryApi("/api/auth/avatar", {
        token: tokenA,
        contentType,
        body
      });
      assert.equal(supportedImage.response.status, 200);
      assert.equal(users.get(userAId).avatarContentType, contentType);
    }

    const otherAccount = await callApi("/api/auth/avatar", { token: tokenB });
    assert.equal(otherAccount.response.status, 404);

    const mismatchedType = await callBinaryApi("/api/auth/avatar", {
      token: tokenA,
      contentType: "image/jpeg",
      body: png
    });
    assert.equal(mismatchedType.response.status, 415);

    const unsupportedType = await callBinaryApi("/api/auth/avatar", {
      token: tokenA,
      contentType: "image/svg+xml",
      body: Buffer.from("<svg></svg>")
    });
    assert.equal(unsupportedType.response.status, 415);

    const tooLarge = await callBinaryApi("/api/auth/avatar", {
      token: tokenA,
      contentType: "image/png",
      body: Buffer.alloc(2 * 1024 * 1024 + 1)
    });
    assert.equal(tooLarge.response.status, 413);
    assert.deepEqual(users.get(userAId).avatarData, webp);
    assert.equal(users.get(userAId).avatarContentType, "image/webp");
  });

  await t.test("task CRUD is scoped to the authenticated user", async () => {
    const taskA = makeTask({
      userId: userAId,
      title: "Alice task",
      date: "2026-03-20"
    });
    const taskB = makeTask({
      userId: userBId,
      title: "Bob private task",
      date: "2026-03-20"
    });
    tasks.set(taskA._id, taskA);
    tasks.set(taskB._id, taskB);

    const listed = await callApi("/api/tasks", { token: tokenA });
    assert.equal(listed.response.status, 200);
    assert.deepEqual(listed.data.map(task => task.id), [taskA._id]);

    const deniedUpdate = await callApi(`/api/tasks/${taskB._id}`, {
      method: "PUT",
      token: tokenA,
      body: { completed: true }
    });
    assert.equal(deniedUpdate.response.status, 404);

    const created = await callApi("/api/tasks", {
      method: "POST",
      token: tokenA,
      body: {
        title: "Created task",
        priority: "High",
        category: "Work",
        date: "2026-03-21",
        tags: ["review"],
        subtasks: [{ title: "First step" }]
      }
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.data.title, "Created task");
    assert.equal(created.data.subtasks[0].title, "First step");

    const completed = await callApi(`/api/tasks/${taskA._id}`, {
      method: "PUT",
      token: tokenA,
      body: { completed: true }
    });
    assert.equal(completed.response.status, 200);
    assert.equal(completed.data.completed, true);

    const deleted = await callApi(`/api/tasks/${created.data.id}`, {
      method: "DELETE",
      token: tokenA
    });
    assert.equal(deleted.response.status, 200);
    assert.equal(tasks.has(created.data.id), false);
  });

  await t.test("habit creation, completion, and user isolation", async () => {
    const habitB = makeHabit({
      userId: userBId,
      name: "Private habit"
    });
    habits.set(habitB._id, habitB);

    const created = await callApi("/api/habits", {
      method: "POST",
      token: tokenA,
      body: { name: "Read", description: "Read each day" }
    });
    assert.equal(created.response.status, 201);
    const habitId = created.data.id;

    const listed = await callApi("/api/habits", { token: tokenA });
    assert.deepEqual(listed.data.map(habit => habit.id), [habitId]);

    const deniedCompletion = await callApi(`/api/habits/${habitB._id}/completion`, {
      method: "PATCH",
      token: tokenA,
      body: { date: "2026-03-20", completed: true }
    });
    assert.equal(deniedCompletion.response.status, 404);

    const completion = await callApi(`/api/habits/${habitId}/completion`, {
      method: "PATCH",
      token: tokenA,
      body: { date: "2026-03-20", completed: true }
    });
    assert.equal(completion.response.status, 200);
    assert.equal(completion.data.completions[0].date, "2026-03-20");

    const invalidDate = await callApi(`/api/habits/${habitId}/completion`, {
      method: "PATCH",
      token: tokenA,
      body: { date: "2026-02-31", completed: true }
    });
    assert.equal(invalidDate.response.status, 400);
  });

  await t.test("focus history and exports omit other users and secrets", async () => {
    const startedAt = new Date(Date.now() - 60_000).toISOString();
    const savedSession = await callApi("/api/focus-sessions", {
      method: "POST",
      token: tokenA,
      body: { durationMinutes: 1, startedAt }
    });
    assert.equal(savedSession.response.status, 201);

    const focusHistory = await callApi("/api/focus-sessions", { token: tokenA });
    assert.equal(focusHistory.data.length, 1);
    assert.equal(focusHistory.data[0].durationMinutes, 1);

    const backup = await callApi("/api/export", { token: tokenA });
    assert.equal(backup.response.status, 200);
    assert.equal(backup.data.format, "taskflow-backup");
    assert.equal(backup.data.tasks.some(task => task.title === "Bob private task"), false);
    assert.equal(backup.data.habits.some(habit => habit.name === "Private habit"), false);
    assert.equal(JSON.stringify(backup.data).match(/password|token|secret|jwt/i), null);

    const csvTask = makeTask({
      userId: userAId,
      title: '=HYPERLINK("https://example.invalid","open")',
      date: "2026-03-22"
    });
    tasks.set(csvTask._id, csvTask);
    const csv = await callApi("/api/export/tasks.csv", { token: tokenA });
    assert.equal(csv.response.status, 200);
    assert.match(csv.response.headers.get("content-type"), /text\/csv/);
    assert.match(csv.response.headers.get("content-disposition"), /taskflow-tasks-/);
    assert.match(csv.data, /'=HYPERLINK/);
    assert.doesNotMatch(csv.data, /Bob private task/);
  });
});
